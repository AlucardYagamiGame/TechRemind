import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const today = new Date().toISOString().slice(0, 10);

function renderActivity(activity: unknown, activityStatus = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) => {
      if (path === '/api/auth/me')
        return Promise.resolve(
          json(200, { user: { email: 'a@example.com', role: 'user' } }),
        );
      return Promise.resolve(json(activityStatus, activity));
    }),
  );
  render(
    <MemoryRouter initialEntries={['/activity']}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
});

describe('Activity page', () => {
  it('shows the streak and the Topics from the API', async () => {
    renderActivity({
      days: [{ date: today, count: 3 }],
      topics: [
        {
          id: 't1',
          name: { uk: 'React', en: 'React' },
          known: 6,
          total: 10,
          fadesToday: 1,
          fadesNext7: 2,
          practisedDaysAgo: 1,
        },
      ],
      practisedToday: true,
    });

    expect(await screen.findByText('🔥 1-day streak')).toBeInTheDocument();
    expect(screen.getByText('60% →')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
  });

  it('asks to answer questions when there is no progress yet', async () => {
    renderActivity({ days: [], topics: [], practisedToday: false });

    expect(
      await screen.findByText(
        'Answer some questions to see your activity here.',
      ),
    ).toBeInTheDocument();
  });

  it('shows an error with a retry button when the API fails', async () => {
    renderActivity({ error: { code: 'internal_error' } }, 500);

    expect(
      await screen.findByText('Could not load your activity.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();
  });
});
