import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireAdmin, requireUser } from '../http/authorization-middleware.ts';
import { createCollectionsLimiter } from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import { collectionParamsSchema, collectionTitleSchema } from './schemas.ts';
import type { CollectionsService } from './service.ts';

export interface CollectionsRouterOptions {
  service: CollectionsService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
}

export function createCollectionsRouter({
  service,
  optionalUser,
  limiter = createCollectionsLimiter(),
}: CollectionsRouterOptions): Router {
  const router = Router();
  router.use(optionalUser, requireUser, requireAdmin);

  const caller = (locals: object) => locals as Required<UserLocals>;

  router.get('/', async (_request, response) => {
    const { userId } = caller(response.locals);
    response.json({ collections: await service.list(userId) });
  });

  router.post('/', limiter, async (request, response) => {
    const { userId, userRole } = caller(response.locals);
    const { title } = parseInput(collectionTitleSchema, request.body);
    const collection = await service.create(userId, userRole, title);
    response.status(201).json({ collection });
  });

  router.get('/:id', async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    response.json({ collection: await service.get(userId, id) });
  });

  router.put('/:id', limiter, async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    const { title } = parseInput(collectionTitleSchema, request.body);
    response.json({ collection: await service.rename(userId, id, title) });
  });

  router.delete('/:id', limiter, async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    await service.remove(userId, id);
    response.status(204).end();
  });

  return router;
}
