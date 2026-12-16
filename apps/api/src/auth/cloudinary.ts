import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../http/errors.ts';

const defaultTimeoutMs = 5_000;

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  uploadPreset: string;
}

export interface AvatarUploadParams {
  cloudName: string;
  apiKey: string;
  uploadPreset: string;
  publicId: string;
  timestamp: number;
  signature: string;
  overwrite: 'true';
  invalidate: 'true';
}

export interface Cloudinary {
  signUpload(userId: string): AvatarUploadParams;
  avatarUrl(userId: string, version: number): string;
  destroyAvatar(userId: string): Promise<void>;
}

export interface CloudinaryOptions {
  config: CloudinaryConfig;
  now?: () => Date;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const destroyAnswerSchema = z.object({ result: z.string() });

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(`${text}${apiSecret}`).digest('hex');
}

export const avatarPublicId = (userId: string) => `avatars/${userId}`;

function unavailable(reason: string): AppError {
  console.error(`Avatar storage unavailable: ${reason}`);
  return new AppError(
    'avatar_unavailable',
    'Photo upload is not available right now',
  );
}

export function createCloudinary(options: CloudinaryOptions): Cloudinary {
  const { config, timeoutMs = defaultTimeoutMs, fetchFn = fetch } = options;
  const now = options.now ?? (() => new Date());
  const unixTime = () => Math.floor(now().getTime() / 1000);

  return {
    signUpload(userId) {
      const publicId = avatarPublicId(userId);
      const timestamp = unixTime();
      const signed = {
        invalidate: 'true',
        overwrite: 'true',
        public_id: publicId,
        timestamp,
        upload_preset: config.uploadPreset,
      };
      return {
        cloudName: config.cloudName,
        apiKey: config.apiKey,
        uploadPreset: config.uploadPreset,
        publicId,
        timestamp,
        signature: signCloudinaryParams(signed, config.apiSecret),
        overwrite: 'true',
        invalidate: 'true',
      };
    },

    avatarUrl(userId, version) {
      return `https://res.cloudinary.com/${config.cloudName}/image/upload/v${version}/${avatarPublicId(userId)}`;
    },

    async destroyAvatar(userId) {
      const publicId = avatarPublicId(userId);
      const timestamp = unixTime();
      const body = new URLSearchParams({
        api_key: config.apiKey,
        invalidate: 'true',
        public_id: publicId,
        timestamp: String(timestamp),
        signature: signCloudinaryParams(
          { invalidate: 'true', public_id: publicId, timestamp },
          config.apiSecret,
        ),
      });

      let response: Response;
      try {
        response = await fetchFn(
          `https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`,
          {
            method: 'POST',
            body,
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
      } catch (error) {
        const timedOut =
          error instanceof Error && error.name === 'TimeoutError';
        throw unavailable(timedOut ? 'timeout' : 'network error');
      }

      if (response.status < 200 || response.status > 299) {
        await response.body?.cancel().catch(() => undefined);
        throw unavailable(`Cloudinary answered HTTP ${response.status}`);
      }
      let answer: unknown;
      try {
        answer = await response.json();
      } catch {
        throw unavailable('the answer is not JSON');
      }
      const parsed = destroyAnswerSchema.safeParse(answer);
      if (!parsed.success) throw unavailable('the answer has an unknown shape');
      if (parsed.data.result !== 'ok' && parsed.data.result !== 'not found')
        throw unavailable('the file was not deleted');
    },
  };
}
