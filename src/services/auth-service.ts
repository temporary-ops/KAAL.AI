/**
 * Auth Service — offline edition.
 *
 * KAAL is a single-user desktop app: there is no account and no password.
 * The "user" is whoever owns this device, identified by a fixed local id and
 * the name they gave during onboarding. The public API is kept so the rest of
 * the app (getUser(), subscribe(), updateProfile() …) works unchanged.
 */

import { supabase } from './supabase-client';
import type { SupabaseClient } from './supabase-client';
import {
  LOCAL_USER_ID,
  getLocalProfile,
  saveLocalProfile,
  type LocalSession,
} from '../lib/local-db';

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthState {
  user: AuthUser | null;
  session: LocalSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

type AuthStateListener = (state: AuthState) => void;
type Result = { success: boolean; error?: string };

const NO_ACCOUNTS = 'KAAL runs locally on this device, so there is no account to manage.';

function buildUser(): AuthUser {
  const p = getLocalProfile();
  return {
    id: LOCAL_USER_ID,
    email: 'you@kaal.local',
    fullName: p?.name || undefined,
    avatarUrl: localStorage.getItem('kaal_avatar') || undefined,
    createdAt: p?.onboardedAt ?? new Date().toISOString(),
  };
}

class AuthService {
  private listeners = new Set<AuthStateListener>();
  private state: AuthState = this.computeState();

  private computeState(): AuthState {
    return { user: buildUser(), session: null, isAuthenticated: true, isLoading: false };
  }

  private emit(): void {
    this.state = this.computeState();
    this.listeners.forEach((l) => l(this.state));
  }

  async initialize(): Promise<void> {
    const { data } = await supabase.auth.getSession();
    this.state = { ...this.computeState(), session: data.session };
    this.emit();
  }

  subscribe(listener: AuthStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getAuthState(): AuthState {
    return this.state;
  }

  getCurrentUser(): AuthUser {
    return this.state.user ?? buildUser();
  }

  getUser(): AuthUser {
    return this.getCurrentUser();
  }

  async signUp(_email: string, _password: string, fullName?: string): Promise<Result> {
    if (fullName) await this.updateProfile({ fullName });
    return { success: true };
  }

  async signIn(_email: string, _password: string): Promise<Result> {
    return { success: true };
  }

  async signInWithGoogle(): Promise<Result> {
    return { success: false, error: NO_ACCOUNTS };
  }

  async signOut(): Promise<Result> {
    // Nothing to sign out of; data stays on this device.
    return { success: true };
  }

  async resetPassword(_email: string): Promise<Result> {
    return { success: false, error: NO_ACCOUNTS };
  }

  async updatePassword(_newPassword: string): Promise<Result> {
    return { success: false, error: NO_ACCOUNTS };
  }

  async updateProfile(updates: { fullName?: string; avatarUrl?: string }): Promise<Result> {
    const current = getLocalProfile() ?? { name: '' };
    if (updates.fullName !== undefined) saveLocalProfile({ ...current, name: updates.fullName });
    if (updates.avatarUrl !== undefined) localStorage.setItem('kaal_avatar', updates.avatarUrl);
    this.emit();
    return { success: true };
  }

  /** Re-read the local profile (e.g. after onboarding) and notify listeners. */
  refresh(): void {
    this.emit();
  }

  getClient(): SupabaseClient {
    return supabase;
  }
}

export const authService = new AuthService();
