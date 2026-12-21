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

const heading = () =>
  screen.findByRole('heading', { level: 1, name: 'Profile' });

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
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
});
