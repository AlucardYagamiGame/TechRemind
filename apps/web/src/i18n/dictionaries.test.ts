import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from './en.ts';
import { uk } from './uk.ts';

const keys = Object.keys(en) as MessageKey[];
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('dictionaries', () => {
  it('have the same keys, no empty texts and the same placeholders', () => {
    expect(Object.keys(uk).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      expect(en[key].trim(), key).not.toBe('');
      expect(uk[key].trim(), key).not.toBe('');
      expect(placeholders(uk[key]), key).toEqual(placeholders(en[key]));
    }
  });
});
