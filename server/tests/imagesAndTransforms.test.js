import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Image } from '../src/models/Image.js';
import {
  buildTestHarness,
  loginTestUser,
  resetCollections,
  startMemoryReplSet,
} from './helpers/testFixtures.js';

describe('Authoritative Upload Verification, Read/Delete APIs, IDOR & 4 Transformations', () => {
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

  it('ignores spoofed client hints, rejects & destroys oversized Cloudinary assets BEFORE saving Image in MongoDB', async () => {
    const { app, mocks } = buildTestHarness();
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);

    // 1. Client asks for upload signature claiming small valid dims (640x480, 500 KB)
    const sigRes = await agent
      .post('/api/v1/images/upload-signature')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        filename: 'spoofed.png',
        mimeType: 'image/png',
        bytes: 500_000,
        width: 640,
        height: 480,
      });
    expect(sigRes.status).toBe(200);
    const { publicId } = sigRes.body.data;

    // 2. Spoof scenario A: actual Cloudinary resource exceeds 10 MB byte limit (12 MB)
    mocks.cloudinary._resources.set(publicId, {
      public_id: publicId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.png`,
      format: 'png',
      bytes: 12 * 1024 * 1024,
      width: 2000,
      height: 1500,
    });

    const overByteReg = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ cloudinaryPublicId: publicId, originalFilename: 'spoofed.png' });

    expect(overByteReg.status).toBe(413);
    expect(overByteReg.body.error.code).toBe('FILE_TOO_LARGE');
    expect(mocks.cloudinary.uploader.destroy).toHaveBeenCalledWith(publicId, {
      invalidate: true,
      resource_type: 'image',
    });
    expect(await Image.countDocuments()).toBe(0);

    // 3. Spoof scenario B: actual Cloudinary resource is 6000x5000 (30 MP > 25 MP limit)
    const pixelPublicId = `pixlume/test/users/${user.id}/originals/huge_px`;
    mocks.cloudinary._resources.set(pixelPublicId, {
      public_id: pixelPublicId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${pixelPublicId}.jpg`,
      format: 'jpg',
      bytes: 2 * 1024 * 1024,
      width: 6000,
      height: 5000,
    });

    const overPxReg = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ cloudinaryPublicId: pixelPublicId, originalFilename: 'ultra.jpg' });

    expect(overPxReg.status).toBe(413);
    expect(overPxReg.body.error.code).toBe('IMAGE_RESOLUTION_EXCEEDED');
    expect(mocks.cloudinary.uploader.destroy).toHaveBeenCalledWith(pixelPublicId, {
      invalidate: true,
      resource_type: 'image',
    });
    expect(await Image.countDocuments()).toBe(0);
  });

  it('registers valid asset, enforces ownership isolation across users, supports ReDoS-safe search & deletes Cloudinary asset first', async () => {
    const { app, mocks } = buildTestHarness();
    const userA = await loginTestUser(app, 'user_a');
    const userB = await loginTestUser(app, 'user_b'); // note mock OAuth needs different sub if code differs

    // Ensure userB gets a distinct googleId in User collection: override mock OAuth dynamically
    mocks.oauthClient.verifyIdToken.mockImplementation(async ({ idToken }) => ({
      getPayload: () => ({
        sub: idToken.includes('user_b') ? 'google-sub-user-b' : 'google-sub-user-a',
        email: idToken.includes('user_b') ? 'b@pixlume.ai' : 'a@pixlume.ai',
        email_verified: true,
        name: idToken.includes('user_b') ? 'User B' : 'User A',
        aud: 'test-google-client-id.apps.googleusercontent.com',
        iss: 'https://accounts.google.com',
      }),
    }));

    const authA = await loginTestUser(app, 'user_a_unique');
    const authB = await loginTestUser(app, 'user_b_unique');

    const pubIdA = `pixlume/test/users/${authA.user.id}/originals/img_a_1`;
    mocks.cloudinary._resources.set(pubIdA, {
      public_id: pubIdA,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${pubIdA}.png`,
      format: 'png',
      bytes: 900_000,
      width: 1600,
      height: 1200,
      has_alpha: true,
    });

    const regA = await authA.agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${authA.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', authA.csrfToken)
      .send({ cloudinaryPublicId: pubIdA, originalFilename: 'product.[test].png' });
    expect(regA.status).toBe(201);
    const imgId = regA.body.data.image.id;

    // Cross-user IDOR attempts fail with 404/403
    const getByB = await authB.agent
      .get(`/api/v1/images/${imgId}`)
      .set('Authorization', `Bearer ${authB.accessToken}`);
    expect(getByB.status).toBe(404);

    const crossFolder = await authB.agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${authB.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', authB.csrfToken)
      .send({ cloudinaryPublicId: pubIdA, originalFilename: 'steal.png' });
    expect(crossFolder.status).toBe(403);

    // ReDoS-safe filename search & actual storageUsedBytes
    const searchRes = await authA.agent
      .get('/api/v1/images')
      .query({ search: '.[test]' })
      .set('Authorization', `Bearer ${authA.accessToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.images).toHaveLength(1);
    expect(searchRes.body.meta.storageUsedBytes).toBe(900_000);

    // Delete calls Cloudinary destroy first then soft-deletes DB doc
    const delRes = await authA.agent
      .delete(`/api/v1/images/${imgId}`)
      .set('Authorization', `Bearer ${authA.accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', authA.csrfToken);
    expect(delRes.status).toBe(200);
    expect(mocks.cloudinary.uploader.destroy).toHaveBeenCalledWith(pubIdA, {
      invalidate: true,
      resource_type: 'image',
    });
    expect(userA.accessToken).toBeTruthy();
  });

  it('validates and executes all 4 Cloudinary transformations (resize hd/25M, compress, 8 filters, convert)', async () => {
    const { app, mocks } = buildTestHarness();
    const { agent, csrfToken, accessToken, user } = await loginTestUser(app);

    const pubId = `pixlume/test/users/${user.id}/originals/src_trn`;
    mocks.cloudinary._resources.set(pubId, {
      public_id: pubId,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${pubId}.png`,
      format: 'png',
      bytes: 1_200_000,
      width: 2400,
      height: 1800,
      has_alpha: true,
    });
    const reg = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ cloudinaryPublicId: pubId, originalFilename: 'lookbook.png' });
    const imageId = reg.body.data.image.id;

    // 1. Resize rejects > 25 MP (e.g. 6000x5000) & succeeds with "hd"
    const badResize = await agent
      .post('/api/v1/transforms/resize')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        imageId,
        action: 'preview',
        preset: 'custom',
        width: 6000,
        height: 5000,
        maintainAspectRatio: false,
        cropMode: 'scale',
      });
    expect(badResize.status).toBe(400);

    const hdResize = await agent
      .post('/api/v1/transforms/resize')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        imageId,
        action: 'save',
        preset: 'hd',
        width: 1920,
        height: 1080,
        maintainAspectRatio: true,
        cropMode: 'fill',
      });
    expect(hdResize.status).toBe(201);
    expect(hdResize.body.data.processedImage.processingType).toBe('resize');

    // 2. Compress
    const compRes = await agent
      .post('/api/v1/transforms/compress')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ imageId, action: 'save', preset: 'balanced', quality: 65 });
    expect(compRes.status).toBe(201);
    expect(compRes.body.data.reductionPercent).toBeGreaterThan(0);

    // 3. Filters (all 8 controls)
    const fltRes = await agent
      .post('/api/v1/transforms/filters')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        imageId,
        action: 'save',
        filters: {
          grayscale: true,
          sepia: 20,
          brightness: 10,
          contrast: 15,
          saturation: -10,
          blur: 100,
          sharpen: 80,
          vignette: 30,
        },
      });
    expect(fltRes.status).toBe(201);
    expect(fltRes.body.data.processedImage.processingType).toBe('filter');

    // 4. Convert PNG (alpha) -> JPG reports transparencyLost: true
    const cnvRes = await agent
      .post('/api/v1/transforms/convert')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({
        imageId,
        action: 'save',
        targetFormat: 'jpg',
        backgroundColor: '#FFFFFF',
      });
    expect(cnvRes.status).toBe(201);
    expect(cnvRes.body.data.transparencyLost).toBe(true);
    expect(cnvRes.body.data.processedImage.format).toBe('jpg');

    // 5. Rejects unsupported Cloudinary format (e.g. bmp) & destroys asset; verifies download + dashboard endpoints
    const badFmtPub = `pixlume/test/users/${user.id}/originals/bad_bmp`;
    mocks.cloudinary._resources.set(badFmtPub, {
      public_id: badFmtPub,
      secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${badFmtPub}.bmp`,
      format: 'bmp',
      bytes: 200_000,
      width: 800,
      height: 600,
    });
    const badFmtRes = await agent
      .post('/api/v1/images')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', csrfToken)
      .send({ cloudinaryPublicId: badFmtPub, originalFilename: 'legacy.bmp' });
    expect(badFmtRes.status).toBe(415);
    expect(mocks.cloudinary.uploader.destroy).toHaveBeenCalledWith(badFmtPub, {
      invalidate: true,
      resource_type: 'image',
    });

    const dlRes = await agent
      .get(`/api/v1/images/${imageId}/download`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.body.data.downloadUrl).toContain('https://');
    expect(dlRes.body.data.filename).toBe('pixlume-lookbook.png');

    const dashRes = await agent
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.stats.totalUploadsCount).toBe(1);
    expect(dashRes.body.data.stats.totalEditsCount).toBe(4);
    expect(dashRes.body.data.recentImages.length).toBeGreaterThanOrEqual(5);
  });
});
