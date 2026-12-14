import { describe, expect, it } from 'vitest';
import {
  verificationCodeTtlMinutes,
  verificationLinkTtlHours,
} from '../config/rate-limits.ts';
import { registrationCodeEmail, verificationEmail } from './templates.ts';

const link = 'https://techremind.example.com/verify-email?token=abc_DEF-123';

describe('verificationEmail', () => {
  it('writes the English email', () => {
    const email = verificationEmail('en', link);
    expect(email.subject).toBe('Confirm your email for TechRemind');
    expect(email.text).toContain(link);
    expect(email.text).toContain('24 hours');
    expect(email.text).toContain('only once');
    expect(email.text).toContain('only the newest link works');
    expect(email.text).toContain('Spam');
  });

  it('writes the Ukrainian email', () => {
    const email = verificationEmail('uk', link);
    expect(email.subject).toBe('Підтвердіть email у TechRemind');
    expect(email.text).toContain(link);
    expect(email.text).toContain('24 години');
    expect(email.text).toContain('один раз');
    expect(email.text).toContain('найновіше посилання');
    expect(email.text).toContain('Спам');
  });

  it('has the same link in the text and in the HTML for both languages', () => {
    for (const language of ['uk', 'en'] as const) {
      const email = verificationEmail(language, link);
      expect(email.html).toContain(`<a href="${link}">`);
      expect(email.html).toContain(link);
    }
  });

  it('says the same lifetime as the configured one', () => {
    expect(verificationLinkTtlHours).toBe(24);
  });

  it('escapes the link in the HTML but not in the text', () => {
    const tricky =
      'https://example.com/verify-email?token=a&b="><script>alert(1)</script>';
    const email = verificationEmail('en', tricky);
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('a&amp;b=&quot;&gt;&lt;script&gt;');
    expect(email.text).toContain(tricky);
  });

  it('does not leave template placeholders and gives different texts per language', () => {
    const en = verificationEmail('en', link);
    const uk = verificationEmail('uk', link);
    expect(en.text).not.toMatch(/undefined|\{\{|\$\{/);
    expect(uk.text).not.toMatch(/undefined|\{\{|\$\{/);
    expect(en.text).not.toBe(uk.text);
    expect(en.subject).not.toBe(uk.subject);
  });
});

describe('registrationCodeEmail', () => {
  it('writes the code and the rules in both languages', () => {
    const en = registrationCodeEmail('en', '012345');
    const uk = registrationCodeEmail('uk', '012345');
    expect(en.subject).toBe('Your TechRemind verification code');
    expect(uk.subject).toBe('Ваш код підтвердження TechRemind');
    for (const email of [en, uk]) {
      expect(email.text).toContain('012345');
      expect(email.html).toContain('<strong>012345</strong>');
      expect(email.text).toContain(String(verificationCodeTtlMinutes));
      expect(email.text).not.toContain('http');
    }
  });

  it('escapes the code in the HTML', () => {
    expect(registrationCodeEmail('en', '<b>').html).toContain('&lt;b&gt;');
  });
});
