import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import type { TopicsService, TopicSummary } from './service.ts';

export interface TopicsResponse {
  topics: TopicSummary[];
}

export interface TopicsRouterOptions {
  service: TopicsService;
  optionalUser: RequestHandler;
}

export function createTopicsRouter({
  service,
  optionalUser,
}: TopicsRouterOptions): Router {
  const router = Router();

  router.get('/', optionalUser, async (_request, response) => {
    const { userId } = response.locals as UserLocals;
    const body: TopicsResponse = { topics: await service.listTopics(userId) };
    response.json(body);
  });

  return router;
}
