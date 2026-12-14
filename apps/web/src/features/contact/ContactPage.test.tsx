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
});

describe('ContactPage', () => {
  it('sends the topic and the message, then clears the field', async () => {
    const fetchMock = open(new Response(null, { status: 204 }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Feedback' }));
    type('  Nice app  ');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The message is sent.',
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contact',
      expect.objectContaining({
        body: JSON.stringify({ topic: 'feedback', message: 'Nice app' }),
      }),
    );
    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveValue('');
  });

  it('keeps the message when sending fails', async () => {
    open(
      new Response(
        JSON.stringify({ error: { code: 'too_many_requests', message: 'x' } }),
        { status: 429 },
      ),
    );

    type('Help');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests',
    );
    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveValue(
      'Help',
    );
  });

  it('limits the message to 450 characters and offers the address', () => {
    open(new Response(null, { status: 204 }));

    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveAttribute(
      'maxlength',
      '450',
    );
    expect(
      screen.getByRole('link', { name: 'tech-remind@ukr.net' }),
    ).toHaveAttribute('href', 'mailto:tech-remind@ukr.net');
  });
});
