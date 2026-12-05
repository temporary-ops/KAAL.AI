/**
 * Runs KAAL's nudge engine for the whole app and shows the current nudge as
 * a quiet card in the corner (plus a native notification when KAAL is hidden).
 * Messages come from the on-device template library.
 */

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { X } from "lucide-react";
import { useAssistant } from "../context/AssistantContext";
import {
  createNudgeEngineState,
  markNudgeActedOn,
  markNudgeDismissed,
  markNudgeSent,
  shouldShowNudge,
  updateEnergyLevel,
  type NudgeDecision,
  type NudgeEngineState,
} from "../lib/nudgeEngine";
import { generateNudgeMessage, logNudgeEvent, type ToneTier } from "../services/nudge-service";
import { notifyIfAway } from "../services/desktop-notify";
import { updateTask } from "../services/task-service";
import { authService } from "../services/auth-service";
import { Button, IconButton } from "./kit";

const CHECK_EVERY_MS = 60_000;

/** Settings → Notifications → Nudges (stored by SettingsContext). */
function nudgesEnabled(): boolean {
  try {
    return JSON.parse(localStorage.getItem("kaal_app_settings") || "{}").nudges !== false;
  } catch {
    return true;
  }
}

interface ActiveNudge {
  decision: NudgeDecision;
  message: string;
  tone: ToneTier;
  sentAt: number;
}

export function NudgeHost() {
  const navigate = useNavigate();
  const { rankedForNudges, energy, doneThisSession, streakDays } = useAssistant();
  const engine = useRef<NudgeEngineState>(createNudgeEngineState());
  const latest = useRef({ rankedForNudges, energy, doneThisSession, streakDays });
  latest.current = { rankedForNudges, energy, doneThisSession, streakDays };
  const [nudge, setNudge] = useState<ActiveNudge | null>(null);
  const busy = useRef(false);

  // The engine thinks in three energy tiers; a drop triggers a "switch task" nudge
  const tier = energy <= 2 ? 1 : energy === 3 ? 2 : 3;
  useEffect(() => {
    engine.current = updateEnergyLevel(engine.current, tier);
  }, [tier]);

  useEffect(() => {
    const check = async () => {
      if (busy.current || nudge || !nudgesEnabled()) return;
      const now = latest.current;
      const t = now.energy <= 2 ? 1 : now.energy === 3 ? 2 : 3;
      const decision = shouldShowNudge(now.rankedForNudges, engine.current, t);
      if (!decision) return;
      busy.current = true;
      try {
        engine.current = markNudgeSent(engine.current, decision);
        const { message, tone } = await generateNudgeMessage({
          task_title: decision.task?.title || "your next task",
          estimated_minutes: decision.task?.estimated_minutes || 25,
          nudge_type: decision.type,
          energy_level: t,
          cognitive_mode: "unknown",
          tasks_done_today: now.doneThisSession,
          minutes_overdue: decision.minutes_overdue,
          history_hint: "",
          streak_days: now.streakDays,
        });
        const sentAt = Date.now();
        setNudge({ decision, message, tone, sentAt });
        void notifyIfAway("KAAL", message);
        void logNudgeEvent({
          user_id: authService.getUser().id,
          task_id: decision.task?.id ?? null,
          nudge_type: decision.type,
          nudge_message: message,
          sent_at: new Date(sentAt).toISOString(),
          outcome: null,
          response_delay_seconds: null,
          tone_tier: tone,
        });
      } finally {
        busy.current = false;
      }
    };
    const iv = setInterval(check, CHECK_EVERY_MS);
    return () => clearInterval(iv);
  }, [nudge]);

  if (!nudge) return null;

  const taskId = nudge.decision.task?.id ?? null;
  const taskTitle = nudge.decision.task?.title;
  const isBreak = nudge.decision.type === "break_reminder";

  const finish = (outcome: "started" | "deferred" | "dismissed") => {
    void logNudgeEvent({
      user_id: authService.getUser().id,
      task_id: taskId,
      nudge_type: nudge.decision.type,
      nudge_message: nudge.message,
      sent_at: new Date(nudge.sentAt).toISOString(),
      outcome,
      response_delay_seconds: Math.round((Date.now() - nudge.sentAt) / 1000),
      tone_tier: nudge.tone,
    });
    engine.current = outcome === "dismissed" ? markNudgeDismissed(engine.current) : markNudgeActedOn(engine.current);
    setNudge(null);
  };

  const start = async () => {
    if (taskId) {
      await updateTask(taskId, { status: "in-progress" });
      localStorage.setItem(
        "kaal_focus_intent",
        JSON.stringify({
          taskTitle: taskTitle ?? "Focus session",
          durationMinutes: Math.min(60, Math.max(10, nudge.decision.task?.estimated_minutes || 25)),
          startedAt: Date.now(),
        }),
      );
      navigate("/focus");
    }
    finish("started");
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed z-[60] right-4 bottom-20 md:bottom-5 w-[min(22rem,calc(100vw-2rem))] bg-surface border border-border rounded-2xl shadow-md p-4 animate-rise"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-6 h-6 rounded-md bg-primary text-primary-fg flex items-center justify-center text-[12px] font-bold flex-shrink-0">
          K
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-fg leading-snug">{nudge.message}</p>
          {taskTitle && !isBreak && <p className="mt-1 text-xs text-fg-subtle truncate">{taskTitle}</p>}
        </div>
        <IconButton label="Dismiss" size="sm" onClick={() => finish("dismissed")} className="-mr-1.5 -mt-1.5">
          <X className="w-4 h-4" />
        </IconButton>
      </div>
      <div className="flex justify-end gap-2 mt-3">
        {isBreak ? (
          <Button size="sm" variant="primary" onClick={() => finish("started")}>
            Taking a break
          </Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => finish("deferred")}>
              Later
            </Button>
            {taskId && (
              <Button size="sm" variant="primary" onClick={start}>
                {nudge.decision.type === "context_switch" ? "Switch to this" : "Start"}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
