import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createCloudinary,
  signCloudinaryParams,
  type CloudinaryConfig,
} from './cloudinary.ts';

const config: CloudinaryConfig = {
  cloudName: 'demo-cloud',
  apiKey: '123456',
  apiSecret: 'secret',
  uploadPreset: 'avatars',
};
const now = () => new Date('2026-12-16T10:00:00Z');

describe('signCloudinaryParams', () => {
  it('signs the sorted parameters with the secret using SHA-1', () => {
    const expected = createHash('sha1')
      .update('a=1&b=2&c=3secret')
      .digest('hex');

    expect(signCloudinaryParams({ c: 3, a: 1, b: 2 }, 'secret')).toBe(expected);
  });
});

describe('signUpload', () => {
  it('never includes the secret in the answer', () => {
    const upload = createCloudinary({ config, now }).signUpload('user-1');

    expect(JSON.stringify(upload)).not.toContain('secret');
  });
});
