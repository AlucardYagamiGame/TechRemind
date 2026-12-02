// Who is logged in. In its own file: a file with a component (AuthProvider) must export only components.
import { createContext, useContext } from 'react';
import type { PublicUser } from '../../../../api/src/auth/service.ts';

export interface Auth {
  // null: a Guest (also while the app is still asking the server).
  user: PublicUser | null;
  // The only place where "the User became logged in" happens.
  setUser: (user: PublicUser | null) => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
