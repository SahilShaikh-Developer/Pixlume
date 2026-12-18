import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { validateEnv } from '../src/config/env.js';
import { getPlansConfig } from '../src/config/plans.js';
import { startServer } from '../src/server.js';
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
});
