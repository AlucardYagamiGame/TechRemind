import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const user = { email: 'olha@example.com', role: 'user' };

function renderApp(
  options: { me?: unknown; logout?: () => Promise<Response> } = {},
) {
  const {
    me = user,
    logout = () => Promise.resolve(new Response(null, { status: 204 })),
  } = options;
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => {
      if (path === '/api/auth/logout') return logout();
      return Promise.resolve(
        path === '/api/topics'
          ? json(200, { topics: [] })
          : json(200, { user: me }),
      );
    }),
  );

  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
}

const openMenu = async () => {
  const opener = await screen.findByRole('button', { name: 'Account menu' });
  fireEvent.click(opener);
  return {
    opener,
    menu: within(
      screen.getByRole('complementary', { name: 'Account and navigation' }),
    ),
  };
};

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Account menu', () => {
  it('logs out, closes the menu and shows the Guest header', async () => {
    renderApp();
    const { menu } = await openMenu();

    fireEvent.click(menu.getByRole('button', { name: 'Log out' }));
    fireEvent.click(
      within(menu.getByRole('dialog', { name: 'Log out?' })).getByRole(
        'button',
        { name: 'Log out' },
      ),
    );

    expect(
      await within(screen.getByRole('banner')).findByRole('link', {
        name: 'Log in',
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Account menu' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Log out' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
