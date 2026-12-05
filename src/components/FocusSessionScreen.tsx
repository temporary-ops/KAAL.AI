/**
 * Focus: a full-screen timer.
 *
 * Time is derived from timestamps (Date.now()), never from counting interval
 * ticks, so it stays accurate when the window is throttled in the background.
 * Each session is saved once, with durations in milliseconds and paused time
 * excluded.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Maximize, Minimize, Pause, Play, X } from "lucide-react";
import { toast } from "sonner";
import { storageService } from "../services/storage-service";
import { notifyIfAway } from "../services/desktop-notify";
import { Button, IconButton, Kbd, Modal, Segmented } from "./kit";

const PRESETS = [15, 25, 45, 60];
const DEFAULT_MINUTES = 25;
const DEFAULT_TITLE = "Focus session";
const INTENT_KEY = "kaal_focus_intent";
const INTENT_MAX_AGE_MS = 5 * 60_000;
/** Sessions shorter than this are not saved. */
const MIN_SAVE_MS = 60_000;

type Phase = "idle" | "running" | "paused" | "done";

interface Summary {
  title: string;
  plannedMs: number;
  actualMs: number;
  completed: boolean;
  saved: boolean;
  saveFailed: boolean;
}

function readIntent(): { title: string; minutes: number } {
  try {
    const raw = localStorage.getItem(INTENT_KEY);
    if (raw) {
      const intent = JSON.parse(raw);
      if (Date.now() - Number(intent.startedAt) < INTENT_MAX_AGE_MS) {
        const m = Math.round(Number(intent.durationMinutes));
        return {
          title: typeof intent.taskTitle === "string" ? intent.taskTitle : "",
          minutes: Number.isFinite(m) && m >= 1 && m <= 240 ? m : DEFAULT_MINUTES,
        };
      }
    }
  } catch {
    /* malformed intent: ignore */
  }
  return { title: "", minutes: DEFAULT_MINUTES };
}

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "12 min", "12 min 30 sec", "40 sec": exact, not rounded up. */
function spoken(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} sec`;
  return s === 0 ? `${m} min` : `${m} min ${s} sec`;
}

function isInteractive(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest("input, textarea, select, button, a, [role='radio'], [contenteditable='true']");
}

export function FocusSessionScreen() {
  const navigate = useNavigate();

  const [initial] = useState(readIntent);
  const [title, setTitle] = useState(initial.title);
  const [minutes, setMinutes] = useState(initial.minutes);
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [confirm, setConfirm] = useState<null | "end" | "leave">(null);
  const [announcement, setAnnouncement] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  // The intent is single-use.
  useEffect(() => {
    try {
      localStorage.removeItem(INTENT_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  // ── Timer bookkeeping (refs so callbacks and cleanup see current values) ──
  const phaseRef = useRef<Phase>("idle");
  const bankedMsRef = useRef(0); // time from earlier running stretches
  const runStartedAtRef = useRef(0); // when the current running stretch began
  const sessionStartRef = useRef(0);
  const sessionIdRef = useRef("");
  const savedRef = useRef(true); // true = nothing to save
  const plannedMsRef = useRef(minutes * 60_000);
  const titleRef = useRef(title);
  titleRef.current = title;
  const primaryRef = useRef<HTMLButtonElement>(null);

  const plannedMs = phase === "idle" ? minutes * 60_000 : plannedMsRef.current;
  const sessionTitle = title.trim() || DEFAULT_TITLE;

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  /** Time actually spent running, capped at the planned duration. */
  const readElapsed = useCallback(() => {
    const live = phaseRef.current === "running" ? Date.now() - runStartedAtRef.current : 0;
    return Math.min(plannedMsRef.current, Math.max(0, bankedMsRef.current + live));
  }, []);

  /** Writes the session once. Returns whether a row was saved. */
  const persist = useCallback(async (actualMs: number): Promise<"saved" | "skipped" | "failed"> => {
    if (savedRef.current) return "skipped";
    savedRef.current = true;
    if (actualMs < MIN_SAVE_MS) return "skipped";
    const planned = plannedMsRef.current;
    const pct = Math.round((actualMs / planned) * 100);
    try {
      await storageService.saveSession({
        sessionId: sessionIdRef.current,
        title: titleRef.current.trim() || DEFAULT_TITLE,
        startTime: sessionStartRef.current,
        endTime: Date.now(),
        plannedDuration: planned, // ms
        actualDuration: actualMs, // ms, paused time excluded
        status: "completed",
        focusScore: pct,
        contextSwitches: 0,
        completionPercentage: pct,
      });
      return "saved";
    } catch {
      return "failed";
    }
  }, []);

  const finish = useCallback(
    (completed: boolean) => {
      if (phaseRef.current !== "running" && phaseRef.current !== "paused") return;
      const actualMs = completed ? plannedMsRef.current : readElapsed();
      bankedMsRef.current = actualMs;
      setPhaseBoth("done");
      setElapsedMs(actualMs);
      setConfirm(null);
      const base: Summary = {
        title: titleRef.current.trim() || DEFAULT_TITLE,
        plannedMs: plannedMsRef.current,
        actualMs,
        completed,
        saved: false,
        saveFailed: false,
      };
      setSummary(base);
      setAnnouncement(completed ? "Session complete." : "Session ended.");
      if (completed) {
        void notifyIfAway("Focus session complete", `${spoken(actualMs)} on ${base.title}`);
      }
      void persist(actualMs).then((r) => {
        setSummary((s) => (s && s === base ? { ...s, saved: r === "saved", saveFailed: r === "failed" } : s));
      });
    },
    [persist, readElapsed],
  );

  const start = useCallback(() => {
    if (phaseRef.current !== "idle") return;
    const now = Date.now();
    plannedMsRef.current = minutes * 60_000;
    bankedMsRef.current = 0;
    runStartedAtRef.current = now;
    sessionStartRef.current = now;
    sessionIdRef.current = `session-${now}`;
    savedRef.current = false;
    setElapsedMs(0);
    setPhaseBoth("running");
    setAnnouncement(`Started. ${minutes} minutes.`);
  }, [minutes]);

  const pause = useCallback(() => {
    if (phaseRef.current !== "running") return;
    bankedMsRef.current = readElapsed();
    setPhaseBoth("paused");
    setElapsedMs(bankedMsRef.current);
    setAnnouncement(`Paused with ${spoken(plannedMsRef.current - bankedMsRef.current)} left.`);
  }, [readElapsed]);

  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    runStartedAtRef.current = Date.now();
    setPhaseBoth("running");
    setAnnouncement("Resumed.");
  }, []);

  const toggle = useCallback(() => {
    if (phaseRef.current === "idle") start();
    else if (phaseRef.current === "running") pause();
    else if (phaseRef.current === "paused") resume();
  }, [start, pause, resume]);

  const reset = () => {
    setPhaseBoth("idle");
    bankedMsRef.current = 0;
    setElapsedMs(0);
    setSummary(null);
    setAnnouncement("Ready for another session.");
  };

  const goBack = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate("/dashboard");
  }, [navigate]);

  // ── Tick: re-read the clock; never count ticks ────────────────────────────
  useEffect(() => {
    if (phase !== "running") return;
    const sync = () => {
      const e = readElapsed();
      if (e >= plannedMsRef.current) finish(true);
      else setElapsedMs(e);
    };
    const id = window.setInterval(sync, 250);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [phase, finish, readElapsed]);

  // ── End and leave ─────────────────────────────────────────────────────────
  const requestEnd = () => {
    if (readElapsed() > MIN_SAVE_MS) setConfirm("end");
    else finish(false);
  };

  const requestLeave = useCallback(() => {
    if (phaseRef.current === "running" || phaseRef.current === "paused") setConfirm("leave");
    else goBack();
  }, [goBack]);

  const leaveNow = async () => {
    const actualMs = readElapsed();
    phaseRef.current = "done"; // stops the clock; the screen is about to close
    setConfirm(null);
    const r = await persist(actualMs);
    if (r === "saved") toast.success(`Saved ${spoken(actualMs)} of focus`);
    else if (r === "failed") toast.error("Couldn't save that session");
    goBack();
  };

  const closeConfirm = useCallback(() => {
    setConfirm(null);
    primaryRef.current?.focus();
  }, []);

  // Leaving by any other route (browser back, a link): same rule as "Leave".
  useEffect(
    () => () => {
      if (phaseRef.current === "running" || phaseRef.current === "paused") {
        const actualMs = readElapsed();
        phaseRef.current = "done";
        void persist(actualMs);
      }
    },
    [persist, readElapsed],
  );

  // ── Keyboard: Space starts/pauses, Esc leaves (asks first mid-session) ────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirm) return; // the dialog handles its own keys
      if (e.key === "Escape") {
        e.preventDefault();
        if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
        requestLeave();
        return;
      }
      if ((e.key === " " || e.code === "Space") && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (isInteractive(e.target)) return; // buttons and inputs keep native Space
        if (phaseRef.current === "done") return;
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, requestLeave, toggle]);

  // ── Tab title ─────────────────────────────────────────────────────────────
  const originalTitle = useRef(document.title);
  const remainingMs = Math.max(0, plannedMs - elapsedMs);
  const display = clock(remainingMs);
  useEffect(() => {
    if (phase === "running") document.title = `${display} · ${sessionTitle}`;
    else if (phase === "paused") document.title = `Paused ${display} · ${sessionTitle}`;
    else document.title = originalTitle.current;
  }, [phase, display, sessionTitle]);
  useEffect(() => {
    const t = originalTitle.current;
    return () => {
      document.title = t;
    };
  }, []);

  // ── Fullscreen ────────────────────────────────────────────────────────────
  const canFullscreen = typeof document !== "undefined" && document.fullscreenEnabled === true;
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  };

  // ── Duration options: presets, plus the intent's own value if it differs ──
  const options = useMemo(() => {
    const set = new Set(PRESETS);
    set.add(initial.minutes);
    return [...set]
      .sort((a, b) => a - b)
      .map((m) => ({
        value: String(m),
        label: (
          <span className="tabular">
            {m}
            <span className="sr-only"> minutes</span>
          </span>
        ),
      }));
  }, [initial.minutes]);

  const active = phase === "running" || phase === "paused";
  const progress = plannedMs > 0 ? Math.min(1, elapsedMs / plannedMs) : 0;
  const confirmElapsed = confirm ? readElapsed() : 0;

  return (
    <div className="min-h-screen w-full bg-bg text-fg flex flex-col">
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <header className="flex items-center justify-between gap-2 px-4 sm:px-6 h-16 flex-shrink-0">
        <span className="text-sm font-medium text-fg-muted">Focus</span>
        <div className="flex items-center gap-1">
          {canFullscreen && (
            <IconButton label={isFullscreen ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen}>
              {isFullscreen ? (
                <Minimize className="w-[18px] h-[18px]" strokeWidth={1.75} />
              ) : (
                <Maximize className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
            </IconButton>
          )}
          <IconButton label={active ? "Leave session" : "Close focus"} onClick={requestLeave}>
            <X className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </IconButton>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-16">
        {phase === "done" && summary ? (
          <section key="summary" className="w-full max-w-md text-center animate-fade-in" aria-labelledby="focus-summary-title">
            <h1 id="focus-summary-title" className="text-2xl font-semibold tracking-tight">
              {summary.completed ? "Session complete" : "Session ended"}
            </h1>
            <p className="mt-2 text-[15px] text-fg-muted break-words">{summary.title}</p>

            <dl className="mt-8 grid grid-cols-2 divide-x divide-border border border-border rounded-2xl bg-surface">
              <div className="px-4 py-5">
                <dt className="text-xs font-medium text-fg-subtle uppercase tracking-wider">Focused</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight tabular">{spoken(summary.actualMs)}</dd>
              </div>
              <div className="px-4 py-5">
                <dt className="text-xs font-medium text-fg-subtle uppercase tracking-wider">Planned</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight tabular">{spoken(summary.plannedMs)}</dd>
              </div>
            </dl>

            <p className="mt-4 text-sm text-fg-muted min-h-5">
              {summary.saveFailed
                ? "This session couldn't be saved."
                : summary.actualMs < MIN_SAVE_MS
                  ? "Under a minute, so this wasn't saved."
                  : summary.saved
                    ? summary.completed
                      ? "Saved to your focus history."
                      : `Saved. You stopped ${spoken(summary.plannedMs - summary.actualMs)} early.`
                    : "Saving…"}
            </p>

            <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-2">
              <Button size="lg" onClick={goBack}>
                Done
              </Button>
              <Button ref={primaryRef} variant="primary" size="lg" onClick={reset} autoFocus>
                Start another
              </Button>
            </div>
          </section>
        ) : (
          <section key="timer" className="w-full max-w-xl flex flex-col items-center text-center" aria-label="Focus timer">
            {phase === "idle" ? (
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    start();
                    primaryRef.current?.focus();
                  }
                }}
                placeholder="What are you focusing on?"
                aria-label="What are you focusing on?"
                maxLength={120}
                autoComplete="off"
                className="w-full max-w-md h-11 px-3.5 rounded-xl bg-transparent border border-border text-center text-lg font-medium text-fg placeholder:text-fg-subtle transition-colors hover:border-border-strong focus:border-fg focus:outline-none"
              />
            ) : (
              <p className="min-h-11 max-w-md flex items-center text-lg font-medium text-fg break-words">{sessionTitle}</p>
            )}

            <div
              role="timer"
              aria-live="off"
              aria-label={`${spoken(remainingMs)} remaining`}
              className="mt-4 font-semibold tracking-tight tabular leading-none text-[clamp(4.5rem,22vw,11rem)]"
            >
              {display}
            </div>

            <div
              className="mt-8 w-full max-w-xs h-1 rounded-full bg-surface-3 overflow-hidden"
              role="progressbar"
              aria-label="Session progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
            </div>

            <div className="mt-4 h-9 flex items-center justify-center">
              {phase === "idle" ? (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-fg-subtle">Minutes</span>
                  <Segmented
                    label="Duration in minutes"
                    value={String(minutes)}
                    onChange={(v) => setMinutes(Number(v))}
                    options={options}
                  />
                </div>
              ) : (
                <p className="text-sm text-fg-muted">
                  {phase === "paused" ? "Paused" : "Focusing"} ·{" "}
                  <span className="tabular">{spoken(elapsedMs - (elapsedMs % 60_000))}</span> of{" "}
                  <span className="tabular">{spoken(plannedMs)}</span>
                </p>
              )}
            </div>

            <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 w-full sm:w-auto max-w-xs">
              <Button
                ref={primaryRef}
                variant="primary"
                size="lg"
                className="sm:min-w-36"
                onClick={toggle}
                icon={
                  phase === "running" ? (
                    <Pause className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden />
                  ) : (
                    <Play className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden />
                  )
                }
              >
                {phase === "idle" ? "Start" : phase === "running" ? "Pause" : "Resume"}
              </Button>
              {active && (
                <Button variant="ghost" size="lg" onClick={requestEnd}>
                  End session
                </Button>
              )}
            </div>

            <p className="mt-6 text-xs text-fg-subtle hidden sm:block">
              <Kbd>Space</Kbd> to {phase === "idle" ? "start" : phase === "running" ? "pause" : "resume"} · <Kbd>Esc</Kbd> to{" "}
              {active ? "leave" : "close"}
            </p>
          </section>
        )}
      </main>

      <Modal
        open={confirm !== null}
        onClose={closeConfirm}
        width="sm"
        title={confirm === "leave" ? "Leave this session?" : "End this session?"}
        description={
          confirmElapsed >= MIN_SAVE_MS
            ? `The ${spoken(confirmElapsed - (confirmElapsed % 1000))} you've focused will be saved.`
            : "Less than a minute has passed, so nothing will be saved."
        }
        footer={
          <>
            <Button onClick={closeConfirm} autoFocus>
              Keep going
            </Button>
            <Button variant="primary" onClick={() => (confirm === "leave" ? void leaveNow() : finish(false))}>
              {confirm === "leave" ? "Leave" : "End session"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg-muted">
          {phase === "running" ? "The timer keeps running while you decide." : "The timer is paused."}
        </p>
      </Modal>
    </div>
  );
}
