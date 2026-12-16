import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('keeps Send disabled until the message has 10 characters', () => {
    open(new Response(null, { status: 204 }));
    const send = screen.getByRole('button', { name: 'Send' });
    expect(screen.getByText('At least 10 characters.')).toBeInTheDocument();

    type('  123456789  ');
    expect(send).toBeDisabled();

    type('1234567890');
    expect(send).toBeEnabled();
  });

  it('shows an arrow icon next to Send that does not change its name', () => {
    open(new Response(null, { status: 204 }));

    const send = screen.getByRole('button', { name: 'Send' });

    expect(send.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('offers to send another message and shows an empty form again', async () => {
    open(new Response(null, { status: 204 }));
    type('Help me please');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('status');

    fireEvent.click(
      screen.getByRole('button', { name: 'Send another message?' }),
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('still shows the confirmation after leaving the page and coming back', async () => {
    open(new Response(null, { status: 204 }));
    type('Help me please');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('status');

    cleanup();
    render(
      <I18nProvider>
        <ContactPage />
      </I18nProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Message sent');
    expect(
      screen.queryByRole('textbox', { name: /Message/ }),
    ).not.toBeInTheDocument();
  });

  it('tells how long to wait when the limit is reached', async () => {
    open(
      new Response(
        JSON.stringify({ error: { code: 'too_many_requests', message: 'x' } }),
        { status: 429, headers: { 'Retry-After': '600' } },
      ),
    );

    type('Help me please');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many messages. Try again in 10 min.',
    );
    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveValue(
      'Help me please',
    );
  });

  it('keeps the message and offers an hour when the limit has no wait time', async () => {
    open(
      new Response(
        JSON.stringify({ error: { code: 'too_many_requests', message: 'x' } }),
        { status: 429 },
      ),
    );

    type('Help me please');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many messages. Try again in 1 h.',
    );
    expect(screen.getByRole('textbox', { name: /Message/ })).toHaveValue(
      'Help me please',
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
