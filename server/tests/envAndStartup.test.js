import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import { getPlansConfig } from '../src/config/plans.js';
import { isDirectEntryExecution, startServer } from '../src/server.js';
import { buildTestHarness, makeTestRawEnv, startMemoryReplSet } from './helpers/testFixtures.js';

describe('Environment Guards, Non-Blocking Startup, Health 503/200 & Graceful Shutdown', () => {
  let replSet = null;

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (replSet) {
      await replSet.stop();
    }
  });

  it('rejects rzp_test_* keys when APP_ENV=production and rejects ClearBackdrop www URL', () => {
    expect(() =>
      validateEnv(
        makeTestRawEnv({
          APP_ENV: 'production',
          RAZORPAY_KEY_ID: 'rzp_test_blocked_in_prod',
        })
      )
    ).toThrow(/Razorpay Test Mode keys/i);

    expect(() =>
      validateEnv(
        makeTestRawEnv({
          CLEARBACKDROP_API_URL: 'https://www.clearbackdrop.com/api/v1/remove-background',
        })
      )
    ).toThrow(/www/i);

    expect(() =>
      validateEnv(
        makeTestRawEnv({
          JWT_ACCESS_SECRET: 'x'.repeat(64),
          JWT_REFRESH_SECRET: 'x'.repeat(64),
        })
      )
    ).toThrow(/distinct/i);

    const prodDisabled = validateEnv(
      makeTestRawEnv({
        APP_ENV: 'production',
        PRO_CHECKOUT_ENABLED: 'false',
        COMMERCIAL_PRICING_APPROVED: 'false',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
      })
    );
    const prodCatalog = getPlansConfig(prodDisabled);
    expect(prodCatalog.checkoutEnabled).toBe(false);
    expect(prodCatalog.pro.pricePaise).toBeNull();
    expect(prodCatalog.pro.priceLabel).toBe('Pricing Pending');

    expect(() =>
      validateEnv(
        makeTestRawEnv({
          APP_ENV: 'staging',
          PRO_CHECKOUT_ENABLED: 'true',
          RAZORPAY_KEY_ID: '',
          RAZORPAY_KEY_SECRET: '',
          RAZORPAY_WEBHOOK_SECRET: '',
        })
      )
    ).toThrow(/PRO_CHECKOUT_ENABLED=true/i);
  });

  it('boots HTTP server non-blockingly when MongoDB is unreachable, serves /health 503 + DB routes 503, recovers 200 on DB connect, and shuts down gracefully', async () => {
    // 1. Start server pointed at an unreachable MongoDB port so initial DB boot fails
    const unreachableUri = 'mongodb://127.0.0.1:29999/pixlume_unreachable';
    const runtime = await startServer({
      rawEnv: makeTestRawEnv({
        MONGODB_URI: unreachableUri,
        PORT: '0',
      }),
      registerSignals: false,
      dbOptions: { baseDelayMs: 50, serverSelectionTimeoutMS: 200 },
      logger: { log: () => {}, warn: () => {}, error: () => {} },
    });

    const address = runtime.server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // 2. HTTP server is IMMEDIATELY responsive without awaiting DB startup!
    const healthDown = await request(baseUrl).get('/api/v1/health');
    expect(healthDown.status).toBe(503);
    expect(healthDown.body.data).toMatchObject({ status: 'error', database: 'disconnected' });
    expect(healthDown.body.error.code).toBe('DB_UNAVAILABLE');
    expect(runtime.recoveryWorker.isRunning()).toBe(false);

    // 3. DB-dependent routes fail fast with 503 rather than stalling
    const plansDown = await request(baseUrl).get('/api/v1/subscriptions/plans');
    expect(plansDown.status).toBe(503);
    expect(plansDown.body.error.code).toBe('DB_UNAVAILABLE');

    // 4. Bring up replica set DB and reconnect via dbHandle -> worker starts & /health recovers cleanly to 200 OK
    replSet = await startMemoryReplSet({ connect: false });
    await runtime.dbHandle.reconnect(replSet.getUri());
    const healthUp = await request(baseUrl).get('/api/v1/health');
    expect(healthUp.status).toBe(200);
    expect(healthUp.body.data).toMatchObject({ status: 'ok', database: 'connected' });
    expect(runtime.recoveryWorker.isRunning()).toBe(true);

    // 5. Graceful shutdown drains HTTP, stops worker, and closes Mongoose
    await runtime.shutdown();
    expect(runtime.recoveryWorker.isRunning()).toBe(false);
    expect(mongoose.connection.readyState).toBe(0);

    // Verify public /subscriptions/plans (200) & 404 route when DB connected on fresh harness
    await mongoose.connect(replSet.getUri());
    const { app } = buildTestHarness();
    const plansUp = await request(app).get('/api/v1/subscriptions/plans');
    expect(plansUp.status).toBe(200);
    expect(Array.isArray(plansUp.body.data.plans)).toBe(true);

    const missing = await request(app).get('/api/v1/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('handles SIGTERM gracefully: stops new connections, drains active requests, stops worker, disconnects DB, and emits all 5 structured logs', async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    const rs = await startMemoryReplSet({ connect: false });
    const logs = [];
    const testLogger = {
      log: (msg) => logs.push(msg),
      warn: (msg) => logs.push(msg),
      error: (msg) => logs.push(msg),
    };

    let releaseSlowRequest;
    let slowStartedResolve;
    const slowStartedPromise = new Promise((resolve) => {
      slowStartedResolve = resolve;
    });

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {});
    let runtime = null;

    try {
      runtime = await startServer({
        rawEnv: makeTestRawEnv({
          MONGODB_URI: rs.getUri(),
          PORT: '0',
        }),
        registerSignals: true,
        logger: testLogger,
        appFactory: ({ env }) => {
          const inner = createApp({ env });
          const wrapper = express();
          wrapper.get('/api/v1/__test-slow', (_req, res) => {
            slowStartedResolve();
            const t = setTimeout(() => {
              res.status(200).json({ ok: true, drained: true });
            }, 120);
            releaseSlowRequest = () => clearTimeout(t);
          });
          wrapper.use(inner.app);
          return { ...inner, app: wrapper };
        },
      });

      const { port } = runtime.server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      // Wait until MongoDB connects and worker is running
      await vi.waitFor(async () => {
        const h = await request(baseUrl).get('/api/v1/health');
        expect(h.status).toBe(200);
        expect(runtime.recoveryWorker.isRunning()).toBe(true);
      });

      // Trigger active in-flight HTTP request
      const inFlightPromise = new Promise((resolve, reject) => {
        const req = http.get(`${baseUrl}/api/v1/__test-slow`, (res) => {
          let body = '';
          res.on('data', (chunk) => {
            body += chunk;
          });
          res.on('end', () => {
            resolve({ status: res.statusCode, body: JSON.parse(body) });
          });
        });
        req.on('error', reject);
      });

      await slowStartedPromise;

      // Emit real SIGTERM while /__test-slow is still running
      process.emit('SIGTERM');

      // New connections must fail while server has stopped accepting new connections
      const rejectedAfterSigterm = await new Promise((resolve) => {
        const req = http.get(`${baseUrl}/api/v1/health`, (res) => {
          resolve({ accepted: true, status: res.statusCode });
        });
        req.on('error', (err) => {
          resolve({ accepted: false, code: err.code });
        });
      });
      expect(rejectedAfterSigterm.accepted).toBe(false);

      // In-flight request finishes cleanly before shutdown exits
      const inFlightResult = await inFlightPromise;
      expect(inFlightResult.status).toBe(200);
      expect(inFlightResult.body).toEqual({ ok: true, drained: true });

      await vi.waitFor(
        () => {
          expect(exitSpy).toHaveBeenCalledWith(0);
        },
        { timeout: 6000 }
      );

      expect(runtime.recoveryWorker.isRunning()).toBe(false);
      expect(mongoose.connection.readyState).toBe(0);

      const structuredEvents = logs
        .filter((l) => typeof l === 'string' && l.startsWith('{'))
        .map((l) => JSON.parse(l));

      expect(structuredEvents.map((e) => e.event)).toEqual([
        'shutdown_signal_received',
        'shutdown_http_closed',
        'shutdown_worker_stopped',
        'shutdown_db_disconnected',
        'shutdown_completed',
      ]);
      expect(structuredEvents[0]).toMatchObject({ signal: 'SIGTERM', message: 'Signal received' });
      expect(structuredEvents[1]).toMatchObject({ forced: false, message: 'HTTP server closed' });
      expect(structuredEvents[1].durationMs).toBeLessThan(2000);
      expect(structuredEvents[2]).toMatchObject({ running: false, timedOut: false, message: 'Recovery worker stopped' });
      expect(structuredEvents[3]).toMatchObject({ readyState: 0, timedOut: false, message: 'MongoDB disconnected' });
      expect(structuredEvents[4]).toMatchObject({ signal: 'SIGTERM', timedOut: false, message: 'Shutdown completed' });
    } finally {
      releaseSlowRequest?.();
      await runtime?.shutdown?.('CLEANUP');
      runtime?.cleanupSignals?.();
      exitSpy.mockRestore();
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await rs.stop();
    }
  }, 15000);

  it('enforces bounded shutdown timeout on hung connections and deduplicates concurrent SIGTERM + SIGINT signals', async () => {
    const rs = await startMemoryReplSet({ connect: false });
    const logs = [];
    const testLogger = {
      log: (msg) => logs.push(msg),
      warn: (msg) => logs.push(msg),
      error: (msg) => logs.push(msg),
    };

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {});
    let runtime = null;
    let hungSocketStarted;
    const hungPromise = new Promise((resolve) => {
      hungSocketStarted = resolve;
    });

    try {
      runtime = await startServer({
        rawEnv: makeTestRawEnv({
          MONGODB_URI: rs.getUri(),
          PORT: '0',
        }),
        registerSignals: true,
        httpCloseTimeoutMs: 120,
        shutdownTimeoutMs: 600,
        logger: testLogger,
        appFactory: ({ env }) => {
          const inner = createApp({ env });
          const wrapper = express();
          wrapper.get('/api/v1/__test-hang', (_req, _res) => {
            hungSocketStarted();
            // Intentionally never respond to test bounded socket timeout enforcement
          });
          wrapper.use(inner.app);
          return { ...inner, app: wrapper };
        },
      });

      const { port } = runtime.server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      await vi.waitFor(async () => {
        const h = await request(baseUrl).get('/api/v1/health');
        expect(h.status).toBe(200);
      });

      const hungClientError = new Promise((resolve) => {
        const req = http.get(`${baseUrl}/api/v1/__test-hang`, () => resolve('responded'));
        req.on('error', (err) => resolve(err.code || 'socket_destroyed'));
      });

      await hungPromise;

      const t0 = Date.now();
      // Fire concurrent SIGTERM and SIGINT: SIGINT must await the same shutdownPromise, not exit early
      process.emit('SIGTERM');
      process.emit('SIGINT');

      const clientOutcome = await hungClientError;
      expect(clientOutcome).not.toBe('responded');

      await vi.waitFor(
        () => {
          expect(exitSpy).toHaveBeenCalledTimes(2);
        },
        { timeout: 6000 }
      );
      const elapsed = Date.now() - t0;

      expect(elapsed).toBeLessThan(1500);
      expect(exitSpy).toHaveBeenNthCalledWith(1, 0);
      expect(exitSpy).toHaveBeenNthCalledWith(2, 0);
      expect(mongoose.connection.readyState).toBe(0);

      const structuredEvents = logs
        .filter((l) => typeof l === 'string' && l.startsWith('{'))
        .map((l) => JSON.parse(l));

      // Concurrent SIGINT deduplicated: only 1 signal_received & 1 shutdown_completed sequence emitted
      expect(structuredEvents.filter((e) => e.event === 'shutdown_signal_received')).toHaveLength(1);
      const httpClosedEvt = structuredEvents.find((e) => e.event === 'shutdown_http_closed');
      expect(httpClosedEvt).toMatchObject({ forced: true, message: 'HTTP server closed' });
      expect(httpClosedEvt.socketsDestroyed).toBeGreaterThanOrEqual(1);
    } finally {
      await runtime?.shutdown?.('CLEANUP');
      runtime?.cleanupSignals?.();
      exitSpy.mockRestore();
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await rs.stop();
    }
  });

  it('registers SIGTERM and SIGINT during normal default startup before accepting HTTP traffic', async () => {
    const sigTermBefore = process.listenerCount('SIGTERM');
    const sigIntBefore = process.listenerCount('SIGINT');
    let termCountWhenListening = null;
    let intCountWhenListening = null;

    const origListen = http.Server.prototype.listen;
    const listenSpy = vi.spyOn(http.Server.prototype, 'listen').mockImplementation(function (...args) {
      termCountWhenListening = process.listenerCount('SIGTERM');
      intCountWhenListening = process.listenerCount('SIGINT');
      return origListen.apply(this, args);
    });

    const unreachableUri = 'mongodb://127.0.0.1:29999/pixlume_unreachable_sig';
    let runtime = null;
    try {
      runtime = await startServer({
        rawEnv: makeTestRawEnv({
          MONGODB_URI: unreachableUri,
          PORT: '0',
        }),
        dbOptions: { baseDelayMs: 50, serverSelectionTimeoutMS: 100 },
        logger: { log: () => {}, warn: () => {}, error: () => {} },
      });

      expect(termCountWhenListening).toBe(sigTermBefore + 1);
      expect(intCountWhenListening).toBe(sigIntBefore + 1);
      const serverFileUrl = new URL('../src/server.js', import.meta.url);
      expect(isDirectEntryExecution(fileURLToPath(serverFileUrl), serverFileUrl.href)).toBe(true);
    } finally {
      listenSpy.mockRestore();
      await runtime?.shutdown?.('CLEANUP');
      runtime?.cleanupSignals?.();
    }
  });

  it('emits all 5 lifecycle events and completes cleanly even if watchdog fires during a stalled recovery sweep', async () => {
    const rs = await startMemoryReplSet({ connect: false });
    const logs = [];
    const testLogger = {
      log: (msg) => logs.push(msg),
      warn: (msg) => logs.push(msg),
      error: (msg) => logs.push(msg),
    };
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {});
    let runtime = null;

    try {
      runtime = await startServer({
        rawEnv: makeTestRawEnv({
          MONGODB_URI: rs.getUri(),
          PORT: '0',
        }),
        registerSignals: true,
        httpCloseTimeoutMs: 300,
        shutdownTimeoutMs: 70,
        logger: testLogger,
        appFactory: ({ env }) => {
          const inner = createApp({ env });
          return {
            ...inner,
            recoveryWorker: {
              ...inner.recoveryWorker,
              stop: () => new Promise(() => {}),
            },
          };
        },
      });

      const { port } = runtime.server.address();
      await vi.waitFor(async () => {
        const h = await request(`http://127.0.0.1:${port}`).get('/api/v1/health');
        expect(h.status).toBe(200);
      });

      process.emit('SIGTERM');

      await vi.waitFor(
        () => {
          expect(exitSpy).toHaveBeenCalled();
        },
        { timeout: 6000 }
      );
      expect([0, 1]).toContain(exitSpy.mock.calls[0][0]);

      const events = logs
        .filter((l) => typeof l === 'string' && l.startsWith('{'))
        .map((l) => JSON.parse(l));
      expect(events.map((e) => e.event)).toEqual([
        'shutdown_signal_received',
        'shutdown_http_closed',
        'shutdown_worker_stopped',
        'shutdown_db_disconnected',
        'shutdown_completed',
      ]);
      expect(events[4]).toMatchObject({ signal: 'SIGTERM', message: 'Shutdown completed' });
    } finally {
      runtime?.cleanupSignals?.();
      exitSpy.mockRestore();
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      await rs.stop();
    }
  }, 15000);

  it('flushes all 5 structured lifecycle logs to non-TTY piped stdout before process.exit(0) on SIGTERM', async () => {
    const rs = await startMemoryReplSet({ connect: false });
    const serverModuleUrl = new URL('../src/server.js', import.meta.url).href;
    const serverRootDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
    const childRawEnv = makeTestRawEnv({ MONGODB_URI: rs.getUri(), PORT: '0' });

    const childScript = `
      import { startServer } from ${JSON.stringify(serverModuleUrl)};
      const rawEnv = JSON.parse(process.env.TEST_RAW_ENV);
      const runtime = await startServer({ rawEnv });
      const { port } = runtime.server.address();
      process.send({ type: 'listening', port, isTTY: Boolean(process.stdout.isTTY) });
      process.on('message', (msg) => {
        if (msg?.type === 'trigger_sigterm') {
          process.emit('SIGTERM');
        }
      });
    `;

    try {
      const child = spawn(
        process.execPath,
        ['--input-type=module', '--eval', childScript],
        {
          cwd: serverRootDir,
          env: { ...process.env, TEST_RAW_ENV: JSON.stringify(childRawEnv) },
          stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        }
      );

      let stdoutText = '';
      let stderrText = '';
      child.stdout.on('data', (chunk) => {
        stdoutText += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk) => {
        stderrText += chunk.toString('utf8');
      });

      const bootInfo = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code) => {
          reject(new Error(`Child exited early (${code}): ${stderrText || stdoutText}`));
        });
        child.on('message', (msg) => {
          if (msg?.type === 'listening') {
            child.removeAllListeners('exit');
            resolve(msg);
          }
        });
      });

      expect(bootInfo.isTTY).toBe(false);

      await vi.waitFor(async () => {
        const res = await request(`http://127.0.0.1:${bootInfo.port}`).get('/api/v1/health');
        expect(res.status).toBe(200);
      });

      const exitCodePromise = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code) => resolve(code));
      });

      child.send({ type: 'trigger_sigterm' });

      const exitCode = await exitCodePromise;
      expect(exitCode).toBe(0);
      expect(stderrText).not.toContain('UnhandledPromiseRejection');

      const jsonEvents = stdoutText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line));

      expect(jsonEvents.map((e) => e.event)).toEqual([
        'shutdown_signal_received',
        'shutdown_http_closed',
        'shutdown_worker_stopped',
        'shutdown_db_disconnected',
        'shutdown_completed',
      ]);
      expect(jsonEvents[4]).toMatchObject({ signal: 'SIGTERM', timedOut: false });
    } finally {
      await rs.stop();
    }
  }, 15000);
});
