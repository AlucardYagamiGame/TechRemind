import { Router, type RequestHandler, type Response } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireUser } from '../http/authorization-middleware.ts';
import { parseInput } from '../http/validate.ts';
import { historyParamsSchema, saveHistorySchema } from './schemas.ts';
import type { HistoryList, HistoryService } from './service.ts';

export interface HistoryRouterOptions {
  service: HistoryService;
  optionalUser: RequestHandler;
}

const userOf = (response: Response) =>
  (response.locals as Required<UserLocals>).userId;

export function createHistoryRouter({
  service,
  optionalUser,
}: HistoryRouterOptions): Router {
  const router = Router();
  router.use(optionalUser, requireUser);

  router.post('/', async (request, response) => {
    await service.save(
      userOf(response),
      parseInput(saveHistorySchema, request.body),
    );
    response.status(204).end();
  });

  router.get('/', async (_request, response) => {
    const body: HistoryList = await service.list(userOf(response));
    response.json(body);
  });

  router.delete('/', async (_request, response) => {
    await service.clear(userOf(response));
    response.status(204).end();
  });

  router.delete('/:id', async (request, response) => {
    const { id } = parseInput(historyParamsSchema, request.params);
    await service.remove(userOf(response), id);
    response.status(204).end();
  });

  return router;
}
