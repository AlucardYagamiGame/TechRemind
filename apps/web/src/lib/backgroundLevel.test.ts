import { describe, expect, it } from 'vitest';
import { backgroundLevel } from './backgroundLevel.ts';

describe('backgroundLevel', () => {
  it('is full on the Dashboard, Login and Register', () => {
    expect(backgroundLevel('/')).toBe('full');
    expect(backgroundLevel('/login')).toBe('full');
    expect(backgroundLevel('/register')).toBe('full');
  });

  it('is quiet during a Session and on its result', () => {
    expect(backgroundLevel('/session')).toBe('quiet');
    expect(backgroundLevel('/session/result')).toBe('quiet');
  });

  it('is calm on the other pages', () => {
    expect(backgroundLevel('/profile')).toBe('calm');
    expect(backgroundLevel('/collections/abc')).toBe('calm');
  });
});
