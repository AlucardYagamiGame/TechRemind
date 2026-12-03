import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useAuth } from './AuthContext.ts';
import { AuthProvider } from './AuthProvider.tsx';

const user = { email: 'a@b.co', role: 'user' };

function Probe() {
  const auth = useAuth();
  const [failed, setFailed] = useState(false);

  return (
    <>
      <p>{auth.user?.email ?? 'guest'}</p>
      {failed && <p>logout failed</p>}
      <button
        type="button"
        onClick={() => void auth.logout().catch(() => setFailed(true))}
      >
        leave
      </button>
    </>
  );
}

async function renderLoggedIn(logoutAnswer: () => Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string) =>
      path === '/api/auth/logout'
        ? logoutAnswer()
        : Promise.resolve(
            new Response(JSON.stringify({ user }), { status: 200 }),
          ),
    ),
  );

  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await screen.findByText(user.email);
}

describe('AuthProvider', () => {
  it('forgets the User after the server confirms the logout', async () => {
    await renderLoggedIn(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );

    fireEvent.click(screen.getByRole('button', { name: 'leave' }));

    expect(await screen.findByText('guest')).toBeInTheDocument();
  });

  it('keeps the User when the server cannot be reached', async () => {
    await renderLoggedIn(() =>
      Promise.reject(new TypeError('Failed to fetch')),
    );

    fireEvent.click(screen.getByRole('button', { name: 'leave' }));

    expect(await screen.findByText('logout failed')).toBeInTheDocument();
    expect(screen.getByText(user.email)).toBeInTheDocument();
  });
});
