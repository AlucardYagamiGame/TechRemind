import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const entry = (id: string, name: string) => ({
  id,
  mode: 'quiz',
  topics: [{ slug: name, name: { uk: name, en: name } }],
  collections: [],
  knownCount: 1,
  unknownCount: 1,
  forReviewCount: 0,
  skippedCount: 2,
  finishedAt: '2026-12-01T10:00:00.000Z',
});

function renderHistory({
  role = 'user',
  sessions = [entry('1', 'React'), entry('2', 'SQL')],
  listStatus = 200,
  deleteStatus = 204,
} = {}) {
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path === '/api/auth/me')
      return Promise.resolve(
        json(200, { user: { email: 'a@example.com', role } }),
      );
    if (init?.method === 'DELETE')
      return Promise.resolve(
        new Response(deleteStatus === 204 ? null : '{}', {
          status: deleteStatus,
        }),
      );
    return Promise.resolve(json(listStatus, { sessions }));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/history']}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}

const deleteButtons = () =>
  screen.findAllByRole('button', { name: /Delete session from/ });

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('History page', () => {
  it.each(['user', 'admin'])('lists the sessions of a %s', async (role) => {
    renderHistory({ role });

    expect(
      await screen.findByRole('heading', { name: 'React' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SQL' })).toBeInTheDocument();
    expect(screen.getAllByText('50%')).toHaveLength(2);
  });

  it('deletes one session', async () => {
    const fetchMock = renderHistory();

    fireEvent.click((await deleteButtons())[0]!);

    await vi.waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'React' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: 'SQL' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/training-sessions/1', {
      method: 'DELETE',
    });
  });

  it('clears the history', async () => {
    renderHistory();
    await deleteButtons();

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));

    expect(
      await screen.findByText('No sessions in the last 30 days'),
    ).toBeInTheDocument();
  });

  it('keeps a session that could not be deleted', async () => {
    renderHistory({ deleteStatus: 500 });

    fireEvent.click((await deleteButtons())[0]!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'couldn’t delete',
    );
    expect(screen.getByRole('heading', { name: 'React' })).toBeInTheDocument();
  });

  it('offers a retry when the history cannot be loaded', async () => {
    renderHistory({ listStatus: 500 });

    expect(
      await screen.findByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
  });
});
