export type Language = 'uk' | 'en';

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

interface Dictionary {
  subject: string;
  greeting: string;
  intro: string;
  rules: string;
  spam: string;
  ignore: string;
}

const dictionaries: Record<Language, Dictionary> = {
  en: {
    subject: 'Your TechRemind verification code',
    greeting: 'Hello!',
    intro: 'Enter this code to continue signing up for TechRemind:',
    rules:
      'The code works for 15 minutes and can be used only once. If you request a new code on the same page, only the newest one works.',
    spam: 'If you do not see the email, check the Spam folder.',
    ignore: 'If you did not sign up for TechRemind, ignore this email.',
  },
  uk: {
    subject: 'Ваш код підтвердження TechRemind',
    greeting: 'Вітаємо!',
    intro: 'Введіть цей код, щоб продовжити реєстрацію в TechRemind:',
    rules:
      'Код діє 15 хвилин і спрацьовує лише один раз. Якщо ви запросите новий код на тій самій сторінці, діятиме тільки найновіший.',
    spam: 'Якщо ви не бачите листа, перевірте папку «Спам».',
    ignore:
      'Якщо ви не реєструвалися в TechRemind, просто проігноруйте цей лист.',
  },
};

const resetDictionaries: Record<
  Language,
  Pick<Dictionary, 'subject' | 'intro' | 'ignore'>
> = {
  en: {
    subject: 'Your TechRemind password reset code',
    intro: 'Enter this code to set a new TechRemind password:',
    ignore:
      'If you did not ask to reset your password, ignore this email. Your password stays the same.',
  },
  uk: {
    subject: 'Код для скидання пароля TechRemind',
    intro: 'Введіть цей код, щоб встановити новий пароль у TechRemind:',
    ignore:
      'Якщо ви не просили скинути пароль, проігноруйте цей лист. Ваш пароль не зміниться.',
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

export function registrationCodeEmail(
  language: Language,
  code: string,
): EmailContent {
  return codeEmail(dictionaries[language], code);
}

export function passwordResetCodeEmail(
  language: Language,
  code: string,
): EmailContent {
  return codeEmail(
    { ...dictionaries[language], ...resetDictionaries[language] },
    code,
  );
}

function codeEmail(texts: Dictionary, code: string): EmailContent {
  const text = [
    texts.greeting,
    '',
    texts.intro,
    '',
    code,
    '',
    texts.rules,
    texts.spam,
    '',
    texts.ignore,
  ].join('\n');
  const html = [
    `<p>${escapeHtml(texts.greeting)}</p>`,
    `<p>${escapeHtml(texts.intro)}</p>`,
    `<p><strong>${escapeHtml(code)}</strong></p>`,
    `<p>${escapeHtml(texts.rules)}</p>`,
    `<p>${escapeHtml(texts.spam)}</p>`,
    `<p>${escapeHtml(texts.ignore)}</p>`,
  ].join('\n');
  return { subject: texts.subject, text, html };
}
