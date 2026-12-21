import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import type { TurnstileRenderOptions } from './turnstile.ts';
import { TurnstileWidget } from './TurnstileWidget.tsx';

function installTurnstile() {
  const options: TurnstileRenderOptions[] = [];
  const renderWidget = vi.fn(
    (_container: HTMLElement, given: TurnstileRenderOptions) => {
      options.push(given);
      return 'widget-1';
    },
  );
  const removeWidget = vi.fn();
  window.turnstile = { render: renderWidget, remove: removeWidget };
  return { options, renderWidget, removeWidget };
}

function renderWidget(onToken = vi.fn()) {
  const view = render(
    <I18nProvider>
      <TurnstileWidget onToken={onToken} />
    </I18nProvider>,
  );
  return { ...view, onToken };
}

const turnstileScripts = () =>
  document.head.querySelectorAll<HTMLScriptElement>(
    'script[src*="challenges.cloudflare.com"]',
  );

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

afterEach(() => {
  turnstileScripts().forEach((script) => script.remove());
  vi.unstubAllEnvs();
});

describe('TurnstileWidget', () => {
  it('renders the widget with the site key and the page language and reports the token', async () => {
    const { options, renderWidget: renderMock } = installTurnstile();
    const { onToken } = renderWidget();

    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('group', { name: 'Human check' })).toBeVisible();
    expect(options[0]?.sitekey).toBe('unit-test-site-key');
    expect(options[0]?.language).toBe('en');

    options[0]?.callback('token-1');
    expect(onToken).toHaveBeenLastCalledWith('token-1');
  });
});
