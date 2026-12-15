import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    expect(options[0]?.sitekey).toBe('1x00000000000000000000AA');
    expect(options[0]?.language).toBe('en');

    options[0]?.callback('token-1');
    expect(onToken).toHaveBeenLastCalledWith('token-1');
  });

  it('uses the Ukrainian widget language for a Ukrainian page', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['uk']);
    const { options, renderWidget: renderMock } = installTurnstile();
    renderWidget();

    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));
    expect(options[0]?.language).toBe('uk');
  });

  it('clears the token when it expires or the widget has an error', async () => {
    const { options, renderWidget: renderMock } = installTurnstile();
    const { onToken } = renderWidget();
    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));

    options[0]?.callback('token-1');
    options[0]?.['expired-callback']();
    expect(onToken).toHaveBeenLastCalledWith(undefined);

    options[0]?.callback('token-2');
    options[0]?.['error-callback']();
    expect(onToken).toHaveBeenLastCalledWith(undefined);
  });

  it('removes the widget and clears the token when it goes away', async () => {
    const { renderWidget: renderMock, removeWidget } = installTurnstile();
    const { onToken, unmount } = renderWidget();
    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));

    unmount();

    expect(removeWidget).toHaveBeenCalledWith('widget-1');
    expect(onToken).toHaveBeenLastCalledWith(undefined);
  });

  it('shows an error and lets the visitor try again when the script cannot load', async () => {
    delete window.turnstile;
    renderWidget();

    await waitFor(() => expect(turnstileScripts()).toHaveLength(1));
    turnstileScripts()[0]?.dispatchEvent(new Event('error'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The human check could not be loaded',
    );

    const { renderWidget: renderMock } = installTurnstile();
    delete window.turnstile;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(turnstileScripts()).toHaveLength(1));
    window.turnstile = {
      render: renderMock,
      remove: () => undefined,
    };
    turnstileScripts()[0]?.dispatchEvent(new Event('load'));

    await waitFor(() => expect(renderMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows that the check is not set up in production without a site key', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    vi.stubEnv('PROD', true);
    const { renderWidget: renderMock } = installTurnstile();
    renderWidget();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The human check is not set up on this site.',
    );
    expect(renderMock).not.toHaveBeenCalled();
  });
});
