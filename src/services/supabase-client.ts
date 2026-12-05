/**
 * KAAL's data client.
 *
 * KAAL runs fully offline: this is a local, on-device database with the same
 * API as supabase-js, so the rest of the app talks to it unchanged.
 * See src/lib/local-db.
 */

import { createLocalClient } from '../lib/local-db';

export const supabase = createLocalClient();
export type SupabaseClient = typeof supabase;
