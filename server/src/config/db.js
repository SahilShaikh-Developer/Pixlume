import mongoose from 'mongoose';

export function isDatabaseConnected(conn = mongoose.connection) {
  return conn?.readyState === 1 && Boolean(conn?.db);
}

/**
 * Bounded live DB connectivity verification for GET /api/v1/health.
 * Returns immediately when disconnected rather than hanging on command buffering.
 */
export async function checkDatabaseHealth({ timeoutMs = 1500, conn = mongoose.connection } = {}) {
  if (!isDatabaseConnected(conn)) {
    return { connected: false, readyState: conn?.readyState ?? 0 };
  }

  let timer;
  try {
    await Promise.race([
      conn.db.admin().ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB_PING_TIMEOUT')), timeoutMs);
      }),
    ]);
    return { connected: true, readyState: 1 };
  } catch {
    return { connected: false, readyState: conn?.readyState ?? 0 };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Non-blocking asynchronous MongoDB initializer with exponential backoff retry.
 * HTTP server remains up and reports 503 on /health whenever DB is disconnected.
 */
export function initDBConnectionWithRetry({
  uri,
  baseDelayMs = 1000,
  maxDelayMs = 30000,
  serverSelectionTimeoutMS = 5000,
  onConnected,
  onDisconnected,
  logger = console,
} = {}) {
  let activeUri = uri;
  let stopped = false;
  let retryTimer = null;
  let attempt = 0;
  let epoch = 0;

  const handleConnected = () => {
    attempt = 0;
    onConnected?.();
  };
  const handleReconnected = () => {
    attempt = 0;
    onConnected?.();
  };
  const handleDisconnected = () => {
    onDisconnected?.();
  };
  const handleError = (err) => {
    logger.error?.('[db] connection error:', err?.message || 'unknown');
  };

  mongoose.connection.on('connected', handleConnected);
  mongoose.connection.on('reconnected', handleReconnected);
  mongoose.connection.on('disconnected', handleDisconnected);
  mongoose.connection.on('error', handleError);

  async function tryConnect(runEpoch = epoch) {
    if (stopped || runEpoch !== epoch) return;
    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
      return;
    }

    try {
      await mongoose.connect(activeUri, {
        serverSelectionTimeoutMS,
      });
    } catch (err) {
      if (stopped || runEpoch !== epoch) return;
      onDisconnected?.();
      attempt += 1;
      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.min(attempt - 1, 6));
      logger.warn?.(`[db] connect attempt ${attempt} failed (${err?.message}). Retrying in ${delay}ms.`);
      retryTimer = setTimeout(() => tryConnect(runEpoch), delay);
      retryTimer.unref?.();
    }
  }

  tryConnect();

  return {
    reconnect: async (nextUri = activeUri) => {
      if (stopped) return;
      epoch += 1;
      activeUri = nextUri;
      attempt = 0;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await tryConnect(epoch);
    },
    stop: async ({ timeoutMs = 3000 } = {}) => {
      stopped = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      mongoose.connection.off('connected', handleConnected);
      mongoose.connection.off('reconnected', handleReconnected);
      mongoose.connection.off('disconnected', handleDisconnected);
      mongoose.connection.off('error', handleError);
      if (mongoose.connection.readyState === 0) {
        return { timedOut: false, readyState: 0 };
      }

      let disconnectTimer = null;
      let timedOut = false;
      try {
        await Promise.race([
          mongoose.disconnect(),
          new Promise((resolve) => {
            disconnectTimer = setTimeout(() => {
              timedOut = true;
              resolve();
            }, timeoutMs);
            disconnectTimer.unref?.();
          }),
        ]);
      } finally {
        if (disconnectTimer) clearTimeout(disconnectTimer);
      }

      return { timedOut, readyState: mongoose.connection.readyState };
    },
  };
}
