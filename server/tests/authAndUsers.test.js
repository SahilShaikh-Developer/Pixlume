import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreditTransaction } from '../src/models/CreditTransaction.js';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { Subscription } from '../src/models/Subscription.js';
import { UsageCredit } from '../src/models/UsageCredit.js';
import { User } from '../src/models/User.js';
import {
  buildTestHarness,
  createMockOAuthClient,
  loginTestUser,
  resetCollections,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('Authentication, OAuth, Transactional Signup, Refresh Reuse & Profile APIs', () => {
  let replSet;

  beforeAll(async () => {
    replSet = await startMemoryReplSet();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet.stop();
  });

  beforeEach(async () => {
    await resetCollections();
  });

  it('rejects invalid Google auth code and unverified Google email accounts', async () => {
    const oauthClient = createMockOAuthClient({
      unverified: {
        sub: 'google-unverified',
        email: 'unverified@example.com',
        email_verified: false,
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      },
    });
    const { app } = buildTestHarness({}, { oauthClient });
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/v1/auth/csrf')).body.data.csrfToken;

    const badCode = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'invalid' });
    expect(badCode.status).toBe(401);
    expect(badCode.body.error.code).toBe('GOOGLE_AUTH_FAILED');

    const unverifiedRes = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'unverified' });
    expect(unverifiedRes.status).toBe(401);
    expect(unverifiedRes.body.error.code).toBe('GOOGLE_AUTH_FAILED');
    expect(await User.countDocuments()).toBe(0);
  });

  it('rolls back entire user provisioning transaction cleanly when CreditTransaction creation fails', async () => {
    const { app } = buildTestHarness();
    const agent = request.agent(app);
    const csrf = (await agent.get('/api/v1/auth/csrf')).body.data.csrfToken;

    const txSpy = vi
      .spyOn(CreditTransaction, 'create')
      .mockRejectedValueOnce(new Error('SIMULATED_TX_FAILURE'));

    const res = await agent
      .post('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrf)
      .send({ code: 'valid_user' });

    expect(res.status).toBe(500);
    // All collections MUST remain completely clean after rollback
    expect(await User.countDocuments()).toBe(0);
    expect(await Subscription.countDocuments()).toBe(0);
    expect(await UsageCredit.countDocuments()).toBe(0);
    expect(await CreditTransaction.countDocuments()).toBe(0);
    txSpy.mockRestore();
  });

  it('rotates refresh tokens securely and revokes entire familyId on replayed token reuse', async () => {
    const { app } = buildTestHarness();
    const { agent, csrfToken, loginRes } = await loginTestUser(app);
    expect(loginRes.status).toBe(200);

    const setCookieHeader = loginRes.headers['set-cookie'] || [];
    const oldRefreshCookie = setCookieHeader.find((c) => c.startsWith('pixlume_refresh_token='));
    expect(oldRefreshCookie).toBeTruthy();
    expect(oldRefreshCookie).toMatch(/HttpOnly/i);

    // 1. Valid rotation succeeds
    const rotateRes = await agent
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken);
    expect(rotateRes.status).toBe(200);
    expect(rotateRes.body.data.accessToken).toBeTruthy();

    // 2. Replaying old rotated refresh cookie triggers REFRESH_TOKEN_REUSED and revokes family
    const replayAgent = request.agent(app);
    const replayRes = await replayAgent
      .post('/api/v1/auth/refresh')
      .set('Cookie', [oldRefreshCookie.split(';')[0], `pixlume_csrf_token=${csrfToken}`])
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken);

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const activeTokensLeft = await RefreshToken.countDocuments({ revokedAt: null });
    expect(activeTokensLeft).toBe(0);
  });

  it('supports single-device logout, all-device logout, /auth/me, and strict pruned profile PATCH', async () => {
    const { app } = buildTestHarness();
    const sessionA = await loginTestUser(app, 'user_a_1');
    const sessionB = await loginTestUser(app, 'user_a_1'); // same googleId, second device

    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(2);

    // /auth/me returns provisioned Free user
    const meRes = await sessionA.agent
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${sessionA.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.credits.availableCredits).toBe(5);

    // Profile PATCH rejects email, role, avatarUrl, or light theme
    const badPatch = await sessionA.agent
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', sessionA.csrfToken)
      .send({ email: 'hacker@evil.com', displayName: 'New Name' });
    expect(badPatch.status).toBe(400);

    const goodPatch = await sessionA.agent
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${sessionA.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', sessionA.csrfToken)
      .send({ displayName: 'Maya Studio' });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.body.data.user.displayName).toBe('Maya Studio');

    // Single logout revokes session A only
    const outA = await sessionA.agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', sessionA.csrfToken)
      .send({ allDevices: false });
    expect(outA.status).toBe(200);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1);

    // All-device logout revokes session B cleanly
    const outAll = await sessionB.agent
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${sessionB.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', sessionB.csrfToken)
      .send({ allDevices: true });
    expect(outAll.status).toBe(200);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
  });
});
