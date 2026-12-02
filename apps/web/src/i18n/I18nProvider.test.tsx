import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useI18n } from '../hooks/useI18n.ts';
import { languageStorageKey } from '../lib/language.ts';
import { I18nProvider } from './I18nProvider.tsx';

function Probe() {
  const { t, setLanguage } = useI18n();
  return (
    <>
      <h1>{t('auth.login.title')}</h1>
      <button onClick={() => setLanguage('en')}>switch</button>
    </>
  );
}

function stubStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  return store;
}

describe('I18nProvider', () => {
  it('starts with the browser language and does not save it', () => {
    const store = stubStorage();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['uk-UA']);

    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Вхід' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('uk');
    expect(store.size).toBe(0);
  });

  it('switches the texts, the page language and saves the choice', () => {
    const store = stubStorage();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['uk']);
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'switch' }));

    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(store.get(languageStorageKey)).toBe('en');
  });
});
