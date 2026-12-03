import { createContext, useContext } from 'react';
import type { PublicUser } from '../../../../api/src/auth/service.ts';

export interface Auth {
  user: PublicUser | null;
  checking: boolean;
  menuOpenFor: string | null;
  setMenuOpenFor: (viewer: string | null) => void;
  setUser: (user: PublicUser | null) => void;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
