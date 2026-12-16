import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

vi.mock('./shrinkImage.ts', () => ({
  shrinkImage: vi.fn(() =>
    Promise.resolve(new File(['x'], 'avatar', { type: 'image/webp' })),
  ),
}));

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

const photoUrl =
  'https://res.cloudinary.com/demo-cloud/image/upload/v7/avatars/u1';
const uploadParams = {
  cloudName: 'demo-cloud',
  apiKey: '123456',
  uploadPreset: 'avatars',
  publicId: 'avatars/u1',
  timestamp: 1765879200,
  signature: 'abc',
  overwrite: 'true',
  invalidate: 'true',
};

type Handler = (path: string, init?: RequestInit) => Response;

function renderPhotoProfile(me: unknown, handler: Handler) {
  const calls: { path: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string, init?: RequestInit) => {
      calls.push({ path, ...(init ? { init } : {}) });
      if (path === '/api/topics')
        return Promise.resolve(json(200, { topics: [] }));
      if (path === '/api/auth/me')
        return Promise.resolve(json(200, { user: me }));
      return Promise.resolve(handler(path, init));
    }),
  );
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <App />
    </MemoryRouter>,
  );
  return calls;
}

const fileInput = () =>
  document.querySelector('input[type="file"]') as HTMLInputElement;
const pickFile = (file: File) =>
  fireEvent.change(fileInput(), { target: { files: [file] } });
const image = (type = 'image/png', size = 1000) =>
  new File([new Uint8Array(size)], 'me.png', { type });
const photoOf = (container: HTMLElement) =>
  container.querySelector('main img') as HTMLImageElement | null;

describe('Profile photo', () => {
  const withPhoto = { ...member, avatarUrl: photoUrl };
  const withoutPhoto = { ...member, avatarUrl: null };

  it('explains the default and offers to upload a photo', async () => {
    renderPhotoProfile(withoutPhoto, () => json(200, {}));
    await heading();

    expect(
      screen.getByText(
        'Defaults to your email initial — or upload your own photo.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change profile photo' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove photo' }),
    ).not.toBeInTheDocument();
  });

  it('opens the file picker from the circle', async () => {
    renderPhotoProfile(withoutPhoto, () => json(200, {}));
    await heading();
    const open = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined);

    fireEvent.click(
      screen.getByRole('button', { name: 'Change profile photo' }),
    );

    expect(open).toHaveBeenCalledTimes(1);
  });

  it('shows the photo in the profile and in the header', async () => {
    renderPhotoProfile(withPhoto, () => json(200, {}));
    await heading();

    expect(photoOf(document.body)).toHaveAttribute('src', photoUrl);
    expect(
      screen.getByRole('button', { name: 'Account menu' }).querySelector('img'),
    ).toHaveAttribute('src', photoUrl);
  });

  it('uploads the file to Cloudinary and shows the new photo', async () => {
    const calls = renderPhotoProfile(withoutPhoto, (path, init) => {
      if (path === '/api/profile/avatar/sign')
        return json(200, { upload: uploadParams });
      if (path.startsWith('https://api.cloudinary.com/'))
        return json(200, { version: 7 });
      if (path === '/api/profile/avatar' && init?.method === 'PUT')
        return json(200, { avatarUrl: photoUrl });
      return json(500, {});
    });
    await heading();

    pickFile(image('image/jpeg', 5 * 1024 * 1024));

    await waitFor(() => expect(photoOf(document.body)).not.toBeNull());
    expect(photoOf(document.body)).toHaveAttribute('src', photoUrl);
    const uploaded = calls.find((call) =>
      call.path.startsWith('https://api.cloudinary.com/'),
    );
    const sent = (uploaded?.init?.body as FormData).get('file') as File;
    expect(sent.type).toBe('image/webp');
    expect(sent.size).toBe(1);
    expect(uploaded?.path).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/image/upload',
    );
    expect((uploaded?.init?.body as FormData).get('public_id')).toBe(
      'avatars/u1',
    );
    const saved = calls.find(
      (call) =>
        call.path === '/api/profile/avatar' && call.init?.method === 'PUT',
    );
    expect(saved?.init?.body).toBe(JSON.stringify({ version: 7 }));
    expect(
      screen.getByRole('button', { name: 'Remove photo' }),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'a file that is not PNG, JPEG or WebP',
      image('image/gif'),
      'Choose a PNG, JPEG or WebP image.',
    ],
    [
      'a file over 15 MB',
      image('image/png', 15 * 1024 * 1024 + 1),
      'The image must be 15 MB or smaller.',
    ],
  ])('refuses %s without any request', async (_name, file, message) => {
    const calls = renderPhotoProfile(withoutPhoto, () => json(200, {}));
    await heading();

    pickFile(file);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(calls.some((call) => call.path.includes('avatar'))).toBe(false);
  });

  it('says so when the upload is not available', async () => {
    renderPhotoProfile(withoutPhoto, () =>
      json(503, { error: { code: 'avatar_unavailable', message: 'x' } }),
    );
    await heading();

    pickFile(image());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Photo upload is not available right now, please try again later.',
    );
    expect(photoOf(document.body)).toBeNull();
  });

  it('keeps the old photo when Cloudinary refuses the file', async () => {
    renderPhotoProfile(withPhoto, (path) => {
      if (path === '/api/profile/avatar/sign')
        return json(200, { upload: uploadParams });
      return json(400, {});
    });
    await heading();

    pickFile(image());

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(photoOf(document.body)).toHaveAttribute('src', photoUrl);
  });

  it('removes the photo and goes back to the letter', async () => {
    const calls = renderPhotoProfile(withPhoto, (path, init) =>
      path === '/api/profile/avatar' && init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : json(500, {}),
    );
    await heading();

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));

    await waitFor(() => expect(photoOf(document.body)).toBeNull());
    expect(
      within(screen.getByRole('main')).getAllByText('O').length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: 'Remove photo' }),
    ).not.toBeInTheDocument();
    expect(calls.some((call) => call.init?.method === 'DELETE')).toBe(true);
  });

  it('keeps the photo when removing it fails', async () => {
    renderPhotoProfile(withPhoto, () =>
      json(503, { error: { code: 'avatar_unavailable', message: 'x' } }),
    );
    await heading();

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(photoOf(document.body)).toHaveAttribute('src', photoUrl);
  });
});
