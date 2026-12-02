import { Router } from 'express';
import type { TopicsService, TopicSummary } from './service.ts';

export interface TopicsResponse {
  topics: TopicSummary[];
}

export function createTopicsRouter({ service }: { service: TopicsService }): Router {
  const router = Router();

  router.get('/', async (_request, response) => {
    const body: TopicsResponse = { topics: await service.listTopics() };
    response.json(body);
  });

  return router;
}
