// Texts of the emails (pure: no sending, no config). The language is the interface language of the request.

export type Language = 'uk' | 'en';

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

// The texts say "24 hours": change them together with `verificationLinkTtlHours` in config/rate-limits.ts.
interface Dictionary {
  subject: string;
  greeting: string;
  intro: string;
  button: string;
  linkFallback: string;
  rules: string;
  spam: string;
  ignore: string;
}

const dictionaries: Record<Language, Dictionary> = {
  en: {
    subject: 'Confirm your email for TechRemind',
    greeting: 'Hello!',
    intro: 'Confirm your email address to finish signing up for TechRemind.',
    button: 'Confirm email',
    linkFallback: 'Or open this link in your browser:',
    rules:
      'The link works for 24 hours and can be used only once. If you request another email, only the newest link works.',
    spam: 'If you do not see the email, check the Spam folder.',
    ignore: 'If you did not sign up for TechRemind, ignore this email.',
  },
  uk: {
    subject: 'Підтвердіть email у TechRemind',
    greeting: 'Вітаємо!',
    intro: 'Підтвердіть адресу електронної пошти, щоб завершити реєстрацію в TechRemind.',
    button: 'Підтвердити email',
    linkFallback: 'Або відкрийте це посилання у браузері:',
    rules:
      'Посилання діє 24 години і спрацьовує лише один раз. Якщо ви запросите новий лист, діятиме тільки найновіше посилання.',
    spam: 'Якщо ви не бачите листа, перевірте папку «Спам».',
    ignore: 'Якщо ви не реєструвалися в TechRemind, просто проігноруйте цей лист.',
  },
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// `link` is the full Verification link: `${APP_BASE_URL}/verify-email?token=...`.
export function verificationEmail(language: Language, link: string): EmailContent {
  const texts = dictionaries[language];
  const text = [
    texts.greeting,
    '',
    texts.intro,
    '',
    link,
    '',
    texts.rules,
    texts.spam,
    '',
    texts.ignore,
  ].join('\n');
  const safeLink = escapeHtml(link);
  const html = [
    `<p>${escapeHtml(texts.greeting)}</p>`,
    `<p>${escapeHtml(texts.intro)}</p>`,
    `<p><a href="${safeLink}">${escapeHtml(texts.button)}</a></p>`,
    `<p>${escapeHtml(texts.linkFallback)}<br>${safeLink}</p>`,
    `<p>${escapeHtml(texts.rules)}</p>`,
    `<p>${escapeHtml(texts.spam)}</p>`,
    `<p>${escapeHtml(texts.ignore)}</p>`,
  ].join('\n');
  return { subject: texts.subject, text, html };
}
