import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireAdmin, requireUser } from '../http/authorization-middleware.ts';
import { createTranslateLimiter } from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import { collectionParamsSchema } from './schemas.ts';
import type { TranslationService } from './translation-service.ts';

export interface TranslateRouterOptions {
  service: TranslationService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
}

export function createTranslateRouter({
  service,
  optionalUser,
  limiter = createTranslateLimiter(),
}: TranslateRouterOptions): Router {
  const router = Router({ mergeParams: true });
  router.use(optionalUser, requireUser, requireAdmin);

  router.post('/', limiter, async (request, response) => {
    const { userId } = response.locals as Required<UserLocals>;
    const { id } = parseInput(collectionParamsSchema, request.params);
    response.json(await service.translate(userId, id));
  });

  return router;
}
