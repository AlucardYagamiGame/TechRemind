import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { fetchMe, logout } from '../../api.ts';
import { AuthContext, type Auth } from './AuthContext.ts';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    fetchMe(controller.signal)
      .then((me) => {
        if (controller.signal.aborted) return;
        setUser((current) => current ?? me.user);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });

    return () => controller.abort();
  }, []);

  const value = useMemo<Auth>(
    () => ({
      user,
      checking,
      setUser,
      logout: async () => {
        await logout();
        setUser(null);
      },
    }),
    [user, checking],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
