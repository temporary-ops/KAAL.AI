/**
 * Tests for KAAL's core client-side engines:
 * brain dump orchestrator, task ranker and nudge template selection.
 */
import { describe, it, expect, vi } from 'vitest';
import { processBrainDump, getLiveFeedback } from '../lib/brainDumpOrchestrator';
import { rankTasks, type RankedTask } from '../lib/rankTasks';
import { selectTemplate } from '../lib/selectNudge';
import { templates } from '../lib/nudgeTemplates';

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
  it('has templates in every category and tone used by the app', () => {
    const tiered = ['gentle', 'active', 'intervention', 'reengagement_hours'] as const;
    for (const k of tiered) {
      for (const tone of ['low', 'medium', 'high'] as const) {
        expect(templates[k][tone].length, `${k}.${tone}`).toBeGreaterThan(0);
      }
    }
    for (const k of ['context_switch', 'break_reminder', 'reengagement_days', 'celebration', 'streak'] as const) {
      expect(templates[k].length, k).toBeGreaterThan(0);
    }
  });

  it('fills placeholders in the selected template', () => {
    for (const nudge_type of ['gentle', 'active', 'intervention', 'celebration', 'streak', 'break_reminder']) {
      const msg = selectTemplate({
        nudge_type,
        energy_level: 2,
        task_title: 'Write the essay intro',
        task_estimated_minutes: 25,
        minutes_overdue: 10,
        tasks_done_today: 2,
        inactive_hours: 3,
        streak_days: 4,
        last_clicked_tone: null,
        message_index: 0,
      } as any);
      expect(msg.length, nudge_type).toBeGreaterThan(0);
      expect(msg, nudge_type).not.toMatch(/\{[a-z_]+\}/);
    }
  });
});
