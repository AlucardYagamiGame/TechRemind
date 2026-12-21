import { describe, expect, it } from 'vitest';
import { detectLanguage } from './language.ts';

describe('detectLanguage', () => {
  it('takes the first browser language that is uk or en', () => {
    expect(detectLanguage(['de', 'uk-UA', 'en'])).toBe('uk');
    expect(detectLanguage(['en-GB', 'uk'])).toBe('en');
  });
});
