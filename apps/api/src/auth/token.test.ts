import { describe, expect, it } from 'vitest';
import {
  generateToken,
  generateVerificationCode,
  hashToken,
  hashVerificationCode,
} from './token.ts';

describe('generateToken', () => {
  it('gives 32 random bytes as base64url', () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });
});

describe('generateVerificationCode', () => {
  it('gives 6 digits, leading zeros kept', () => {
    const codes = Array.from({ length: 200 }, () => generateVerificationCode());
    for (const code of codes) expect(code).toMatch(/^\d{6}$/);
    expect(new Set(codes).size).toBeGreaterThan(190);
  });
});

describe('hashToken', () => {
  it('gives the SHA-256 hex digest', () => {
    expect(hashToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('hashVerificationCode', () => {
  const hash = hashVerificationCode('secret-1', 'attempt-1', '012345');

  it('differs for another secret, attempt or code, and from plain SHA-256', () => {
    expect(hashVerificationCode('secret-2', 'attempt-1', '012345')).not.toBe(
      hash,
    );
    expect(hashVerificationCode('secret-1', 'attempt-2', '012345')).not.toBe(
      hash,
    );
    expect(hashVerificationCode('secret-1', 'attempt-1', '012346')).not.toBe(
      hash,
    );
    expect(hash).not.toBe(hashToken('012345'));
  });
});
