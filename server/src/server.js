import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { initDBConnectionWithRetry } from './config/db.js';
import { validateEnv } from './config/env.js';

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
} = {}) {
  const env = validateEnv(rawEnv);
  const { app, recoveryWorker, services } = createApp({ env });

  const server = await new Promise((resolve, reject) => {
    const srv = app.listen(env.PORT, () => resolve(srv));
    srv.on('error', reject);
  });

  const activeSockets = new Set();
  server.on('connection', (socket) => {
    activeSockets.add(socket);
    socket.on('close', () => activeSockets.delete(socket));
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

  let shuttingDown = false;

  async function shutdown(signal = 'SIGTERM') {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log?.(`[server] Received ${signal}; starting graceful shutdown...`);

    recoveryWorker.stop();

    await new Promise((resolve) => {
      const forceTimer = setTimeout(() => {
        activeSockets.forEach((s) => s.destroy());
        resolve();
      }, 5000);
      forceTimer.unref?.();

      server.close(() => {
        clearTimeout(forceTimer);
        resolve();
      });
    });

    await dbHandle.stop();
    logger.log?.('[server] Graceful shutdown complete.');
  }

  const onSigInt = () => shutdown('SIGINT').finally(() => process.exit(0));
  const onSigTerm = () => shutdown('SIGTERM').finally(() => process.exit(0));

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
    shutdown: () => shutdown('TEST_SHUTDOWN'),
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
