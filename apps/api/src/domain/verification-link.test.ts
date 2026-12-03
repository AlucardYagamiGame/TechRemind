import { describe, expect, it } from 'vitest';
import {
  isVerificationLinkValid,
  verificationLinkExpiresAt,
} from './verification-link.ts';

const sentAt = new Date('2026-11-29T10:00:00.000Z');
const minutes = (count: number) => count * 60 * 1000;

describe('verificationLinkExpiresAt', () => {
  it('adds the lifetime in hours', () => {
    expect(verificationLinkExpiresAt(sentAt, 24).toISOString()).toBe(
      '2026-11-30T10:00:00.000Z',
    );
    expect(verificationLinkExpiresAt(sentAt, 1).toISOString()).toBe(
      '2026-11-29T11:00:00.000Z',
    );
  });

  it('does not change the original date', () => {
    verificationLinkExpiresAt(sentAt, 24);
    expect(sentAt.toISOString()).toBe('2026-11-29T10:00:00.000Z');
  });
});

describe('isVerificationLinkValid', () => {
  const link = {
    expiresAt: verificationLinkExpiresAt(sentAt, 24),
    usedAt: null,
    isLatest: true,
  };

  it('is valid right after sending', () => {
    expect(isVerificationLinkValid(link, sentAt)).toBe(true);
  });

  it('is valid after 23 hours 59 minutes', () => {
    expect(
      isVerificationLinkValid(
        link,
        new Date(sentAt.getTime() + minutes(23 * 60 + 59)),
      ),
    ).toBe(true);
  });

  it('is invalid at exactly 24 hours', () => {
    expect(
      isVerificationLinkValid(
        link,
        new Date(sentAt.getTime() + minutes(24 * 60)),
      ),
    ).toBe(false);
  });

  it('is invalid after 24 hours', () => {
    expect(
      isVerificationLinkValid(
        link,
        new Date(sentAt.getTime() + minutes(24 * 60 + 1)),
      ),
    ).toBe(false);
    expect(
      isVerificationLinkValid(
        link,
        new Date(sentAt.getTime() + minutes(24 * 60 * 10)),
      ),
    ).toBe(false);
  });

  it('is invalid when it was already used, even if it is fresh', () => {
    const used = { ...link, usedAt: new Date(sentAt.getTime() + minutes(5)) };
    expect(
      isVerificationLinkValid(used, new Date(sentAt.getTime() + minutes(10))),
    ).toBe(false);
  });

  it('is invalid when a newer email exists, even if it is fresh', () => {
    const replaced = { ...link, isLatest: false };
    expect(
      isVerificationLinkValid(
        replaced,
        new Date(sentAt.getTime() + minutes(10)),
      ),
    ).toBe(false);
  });

  it('is invalid when several rules fail at once', () => {
    const bad = { expiresAt: link.expiresAt, usedAt: sentAt, isLatest: false };
    expect(
      isVerificationLinkValid(
        bad,
        new Date(sentAt.getTime() + minutes(24 * 60)),
      ),
    ).toBe(false);
  });

  it('does not use the real clock', () => {
    expect(
      isVerificationLinkValid(link, new Date('2000-01-01T00:00:00.000Z')),
    ).toBe(true);
  });
});
