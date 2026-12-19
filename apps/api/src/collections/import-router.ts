import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireAdmin, requireUser } from '../http/authorization-middleware.ts';
import { aiCleanDefaultDailyLimit } from '../config/rate-limits.ts';
import {
  createAiCleanLimiters,
  createCollectionsLimiter,
} from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import type { ImportService } from './import-service.ts';
import {
  collectionParamsSchema,
  importBodySchema,
  importCleanBodySchema,
  importConfirmBodySchema,
} from './schemas.ts';

export interface ImportRouterOptions {
  service: ImportService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
  aiLimiters?: RequestHandler[];
}

export function createImportRouter({
  service,
  optionalUser,
  limiter = createCollectionsLimiter(),
  aiLimiters = createAiCleanLimiters(aiCleanDefaultDailyLimit),
}: ImportRouterOptions): Router {
  const router = Router({ mergeParams: true });
  router.use(optionalUser, requireUser, requireAdmin);

  const caller = (locals: object) => locals as Required<UserLocals>;

  router.post('/preview', limiter, async (request, response) => {
    const { userId, userRole } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    const { content } = parseInput(importBodySchema, request.body);
    response.json(await service.preview(userId, userRole, id, content));
  });

  router.post('/confirm', limiter, async (request, response) => {
    const { userId, userRole } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    const { content, includeDuplicates = false } = parseInput(
      importConfirmBodySchema,
      request.body,
    );
    response.json(
      await service.confirm(userId, userRole, id, content, includeDuplicates),
    );
  });

  router.post('/clean', limiter, ...aiLimiters, async (request, response) => {
    const { userId } = caller(response.locals);
    const { id } = parseInput(collectionParamsSchema, request.params);
    const { content } = parseInput(importCleanBodySchema, request.body);
    response.json(await service.clean(userId, id, content));
  });

  return router;
}
