import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { fetchMe, logout } from '../../api.ts';
import { AuthContext, type Auth } from './AuthContext.ts';

const desktopScreen = '(min-width: 1024px)';

function isDesktop() {
  return window.matchMedia?.(desktopScreen).matches ?? false;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checking, setChecking] = useState(true);

  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchMe(controller.signal)
      .then((me) => {
        if (controller.signal.aborted) return;
        setUser((current) => current ?? me.user);
        if (isDesktop())
          setMenuOpenFor((current) => current ?? me.user?.email ?? 'guest');
      })
      .catch(() => {
        if (!controller.signal.aborted && isDesktop())
          setMenuOpenFor((current) => current ?? 'guest');
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });

    return () => controller.abort();
  }, []);

  const value = useMemo<Auth>(
    () => ({
      user,
      checking,
      menuOpenFor,
      setMenuOpenFor,
      setUser: (next) => {
        setUser(next);
        if (next && isDesktop()) setMenuOpenFor(next.email);
      },
      logout: async () => {
        await logout();
        setUser(null);
        setMenuOpenFor(null);
      },
    }),
    [user, checking, menuOpenFor],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
