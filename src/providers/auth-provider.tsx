import { createContext, useContext, type ReactNode } from 'react';
import { authClient } from '@/lib/auth-client';

type SessionData = typeof authClient.$Infer.Session;
export type AuthUser = SessionData['user'];

type AuthState = {
  session: SessionData['session'] | null;
  user: AuthUser | null;
  /** True until the initial session has been resolved from storage/network. */
  initializing: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Better Auth's Expo client caches the session in SecureStore, so this
  // resolves instantly on relaunch for signed-in vendors.
  const { data, isPending } = authClient.useSession();

  const value: AuthState = {
    session: data?.session ?? null,
    user: data?.user ?? null,
    initializing: isPending,
    signOut: async () => {
      await authClient.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
