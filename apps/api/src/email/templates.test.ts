import { describe, expect, it } from 'vitest';
import { registrationCodeEmail } from './templates.ts';

describe('registrationCodeEmail', () => {
  it('escapes the code in the HTML', () => {
    expect(registrationCodeEmail('en', '<b>').html).toContain('&lt;b&gt;');
  });
});
