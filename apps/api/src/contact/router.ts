import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireUser } from '../http/authorization-middleware.ts';
import { createContactLimiter } from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import { contactSchema } from './schemas.ts';
import type { ContactService } from './service.ts';

export interface ContactRouterOptions {
  service: ContactService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
}

export function createContactRouter({
  service,
  optionalUser,
  limiter = createContactLimiter(),
}: ContactRouterOptions): Router {
  const router = Router();
  router.use(optionalUser, requireUser);

  router.post('/', limiter, async (request, response) => {
    await service.send(
      (response.locals as Required<UserLocals>).userEmail,
      parseInput(contactSchema, request.body),
    );
    response.status(204).end();
  });

  return router;
}
