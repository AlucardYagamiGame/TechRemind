import { describe, expect, it } from 'vitest';
import { protectText, restoreText } from './translation-text.ts';

describe('protectText and restoreText', () => {
  it('keep code, the Source line and special characters through a translation', () => {
    const text =
      'Use `sealed` when a < b & c.\n```csharp\nsealed class A {}\n```\nSource: https://learn.microsoft.com/x';
    const { markup, kept } = protectText(text);

    expect(markup).not.toContain('sealed');
    expect(markup).toContain('a &lt; b &amp; c');
    const translated = markup
      .replace('Use', 'Використовуйте')
      .replace('when', 'коли')
      .replace('<x i="1"/>', ' <x i="1"/> ')
      .replaceAll('/>', '></x>');

    expect(restoreText(translated, kept)).toBe(
      'Використовуйте `sealed` коли a < b & c.\n```csharp\nsealed class A {}\n```\nSource: https://learn.microsoft.com/x',
    );
  });
});
