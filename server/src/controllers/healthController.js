import { checkDatabaseHealth } from '../config/db.js';
import { sendSuccess } from '../utils/errors.js';

export function buildHealthController() {
  return async function getHealth(_req, res) {
    const dbState = await checkDatabaseHealth({ timeoutMs: 1500 });
    const uptimeSeconds = Math.floor(process.uptime());

    if (!dbState.connected) {
      return res.status(503).json({
        success: false,
        data: {
          status: 'error',
          database: 'disconnected',
          uptimeSeconds,
        },
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database connection is unavailable.',
        },
      });
    }

    return sendSuccess(res, {
      statusCode: 200,
      data: {
        status: 'ok',
        database: 'connected',
        uptimeSeconds,
      },
    });
  };
}
