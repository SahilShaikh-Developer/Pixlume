import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

export function flushOutputStream(stream, timeoutMs = 250) {
  if (!stream || typeof stream.write !== 'function' || stream.destroyed || stream.writableEnded) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(finish, timeoutMs);
    timer.unref?.();
    try {
      stream.write('', finish);
    } catch {
      finish();
    }
  });
}

export async function flushStandardStreams(timeoutMs = 250) {
  await Promise.all([
    flushOutputStream(process.stdout, timeoutMs),
    flushOutputStream(process.stderr, timeoutMs),
  ]);
}

function awaitWithTimeout(promise, timeoutMs) {
  let timer = null;
  return Promise.race([
    Promise.resolve(promise).then(() => ({ timedOut: false, error: null })),
    new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({ timedOut: true, error: null });
      }, timeoutMs);
      timer.unref?.();
    }),
  ])
    .catch((err) => ({ timedOut: false, error: err?.message || String(err) }))
    .finally(() => {
      if (timer) clearTimeout(timer);
    });
}

export function isDirectEntryExecution(entryPath = process.argv[1], moduleUrl = import.meta.url) {
  if (!entryPath) return false;
  try {
    const resolvedModule = fs.realpathSync(fileURLToPath(moduleUrl));
    const resolvedArgv = fs.realpathSync(path.resolve(entryPath));
    return resolvedModule === resolvedArgv;
  } catch {
    return path.resolve(entryPath) === path.resolve(fileURLToPath(moduleUrl));
  }
}

/**
 * Starts HTTP server non-blockingly first, initializes MongoDB asynchronously
 * with exponential backoff retry, starts recoveryWorker on DB connect, and
 * registers SIGINT / SIGTERM graceful shutdown handlers BEFORE opening HTTP traffic.
 */
