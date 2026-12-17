import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireAdmin, requireUser } from '../http/authorization-middleware.ts';
import { parseInput } from '../http/validate.ts';
import type { QuestionsService } from './question-service.ts';
import { collectionParamsSchema } from './schemas.ts';

export interface QuestionsRouterOptions {
  service: QuestionsService;
  optionalUser: RequestHandler;
}

export function createQuestionsRouter({
  service,
  optionalUser,
}: QuestionsRouterOptions): Router {
  const router = Router({ mergeParams: true });
  router.use(optionalUser, requireUser, requireAdmin);

  const caller = (locals: object) => locals as Required<UserLocals>;

  router.get('/', async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    response.json({ questions: await service.list(userId, id) });
  });

  return router;
}
