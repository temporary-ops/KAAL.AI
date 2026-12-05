/**
 * createLocalClient(): a drop-in replacement for the supabase-js client that
 * keeps every byte on this device.
 *
 *   supabase.from('tasks').select('*').eq('user_id', id)   → local tables
 *   supabase.rpc('get_energy_by_hour', …)                  → JS ports
 *   supabase.channel(…).on('postgres_changes', …)          → local events
 *   supabase.auth.*                                        → the single local user
 *   supabase.functions.invoke(name, { body })              → registered local handlers
 */

import { LocalQueryBuilder } from './query';
import { callRpc } from './rpc';
import { createChannel, removeChannel, removeAllChannels, type LocalChannel } from './realtime';
import { ready } from './persistence';

type AuthError = { message: string; name?: string; status?: number } | null;
const NO_ERROR = null as AuthError;

// ── Local user ───────────────────────────────────────────────────────────────

export const LOCAL_USER_ID = '00000000-0000-4000-8000-00000000caa1';
const USER_KEY = 'kaal_local_user';

export interface LocalUserProfile {
  name: string;
  role?: string;
  onboardedAt?: string;
}

export function getLocalProfile(): LocalUserProfile | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(USER_KEY) : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

type AuthListener = (event: string, session: LocalSession | null) => void;
const authListeners = new Set<AuthListener>();

export function saveLocalProfile(profile: LocalUserProfile): void {
  localStorage.setItem(USER_KEY, JSON.stringify(profile));
  const session = buildSession();
  authListeners.forEach((cb) => cb('USER_UPDATED', session));
}

export function isOnboarded(): boolean {
  return !!getLocalProfile()?.onboardedAt;
}

export interface LocalUser {
  id: string;
  aud: string;
  role: string;
  email: string;
  user_metadata: Record<string, any>;
  app_metadata: Record<string, any>;
  created_at: string;
}

export interface LocalSession {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
  expires_at: number;
  user: LocalUser;
}

function buildUser(): LocalUser {
  const p = getLocalProfile();
  return {
    id: LOCAL_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'you@kaal.local',
    user_metadata: { full_name: p?.name ?? '', name: p?.name ?? '', role: p?.role ?? '' },
    app_metadata: { provider: 'local' },
    created_at: p?.onboardedAt ?? new Date().toISOString(),
  };
}

function buildSession(): LocalSession {
  return {
    access_token: 'local',
    refresh_token: 'local',
    token_type: 'bearer',
    expires_in: 10 * 365 * 86400,
    expires_at: Math.floor(Date.now() / 1000) + 10 * 365 * 86400,
    user: buildUser(),
  };
}

const auth = {
  async getUser() {
    return { data: { user: buildUser() }, error: NO_ERROR };
  },
  async getSession() {
    return { data: { session: buildSession() }, error: NO_ERROR };
  },
  onAuthStateChange(callback: AuthListener) {
    authListeners.add(callback);
    queueMicrotask(() => callback('INITIAL_SESSION', buildSession()));
    return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } };
  },
  async signInWithPassword(_creds: unknown) {
    return { data: { user: buildUser(), session: buildSession() }, error: NO_ERROR };
  },
  async signUp(opts: { email?: string; password?: string; options?: { data?: Record<string, any>; emailRedirectTo?: string } } = {}) {
    const name = opts?.options?.data?.full_name;
    if (name) saveLocalProfile({ ...(getLocalProfile() ?? {}), name });
    return { data: { user: buildUser(), session: buildSession() }, error: NO_ERROR };
  },
  async signOut() {
    // There is no account to sign out of; data stays on this device.
    return { error: NO_ERROR };
  },
  async updateUser(attrs: { data?: Record<string, any> }) {
    const current = getLocalProfile() ?? { name: '' };
    const name = attrs?.data?.full_name ?? attrs?.data?.name ?? current.name;
    saveLocalProfile({ ...current, name, role: attrs?.data?.role ?? current.role });
    return { data: { user: buildUser() }, error: NO_ERROR };
  },
  async resetPasswordForEmail(_email: string) {
    return { data: {}, error: NO_ERROR };
  },
  async refreshSession() {
    return { data: { session: buildSession(), user: buildUser() }, error: NO_ERROR };
  },
};

// ── Local "edge functions" ───────────────────────────────────────────────────

type FunctionHandler = (body: any) => Promise<any> | any;
const functionHandlers = new Map<string, FunctionHandler>();

/** Register a local implementation for supabase.functions.invoke(name). */
export function registerLocalFunction(name: string, handler: FunctionHandler): void {
  functionHandlers.set(name, handler);
}

const functions = {
  async invoke(name: string, opts: { body?: any } = {}) {
    const handler = functionHandlers.get(name);
    if (!handler) {
      return { data: null, error: { message: `Local function "${name}" is not available offline`, name: 'FunctionsError' } };
    }
    try {
      return { data: await handler(opts.body), error: NO_ERROR };
    } catch (e: any) {
      return { data: null, error: { message: e?.message ?? String(e), name: 'FunctionsError' } };
    }
  },
};

// ── Client ───────────────────────────────────────────────────────────────────

export function createLocalClient() {
  return {
    from: <T = any>(table: string) => new LocalQueryBuilder<T[]>(table),
    rpc: async (name: string, args?: Record<string, unknown>) => callRpc(name, args),
    channel: (topic: string) => createChannel(topic),
    removeChannel: (ch: LocalChannel) => removeChannel(ch),
    removeAllChannels: () => removeAllChannels(),
    auth,
    functions,
    ready,
  };
}

export type LocalClient = ReturnType<typeof createLocalClient>;
