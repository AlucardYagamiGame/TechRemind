import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmailMessage, EmailSender } from '../email/send-email.ts';
import { AppError } from '../http/errors.ts';
import { hashToken } from './token.ts';
import type {
  NewVerificationToken,
  UpdateExecutor,
  VerificationRepository,
  VerificationTokenRecord,
} from './verification-repository.ts';
import {
  createVerificationService,
  dailyWindowMs,
  tokenRetentionMs,
} from './verification-service.ts';

const HOUR = 60 * 60 * 1000;
const baseUrl = 'https://techremind.example.com';

function createFakeRepository() {
  const rows = new Map<
    string,
    NewVerificationToken & { usedAt: Date | null }
  >();
  const repository: VerificationRepository = {
    insertToken(token) {
      rows.set(token.id, { ...token, usedAt: null });
      return Promise.resolve();
    },
    deleteToken(id) {
      rows.delete(id);
      return Promise.resolve();
    },
    findToken(id) {
      const row = rows.get(id);
      if (!row) return Promise.resolve(undefined);
      const isLatest = ![...rows.values()].some(
        (other) =>
          other.userId === row.userId &&
          other.createdAt.getTime() > row.createdAt.getTime(),
      );
      const record: VerificationTokenRecord = { ...row, isLatest };
      return Promise.resolve(record);
    },
    claimToken(id, now) {
      const row = rows.get(id);
      if (!row || row.usedAt !== null) return Promise.resolve(false);
      row.usedAt = now;
      return Promise.resolve(true);
    },
    countCreatedSince(since) {
      return Promise.resolve(
        [...rows.values()].filter(
          (row) => row.createdAt.getTime() >= since.getTime(),
        ).length,
      );
    },
    deleteCreatedBefore(before) {
      for (const [id, row] of rows)
        if (row.createdAt.getTime() < before.getTime()) rows.delete(id);
      return Promise.resolve();
    },
  };
  return { repository, rows };
}

interface Setup {
  dailyLimit?: number;
  sendEmail?: EmailSender;
  start?: Date;
}

function setup({
  dailyLimit = 250,
  sendEmail,
  start = new Date('2026-11-29T10:00:00.000Z'),
}: Setup = {}) {
  const { repository, rows } = createFakeRepository();
  const sent: EmailMessage[] = [];
  const fakeSender: EmailSender = (message) => {
    sent.push(message);
    return Promise.resolve();
  };
  let current = start;
  let counter = 0;
  const service = createVerificationService({
    repository,
    sendEmail: sendEmail ?? fakeSender,
    appBaseUrl: baseUrl,
    dailyLimit,
    now: () => current,
    newToken: () => `token-${++counter}`,
  });
  return {
    service,
    rows,
    repository,
    sent,
    setNow(date: Date) {
      current = date;
    },
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
    now: () => current,
  };
}

async function errorOf(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('expected an error');
}

