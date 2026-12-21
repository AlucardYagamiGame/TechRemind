import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { AppError } from '../http/errors.ts';
import { validateBody } from '../http/validate.ts';
import { markLoginFailure, type Limiters } from './limiters.ts';
import type { RegistrationService } from './registration-service.ts';
import {
  checkCodeSchema,
  completeRegistrationSchema,
  loginSchema,
  requestCodeSchema,
  type CheckCodeInput,
  type CompleteRegistrationInput,
  type LoginInput,
  type RequestCodeInput,
} from './schemas.ts';
import type { AuthService, PublicUser } from './service.ts';
import type { HumanVerifier } from './turnstile.ts';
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
  verifyHuman: HumanVerifier;
  isProduction: boolean;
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
  const { service, registration, limiters, verifyHuman, isProduction } =
    options;
  const router = Router();
  const cookieName = sessionCookieName(isProduction);

  const setSessionCookie = (response: Response, token: string) => {
    response.cookie(cookieName, token, sessionCookieOptions(isProduction));
  };
  const sessionTokenOf = (request: Request) =>
    readCookie(request.headers.cookie, cookieName);

  const requireHuman: RequestHandler = async (request, _response, next) => {
    const { turnstileToken } = request.body as RequestCodeInput;
    await verifyHuman(turnstileToken, request.ip);
    next();
  };

  router.post(
    '/register/request-code',
    validateBody(requestCodeSchema),
    requireHuman,
    ...limiters.emailLimiters,
    async (request, response) => {
      const { email, language, attemptId } = request.body as RequestCodeInput;
      const body: RequestCodeResponse = await registration.requestCode({
        email,
        language,
        attemptId,
      });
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
    '/password-reset/request-code',
    validateBody(requestCodeSchema),
    requireHuman,
    ...limiters.emailLimiters,
    async (request, response) => {
      const { email, language, attemptId } = request.body as RequestCodeInput;
      const body: RequestCodeResponse = await registration.requestResetCode({
        email,
        language,
        attemptId,
      });
      response.json(body);
    },
  );

  router.post(
    '/password-reset/check-code',
    validateBody(checkCodeSchema),
    async (request, response) => {
      await registration.checkResetCode(request.body as CheckCodeInput);
      response.status(204).end();
    },
  );

  router.post(
    '/password-reset/complete',
    validateBody(completeRegistrationSchema),
    async (request, response) => {
      const { user, sessionToken } = await registration.completeReset(
        request.body as CompleteRegistrationInput,
      );
      setSessionCookie(response, sessionToken);
      await limiters.resetLoginCounters(request.ip, user.email);
      const body: UserResponse = { user };
      response.json(body);
    },
  );

  router.post(
    '/login',
    validateBody(loginSchema),
    limiters.loginFailed,
    async (request, response) => {
      try {
        const { user, sessionToken } = await service.login(
          request.body as LoginInput,
        );
        setSessionCookie(response, sessionToken);
        const body: UserResponse = { user };
        response.json(body);
      } catch (error) {
        if (error instanceof AppError && error.code === 'invalid_credentials') {
          markLoginFailure(response);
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
