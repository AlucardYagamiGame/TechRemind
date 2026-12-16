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
  it('gives a Guest a menu with log in, create account and the language', async () => {
    renderApp({ me: null });

    expect(await screen.findByText('No topics yet')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Account menu' }),
    ).not.toBeInTheDocument();

    const opener = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(opener);
    const menu = within(
      screen.getByRole('complementary', { name: 'Account and navigation' }),
    );

    expect(opener).toHaveAttribute('aria-expanded', 'true');
    expect(menu.getByText('Guest')).toBeInTheDocument();
    expect(menu.getByText('Progress is not saved')).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(menu.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(
      menu.queryByRole('button', { name: 'Log out' }),
    ).not.toBeInTheDocument();

    fireEvent.click(menu.getByRole('button', { name: 'Українська' }));
    expect(menu.getByText('Гість')).toBeInTheDocument();
  });

  it('opens from the avatar and shows who is logged in', async () => {
    renderApp();

    const opener = await screen.findByRole('button', { name: 'Account menu' });
    expect(opener).toHaveTextContent('O');
    expect(opener).toHaveAttribute('aria-expanded', 'false');

    const { menu } = await openMenu();

    expect(opener).toHaveAttribute('aria-expanded', 'true');
    expect(menu.getByText('olha@example.com')).toBeInTheDocument();
    expect(menu.getByText('TechRemind account')).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu.getByRole('button', { name: 'Log out' })).toBeEnabled();
  });

  it('opens and closes the same menu from the three-line button', async () => {
    renderApp();

    const burger = await screen.findByRole('button', {
      name: 'Navigation menu',
    });
    expect(burger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(burger);

    expect(burger).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('button', { name: 'Account menu' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('complementary', { name: 'Account and navigation' }),
    ).toBeVisible();

    fireEvent.click(burger);

    expect(burger).toHaveAttribute('aria-expanded', 'false');
  });

  it('marks an Admin', async () => {
    renderApp({ me: { email: 'root@example.com', role: 'admin' } });

    const { menu } = await openMenu();

    expect(menu.getByText('Admin')).toBeInTheDocument();
    expect(menu.queryByText('TechRemind account')).not.toBeInTheDocument();
  });

  it('closes on Escape with the focus back on the avatar', async () => {
    renderApp();
    const { opener, menu } = await openMenu();

    fireEvent.keyDown(menu.getByRole('button', { name: 'Log out' }), {
      key: 'Escape',
    });

    expect(opener).toHaveAttribute('aria-expanded', 'false');
    expect(opener).toHaveFocus();
  });

  it.each([
    ['stays open', false, 'true'],
    ['closes on a phone', true, 'false'],
  ])('%s after choosing a page', async (_name, matches, expanded) => {
    vi.stubGlobal('matchMedia', () => ({ matches }));
    renderApp();
    const { menu } = await openMenu();

    fireEvent.click(menu.getByRole('link', { name: 'Profile' }));

    await screen.findByRole('heading', { level: 1, name: 'Profile' });
    expect(
      screen.getByRole('button', { name: 'Account menu' }),
    ).toHaveAttribute('aria-expanded', expanded);
  });

  it('switches the interface language', async () => {
    renderApp();
    const { menu } = await openMenu();

    fireEvent.click(menu.getByRole('button', { name: 'Українська' }));

    expect(menu.getByRole('button', { name: 'Вийти' })).toBeInTheDocument();
  });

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

  it('keeps the User logged in when the logout is cancelled', async () => {
    renderApp();
    const { menu } = await openMenu();

    fireEvent.click(menu.getByRole('button', { name: 'Log out' }));
    fireEvent.click(menu.getByRole('button', { name: 'Cancel' }));

    expect(menu.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Account menu' }),
    ).toBeInTheDocument();
  });

  it('says why the logout failed and keeps the User logged in', async () => {
    renderApp({
      logout: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    const { menu } = await openMenu();

    fireEvent.click(menu.getByRole('button', { name: 'Log out' }));
    const dialog = within(menu.getByRole('dialog', { name: 'Log out?' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Log out' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Cannot reach the server.',
    );
    expect(dialog.getByRole('button', { name: 'Log out' })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Account menu' }),
    ).toBeInTheDocument();
  });
});
