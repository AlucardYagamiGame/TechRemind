import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Router } from 'express';
import { createAdminRepository } from './admin/repository.ts';
import { createAdminRouter } from './admin/router.ts';
import { createAdminService } from './admin/service.ts';
import { createRegistrationCodeRepository } from './auth/registration-code-repository.ts';
import { createRegistrationService } from './auth/registration-service.ts';
import { createAvatarRouter } from './auth/avatar-router.ts';
import { createAvatarService } from './auth/avatar-service.ts';
import { createCloudinary } from './auth/cloudinary.ts';
import { createAuthRepository } from './auth/repository.ts';
import { createAuthRouter } from './auth/router.ts';
import { createAuthService } from './auth/service.ts';
import { createLimiters } from './auth/limiters.ts';
import { createTurnstileVerifier } from './auth/turnstile.ts';
import { createGemini } from './collections/gemini.ts';
import { createImportCleaner } from './collections/import-cleaner.ts';
import { createImportRouter } from './collections/import-router.ts';
import { createImportService } from './collections/import-service.ts';
import { createQuestionsRouter } from './collections/question-router.ts';
import { createQuestionsService } from './collections/question-service.ts';
import { createQuestionsRepository } from './collections/question-repository.ts';
import { createCollectionsRepository } from './collections/repository.ts';
import { createCollectionsRouter } from './collections/router.ts';
import { createTranslateRouter } from './collections/translate-router.ts';
import { createTranslationService } from './collections/translation-service.ts';
import { createDeepl } from './collections/deepl.ts';
import { createCollectionsService } from './collections/service.ts';
import { loadConfig } from './config/env.ts';
import { createContactRouter } from './contact/router.ts';
import { createContactService } from './contact/service.ts';
import type { LimitValue } from './config/rate-limits.ts';
import { createDb } from './db/client.ts';
import { runMigrations } from './db/migrate.ts';
import { runSeed } from './db/seed.ts';
import { createEmailSender } from './email/send-email.ts';
import { createHistoryRepository } from './history/repository.ts';
import { createHistoryRouter } from './history/router.ts';
import { createHistoryService } from './history/service.ts';
import { createOptionalUser } from './http/authentication-middleware.ts';
import { apiNotFound, errorMiddleware } from './http/error-middleware.ts';
import { createOriginCheck } from './http/origin-check.ts';
import {
  createAiCleanLimiters,
  createGeneralLimiter,
} from './http/rate-limit.ts';
import { logError } from './http/safe-error-log.ts';
import { createProgressRepository } from './progress/repository.ts';
import { createProgressRouter } from './progress/router.ts';
import { createProgressService } from './progress/service.ts';
import { createSessionsRepository } from './sessions/repository.ts';
import { createSessionsRouter } from './sessions/router.ts';
import { createSessionsService } from './sessions/service.ts';
import { createTopicsRepository } from './topics/repository.ts';
import { createTopicsRouter } from './topics/router.ts';
import { createTopicsService } from './topics/service.ts';

interface PackageInfo {
  name: string;
  version: string;
}

const packageInfo = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageInfo;

export interface AppOptions {
  isProduction?: boolean;
  authRouter?: Router;
  avatarRouter?: Router;
  topicsRouter?: Router;
  sessionsRouter?: Router;
  progressRouter?: Router;
  historyRouter?: Router;
  adminRouter?: Router;
  contactRouter?: Router;
  collectionsRouter?: Router;
  questionsRouter?: Router;
  importRouter?: Router;
  translateRouter?: Router;
  webDist?: string;
  generalLimit?: LimitValue;
}

export function createApp(options: AppOptions = {}): Express {
  const instance = express();
  instance.set('trust proxy', 1);

  if (options.isProduction) {
    instance.use((_request, response, next) => {
      response.set('Strict-Transport-Security', 'max-age=31536000');
      next();
    });
  }

  instance.use('/api', createGeneralLimiter(options.generalLimit));
  instance.use(
    '/api',
    createOriginCheck({ isProduction: options.isProduction ?? false }),
  );
  instance.use('/api', express.json());

  instance.get('/api/version', (_request, response) => {
    response.json({ name: packageInfo.name, version: packageInfo.version });
  });
  if (options.authRouter) instance.use('/api/auth', options.authRouter);
  if (options.avatarRouter)
    instance.use('/api/profile/avatar', options.avatarRouter);
  if (options.topicsRouter) instance.use('/api/topics', options.topicsRouter);
  if (options.sessionsRouter)
    instance.use('/api/sessions', options.sessionsRouter);
  if (options.progressRouter)
    instance.use('/api/progress', options.progressRouter);
  if (options.historyRouter)
    instance.use('/api/training-sessions', options.historyRouter);
  if (options.adminRouter) instance.use('/api/admin', options.adminRouter);
  if (options.contactRouter)
    instance.use('/api/contact', options.contactRouter);
  if (options.importRouter)
    instance.use('/api/collections/:id/import', options.importRouter);
  if (options.translateRouter)
    instance.use('/api/collections/:id/translate', options.translateRouter);
  if (options.questionsRouter)
    instance.use('/api/collections/:id/questions', options.questionsRouter);
  if (options.collectionsRouter)
    instance.use('/api/collections', options.collectionsRouter);
  instance.use('/api', apiNotFound);

  if (options.webDist) serveFrontend(instance, options.webDist);
  instance.use(errorMiddleware);
  return instance;
}

export const app = createApp();

