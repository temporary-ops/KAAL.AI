/**
 * KAAL Auth Context — offline edition.
 * The device owner is always "signed in"; this exposes their local profile.
 */

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { authService, AuthState } from '../services/auth-service';

type Result = { success: boolean; error?: string };

interface AuthContextValue extends AuthState {
  signIn: (email: string, password: string) => Promise<Result>;
  signUp: (email: string, password: string, fullName?: string) => Promise<Result>;
  signInWithGoogle: () => Promise<Result>;
  signOut: () => Promise<Result>;
  resetPassword: (email: string) => Promise<Result>;
  updatePassword: (newPassword: string) => Promise<Result>;
  updateProfile: (updates: { fullName?: string; avatarUrl?: string }) => Promise<Result>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(authService.getAuthState());

  useEffect(() => {
    const unsubscribe = authService.subscribe(setAuthState);
    void authService.initialize();
    return unsubscribe;
  }, []);

  const value: AuthContextValue = {
    ...authState,
    signIn: authService.signIn.bind(authService),
    signUp: authService.signUp.bind(authService),
    signInWithGoogle: authService.signInWithGoogle.bind(authService),
    signOut: authService.signOut.bind(authService),
    resetPassword: authService.resetPassword.bind(authService),
    updatePassword: authService.updatePassword.bind(authService),
    updateProfile: authService.updateProfile.bind(authService),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
