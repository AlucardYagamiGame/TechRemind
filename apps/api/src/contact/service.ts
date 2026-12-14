import type { EmailSender } from '../email/send-email.ts';
import type { ContactInput } from './schemas.ts';

export const contactRecipient = 'tech-remind@ukr.net';

const titles = { support: 'Support', feedback: 'Feedback' };

export interface ContactService {
  send: (userEmail: string, input: ContactInput) => Promise<void>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function createContactService({
  sendEmail,
}: {
  sendEmail: EmailSender;
}): ContactService {
  return {
    send: (userEmail, { topic, message }) =>
      sendEmail({
        to: contactRecipient,
        replyTo: userEmail,
        subject: `TechRemind ${titles[topic]}`,
        text: `From: ${userEmail}\n\n${message}`,
        html: `<p>From: ${escapeHtml(userEmail)}</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`,
      }),
  };
}
