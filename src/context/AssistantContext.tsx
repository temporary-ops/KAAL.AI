/**
 * Shared "what's going on right now" state for the assistant: tasks ranked
 * for the current moment, energy, focus time and streak. One instance lives in
 * the app shell so Home, the chat and nudges all see the same picture.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTasks } from "../hooks/useTasks";
import type { Task } from "../services/task-service";
import { rankTasks, type RankedTask } from "../lib/rankTasks";
import { getActivityStreak } from "../lib/streakTracking";
import { supabase } from "../services/supabase-client";
import { authService } from "../services/auth-service";
import type { AgentContext } from "../services/kaal-brain";

const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
const STATUS_FOR_RANKER: Record<string, RankedTask["status"]> = {
  todo: "pending",
  "in-progress": "in_progress",
  completed: "done",
  archived: "deferred",
};

interface AssistantValue {
  tasks: Task[];
  /** Open tasks, best one to do now first. */
  ranked: Task[];
  rankedForNudges: RankedTask[];
  completedToday: Task[];
  overdue: Task[];
  /** Latest energy check-in, 1 (drained) to 5 (peak). */
  energy: number;
  hasEnergyCheckin: boolean;
  focusMinutesToday: number;
  streakDays: number;
  doneThisSession: number;
  isLoading: boolean;
  toggleComplete: (id: string) => Promise<unknown>;
  refreshTasks: () => Promise<void> | void;
  /** Snapshot for the coach (rule-based and model). */
  agentContext: AgentContext;
}

const Ctx = createContext<AssistantValue | null>(null);

function readEnergy(): { level: number; known: boolean } {
  const raw = Number(localStorage.getItem("kaal_last_energy_level"));
  return raw >= 1 && raw <= 5 ? { level: raw, known: true } : { level: 3, known: false };
}

function isToday(iso?: string | null): boolean {
  return !!iso && new Date(iso).toDateString() === new Date().toDateString();
}

export function AssistantProvider({ children }: { children: ReactNode }) {
  const { tasks, isLoading, toggleComplete, refresh } = useTasks({ realtime: true });
  const [energy, setEnergy] = useState(readEnergy);
  const [focusMinutesToday, setFocusMinutesToday] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [doneThisSession, setDoneThisSession] = useState(0);
  const userId = authService.getUser().id;

  const loadSignals = useCallback(async () => {
    setEnergy(readEnergy());
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("focus_sessions")
      .select("start_time, actual_duration, planned_duration, status")
      .eq("user_id", userId)
      .eq("status", "completed")
      .gte("start_time", start.getTime());
    setFocusMinutesToday(
      Math.round((data ?? []).reduce((sum: number, s: any) => sum + (s.actual_duration ?? s.planned_duration ?? 0) / 60000, 0)),
    );
    setStreakDays(await getActivityStreak(userId));
  }, [userId]);

  // Refresh when a check-in or focus session is saved, and every few minutes
  useEffect(() => {
    void loadSignals();
    const channel = supabase
      .channel("assistant-signals")
      .on("postgres_changes", { event: "*", schema: "public", table: "energy_checkins" }, () => void loadSignals())
      .on("postgres_changes", { event: "*", schema: "public", table: "focus_sessions" }, () => void loadSignals())
      .subscribe();
    const iv = setInterval(loadSignals, 5 * 60_000);
    return () => {
      clearInterval(iv);
      void supabase.removeChannel(channel);
    };
  }, [loadSignals]);

  const complete = useCallback(
    async (id: string) => {
      const wasOpen = tasks.find((t) => t.id === id)?.status !== "completed";
      const ok = await toggleComplete(id);
      if (wasOpen) setDoneThisSession((n) => n + 1);
      void loadSignals();
      return ok;
    },
    [tasks, toggleComplete, loadSignals],
  );

  const value = useMemo<AssistantValue>(() => {
    // The ranker thinks in three energy tiers
    const tier = energy.level <= 2 ? 1 : energy.level === 3 ? 2 : 3;
    const forRanker: RankedTask[] = tasks.map((t) => ({
      ...t,
      user_id: t.userId,
      deadline_at: t.dueDate,
      estimated_minutes: t.estimatedMinutes,
      cognitive_load_score: (t as any).cognitiveLoadScore,
      created_at: t.createdAt,
      status: STATUS_FOR_RANKER[t.status] ?? "pending",
    }));
    const rankedForNudges = rankTasks(forRanker, { energy_level: tier, tasks_done_this_session: doneThisSession });
    const byId = new Map(tasks.map((t) => [t.id, t] as const));
    const open = tasks.filter((t) => t.status !== "completed" && t.status !== "archived");
    const ranked = rankedForNudges.map((r) => byId.get(r.id)).filter((t): t is Task => !!t);
    // Anything the ranker skipped still shows up, by priority
    const rankedIds = new Set(ranked.map((t) => t.id));
    const rest = open
      .filter((t) => !rankedIds.has(t.id))
      .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9));
    const all = [...ranked, ...rest];
    const now = Date.now();

    return {
      tasks,
      ranked: all,
      rankedForNudges,
      completedToday: tasks.filter((t) => t.status === "completed" && isToday(t.completedAt ?? t.updatedAt)),
      overdue: all.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < now),
      energy: energy.level,
      hasEnergyCheckin: energy.known,
      focusMinutesToday,
      streakDays,
      doneThisSession,
      isLoading,
      toggleComplete: complete,
      refreshTasks: refresh,
      agentContext: {
        tasks: tasks.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority ?? "medium",
          status: t.status,
          dueDate: t.dueDate ?? null,
          estimatedMinutes: t.estimatedMinutes,
          tags: t.tags,
        })),
        energyLevel: energy.level,
        focusSessionActive: false,
        focusSessionMinutes: 0,
        todayFocusMinutes: focusMinutesToday,
        streakDays,
        hour: new Date().getHours(),
        dayOfWeek: new Date().getDay(),
      },
    };
  }, [tasks, energy, focusMinutesToday, streakDays, doneThisSession, isLoading, complete, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistant(): AssistantValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAssistant must be used inside <AssistantProvider>");
  return v;
}
