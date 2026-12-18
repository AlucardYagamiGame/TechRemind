import { Router, type RequestHandler } from 'express';
import type { LimitValue } from '../config/rate-limits.ts';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { createSessionsLimiter } from '../http/rate-limit.ts';
import { validateBody } from '../http/validate.ts';
import {
  createSessionSchema,
  shortcutSessionSchema,
  type CreateSessionInput,
  type ShortcutSessionInput,
} from './schemas.ts';
import type { SessionQuestion, SessionsService, Shortcuts } from './service.ts';

export interface SessionsResponse {
  questions: SessionQuestion[];
}

export interface SessionsRouterOptions {
  service: SessionsService;
  optionalUser: RequestHandler;
  limit?: LimitValue;
}

export function createSessionsRouter({
  service,
  optionalUser,
  limit,
}: SessionsRouterOptions): Router {
  const router = Router();

  const guards = [
    createSessionsLimiter(limit),
    validateBody(createSessionSchema),
    optionalUser,
  ];

  router.post('/', ...guards, async (request, response) => {
    const { userId, userRole } = response.locals as UserLocals;
    const body: SessionsResponse = {
      questions: await service.createSession(
        request.body as CreateSessionInput,
        userId,
        userRole,
      ),
    };
    response.json(body);
  });

  router.get(
    '/shortcuts',
    createSessionsLimiter(limit),
    optionalUser,
    async (_request, response) => {
      const { userId } = response.locals as UserLocals;
      const body: Shortcuts = await service.getShortcuts(userId);
      response.json(body);
    },
  );

  router.post(
    '/shortcut',
    createSessionsLimiter(limit),
    validateBody(shortcutSessionSchema),
    optionalUser,
    async (request, response) => {
      const { userId } = response.locals as UserLocals;
      const body: SessionsResponse = {
        questions: await service.createShortcutSession(
          request.body as ShortcutSessionInput,
          userId,
        ),
      };
      response.json(body);
    },
  );

  return router;
}
