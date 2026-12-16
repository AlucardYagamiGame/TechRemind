import { AppError } from '../http/errors.ts';
import type { AvatarUploadParams, Cloudinary } from './cloudinary.ts';
import type { AuthRepository } from './repository.ts';

export interface AvatarServiceOptions {
  repository: Pick<AuthRepository, 'setAvatarUrl'>;
  cloudinary: Cloudinary | undefined;
}

export type AvatarService = ReturnType<typeof createAvatarService>;

export function createAvatarService({
  repository,
  cloudinary,
}: AvatarServiceOptions) {
  function storage(): Cloudinary {
    if (!cloudinary)
      throw new AppError(
        'avatar_unavailable',
        'Photo upload is not available right now',
      );
    return cloudinary;
  }

  return {
    sign(userId: string): AvatarUploadParams {
      return storage().signUpload(userId);
    },

    async save(userId: string, version: number): Promise<string> {
      const avatarUrl = storage().avatarUrl(userId, version);
      await repository.setAvatarUrl(userId, avatarUrl);
      return avatarUrl;
    },

    async remove(userId: string): Promise<void> {
      await storage().destroyAvatar(userId);
      await repository.setAvatarUrl(userId, null);
    },
  };
}