const input = {
  userId: 'user-1',
  email: 'user@example.com',
  language: 'en',
} as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendVerificationEmail', () => {
  it('stores only the SHA-256 hash, sends the link with the token and sets a 24 hour expiry', async () => {
    const { service, rows, sent, now } = setup();
    await service.sendVerificationEmail(input);

    expect(rows.size).toBe(1);
    const [row] = [...rows.values()];
    expect(row?.id).toBe(hashToken('token-1'));
    expect(row?.userId).toBe('user-1');
    expect(row?.createdAt).toEqual(now());
    expect(row?.expiresAt.toISOString()).toBe('2026-11-30T10:00:00.000Z');
    expect(row?.usedAt).toBeNull();
    expect(JSON.stringify([...rows.values()])).not.toContain('token-1');

    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe('user@example.com');
    expect(sent[0]?.text).toContain(`${baseUrl}/verify-email?token=token-1`);
    expect(sent[0]?.html).toContain(`${baseUrl}/verify-email?token=token-1`);
  });

  it('writes the email in the requested language', async () => {
    const { service, sent } = setup();
    await service.sendVerificationEmail({ ...input, language: 'uk' });
    expect(sent[0]?.subject).toBe('Підтвердіть email у TechRemind');
  });

  it('makes the older link invalid when a newer email is sent (newest wins)', async () => {
    const { service, advance } = setup();
    await service.sendVerificationEmail(input);
    advance(2 * 60 * 1000);
    await service.sendVerificationEmail(input);

    expect(await errorOf(service.findValidToken('token-1'))).toMatchObject({
      code: 'invalid_or_expired_link',
    });
    expect(await service.findValidToken('token-2')).toEqual({
      tokenId: hashToken('token-2'),
      userId: 'user-1',
    });
  });

  it('does not let a newer email of another User invalidate the link', async () => {
    const { service, advance } = setup();
    await service.sendVerificationEmail(input);
    advance(1000);
    await service.sendVerificationEmail({
      ...input,
      userId: 'user-2',
      email: 'other@example.com',
    });
    expect(await service.findValidToken('token-1')).toMatchObject({
      userId: 'user-1',
    });
  });

  it('deletes the new row when sending fails, answers email_send_failed and keeps the previous link working', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failNext = false;
    const { service, rows, advance } = setup({
      sendEmail: () =>
        failNext
          ? Promise.reject(
              new AppError('email_send_failed', 'Could not send the email'),
            )
          : Promise.resolve(),
    });
    await service.sendVerificationEmail(input);
    advance(2 * 60 * 1000);

    failNext = true;
    const error = await errorOf(service.sendVerificationEmail(input));
    expect(error.code).toBe('email_send_failed');
    expect(error.status).toBe(502);
    expect(rows.size).toBe(1);
    expect(rows.has(hashToken('token-2'))).toBe(false);
    expect(await service.findValidToken('token-1')).toMatchObject({
      userId: 'user-1',
    });
  });

  it('turns an unexpected sender error into email_send_failed and logs neither the error nor the link', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { service, rows } = setup({
      sendEmail: () =>
        Promise.reject(new Error(`boom ${baseUrl}/verify-email?token=token-1`)),
    });
    const error = await errorOf(service.sendVerificationEmail(input));
    expect(error.code).toBe('email_send_failed');
    expect(rows.size).toBe(0);
    expect(JSON.stringify(log.mock.calls)).not.toContain('token-1');
    expect(error.message).not.toContain('token-1');
  });

  it('still answers email_send_failed when deleting the failed row also fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { service, repository } = setup({
      sendEmail: () =>
        Promise.reject(
          new AppError('email_send_failed', 'Could not send the email'),
        ),
    });
    vi.spyOn(repository, 'deleteToken').mockRejectedValue(
      new Error('database down'),
    );
    expect((await errorOf(service.sendVerificationEmail(input))).code).toBe(
      'email_send_failed',
    );
  });

  it('does not send when the row cannot be saved', async () => {
    const { service, repository, sent } = setup();
    vi.spyOn(repository, 'insertToken').mockRejectedValue(
      new Error('database down'),
    );
    await expect(service.sendVerificationEmail(input)).rejects.toThrow(
      'database down',
    );
    expect(sent).toHaveLength(0);
  });

  it('deletes rows older than 2 days when it creates a new one', async () => {
    const { service, rows, advance } = setup();
    await service.sendVerificationEmail({ ...input, userId: 'old-user' });
    advance(tokenRetentionMs - 1000);
    await service.sendVerificationEmail({ ...input, userId: 'recent-user' });
    expect(rows.size).toBe(2);

    advance(2000);
    await service.sendVerificationEmail(input);
    expect([...rows.values()].map((row) => row.userId).sort()).toEqual([
      'recent-user',
      'user-1',
    ]);
  });

  it('still sends when the cleanup fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { service, repository, sent } = setup();
    vi.spyOn(repository, 'deleteCreatedBefore').mockRejectedValue(
      new Error('database down'),
    );
    await service.sendVerificationEmail(input);
    expect(sent).toHaveLength(1);
    expect(log).toHaveBeenCalledOnce();
  });
});

describe('daily cap', () => {
  async function fill(
    service: ReturnType<typeof setup>['service'],
    count: number,
  ) {
    for (let index = 0; index < count; index++) {
      await service.sendVerificationEmail({
        ...input,
        userId: `user-${index}`,
        email: `user${index}@example.com`,
      });
    }
  }

  it('allows the request at 9 sent emails with a cap of 10', async () => {
    const { service } = setup({ dailyLimit: 10 });
    await fill(service, 9);
    await expect(service.assertDailyLimitNotReached()).resolves.toBeUndefined();
  });

  it('refuses at 10 sent emails with a cap of 10: email_daily_limit_reached (503)', async () => {
    const { service } = setup({ dailyLimit: 10 });
    await fill(service, 10);
    const error = await errorOf(service.assertDailyLimitNotReached());
    expect(error.code).toBe('email_daily_limit_reached');
    expect(error.status).toBe(503);
  });

  it('uses the default numbers: 249 allows, 250 refuses', async () => {
    const { service, rows } = setup({ dailyLimit: 250 });
    const now = new Date('2026-11-29T10:00:00.000Z');
    const addRows = (count: number) => {
      for (let index = 0; index < count; index++) {
        rows.set(`h${rows.size}`, {
          id: `h${rows.size}`,
          userId: `u${rows.size}`,
          createdAt: now,
          expiresAt: now,
          usedAt: null,
        });
      }
    };
    addRows(249);
    await expect(service.assertDailyLimitNotReached()).resolves.toBeUndefined();
    addRows(1);
    expect((await errorOf(service.assertDailyLimitNotReached())).code).toBe(
      'email_daily_limit_reached',
    );
  });

  it('counts rows of any state: used rows count, failed (deleted) rows do not', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = false;
    const { service } = setup({
      dailyLimit: 2,
      sendEmail: () =>
        fail
          ? Promise.reject(new AppError('email_send_failed', 'x'))
          : Promise.resolve(),
    });
    await service.sendVerificationEmail(input);
    await service.claimToken(hashToken('token-1'));
    fail = true;
    await errorOf(
      service.sendVerificationEmail({ ...input, userId: 'user-2' }),
    );
    await expect(service.assertDailyLimitNotReached()).resolves.toBeUndefined();
    fail = false;
    await service.sendVerificationEmail({ ...input, userId: 'user-3' });
    expect((await errorOf(service.assertDailyLimitNotReached())).code).toBe(
      'email_daily_limit_reached',
    );
  });

  it('is a rolling 24 hours: the cap frees up when the oldest emails are older than 24 hours', async () => {
    const { service, advance } = setup({ dailyLimit: 2 });
    await fill(service, 2);
    expect((await errorOf(service.assertDailyLimitNotReached())).code).toBe(
      'email_daily_limit_reached',
    );
    advance(dailyWindowMs);
    expect((await errorOf(service.assertDailyLimitNotReached())).code).toBe(
      'email_daily_limit_reached',
    );
    advance(1);
    await expect(service.assertDailyLimitNotReached()).resolves.toBeUndefined();
  });

  it('changes nothing and sends nothing when it refuses (the caller stops before touching the account)', async () => {
    const { service, rows, sent } = setup({ dailyLimit: 1 });
    await fill(service, 1);
    const before = JSON.stringify([...rows.entries()]);
    await errorOf(service.assertDailyLimitNotReached());
    expect(JSON.stringify([...rows.entries()])).toBe(before);
    expect(sent).toHaveLength(1);
  });
});

