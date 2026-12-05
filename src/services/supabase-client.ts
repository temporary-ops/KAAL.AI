/**
 * Supabase Client
 * Reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY when set, otherwise falls back
 * to the project defaults in /utils/supabase/info.tsx.
 */

import { createClient } from '@supabase/supabase-js';
import { projectId, publicAnonKey } from '../utils/supabase/info.tsx';

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL || `https://${projectId}.supabase.co`;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || publicAnonKey;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession:     true,
    autoRefreshToken:   true,
    detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
  realtime: { params: { eventsPerSecond: 10 } },
  global:   { headers: { 'x-client-info': 'kaal-productivity-app@1.0.0' } },
});

export type { SupabaseClient } from '@supabase/supabase-js';
