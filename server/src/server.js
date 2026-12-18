import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { initDBConnectionWithRetry } from './config/db.js';
import { validateEnv } from './config/env.js';

function emitStructuredLog(logger, level, event, details = {}) {
  const payload = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: 'server',
    event,
    ...details,
  });
  if (level === 'warn') {
    (logger?.warn || logger?.log)?.(payload);
  } else if (level === 'error') {
    (logger?.error || logger?.log)?.(payload);
  } else {
    logger?.log?.(payload);
  }
}

function awaitWithTimeout(promise, timeoutMs) {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise).then(() => ({ timedOut: false })),
    new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({ timedOut: true });
      }, timeoutMs);
      timer.unref?.();
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Starts HTTP server non-blockingly first, initializes MongoDB asynchronously
 * with exponential backoff retry, starts recoveryWorker on DB connect, and
 * registers SIGINT / SIGTERM graceful shutdown handlers.
 */
export async function startServer({
  rawEnv = process.env,
  registerSignals = true,
  dbOptions = {},
  logger = console,
  appFactory = createApp,
  httpCloseTimeoutMs = 5000,
  shutdownTimeoutMs = 10000,
} = {}) {
  const env = validateEnv(rawEnv);
  const { app, recoveryWorker, services } = appFactory({ env });

  const server = await new Promise((resolve, reject) => {
    const srv = app.listen(env.PORT, () => resolve(srv));
    srv.on('error', reject);
  });

  const activeSockets = new Set();
  let shuttingDown = false;
  let shutdownPromise = null;

  server.on('connection', (socket) => {
    activeSockets.add(socket);
    socket.on('close', () => activeSockets.delete(socket));
  });

  server.on('request', (_req, res) => {
    if (shuttingDown && !res.headersSent) {
      res.setHeader('Connection', 'close');
    }
    const closeWhenIdle = () => {
      if (shuttingDown) {
        setImmediate(() => server.closeIdleConnections?.());
      }
    };
    res.on('finish', closeWhenIdle);
    res.on('close', closeWhenIdle);
  });

  logger.log?.(`[server] Listening non-blockingly on port ${env.PORT} (${env.APP_ENV})`);

  const dbHandle = initDBConnectionWithRetry({
    uri: env.MONGODB_URI,
    ...dbOptions,
    onConnected: () => {
      logger.log?.('[db] Connected; starting durable recovery worker');
      recoveryWorker.start();
    },
    onDisconnected: () => {
      logger.warn?.('[db] Disconnected; pausing recovery worker');
      recoveryWorker.stop();
    },
    logger,
  });

  async function executeShutdown(signal = 'SIGTERM') {
    shuttingDown = true;
    const startedAt = Date.now();
    let overallTimedOut = false;

    emitStructuredLog(logger, 'info', 'shutdown_signal_received', {
      signal,
      message: 'Signal received',
    });

    // Prevent scheduling any new recovery sweeps while letting any in-flight sweep settle
    const inFlightSweep = recoveryWorker.stop();

    const deadlineAt = startedAt + shutdownTimeoutMs;
    const remainingMs = () => Math.max(50, deadlineAt - Date.now());

    let overallTimer = null;
    const shutdownWork = (async () => {
      // 1. Stop accepting new HTTP connections and allow active requests to finish cleanly
      const httpStart = Date.now();
      let httpForced = false;
      let socketsDestroyed = 0;
      const boundedHttpMs = Math.min(httpCloseTimeoutMs, remainingMs());

      await new Promise((resolve) => {
        const forceTimer = setTimeout(() => {
          httpForced = true;
          socketsDestroyed = activeSockets.size;
          activeSockets.forEach((s) => s.destroy());
          resolve();
        }, boundedHttpMs);
        forceTimer.unref?.();

        server.close(() => {
          clearTimeout(forceTimer);
          resolve();
        });
        server.closeIdleConnections?.();
      });

      emitStructuredLog(logger, httpForced ? 'warn' : 'info', 'shutdown_http_closed', {
        message: 'HTTP server closed',
        forced: httpForced,
        socketsDestroyed,
        durationMs: Date.now() - httpStart,
      });

      // 2. Ensure any active recovery sweep has settled before tearing down MongoDB
      const workerResult = await awaitWithTimeout(inFlightSweep, remainingMs());
      emitStructuredLog(
        logger,
        workerResult.timedOut ? 'warn' : 'info',
        'shutdown_worker_stopped',
        {
          message: 'Recovery worker stopped',
          running: recoveryWorker.isRunning(),
          timedOut: workerResult.timedOut,
        }
      );

      // 3. Disconnect MongoDB cleanly within remaining shutdown budget
      const dbResult = await dbHandle.stop({ timeoutMs: remainingMs() });
      emitStructuredLog(logger, dbResult?.timedOut ? 'warn' : 'info', 'shutdown_db_disconnected', {
        message: 'MongoDB disconnected',
        readyState: dbResult?.readyState ?? mongoose.connection.readyState,
        timedOut: Boolean(dbResult?.timedOut),
      });
    })();

    const watchdogPromise = new Promise((resolve) => {
      overallTimer = setTimeout(() => {
        overallTimedOut = true;
        activeSockets.forEach((s) => s.destroy());
        resolve();
      }, shutdownTimeoutMs);
      overallTimer.unref?.();
    });

    try {
      await Promise.race([shutdownWork, watchdogPromise]);
    } finally {
      if (overallTimer) clearTimeout(overallTimer);
    }

    emitStructuredLog(
      logger,
      overallTimedOut ? 'warn' : 'info',
      'shutdown_completed',
      {
        message: 'Shutdown completed',
        signal,
        timedOut: overallTimedOut,
        durationMs: Date.now() - startedAt,
      }
    );

    return { signal, timedOut: overallTimedOut, durationMs: Date.now() - startedAt };
  }

  function shutdown(signal = 'SIGTERM') {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = executeShutdown(signal);
    return shutdownPromise;
  }

  const onSigInt = () => {
    shutdown('SIGINT').then((res) => process.exit(res?.timedOut ? 1 : 0));
  };
  const onSigTerm = () => {
    shutdown('SIGTERM').then((res) => process.exit(res?.timedOut ? 1 : 0));
  };

  if (registerSignals) {
    process.on('SIGINT', onSigInt);
    process.on('SIGTERM', onSigTerm);
  }

  return {
    app,
    server,
    env,
    recoveryWorker,
    dbHandle,
    services,
    shutdown: (sig = 'TEST_SHUTDOWN') => shutdown(sig),
    cleanupSignals: () => {
      process.off('SIGINT', onSigInt);
      process.off('SIGTERM', onSigTerm);
    },
  };
}

const isDirectEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('[server] Fatal boot failure:', err?.message || err);
    process.exit(1);
  });
}
