import { Router, type RequestHandler } from 'express';
import { requireAdmin, requireUser } from '../http/auth-middleware.ts';
import type { AdminService, AdminStats } from './service.ts';

export interface AdminRouterOptions {
  service: AdminService;
  optionalUser: RequestHandler;
}

export function createAdminRouter({
  service,
  optionalUser,
}: AdminRouterOptions): Router {
  const router = Router();
  router.use(optionalUser, requireUser, requireAdmin);

  router.get('/stats', async (_request, response) => {
    const body: AdminStats = await service.stats();
    response.json(body);
  });

  return router;
}
