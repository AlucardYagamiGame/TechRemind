import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nProvider.tsx';
import { ContactPage } from './ContactPage.tsx';

function open(response: Response) {
  const fetchMock = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal('fetch', fetchMock);
  localStorage.setItem('language', 'en');
  render(
    <I18nProvider>
      <ContactPage />
    </I18nProvider>,
  );
  return fetchMock;
}

const type = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: /Message/ }), {
    target: { value },
  });

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('ContactPage', () => {
  it('sends the topic and the message, then replaces the form with a confirmation', async () => {
    const fetchMock = open(new Response(null, { status: 204 }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Feedback' }));
    type('  Nice app, thanks  ');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    const confirmation = await screen.findByRole('status');
    expect(confirmation).toHaveTextContent('Message sent');
    expect(confirmation).toHaveTextContent('The message is sent.');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contact',
      expect.objectContaining({
        body: JSON.stringify({
          topic: 'feedback',
          message: 'Nice app, thanks',
        }),
      }),
    );
    expect(
      screen.queryByRole('textbox', { name: /Message/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Send' }),
    ).not.toBeInTheDocument();
  });
});
