import { describe, expect, it } from 'vitest';
import { normalizeEmail } from './email.ts';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  User@Example.COM \t')).toBe('user@example.com');
  });

  it('leaves a normal address unchanged', () => {
    expect(normalizeEmail('user@example.com')).toBe('user@example.com');
  });

  it('gives an empty string for blank input', () => {
    expect(normalizeEmail('   ')).toBe('');
  });
});
