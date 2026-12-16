import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import type { EmailSender } from '../email/send-email.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import { createContactRouter } from './router.ts';
import { createContactService } from './service.ts';

const findSessionUser: AuthService['findSessionUser'] = (token) =>
  Promise.resolve(
    token === 'valid'
      ? {
          user: { email: 'a@example.com', role: 'user', avatarUrl: null },
          userId: 'user-1',
          extended: false,
        }
      : token === 'other'
        ? {
            user: { email: 'b@example.com', role: 'user', avatarUrl: null },
            userId: 'user-2',
            extended: false,
          }
        : undefined,
  );

function setup() {
  const sendEmail = vi.fn<EmailSender>(() => Promise.resolve());
  const contactRouter = createContactRouter({
    service: createContactService({ sendEmail }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
  });
  const app = createApp({ contactRouter });
  const send = (body: object, token = 'valid') =>
    request(app).post('/api/contact').set('Cookie', `auth=${token}`).send(body);
  return { send, sendEmail };
}

describe('POST /api/contact', () => {
  it('emails the message with the sender as reply address', async () => {
    const { send, sendEmail } = setup();

    await send({ topic: 'support', message: '  <b>Help</b>  ' }).expect(204);

    expect(sendEmail).toHaveBeenCalledWith({
      to: 'tech-remind@ukr.net',
      replyTo: 'a@example.com',
      subject: 'TechRemind Support',
      text: 'From: a@example.com\n\n<b>Help</b>',
      html: '<p>From: a@example.com</p><p style="white-space:pre-wrap">&lt;b&gt;Help&lt;/b&gt;</p>',
    });
  });

  it('rejects a Guest', async () => {
    const { send, sendEmail } = setup();

    await send({ topic: 'support', message: 'Hi' }, 'none').expect(401);

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    { topic: 'support', message: '   ' },
    { topic: 'support', message: '  123456789  ' },
    { topic: 'support', message: 'a'.repeat(451) },
    { topic: 'other', message: 'Hi' },
  ])('rejects invalid input %#', async (body) => {
    const { send, sendEmail } = setup();

    await send(body).expect(400);

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('accepts a message of exactly 10 characters', async () => {
    const { send } = setup();

    await send({ topic: 'support', message: '1234567890' }).expect(204);
  });

  it('accepts three messages an hour', async () => {
    const { send } = setup();
    const body = { topic: 'feedback', message: 'a'.repeat(450) };

    for (let index = 0; index < 3; index += 1) await send(body).expect(204);

    await send(body).expect(429).expect('retry-after', /^\d+$/);
  });

  it('counts messages per account, not per IP address', async () => {
    const { send, sendEmail } = setup();
    const body = { topic: 'feedback', message: 'Hello there' };

    for (let index = 0; index < 3; index += 1) await send(body).expect(204);
    await send(body).expect(429);

    await send(body, 'other').expect(204);
    expect(sendEmail).toHaveBeenCalledTimes(4);
  });
});
