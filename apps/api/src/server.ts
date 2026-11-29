import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Router } from 'express';
import { createAuthRepository } from './auth/repository.ts';
import { createAuthRouter } from './auth/router.ts';
import { createAuthService } from './auth/service.ts';
import { createLimiters } from './auth/limiters.ts';
import { createVerificationRepository } from './auth/verification-repository.ts';
import { createVerificationService } from './auth/verification-service.ts';
import { loadConfig } from './config/env.ts';
import type { LimitValue } from './config/rate-limits.ts';
import { createDb } from './db/client.ts';
import { runMigrations } from './db/migrate.ts';
import { runSeed } from './db/seed.ts';
import { createEmailSender } from './email/send-email.ts';
import { apiNotFound, errorMiddleware } from './http/error-middleware.ts';
import { createOriginCheck } from './http/origin-check.ts';
import { createGeneralLimiter } from './http/rate-limit.ts';
import { logError } from './http/safe-error-log.ts';

interface PackageInfo {
  name: string;
  version: string;
}

// Read the name and version from apps/api/package.json.
// The relative URL works both from src/ (development) and dist/ (production build).
const packageInfo = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageInfo;

export interface AppOptions {
  // NODE_ENV=production: the strict Origin check (a missing Origin is refused).
  isProduction?: boolean;
  // Routers that need the database. Without them (tests, development without DATABASE_URL) only the routes
  // that do not use the database exist, and importing this file never opens a database connection.
  authRouter?: Router;
  // Folder of the built frontend (production only).
  webDist?: string;
  // Tests pass a small number.
  generalLimit?: LimitValue;
}

// Builds the Express app. All routes are under /api. Order matters:
// proxy -> general limit -> Origin check -> JSON body -> routers -> JSON 404 -> frontend -> error middleware.
export function createApp(options: AppOptions = {}): Express {
  const instance = express();
  // Render (and most hosts) put one proxy in front: req.ip and the limits use the real client address.
  instance.set('trust proxy', 1);

  instance.use('/api', createGeneralLimiter(options.generalLimit));
  instance.use('/api', createOriginCheck({ isProduction: options.isProduction ?? false }));
  // A malformed JSON body reaches the error middleware as 400 validation_error.
  instance.use('/api', express.json());

  instance.get('/api/version', (_request, response) => {
    response.json({ name: packageInfo.name, version: packageInfo.version });
  });
  if (options.authRouter) instance.use('/api/auth', options.authRouter);
  instance.use('/api', apiNotFound);

  if (options.webDist) serveFrontend(instance, options.webDist);
  instance.use(errorMiddleware);
  return instance;
}

// The Express app is exported so tests can call it without opening a network port.
// It has no database routes: the running server is built with createApp(...) in the start block below.
export const app = createApp();

// Production: serve the built frontend (apps/web/dist) from Express, so the whole
// application runs as one service on one port. Unknown /api routes still return 404,
// every other GET request gets index.html (the React app decides what to show).
// In development Vite serves the frontend instead, so this is not used there.
export function serveFrontend(target: Express, distDir: string) {
  target.use(express.static(distDir));
  target.use((request, response, next) => {
    if (request.method !== 'GET' || request.path.startsWith('/api')) {
      next();
      return;
    }
    response.sendFile(path.join(distDir, 'index.html'));
  });
}

// Start the HTTP server only when this file is run directly
// (`npm run dev` / `npm start`), not when it is imported by tests.
if (import.meta.main) {
  // Validates the environment (an invalid value or a missing DATABASE_URL in production stops the start).
  const config = loadConfig();
  const port = config.port;

  // Serve the frontend only from the production build (`npm run build`, then `npm start`
  // runs dist/server.js). `npm run dev` runs src/server.ts and leaves the frontend to Vite.
  const runningBuild = path.basename(path.dirname(fileURLToPath(import.meta.url))) === 'dist';
  const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  const serveBuiltFrontend = runningBuild && existsSync(path.join(webDist, 'index.html'));
  if (serveBuiltFrontend) console.log(`Serving the frontend from ${webDist}`);

  // Prepare the database (migrations, then seed) before accepting requests.
  // Without DATABASE_URL the server still starts, so GET /api/version works.
  let authRouter: Router | undefined;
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

    // Without BREVO_API_KEY (development) the log-only sender prints the Verification link and sends nothing.
    const verification = createVerificationService({
      repository: createVerificationRepository(db),
      sendEmail: createEmailSender(config),
      appBaseUrl: config.appBaseUrl,
      dailyLimit: config.emailDailyLimit,
    });
    const authService = createAuthService({ repository: createAuthRepository(db), verification });
    authRouter = createAuthRouter({ service: authService, limiters: createLimiters(), isProduction: config.isProduction });

    // Housekeeping once on start (migrations are done): old verification tokens and expired login sessions.
    // A failure here must not stop the server; the next start or the next email tries again.
    try {
      await verification.cleanupOldTokens();
      await authService.cleanupExpiredSessions();
    } catch (error) {
      logError('Cleanup on start failed', error);
    }
  } else {
    console.warn('DATABASE_URL is not set: migrations, seed and the auth endpoints are skipped');
  }

  const server = createApp({
    isProduction: config.isProduction,
    ...(authRouter ? { authRouter } : {}),
    ...(serveBuiltFrontend ? { webDist } : {}),
  });
  server.listen(port, (error) => {
    // Express 5 reports startup problems here, for example "port already in use".
    if (error) throw error;

    console.log(`API server listening on http://localhost:${port}`);
  });
}
