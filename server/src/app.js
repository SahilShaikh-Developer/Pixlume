import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { validateEnv } from './config/env.js';
import { buildAuthMiddleware } from './middleware/authMiddleware.js';
import { buildCsrfMiddleware } from './middleware/csrfMiddleware.js';
import { dbReadyMiddleware } from './middleware/dbReadyMiddleware.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimiters.js';
import { createAuthService } from './services/authService.js';
import { createUserService } from './services/userService.js';
import { createCloudinaryService } from './services/cloudinaryService.js';
import { createImageService } from './services/imageService.js';
import { createTransformService } from './services/transformService.js';
import { createClearBackdropService } from './services/clearBackdropService.js';
import { createAiService } from './services/aiService.js';
import { createRazorpayService } from './services/razorpayService.js';
import { createRecoveryWorker } from './workers/recoveryWorker.js';
import { buildHealthController } from './controllers/healthController.js';
import { buildAuthController } from './controllers/authController.js';
import { buildUserController } from './controllers/userController.js';
import { buildImageController } from './controllers/imageController.js';
import { buildTransformAndAiController } from './controllers/transformController.js';
import { buildBillingController } from './controllers/billingController.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createUserRouter } from './routes/userRoutes.js';
import { createImageRouter } from './routes/imageRoutes.js';
import { createTransformAndAiRouter } from './routes/transformRoutes.js';
import { createBillingRouter } from './routes/billingRoutes.js';
import { AppError } from './utils/errors.js';

export function createApp({ env: providedEnv, deps = {} } = {}) {
  const env = providedEnv || validateEnv(process.env);
  const app = express();

  app.set('trust proxy', 1);

  // Domain services & recovery worker
  const authService = createAuthService({ env, oauthClient: deps.oauthClient });
  const userService = createUserService(env);
  const cloudinaryService = createCloudinaryService({ env, cloudinary: deps.cloudinary });
  const imageService = createImageService({ cloudinaryService });
  const transformService = createTransformService({
    env,
    cloudinaryService,
    fetchImpl: deps.fetchImpl,
  });
  const clearBackdropService = createClearBackdropService({ env, fetchImpl: deps.fetchImpl });
  const aiService = createAiService({ env, cloudinaryService, clearBackdropService });
  const razorpayService = createRazorpayService({ env, razorpayClient: deps.razorpayClient });

  const recoveryWorker = createRecoveryWorker({
    env,
    cloudinaryService,
    aiService,
    razorpayService,
  });

  // Controllers & Middlewares
  const healthHandler = buildHealthController();
  const authMiddleware = buildAuthMiddleware(env);
  const csrfMiddleware = buildCsrfMiddleware(env);
  const { globalLimiter, authLimiter, transformLimiter, aiLimiter } = createRateLimiters(env);

  const authController = buildAuthController({ env, authService });
  const userController = buildUserController({ userService });
  const imageController = buildImageController({ cloudinaryService, imageService });
  const transformController = buildTransformAndAiController({ transformService, aiService });
  const billingController = buildBillingController({ env, razorpayService });

  // 1. DB-independent health endpoint mounted BEFORE dbReadyMiddleware and limiters
  app.get('/api/v1/health', healthHandler);

  // 2. Razorpay webhook mounted with raw unparsed Buffer BEFORE express.json(), CORS & CSRF
  app.post(
    '/api/v1/payments/webhook',
    express.raw({ type: '*/*', limit: '200kb' }),
    dbReadyMiddleware,
    billingController.handleWebhook
  );

  // 3. Global security headers, CORS allowlist & cookie parsing
  app.use(helmet());

  const allowedOrigins = new Set(env.frontendOrigins);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) return callback(null, true);
        return callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'Origin is not permitted by CORS policy.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  app.use(cookieParser());
  app.use(globalLimiter);
  app.use(csrfMiddleware);
  app.use(express.json({ limit: '100kb' }));

  // 4. DB readiness gate on all DB-dependent routes
  app.use('/api/v1', dbReadyMiddleware);

  // 5. Module Routers
  app.use('/api/v1/auth', createAuthRouter({ authController, authMiddleware, authLimiter }));
  app.use('/api/v1', createUserRouter({ userController, authMiddleware }));
  app.use(
    '/api/v1/images',
    createImageRouter({ imageController, authMiddleware, transformLimiter })
  );
  app.use(
    '/api/v1',
    createTransformAndAiRouter({
      transformController,
      authMiddleware,
      transformLimiter,
      aiLimiter,
    })
  );
  app.use('/api/v1', createBillingRouter({ billingController, authMiddleware }));

  // 6. Sanitized 404 & Error Handlers
  app.use(notFoundHandler);
  app.use(createErrorHandler(env));

  return {
    app,
    env,
    recoveryWorker,
    services: {
      authService,
      userService,
      cloudinaryService,
      imageService,
      transformService,
      clearBackdropService,
      aiService,
      razorpayService,
    },
  };
}