export function serveFrontend(target: Express, distDir: string) {
  target.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      immutable: true,
      maxAge: '1y',
    }),
  );
  target.use(express.static(distDir));
  target.use((request, response, next) => {
    const isFileRequest =
      path.extname(request.path) !== '' ||
      request.path.startsWith('/.well-known/');
    if (
      request.method !== 'GET' ||
      request.path.startsWith('/api') ||
      isFileRequest
    ) {
      next();
      return;
    }
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

if (import.meta.main) {
  const config = loadConfig();
  const port = config.port;

  const runningBuild =
    path.basename(path.dirname(fileURLToPath(import.meta.url))) === 'dist';
  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  const serveBuiltFrontend =
    runningBuild && existsSync(path.join(webDist, 'index.html'));
  if (serveBuiltFrontend) console.log(`Serving the frontend from ${webDist}`);

  let authRouter: Router | undefined;
  let avatarRouter: Router | undefined;
  let topicsRouter: Router | undefined;
  let sessionsRouter: Router | undefined;
  let progressRouter: Router | undefined;
  let historyRouter: Router | undefined;
  let adminRouter: Router | undefined;
  let contactRouter: Router | undefined;
  let collectionsRouter: Router | undefined;
  let questionsRouter: Router | undefined;
  let importRouter: Router | undefined;
  let translateRouter: Router | undefined;
  if (config.databaseUrl) {
    const { pool, db } = createDb(config.databaseUrl);
    try {
      await runMigrations(db);
      await runSeed(db, config);
      console.log('Database is ready (migrations applied, seed loaded)');
    } catch (error) {
      logError('Database setup failed', error);
      await pool.end();
      process.exit(1);
    }

    const sendEmail = createEmailSender(config);
    const authRepository = createAuthRepository(db);
    const authService = createAuthService({ repository: authRepository });
    const registration = createRegistrationService({
      repository: createRegistrationCodeRepository(db),
      users: authRepository,
      sendEmail,
      dailyLimit: config.emailDailyLimit,
      codeSecret: config.authSecret,
    });
    authRouter = createAuthRouter({
      service: authService,
      registration,
      limiters: createLimiters(),
      verifyHuman: createTurnstileVerifier({
        secret: config.turnstileSecretKey,
      }),
      isProduction: config.isProduction,
    });
    const ttls = {
      knowledgeTtlDays: config.knowledgeTtlDays,
      reviewTtlDays: config.reviewTtlDays,
    };
    const optionalUser = createOptionalUser({
      service: authService,
      isProduction: config.isProduction,
    });
    avatarRouter = createAvatarRouter({
      service: createAvatarService({
        repository: authRepository,
        cloudinary: config.cloudinary
          ? createCloudinary({ config: config.cloudinary })
          : undefined,
      }),
      optionalUser,
    });
    topicsRouter = createTopicsRouter({
      service: createTopicsService({
        repository: createTopicsRepository(db),
        ttls,
      }),
      optionalUser,
    });
    sessionsRouter = createSessionsRouter({
      service: createSessionsService({
        repository: createSessionsRepository(db),
        ttls,
      }),
      optionalUser,
    });
    progressRouter = createProgressRouter({
      service: createProgressService({
        repository: createProgressRepository(db),
        ttls,
      }),
      optionalUser,
    });

    historyRouter = createHistoryRouter({
      service: createHistoryService({
        repository: createHistoryRepository(db),
      }),
      optionalUser,
    });

    adminRouter = createAdminRouter({
      service: createAdminService({
        repository: createAdminRepository(db),
        testUserEmail: config.seedUser.email,
      }),
      optionalUser,
    });

    contactRouter = createContactRouter({
      service: createContactService({ sendEmail }),
      optionalUser,
    });

    collectionsRouter = createCollectionsRouter({
      service: createCollectionsService({
        repository: createCollectionsRepository(db),
        ttls,
      }),
      optionalUser,
    });

    questionsRouter = createQuestionsRouter({
      service: createQuestionsService({
        collections: createCollectionsRepository(db),
        questions: createQuestionsRepository(db),
      }),
      optionalUser,
    });

    importRouter = createImportRouter({
      service: createImportService({
        collections: createCollectionsRepository(db),
        questions: createQuestionsRepository(db),
        cleaner: config.gemini
          ? createImportCleaner({
              gemini: createGemini({ config: config.gemini }),
            })
          : undefined,
      }),
      optionalUser,
      aiLimiters: createAiCleanLimiters(config.aiDailyLimit),
    });

    translateRouter = createTranslateRouter({
      service: createTranslationService({
        collections: createCollectionsRepository(db),
        questions: createQuestionsRepository(db),
        translator: config.deepl ? createDeepl(config.deepl) : undefined,
      }),
      optionalUser,
    });

    try {
      await registration.cleanupOldCodes();
      await authService.cleanupExpiredSessions();
    } catch (error) {
      logError('Cleanup on start failed', error);
    }
  } else {
    console.warn(
      'DATABASE_URL is not set: migrations, seed, the auth, topics, sessions, progress, training history, admin and contact endpoints are skipped',
    );
  }

  const server = createApp({
    isProduction: config.isProduction,
    ...(authRouter ? { authRouter } : {}),
    ...(avatarRouter ? { avatarRouter } : {}),
    ...(topicsRouter ? { topicsRouter } : {}),
    ...(sessionsRouter ? { sessionsRouter } : {}),
    ...(progressRouter ? { progressRouter } : {}),
    ...(historyRouter ? { historyRouter } : {}),
    ...(adminRouter ? { adminRouter } : {}),
    ...(contactRouter ? { contactRouter } : {}),
    ...(collectionsRouter ? { collectionsRouter } : {}),
    ...(questionsRouter ? { questionsRouter } : {}),
    ...(importRouter ? { importRouter } : {}),
    ...(translateRouter ? { translateRouter } : {}),
    ...(serveBuiltFrontend ? { webDist } : {}),
  });
  server.listen(port, (error) => {
    if (error) throw error;

    console.log(`API server listening on http://localhost:${port}`);
  });
}
