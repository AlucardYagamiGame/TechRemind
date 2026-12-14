import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const stats = {
  totalUsers: 3,
  topics: [
    { slug: 'react', name: { uk: 'Реакт', en: 'React' }, userCount: 2 },
    { slug: 'sql', name: { uk: 'SQL', en: 'SQL' }, userCount: 0 },
  ],
};

function renderAnalytics({ role = 'admin', statuses = [200] } = {}) {
  const fetchMock = vi.fn((path: string) => {
    if (path === '/api/auth/me')
      return Promise.resolve(
        json(200, { user: { email: 'a@example.com', role } }),
      );
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [] }));
    return Promise.resolve(json(statuses.shift() ?? 200, stats));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/analytics']}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Analytics', () => {
  it('shows an Admin the totals, the Topics and the menu item', async () => {
    renderAnalytics();

    const rows = within(await screen.findByRole('table')).getAllByRole('row');

    expect(rows[1]).toHaveTextContent('React2');
    expect(rows[2]).toHaveTextContent('SQL0');
    expect(screen.getByText('3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(screen.getByRole('link', { name: 'Analytics' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows the number of Users after its label and hint', async () => {
    renderAnalytics();

    const label = await screen.findByRole('heading', { name: 'Total users' });

    expect(label.closest('section')).toHaveTextContent(/^Total users.+3$/);
  });

  it('scrolls the cards inside the screen and leaves the footer out', async () => {
    renderAnalytics();

    const area = await screen.findByRole('region', { name: 'Analytics' });

    expect(area).toHaveClass('fit-screen:overflow-y-auto');
    expect(area).toHaveAttribute('tabindex', '0');
    expect(within(area).getByRole('table')).toBeInTheDocument();
    expect(area).not.toContainElement(screen.getByRole('contentinfo'));
  });

  it('sends a User to the Dashboard and offers no menu item', async () => {
    const fetchMock = renderAnalytics({ role: 'user' });

    await screen.findByText('No topics yet');
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));

    expect(
      screen.queryByRole('link', { name: 'Analytics' }),
    ).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/admin/stats',
      expect.anything(),
    );
  });

  it('offers to try again after a failed load', async () => {
    renderAnalytics({ statuses: [500, 200] });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
