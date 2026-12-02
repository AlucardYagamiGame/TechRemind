import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import App from './App.tsx';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('App', () => {
  it('shows the backend version when the API responds', async () => {
    const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>((path) =>
      Promise.resolve(json(path === '/api/auth/me' ? { user: null } : { name: 'api', version: '1.2.3' })),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/welcome/i);
    expect(screen.getByRole('status')).toHaveTextContent('Connecting to the API…');
    expect(await screen.findByText('Connected to api v1.2.3')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/version', expect.anything());
  });

  it('shows an error message when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    renderAt('/');

    expect(await screen.findByText('Cannot reach the API')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Failed to fetch');
  });

  it('sends an unknown address to the start page', () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    renderAt('/nothing-here');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/welcome/i);
  });
});
