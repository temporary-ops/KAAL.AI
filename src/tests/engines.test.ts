/**
 * Tests for KAAL's core client-side engines:
 * brain dump orchestrator, task ranker and nudge template selection.
 */
import { describe, it, expect, vi } from 'vitest';
import { processBrainDump, getLiveFeedback } from '../lib/brainDumpOrchestrator';
import { rankTasks, type RankedTask } from '../lib/rankTasks';
import { selectTemplate, getTemplateStats } from '../lib/selectNudge';
import { templates, getUserPersona } from '../lib/nudgeTemplates';

vi.spyOn(console, 'log').mockImplementation(() => {});
vi.spyOn(console, 'debug').mockImplementation(() => {});

describe('brain dump orchestrator', () => {
  it('returns an empty result for empty input', async () => {
    const r = await processBrainDump('', 'planning', 'u1');
    expect(r.tasks).toHaveLength(0);
  });

  it('splits a messy dump into multiple tasks', async () => {
    const r = await processBrainDump(
      'email the landlord about rent, finish the quarterly report by friday, buy groceries tonight',
      'planning',
      'u1',
    );
    expect(r.tasks.length).toBeGreaterThanOrEqual(3);
  });

  it('separates worries from tasks (overwhelmed mode keeps worries)', async () => {
    const r = await processBrainDump(
      "submit the tax form. I'm really worried I'm going to fail the exam",
      'overwhelmed',
      'u1',
    );
    expect(r.tasks.length).toBeGreaterThanOrEqual(1);
    expect(r.worries.length).toBeGreaterThanOrEqual(1);
  });

  it('hides worries in planning mode', async () => {
    const r = await processBrainDump(
      "submit the tax form. I'm really worried I'm going to fail the exam",
      'planning',
      'u1',
    );
    expect(r.tasks.length).toBe(1);
    expect(r.worries).toHaveLength(0);
  });

  it('gives live feedback with an item count', () => {
    const fb = getLiveFeedback('call mom, pay bills, clean desk');
    expect(fb).toBeTruthy();
  });
});

describe('rankTasks', () => {
  const base = (over: Partial<RankedTask>): RankedTask => ({
    id: Math.random().toString(36).slice(2),
    user_id: 'u1',
    title: 't',
    status: 'pending',
    ...over,
  });

  it('only ranks active tasks', () => {
    const ranked = rankTasks(
      [base({ id: 'a' }), base({ id: 'b', status: 'done' }), base({ id: 'c', status: 'in_progress' })],
      { energy_level: 2 },
    );
    expect(ranked.map(t => t.id).sort()).toEqual(['a', 'c']);
  });

  it('puts an urgent near-deadline task above a low-priority one', () => {
    const soon = new Date(Date.now() + 2 * 3600_000).toISOString();
    const ranked = rankTasks(
      [
        base({ id: 'low', priority: 'low' }),
        base({ id: 'urgent', priority: 'urgent', deadline_at: soon }),
      ],
      { energy_level: 2 },
    );
    expect(ranked[0].id).toBe('urgent');
    expect(ranked.every(t => typeof t.match_score === 'number')).toBe(true);
  });
});

describe('nudge templates', () => {
  it('has all 1,351 templates across 17 categories', () => {
    const stats = getTemplateStats();
    expect(stats.total).toBe(1351);
    expect(Object.keys(stats.by_category)).toHaveLength(17);
    for (const [cat, n] of Object.entries(stats.by_category)) expect(n, cat).toBeGreaterThanOrEqual(50);
  });

  it('only uses supported placeholders and has no duplicates', () => {
    const allowed = new Set(['task', 'task_short', 'mins', 'overdue', 'done_today', 'inactive_hrs', 'inactive_days', 'streak', 'time_of_day', 'day', 'energy']);
    const seen = new Set<string>();
    for (const entries of Object.values(templates)) {
      for (const e of entries) {
        for (const m of e.text.matchAll(/\{([a-z_]+)\}/g)) expect(allowed.has(m[1]), e.text).toBe(true);
        expect(seen.has(e.text.toLowerCase()), e.text).toBe(false);
        seen.add(e.text.toLowerCase());
      }
    }
  });

  it('maps onboarding roles to personas', () => {
    expect(getUserPersona({ role: 'Developer' })).toBe('Dev');
    expect(getUserPersona({ role: 'Student' })).toBe('Student');
    expect(getUserPersona({ role: 'Knowledge worker' })).toBe('KW');
    expect(getUserPersona({ role: '' })).toBe('Universal');
  });

  it('fills every placeholder for every nudge type', () => {
    const types = ['gentle', 'active', 'intervention', 'context_switch', 'break_reminder', 'reengagement_hours', 'reengagement_days', 'celebration', 'streak'];
    for (const nudge_type of types) {
      for (let message_index = 0; message_index < 160; message_index++) {
        const msg = selectTemplate({
          nudge_type,
          energy_level: (message_index % 3) + 1,
          task_title: 'Write the essay intro',
          task_estimated_minutes: 25,
          minutes_overdue: 10,
          tasks_done_today: 2,
          inactive_hours: (message_index * 7) % 30,
          streak_days: 4,
          last_clicked_tone: null,
          message_index,
          user_persona: (['Universal', 'Dev', 'Student', 'KW'] as const)[message_index % 4],
        });
        expect(msg.length, nudge_type).toBeGreaterThan(0);
        expect(msg, nudge_type).not.toMatch(/\{[a-z_]+\}/);
      }
    }
  });
});

import { trainModel, predictEnergy, hasTrainedModel, clearModel } from '../lib/energyML';
describe('on-device energy model', () => {
  it('learns a morning-high / evening-low rhythm', async () => {
    clearModel();
    const rows: any[] = [];
    for (let d = 1; d <= 14; d++) {
      for (const [h, level] of [[9, 3], [10, 3], [14, 2], [19, 1], [21, 1]] as const) {
        const t = new Date(2026, 10, d, h, 0, 0);
        rows.push({ created_at: t.toISOString(), energy_level: level, tasks_done_last_2h: 0, session_duration_mins: 0, mins_since_last_break: 0 });
      }
    }
    expect(await trainModel(rows.slice(0, 5))).toBeNull(); // needs 10+
    const model = await trainModel(rows);
    expect(model).not.toBeNull();
    expect(hasTrainedModel()).toBe(true);
    const ctx = { tasks_done_last_2h: 0, session_duration_mins: 0, mins_since_last_break: 0 };
    const morning = await predictEnergy(ctx, new Date(2026, 11, 3, 9, 30));
    const evening = await predictEnergy(ctx, new Date(2026, 11, 3, 20, 30));
    expect(morning?.predicted_energy).toBe(3);
    expect(evening?.predicted_energy).toBe(1);
  });
});