export async function startServer({
  rawEnv = process.env,
  registerSignals = true,
  dbOptions = {},
  logger = console,
  appFactory = createApp,
  httpCloseTimeoutMs = 5000,
  shutdownTimeoutMs = 10000,
  streamFlushTimeoutMs = 250,
} = {}) {
  const env = validateEnv(rawEnv);
  const { app, recoveryWorker, services } = appFactory({ env });

  const server = http.createServer(app);
  const activeSockets = new Set();
  let shuttingDown = false;
  let shutdownPromise = null;
  let dbHandle = null;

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

  async function executeShutdown(signal = 'SIGTERM') {
    shuttingDown = true;
    const startedAt = Date.now();
    const deadlineAt = startedAt + shutdownTimeoutMs;
    const remainingMs = () => Math.max(20, deadlineAt - Date.now());

    let overallTimedOut = false;
    const emitted = { http: false, worker: false, db: false };

    const emitHttpClosedOnce = (level, details) => {
      if (emitted.http) return;
      emitted.http = true;
      emitStructuredLog(logger, level, 'shutdown_http_closed', {
        message: 'HTTP server closed',
        ...details,
      });
    };

    const emitWorkerStoppedOnce = (level, details) => {
      if (emitted.worker) return;
      emitted.worker = true;
      emitStructuredLog(logger, level, 'shutdown_worker_stopped', {
        message: 'Recovery worker stopped',
        ...details,
      });
    };

    const emitDbDisconnectedOnce = (level, details) => {
      if (emitted.db) return;
      emitted.db = true;
      emitStructuredLog(logger, level, 'shutdown_db_disconnected', {
        message: 'MongoDB disconnected',
        ...details,
      });
    };

    emitStructuredLog(logger, 'info', 'shutdown_signal_received', {
      signal,
      pid: process.pid,
      message: 'Signal received',
    });

    // Prevent scheduling any new recovery sweeps while letting any in-flight sweep settle
    let inFlightSweep = Promise.resolve();
    try {
      inFlightSweep = recoveryWorker.stop() || Promise.resolve();
    } catch {
      inFlightSweep = Promise.resolve();
    }

    let overallTimer = null;
    const shutdownWork = (async () => {
      // 1. Stop accepting new HTTP connections and allow active requests to finish cleanly
      const httpStart = Date.now();
      let httpForced = false;
      let socketsDestroyed = 0;
      let httpError = null;
      const boundedHttpMs = Math.min(httpCloseTimeoutMs, remainingMs());

      try {
        if (server.listening) {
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
        }
      } catch (err) {
        httpError = err?.message || 'HTTP close failure';
      }

      if (overallTimedOut) return;
      emitHttpClosedOnce(httpForced || httpError ? 'warn' : 'info', {
        forced: httpForced,
        socketsDestroyed,
        durationMs: Date.now() - httpStart,
        ...(httpError ? { error: httpError } : {}),
      });

      // 2. Ensure any active recovery sweep has settled before tearing down MongoDB
      const workerBudgetMs = Math.min(Math.max(50, Math.floor(remainingMs() / 2)), remainingMs());
      const workerResult = await awaitWithTimeout(inFlightSweep, workerBudgetMs);
      if (overallTimedOut) return;
      emitWorkerStoppedOnce(workerResult.timedOut || workerResult.error ? 'warn' : 'info', {
        running: recoveryWorker.isRunning(),
        timedOut: workerResult.timedOut,
        ...(workerResult.error ? { error: workerResult.error } : {}),
      });

      // 3. Disconnect MongoDB cleanly within remaining shutdown budget
      let dbResult = { timedOut: false, readyState: mongoose.connection.readyState };
      let dbError = null;
      try {
        if (dbHandle) {
          dbResult = await dbHandle.stop({ timeoutMs: remainingMs() });
        } else if (mongoose.connection.readyState !== 0) {
          const race = await awaitWithTimeout(mongoose.disconnect(), remainingMs());
          dbResult = { timedOut: race.timedOut, readyState: mongoose.connection.readyState };
        }
      } catch (err) {
        dbError = err?.message || 'MongoDB disconnect failure';
      }

      if (overallTimedOut) return;
      emitDbDisconnectedOnce(dbResult?.timedOut || dbError ? 'warn' : 'info', {
        readyState: dbResult?.readyState ?? mongoose.connection.readyState,
        timedOut: Boolean(dbResult?.timedOut),
        ...(dbError ? { error: dbError } : {}),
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
    } catch (err) {
      logger.error?.('[server] Unexpected shutdown stage error:', err?.message || err);
    } finally {
      if (overallTimer) clearTimeout(overallTimer);

      // Guarantee every lifecycle event is emitted once even if overall watchdog preempted an earlier step
      emitHttpClosedOnce('warn', {
        forced: true,
        socketsDestroyed: activeSockets.size,
        timedOut: true,
      });
      emitWorkerStoppedOnce('warn', {
        running: recoveryWorker.isRunning(),
        timedOut: true,
      });
      if (!emitted.db) {
        if (dbHandle) {
          await dbHandle.stop({ timeoutMs: 100 }).catch(() => {});
        }
        emitDbDisconnectedOnce('warn', {
          readyState: mongoose.connection.readyState,
          timedOut: true,
        });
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
    }

    return { signal, timedOut: overallTimedOut, durationMs: Date.now() - startedAt };
  }

  function shutdown(signal = 'SIGTERM') {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = executeShutdown(signal);
    return shutdownPromise;
  }

  const handleExitSignal = async (signal) => {
    let exitCode = 0;
    try {
      const res = await shutdown(signal);
      exitCode = res?.timedOut ? 1 : 0;
    } catch {
      exitCode = 1;
    } finally {
      await flushStandardStreams(streamFlushTimeoutMs);
      process.exit(exitCode);
    }
  };

  const onSigInt = () => handleExitSignal('SIGINT');
  const onSigTerm = () => handleExitSignal('SIGTERM');

  // Register signal listeners BEFORE binding the HTTP socket so zero traffic window runs unprotected
  if (registerSignals) {
    process.on('SIGINT', onSigInt);
    process.on('SIGTERM', onSigTerm);
  }

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(env.PORT, () => {
        server.off('error', reject);
        resolve();
      });
    });
  } catch (err) {
    if (registerSignals) {
      process.off('SIGINT', onSigInt);
      process.off('SIGTERM', onSigTerm);
    }
    throw err;
  }

  logger.log?.(`[server] Listening non-blockingly on port ${env.PORT} (${env.APP_ENV}, pid=${process.pid})`);

  dbHandle = initDBConnectionWithRetry({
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

if (isDirectEntryExecution()) {
  startServer().catch((err) => {
    console.error('[server] Fatal boot failure:', err?.message || err);
    process.exit(1);
  });
}
