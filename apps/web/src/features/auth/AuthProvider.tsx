import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicUser } from '../../../../api/src/auth/service.ts';
import { fetchMe } from '../../api.ts';
import { AuthContext, type Auth } from './AuthContext.ts';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetchMe(controller.signal)
      .then((me) => {
        if (controller.signal.aborted) return;
        // A login made while this request was on its way is newer than its answer.
        setUser((current) => current ?? me.user);
      })
      // No answer: the person stays a Guest.
      .catch(() => undefined);

    return () => controller.abort();
  }, []);

  const value = useMemo<Auth>(() => ({ user, setUser }), [user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
