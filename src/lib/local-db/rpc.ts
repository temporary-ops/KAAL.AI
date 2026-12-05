/**
 * JavaScript ports of the Postgres functions KAAL calls via supabase.rpc().
 * Behaviour mirrors the SQL in src/supabase/migrations.
 */

import { getTable, markDirty, type Row } from './persistence';

const DAY_MS = 86_400_000;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function lastNDays(rows: Row[], field = 'created_at', days = 30): Row[] {
  const cutoff = Date.now() - days * DAY_MS;
  return rows.filter((r) => {
    const t = Date.parse(r[field]);
    return !Number.isNaN(t) && t > cutoff;
  });
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function groupAvg(rows: Row[], key: (r: Row) => number, value: (r: Row) => number) {
  const groups = new Map<number, { sum: number; n: number }>();
  for (const r of rows) {
    const v = value(r);
    if (typeof v !== 'number' || Number.isNaN(v)) continue;
    const k = key(r);
    const g = groups.get(k) ?? { sum: 0, n: 0 };
    g.sum += v;
    g.n += 1;
    groups.set(k, g);
  }
  return groups;
}

function toDate(s: string): string {
  return String(s).slice(0, 10);
}

const functions: Record<string, (args: any) => any> = {
  get_energy_by_hour({ p_user_id }) {
    const rows = lastNDays(getTable('energy_checkins').filter((r) => r.user_id === p_user_id));
    const groups = groupAvg(rows, (r) => new Date(r.created_at).getHours(), (r) => Number(r.energy_level));
    return [...groups.entries()]
      .sort(([a], [b]) => a - b)
      .map(([hour, g]) => ({ hour_of_day: hour, avg_energy: round2(g.sum / g.n), sample_size: g.n }));
  },

  get_energy_by_day({ p_user_id }) {
    const rows = lastNDays(getTable('energy_checkins').filter((r) => r.user_id === p_user_id));
    const groups = groupAvg(rows, (r) => new Date(r.created_at).getDay(), (r) => Number(r.energy_level));
    return [...groups.entries()]
      .map(([day, g]) => ({ day_of_week: DAY_NAMES[day], day_number: day, avg_energy: round2(g.sum / g.n), sample_size: g.n }))
      .sort((a, b) => b.avg_energy - a.avg_energy);
  },

  get_calibration_factor({ p_user_id }) {
    const rows = lastNDays(
      getTable('tasks').filter(
        (r) => r.user_id === p_user_id && r.actual_minutes != null && Number(r.estimated_minutes) > 0,
      ),
    );
    if (rows.length === 0) return [{ calibration_factor: null }];
    const avg = rows.reduce((s, r) => s + Number(r.actual_minutes) / Number(r.estimated_minutes), 0) / rows.length;
    return [{ calibration_factor: round2(avg) }];
  },

  update_user_streak({ p_user_id, p_streak_type, p_activity_date }) {
    const table = getTable('user_streaks');
    const today = toDate(p_activity_date);
    const now = new Date().toISOString();
    const row = table.find((r) => r.user_id === p_user_id && r.streak_type === p_streak_type);
    if (!row) {
      table.push({
        id: crypto.randomUUID(),
        user_id: p_user_id,
        streak_type: p_streak_type,
        current_count: 1,
        best_count: 1,
        last_activity_date: today,
        streak_start_date: today,
        created_at: now,
        updated_at: now,
      });
    } else {
      const gapDays = Math.round((Date.parse(today) - Date.parse(row.last_activity_date)) / DAY_MS);
      if (gapDays === 1) {
        row.current_count += 1;
        row.best_count = Math.max(row.best_count ?? 0, row.current_count);
        row.last_activity_date = today;
        row.updated_at = now;
      } else if (gapDays > 1) {
        row.current_count = 1;
        row.last_activity_date = today;
        row.streak_start_date = today;
        row.updated_at = now;
      }
    }
    markDirty('user_streaks');
    return null;
  },

  calculate_schedule_density({ p_user_id, p_date }) {
    const date = toDate(p_date);
    const events = getTable('calendar_events').filter(
      (e) => e.user_id === p_user_id && !e.deleted && toDate(e.start_time) === date,
    );
    const density = getTable('schedule_density');
    const now = new Date().toISOString();
    for (let hour = 0; hour < 24; hour++) {
      const inHour = events.filter((e) => new Date(e.start_time).getHours() === hour);
      const mins = (e: Row) => (Date.parse(e.end_time) - Date.parse(e.start_time)) / 60000;
      const meeting = inHour.filter((e) => e.event_type === 'meeting').reduce((s, e) => s + mins(e), 0);
      const focus = inHour.filter((e) => e.event_type === 'focus_block').reduce((s, e) => s + mins(e), 0);
      const total = inHour.reduce((s, e) => s + mins(e), 0);
      const loads = inHour.map((e) => Number(e.cognitive_load)).filter((n) => !Number.isNaN(n));
      const values = {
        meeting_minutes: Math.round(meeting),
        focus_block_minutes: Math.round(focus),
        free_minutes: Math.round(60 - total),
        total_cognitive_load: loads.length ? loads.reduce((a, b) => a + b, 0) / loads.length : null,
        calculated_at: now,
      };
      const existing = density.find((d) => d.user_id === p_user_id && d.date === date && d.hour === hour);
      if (existing) Object.assign(existing, values);
      else density.push({ id: crypto.randomUUID(), user_id: p_user_id, date, hour, ...values });
    }
    markDirty('schedule_density');
    return null;
  },
};

export function callRpc(name: string, args: Record<string, unknown> = {}) {
  const fn = functions[name];
  if (!fn) {
    return {
      data: null,
      error: { message: `function ${name} does not exist locally`, code: '42883', details: null, hint: null },
      count: null,
      status: 404,
      statusText: 'Not Found',
    };
  }
  try {
    return { data: fn(args), error: null, count: null, status: 200, statusText: 'OK' };
  } catch (e: any) {
    return { data: null, error: { message: e?.message ?? String(e), code: 'LOCAL', details: null, hint: null }, count: null, status: 400, statusText: 'Error' };
  }
}
