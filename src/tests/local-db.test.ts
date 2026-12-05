/**
 * The local database replaces Supabase, so it must behave like it for the
 * queries KAAL makes.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalClient, exportBackup, importBackup } from '../lib/local-db';
import { __resetForTests } from '../lib/local-db/persistence';

const db = createLocalClient();
const U = 'user-1';

beforeEach(() => __resetForTests());

describe('local-db query builder', () => {
  it('inserts with generated id/timestamps and table defaults', async () => {
    const { data, error } = await db.from('tasks').insert({ user_id: U, title: 'A' }).select().single();
    expect(error).toBeNull();
    expect(data.id).toBeTruthy();
    expect(data.created_at).toMatch(/^\d{4}-/);
    expect(data.status).toBe('todo');
  });

  it('filters, orders and limits', async () => {
    await db.from('tasks').insert([
      { user_id: U, title: 'b', priority: 'high', estimated_minutes: 30, created_at: '2026-01-02T00:00:00Z' },
      { user_id: U, title: 'a', priority: 'low', estimated_minutes: 10, created_at: '2026-01-01T00:00:00Z' },
      { user_id: 'other', title: 'x', priority: 'high' },
    ]);
    const { data } = await db.from('tasks').select('title').eq('user_id', U).order('created_at', { ascending: true });
    expect(data).toEqual([{ title: 'a' }, { title: 'b' }]);

    const r2 = await db.from('tasks').select('*').eq('user_id', U).gte('estimated_minutes', 20);
    expect(r2.data!.map((t: any) => t.title)).toEqual(['b']);

    const r3 = await db.from('tasks').select('*').in('priority', ['low']).limit(5);
    expect(r3.data).toHaveLength(1);

    const r4 = await db.from('tasks').select('*', { count: 'exact', head: true }).eq('user_id', U);
    expect(r4.count).toBe(2);
    expect(r4.data).toBeNull();
  });

  it('supports or(), ilike, is null and not()', async () => {
    await db.from('reminders').insert([
      { title: 'Call Mom', snoozed_until: null },
      { title: 'pay rent', snoozed_until: '2000-01-01T00:00:00Z' },
      { title: 'future', snoozed_until: '2999-01-01T00:00:00Z' },
    ]);
    const now = new Date().toISOString();
    const { data } = await db.from('reminders').select('title').or(`snoozed_until.is.null,snoozed_until.lt.${now}`);
    expect(data!.map((r: any) => r.title).sort()).toEqual(['Call Mom', 'pay rent']);

    const s = await db.from('reminders').select('title').or('title.ilike.%mom%,title.ilike.%xyz%');
    expect(s.data).toEqual([{ title: 'Call Mom' }]);

    const n = await db.from('reminders').select('title').not('snoozed_until', 'is', null);
    expect(n.data).toHaveLength(2);
  });

  it('single() errors with PGRST116 when no row, maybeSingle() does not', async () => {
    const a = await db.from('profiles').select('*').eq('user_id', U).single();
    expect(a.error?.code).toBe('PGRST116');
    const b = await db.from('profiles').select('*').eq('user_id', U).maybeSingle();
    expect(b.error).toBeNull();
    expect(b.data).toBeNull();
  });

  it('updates and deletes matching rows only', async () => {
    await db.from('tasks').insert([{ user_id: U, title: 'a' }, { user_id: U, title: 'b' }]);
    const up = await db.from('tasks').update({ status: 'completed' }).eq('title', 'a').select();
    expect(up.data).toHaveLength(1);
    const { data } = await db.from('tasks').select('title,status').order('title');
    expect(data).toEqual([{ title: 'a', status: 'completed' }, { title: 'b', status: 'todo' }]);
    await db.from('tasks').delete().eq('title', 'b');
    expect((await db.from('tasks').select('*')).data).toHaveLength(1);
  });

  it('upserts on a composite conflict key', async () => {
    await db.from('daily_checkouts').upsert({ user_id: U, date: '2026-12-05', mood: 3 }, { onConflict: 'user_id,date' });
    await db.from('daily_checkouts').upsert({ user_id: U, date: '2026-12-05', mood: 5 }, { onConflict: 'user_id,date' });
    const { data } = await db.from('daily_checkouts').select('mood');
    expect(data).toEqual([{ mood: 5 }]);
  });

  it('notifies realtime subscribers', async () => {
    const events: string[] = [];
    const ch = db.channel('t').on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${U}` }, (p: any) => events.push(p.eventType)).subscribe();
    await db.from('tasks').insert({ user_id: U, title: 'a' });
    await db.from('tasks').insert({ user_id: 'other', title: 'b' });
    await new Promise((r) => setTimeout(r, 5));
    expect(events).toEqual(['INSERT']);
    await db.removeChannel(ch);
  });
});

describe('local-db rpc', () => {
  it('computes energy by hour and calibration factor', async () => {
    const at = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    await db.from('energy_checkins').insert([
      { user_id: U, energy_level: 4, created_at: at(9) },
      { user_id: U, energy_level: 2, created_at: at(9) },
      { user_id: U, energy_level: 5, created_at: at(14) },
    ]);
    const { data } = await db.rpc('get_energy_by_hour', { p_user_id: U });
    expect(data).toEqual([
      { hour_of_day: 9, avg_energy: 3, sample_size: 2 },
      { hour_of_day: 14, avg_energy: 5, sample_size: 1 },
    ]);
    await db.from('tasks').insert([{ user_id: U, title: 't', estimated_minutes: 30, actual_minutes: 45 }]);
    const c = await db.rpc('get_calibration_factor', { p_user_id: U });
    expect(c.data).toEqual([{ calibration_factor: 1.5 }]);
  });

  it('tracks streaks across consecutive days', async () => {
    await db.rpc('update_user_streak', { p_user_id: U, p_streak_type: 'daily', p_activity_date: '2026-12-01' });
    await db.rpc('update_user_streak', { p_user_id: U, p_streak_type: 'daily', p_activity_date: '2026-12-02' });
    let { data } = await db.from('user_streaks').select('current_count,best_count').single();
    expect(data).toEqual({ current_count: 2, best_count: 2 });
    await db.rpc('update_user_streak', { p_user_id: U, p_streak_type: 'daily', p_activity_date: '2026-12-05' });
    ({ data } = await db.from('user_streaks').select('current_count,best_count').single());
    expect(data).toEqual({ current_count: 1, best_count: 2 });
  });
});

describe('local-db auth and backup', () => {
  it('always has the local user', async () => {
    const { data } = await db.auth.getUser();
    expect(data.user.id).toBeTruthy();
  });

  it('round-trips a backup', async () => {
    await db.from('tasks').insert({ user_id: U, title: 'keep me' });
    const backup = exportBackup();
    __resetForTests();
    expect((await db.from('tasks').select('*')).data).toHaveLength(0);
    await importBackup(backup);
    const { data } = await db.from('tasks').select('title');
    expect(data).toEqual([{ title: 'keep me' }]);
  });
});

import { prettyModelName } from '../services/local-ai/engine';
describe('local-ai helpers', () => {
  it('prettifies model file names', () => {
    expect(prettyModelName('models/Qwen3.5-4B-Q4_K_M.gguf')).toBe('Qwen3.5-4B');
    expect(prettyModelName('C:\\models\\gemma-4-E2B-it-Q4_0.gguf')).toBe('gemma-4-E2B-it');
    expect(prettyModelName('qwen3.5:4b')).toBe('qwen3.5:4b');
  });
});
