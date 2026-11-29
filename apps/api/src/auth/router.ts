// HTTP for /api/auth: validation, limiters, cookie. No SQL and no business rules (see auth/service.ts).
// Order on every route with limiters: validate the body -> limiters -> handler, so invalid requests are not counted.
import { Router, type Request, type Response } from 'express';
import { AppError } from '../http/errors.ts';
import { validateBody } from '../http/validate.ts';
import { markLoginFailure, type Limiters } from './limiters.ts';
import {
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  verifyEmailSchema,
  type LoginInput,
  type RegisterInput,
  type ResendVerificationInput,
  type VerifyEmailInput,
} from './schemas.ts';
import type { AuthService, PublicUser } from './service.ts';
import { clearCookieOptions, readCookie, sessionCookieName, sessionCookieOptions } from './session-cookie.ts';

export interface AuthRouterOptions {
  service: AuthService;
  limiters: Limiters;
  isProduction: boolean;
}

export interface RegisterResponse {
  status: 'verification_email_sent';
}

export interface UserResponse {
  user: PublicUser;
}

export interface MeResponse {
  user: PublicUser | null;
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const { service, limiters, isProduction } = options;
  const router = Router();
  const cookieName = sessionCookieName(isProduction);

  const setSessionCookie = (response: Response, token: string) => {
    response.cookie(cookieName, token, sessionCookieOptions(isProduction));
  };
  const sessionTokenOf = (request: Request) => readCookie(request.headers.cookie, cookieName);

  // New Unverified account (or a new password and a new link for an existing Unverified one). No cookie.
  router.post('/register', validateBody(registerSchema), ...limiters.emailLimiters, async (request, response) => {
    await service.register(request.body as RegisterInput);
    const body: RegisterResponse = { status: 'verification_email_sent' };
    response.status(201).json(body);
  });

  // POST, not GET: a mail scanner that opens the link must not use it up.
  router.post('/verify-email', validateBody(verifyEmailSchema), async (request, response) => {
    const { token } = request.body as VerifyEmailInput;
    const { user, sessionToken } = await service.verifyEmail(token);
    setSessionCookie(response, sessionToken);
    // The login counters of this IP + email start from zero (an earlier "not verified" refusal no longer counts).
    await limiters.resetLoginCounters(request.ip, user.email);
    const body: UserResponse = { user };
    response.json(body);
  });

  // The same 204 for an unverified, an unknown and a verified email.
  router.post(
    '/resend-verification',
    validateBody(resendVerificationSchema),
    ...limiters.emailLimiters,
    async (request, response) => {
      await service.resendVerification(request.body as ResendVerificationInput);
      response.status(204).end();
    },
  );

  router.post('/login', validateBody(loginSchema), limiters.loginFailed, limiters.loginNotVerified, async (request, response) => {
    try {
      const { user, sessionToken } = await service.login(request.body as LoginInput);
      setSessionCookie(response, sessionToken);
      const body: UserResponse = { user };
      response.json(body);
    } catch (error) {
      // Tell the limiters which failure this was (they count by it); a successful login is not counted.
      if (error instanceof AppError && (error.code === 'invalid_credentials' || error.code === 'email_not_verified')) {
        markLoginFailure(response, error.code);
      }
      throw error;
    }
  });

  router.post('/logout', async (request, response) => {
    const token = sessionTokenOf(request);
    if (token) await service.logout(token);
    response.clearCookie(cookieName, clearCookieOptions(isProduction));
    response.status(204).end();
  });

  // A Guest is not an error: 200 { user: null }.
  router.get('/me', async (request, response) => {
    const token = sessionTokenOf(request);
    const found = token ? await service.findSessionUser(token) : undefined;
    if (token && found?.extended) setSessionCookie(response, token);
    const body: MeResponse = { user: found?.user ?? null };
    response.json(body);
  });

  return router;
}