describe('findValidToken', () => {
  it('accepts the latest, unused, unexpired link', async () => {
    const { service } = setup();
    await service.sendVerificationEmail(input);
    expect(await service.findValidToken('token-1')).toEqual({
      tokenId: hashToken('token-1'),
      userId: 'user-1',
    });
  });

  it('refuses an unknown or changed token with invalid_or_expired_link', async () => {
    const { service } = setup();
    await service.sendVerificationEmail(input);
    for (const token of ['token-2', 'token-1x', 'TOKEN-1', '']) {
      const error = await errorOf(service.findValidToken(token));
      expect(error.code).toBe('invalid_or_expired_link');
      expect(error.status).toBe(400);
    }
  });

  it('is valid after 23 hours 59 minutes and invalid at exactly 24 hours', async () => {
    const { service, advance } = setup();
    await service.sendVerificationEmail(input);
    advance(24 * HOUR - 60 * 1000);
    await expect(service.findValidToken('token-1')).resolves.toBeDefined();
    advance(60 * 1000);
    expect((await errorOf(service.findValidToken('token-1'))).code).toBe(
      'invalid_or_expired_link',
    );
  });

  it('refuses a link that was already used', async () => {
    const { service } = setup();
    await service.sendVerificationEmail(input);
    await service.claimToken(hashToken('token-1'));
    expect((await errorOf(service.findValidToken('token-1'))).code).toBe(
      'invalid_or_expired_link',
    );
  });

  it('refuses a link that was deleted by the cleanup', async () => {
    const { service, advance } = setup();
    await service.sendVerificationEmail(input);
    advance(tokenRetentionMs + 1000);
    await service.cleanupOldTokens();
    expect((await errorOf(service.findValidToken('token-1'))).code).toBe(
      'invalid_or_expired_link',
    );
  });
});

describe('claimToken', () => {
  it('uses the token up once', async () => {
    const { service, rows } = setup();
    await service.sendVerificationEmail(input);
    await expect(
      service.claimToken(hashToken('token-1')),
    ).resolves.toBeUndefined();
    expect(rows.get(hashToken('token-1'))?.usedAt).toEqual(
      new Date('2026-11-29T10:00:00.000Z'),
    );
    expect((await errorOf(service.claimToken(hashToken('token-1')))).code).toBe(
      'invalid_or_expired_link',
    );
  });

  it('gives invalid_or_expired_link for a token that does not exist', async () => {
    const { service } = setup();
    expect((await errorOf(service.claimToken('missing'))).code).toBe(
      'invalid_or_expired_link',
    );
  });

  it('lets only one of two concurrent claims win', async () => {
    const { service } = setup();
    await service.sendVerificationEmail(input);
    const results = await Promise.allSettled([
      service.claimToken(hashToken('token-1')),
      service.claimToken(hashToken('token-1')),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0]?.reason as AppError).code).toBe(
      'invalid_or_expired_link',
    );
  });

  it('passes the executor to the repository (so it can run in a transaction)', async () => {
    const { service, repository } = setup();
    await service.sendVerificationEmail(input);
    const claim = vi.spyOn(repository, 'claimToken');
    const executor = { update: vi.fn() } as unknown as UpdateExecutor;
    await service.claimToken(hashToken('token-1'), executor);
    expect(claim).toHaveBeenCalledWith(
      hashToken('token-1'),
      expect.any(Date),
      executor,
    );
  });
});

describe('cleanupOldTokens', () => {
  it('deletes only rows older than 2 days', async () => {
    const { service, rows, advance } = setup();
    await service.sendVerificationEmail({ ...input, userId: 'a' });
    advance(tokenRetentionMs);
    await service.sendVerificationEmail({ ...input, userId: 'b' });
    expect(rows.size).toBe(2);
    advance(1);
    await service.cleanupOldTokens();
    expect([...rows.values()].map((row) => row.userId)).toEqual(['b']);
  });
});
