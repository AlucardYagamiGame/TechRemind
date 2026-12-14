import { Router, type Request, type Response } from 'express';
import { AppError } from '../http/errors.ts';
import { validateBody } from '../http/validate.ts';
import { markLoginFailure, type Limiters } from './limiters.ts';
import type { RegistrationService } from './registration-service.ts';
import {
  checkCodeSchema,
  completeRegistrationSchema,
  loginSchema,
  registerSchema,
  requestCodeSchema,
  resendVerificationSchema,
  verifyEmailSchema,
  type CheckCodeInput,
  type CompleteRegistrationInput,
  type LoginInput,
  type RegisterInput,
  type RequestCodeInput,
  type ResendVerificationInput,
  type VerifyEmailInput,
} from './schemas.ts';
import type { AuthService, PublicUser } from './service.ts';
import {
  clearCookieOptions,
  readCookie,
  sessionCookieName,
  sessionCookieOptions,
} from './session-cookie.ts';

export interface AuthRouterOptions {
  service: AuthService;
  registration: RegistrationService;
  limiters: Limiters;
  isProduction: boolean;
}

export interface RegisterResponse {
  status: 'verification_email_sent';
}

export interface RequestCodeResponse {
  attemptId: string;
}

export interface UserResponse {
  user: PublicUser;
}

export interface MeResponse {
  user: PublicUser | null;
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const { service, registration, limiters, isProduction } = options;
  const router = Router();
  const cookieName = sessionCookieName(isProduction);

  const setSessionCookie = (response: Response, token: string) => {
    response.cookie(cookieName, token, sessionCookieOptions(isProduction));
  };
  const sessionTokenOf = (request: Request) =>
    readCookie(request.headers.cookie, cookieName);

  router.post(
    '/register',
    validateBody(registerSchema),
    ...limiters.emailLimiters,
    async (request, response) => {
      await service.register(request.body as RegisterInput);
      const body: RegisterResponse = { status: 'verification_email_sent' };
      response.status(201).json(body);
    },
  );

  router.post(
    '/register/request-code',
    validateBody(requestCodeSchema),
    ...limiters.emailLimiters,
    async (request, response) => {
      const body: RequestCodeResponse = await registration.requestCode(
        request.body as RequestCodeInput,
      );
      response.json(body);
    },
  );

  router.post(
    '/register/check-code',
    validateBody(checkCodeSchema),
    async (request, response) => {
      await registration.checkCode(request.body as CheckCodeInput);
      response.status(204).end();
    },
  );

  router.post(
    '/register/complete',
    validateBody(completeRegistrationSchema),
    async (request, response) => {
      const { user, sessionToken } = await registration.complete(
        request.body as CompleteRegistrationInput,
      );
      setSessionCookie(response, sessionToken);
      await limiters.resetLoginCounters(request.ip, user.email);
      const body: UserResponse = { user };
      response.status(201).json(body);
    },
  );

  router.post(
    '/verify-email',
    validateBody(verifyEmailSchema),
    async (request, response) => {
      const { token } = request.body as VerifyEmailInput;
      const { user, sessionToken } = await service.verifyEmail(token);
      setSessionCookie(response, sessionToken);
      await limiters.resetLoginCounters(request.ip, user.email);
      const body: UserResponse = { user };
      response.json(body);
    },
  );

  router.post(
    '/resend-verification',
    validateBody(resendVerificationSchema),
    ...limiters.emailLimiters,
    async (request, response) => {
      await service.resendVerification(request.body as ResendVerificationInput);
      response.status(204).end();
    },
  );

  router.post(
    '/login',
    validateBody(loginSchema),
    limiters.loginFailed,
    limiters.loginNotVerified,
    async (request, response) => {
      try {
        const { user, sessionToken } = await service.login(
          request.body as LoginInput,
        );
        setSessionCookie(response, sessionToken);
        const body: UserResponse = { user };
        response.json(body);
      } catch (error) {
        if (
          error instanceof AppError &&
          (error.code === 'invalid_credentials' ||
            error.code === 'email_not_verified')
        ) {
          markLoginFailure(response, error.code);
        }
        throw error;
      }
    },
  );

  router.post('/logout', async (request, response) => {
    const token = sessionTokenOf(request);
    if (token) await service.logout(token);
    response.clearCookie(cookieName, clearCookieOptions(isProduction));
    response.status(204).end();
  });

  router.get('/me', async (request, response) => {
    const token = sessionTokenOf(request);
    const found = token ? await service.findSessionUser(token) : undefined;
    if (token && found?.extended) setSessionCookie(response, token);
    const body: MeResponse = { user: found?.user ?? null };
    response.json(body);
  });

  return router;
}
