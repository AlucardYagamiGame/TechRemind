import { describe, expect, it } from 'vitest';
import { verificationCodeTtlMinutes } from '../config/rate-limits.ts';
import { registrationCodeEmail } from './templates.ts';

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
