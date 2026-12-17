import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireAdmin, requireUser } from '../http/authorization-middleware.ts';
import { createCollectionsLimiter } from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import type { QuestionsService } from './question-service.ts';
import { collectionParamsSchema, questionBodySchema } from './schemas.ts';

export interface QuestionsRouterOptions {
  service: QuestionsService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
}

export function createQuestionsRouter({
  service,
  optionalUser,
  limiter = createCollectionsLimiter(),
}: QuestionsRouterOptions): Router {
  const router = Router({ mergeParams: true });
  router.use(optionalUser, requireUser, requireAdmin);

  const caller = (locals: object) => locals as Required<UserLocals>;

  router.get('/', async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    response.json({ questions: await service.list(userId, id) });
  });

  router.post('/', limiter, async (request, response) => {
    const { userId, userRole } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    const input = parseInput(questionBodySchema, request.body);
    const question = await service.create(userId, userRole, id, input);
    response.status(201).json({ question });
  });

  return router;
}
