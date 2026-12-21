import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireUser } from '../http/authorization-middleware.ts';
import { parseInput } from '../http/validate.ts';
import { progressParamsSchema, saveProgressSchema } from './schemas.ts';
import type { Activity, ProgressService, SavedProgress } from './service.ts';

export interface ProgressRouterOptions {
  service: ProgressService;
  optionalUser: RequestHandler;
}

export function createProgressRouter({
  service,
  optionalUser,
}: ProgressRouterOptions): Router {
  const router = Router();

  router.get(
    '/activity',
    optionalUser,
    requireUser,
    async (_request, response) => {
      const { userId } = response.locals as Required<UserLocals>;
      const body: Activity = await service.getActivity(userId);
      response.json(body);
    },
  );

  router.put(
    '/:questionId',
    optionalUser,
    requireUser,
    async (request, response) => {
      const { questionId } = parseInput(progressParamsSchema, request.params);
      const { status } = parseInput(saveProgressSchema, request.body);
      const { userId } = response.locals as Required<UserLocals>;
      const body: SavedProgress = await service.saveStatus(
        userId,
        questionId,
        status,
      );
      response.json(body);
    },
  );

  return router;
}
