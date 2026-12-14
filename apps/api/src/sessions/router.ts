import { Router, type RequestHandler } from 'express';
import type { LimitValue } from '../config/rate-limits.ts';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { createSessionsLimiter } from '../http/rate-limit.ts';
import { validateBody } from '../http/validate.ts';
import { createSessionSchema, type CreateSessionInput } from './schemas.ts';
import type { SessionQuestion, SessionsService } from './service.ts';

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
    const { userId } = response.locals as UserLocals;
    const body: SessionsResponse = {
      questions: await service.createSession(
        request.body as CreateSessionInput,
        userId,
      ),
    };
    response.json(body);
  });

  return router;
}
