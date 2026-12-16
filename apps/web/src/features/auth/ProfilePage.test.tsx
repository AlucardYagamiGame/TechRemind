import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const member = { email: 'olha@example.com', role: 'user', avatarUrl: null };

function renderProfile(me: unknown = member) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => {
      if (path === '/api/auth/logout')
        return Promise.resolve(new Response(null, { status: 204 }));
      return Promise.resolve(
        path === '/api/topics'
          ? json(200, { topics: [] })
          : json(200, { user: me }),
      );
    }),
  );
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <App />
    </MemoryRouter>,
  );
}

const heading = () =>
  screen.findByRole('heading', { level: 1, name: 'Profile' });
const dashboard = () =>
  screen.findByRole('heading', { level: 1, name: 'Learned it? Keep it!' });

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Profile page', () => {
  it('shows who is logged in, with Profile marked in the menu', async () => {
    renderProfile();

    await heading();
    expect(
      within(screen.getByRole('main')).getByText('olha@example.com'),
    ).toBeInTheDocument();
    const menu = within(
      screen.getByRole('complementary', {
        name: 'Account and navigation',
        hidden: true,
      }),
    );
    expect(
      menu.getByRole('link', { name: 'Profile', hidden: true }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('shows the photo of the User in the profile and in the header', async () => {
    const photo =
      'https://res.cloudinary.com/demo-cloud/image/upload/v7/avatars/u1';
    renderProfile({ ...member, avatarUrl: photo });
    await heading();

    expect(screen.getByRole('main').querySelector('img')).toHaveAttribute(
      'src',
      photo,
    );
    expect(
      screen.getByRole('button', { name: 'Account menu' }).querySelector('img'),
    ).toHaveAttribute('src', photo);
  });

  it('opens and closes the side menu with the avatar', async () => {
    renderProfile();
    await heading();
    const avatar = screen.getByRole('button', { name: 'Account menu' });
    expect(avatar).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(avatar);
    expect(avatar).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(avatar);
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches the interface language', async () => {
    renderProfile();
    await heading();

    fireEvent.click(screen.getByRole('radio', { name: 'Українська' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Профіль' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Українська' })).toBeChecked();
  });

  it('logs out and opens the Dashboard', async () => {
    renderProfile();
    await heading();

    fireEvent.click(
      within(screen.getByRole('main')).getByRole('button', { name: 'Log out' }),
    );
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Log out?' })).getByRole(
        'button',
        { name: 'Log out' },
      ),
    );

    expect(await dashboard()).toBeInTheDocument();
  });

  it('sends a Guest to the Dashboard', async () => {
    renderProfile(null);

    expect(await dashboard()).toBeInTheDocument();
  });
});
