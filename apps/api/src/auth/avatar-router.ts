import { Router, type RequestHandler } from 'express';
import type { UserLocals } from '../http/authentication-middleware.ts';
import { requireUser } from '../http/authorization-middleware.ts';
import { createAvatarLimiter } from '../http/rate-limit.ts';
import { parseInput } from '../http/validate.ts';
import type { AvatarService } from './avatar-service.ts';
import type { AvatarUploadParams } from './cloudinary.ts';
import { avatarSchema } from './schemas.ts';

export interface AvatarRouterOptions {
  service: AvatarService;
  optionalUser: RequestHandler;
  limiter?: RequestHandler;
}

export interface AvatarSignResponse {
  upload: AvatarUploadParams;
}

export interface AvatarResponse {
  avatarUrl: string;
}

export function createAvatarRouter({
  service,
  optionalUser,
  limiter = createAvatarLimiter(),
}: AvatarRouterOptions): Router {
  const router = Router();
  router.use(optionalUser, requireUser, limiter);

  const userIdOf = (locals: unknown) => (locals as Required<UserLocals>).userId;

  router.post('/sign', (_request, response) => {
    const body: AvatarSignResponse = {
      upload: service.sign(userIdOf(response.locals)),
    };
    response.json(body);
  });

  router.put('/', async (request, response) => {
    const { version } = parseInput(avatarSchema, request.body);
    const body: AvatarResponse = {
      avatarUrl: await service.save(userIdOf(response.locals), version),
    };
    response.json(body);
  });

  router.delete('/', async (_request, response) => {
    await service.remove(userIdOf(response.locals));
    response.status(204).end();
  });

  return router;
}
