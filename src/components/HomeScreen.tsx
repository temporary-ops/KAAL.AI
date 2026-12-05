/**
 * Home: the assistant.
 *
 * One composer in the middle of the screen. Ask KAAL anything, or switch to
 * "Brain dump" and paste everything on your mind to turn it into tasks. The
 * conversation takes over the page once it starts; today's top tasks sit
 * underneath until then.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  ArrowUp,
  Check,
  Circle,
  CircleCheck,
  Cpu,
  Flame,
  ListTodo,
  MessageCircle,
  NotebookPen,
  Play,
  Sparkles,
  SquarePen,
  Timer,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useAssistant } from "../context/AssistantContext";
import { useProfile } from "../context/ProfileContext";
import { useLocalAI } from "../hooks/useLocalAI";
import { kaalBrain } from "../services/kaal-brain";
import { agentMemory } from "../services/agent-memory";
import { processBrainDump } from "../lib/brainDumpOrchestrator";
import type { ExtractedTask } from "../lib/brainDumpParser/types";
import { createTask, type Task } from "../services/task-service";
import { authService } from "../services/auth-service";
import { AISettingsModal } from "./AISettingsModal";
import { Button, Card, cn, IconButton, Segmented, Spinner } from "./kit";

type Mode = "ask" | "dump";

interface DumpItem {
  text: string;
  dueAt: Date | null;
  minutes: number | null;
  urgency: number;
  selected: boolean;
}

interface Message {
  id: string;
  role: "user" | "kaal";
  text: string;
  source?: "model" | "builtin";
  suggestions?: string[];
  dump?: { items: DumpItem[]; worries: string[]; ideas: string[]; added?: number };
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatDue(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const now = new Date();
  const days = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = date.getHours() || date.getMinutes() ? ` ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  if (days < 0) return days === -1 ? "Yesterday" : `${-days} days ago`;
  if (days === 0) return `Today${time}`;
  if (days === 1) return `Tomorrow${time}`;
  if (days < 7) return date.toLocaleDateString([], { weekday: "long" }) + time;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

const toItem = (t: ExtractedTask): DumpItem => ({
  text: t.text.replace(/^[\s,.;-]+|[\s,.;]+$/g, "").replace(/^./, (c) => c.toUpperCase()),
  dueAt: t.deadline_at,
  minutes: t.estimated_minutes,
  urgency: t.urgency_score,
  selected: true,
});

export function HomeScreen() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { profile } = useProfile();
  const assistant = useAssistant();
  const { status } = useLocalAI();
  const aiReady = status.state === "ready";

  const [mode, setMode] = useState<Mode>(params.get("mode") === "dump" ? "dump" : "ask");
  const [messages, setMessages] = useState<Message[]>(() =>
    agentMemory.getConversationHistory(40).map((m) => ({ id: m.id, role: m.role, text: m.text })),
  );
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Sidebar "Ask KAAL" and the brain-dump shortcut arrive as query params
  useEffect(() => {
    if (params.get("new")) {
      agentMemory.clearConversation();
      setMessages([]);
      setMode("ask");
    }
    if (params.get("mode") === "dump") setMode("dump");
    if (params.get("new") || params.get("mode")) setParams({}, { replace: true });
    inputRef.current?.focus();
  }, [params, setParams]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  // Grow the composer with its content
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [input]);

  const firstName = (profile.fullName || "").trim().split(/\s+/)[0];
  const started = messages.length > 0;

  const remember = (m: Message) =>
    agentMemory.addMessage({ id: m.id, role: m.role, text: m.text, timestamp: Date.now() });

  const ask = async (text: string) => {
    const user: Message = { id: `u-${Date.now()}`, role: "user", text };
    setMessages((m) => [...m, user]);
    remember(user);
    setBusy(true);
    const streamId = `k-${Date.now()}`;
    let streaming = false;
    try {
      const reply = await kaalBrain.respondAsync(text, { ...assistant.agentContext, hour: new Date().getHours() }, (soFar) => {
        if (!streaming) {
          streaming = true;
          setBusy(false);
          setMessages((m) => [...m, { id: streamId, role: "kaal", text: soFar, source: "model" }]);
        } else {
          setMessages((m) => m.map((x) => (x.id === streamId ? { ...x, text: soFar } : x)));
        }
      });
      const done: Message = {
        id: streaming ? streamId : reply.id,
        role: "kaal",
        text: reply.text,
        source: reply.poweredByAI ? "model" : "builtin",
        suggestions: reply.suggestions?.slice(0, 3),
      };
      setMessages((m) => (streaming ? m.map((x) => (x.id === streamId ? done : x)) : [...m, done]));
      remember(done);
    } finally {
      setBusy(false);
    }
  };

  const dump = async (text: string) => {
    const user: Message = { id: `u-${Date.now()}`, role: "user", text };
    setMessages((m) => [...m, user]);
    setBusy(true);
    try {
      // "overwhelmed" keeps everything: tasks, worries and ideas
      const r = await processBrainDump(text, "overwhelmed", authService.getUser().id);
      const items = [...r.tasks, ...r.reminders].map(toItem);
      const worries = [...r.worries, ...r.blockers].map((w) => w.text.trim());
      const ideas = r.ideas.map((i) => i.text.trim());
      const summary = items.length
        ? `I found ${items.length} task${items.length === 1 ? "" : "s"}${worries.length ? ` and ${worries.length} thing${worries.length === 1 ? "" : "s"} weighing on you` : ""}. Untick anything you don't want, then add them.`
        : worries.length || ideas.length
          ? "I didn't find anything to do in that, but I've noted what's on your mind."
          : "I couldn't pick out any tasks from that. Try listing what you need to do, separated by commas or on separate lines.";
      setMessages((m) => [...m, { id: `k-${Date.now()}`, role: "kaal", text: summary, source: "builtin", dump: { items, worries, ideas } }]);
    } catch (e: any) {
      toast.error("Couldn't process that", { description: String(e?.message ?? e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (text = input) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    void (mode === "dump" ? dump(t) : ask(t));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const toggleItem = (msgId: string, index: number) =>
    setMessages((m) =>
      m.map((x) =>
        x.id === msgId && x.dump
          ? { ...x, dump: { ...x.dump, items: x.dump.items.map((it, i) => (i === index ? { ...it, selected: !it.selected } : it)) } }
          : x,
      ),
    );

  const addTasks = async (msg: Message) => {
    if (!msg.dump) return;
    const chosen = msg.dump.items.filter((i) => i.selected);
    let added = 0;
    for (const it of chosen) {
      const res = await createTask({
        title: it.text,
        status: "todo",
        priority: it.urgency >= 4 ? "urgent" : it.urgency >= 3 ? "high" : "medium",
        dueDate: it.dueAt ? it.dueAt.toISOString() : undefined,
        estimatedMinutes: it.minutes ?? undefined,
      } as Omit<Task, "id" | "userId" | "createdAt" | "updatedAt">);
      if (res.success) added++;
    }
    setMessages((m) => m.map((x) => (x.id === msg.id && x.dump ? { ...x, dump: { ...x.dump, added } } : x)));
    void assistant.refreshTasks();
    if (added) toast.success(`Added ${added} task${added === 1 ? "" : "s"}`);
    else toast.error("Couldn't add those tasks");
  };

  const newChat = () => {
    agentMemory.clearConversation();
    setMessages([]);
    inputRef.current?.focus();
  };

  const starters = useMemo(() => {
    if (mode === "dump") return [];
    const s = ["What should I do next?", "Plan my day"];
    if (assistant.overdue.length) s.push(`Help me with ${assistant.overdue.length} overdue task${assistant.overdue.length === 1 ? "" : "s"}`);
    s.push("I'm stuck and can't start");
    return s.slice(0, 4);
  }, [mode, assistant.overdue.length]);

  const composer = (
    <form
      onSubmit={onSubmit}
      className="bg-surface border border-border rounded-3xl shadow-sm focus-within:border-border-strong transition-colors"
    >
      <label htmlFor="kaal-composer" className="sr-only">
        {mode === "dump" ? "Everything on your mind" : "Message KAAL"}
      </label>
      <textarea
        id="kaal-composer"
        ref={inputRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !(mode === "dump" && !e.metaKey && !e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        rows={mode === "dump" && !started ? 3 : 1}
        placeholder={
          mode === "dump"
            ? "Dump everything on your mind: tasks, deadlines, worries, ideas…"
            : started
              ? "Reply to KAAL…"
              : "What's on your mind?"
        }
        className="block w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[15px] leading-relaxed text-fg focus:outline-none"
      />
      <div className="flex items-center justify-between gap-3 px-3 pb-3">
        <Segmented<Mode>
          label="Mode"
          size="sm"
          value={mode}
          onChange={(m) => {
            setMode(m);
            inputRef.current?.focus();
          }}
          options={[
            { value: "ask", label: (<><MessageCircle className="w-3.5 h-3.5" /> Ask</>) },
            { value: "dump", label: (<><NotebookPen className="w-3.5 h-3.5" /> Brain dump</>) },
          ]}
        />
        <div className="flex items-center gap-2 min-w-0">
          {mode === "dump" && <span className="hidden sm:inline text-xs text-fg-subtle">Ctrl + Enter to send</span>}
          <button
            type="button"
            onClick={() => setShowAI(true)}
            title="Local AI settings"
            className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs text-fg-muted hover:bg-surface-2 min-w-0"
          >
            <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", aiReady ? "bg-success" : "bg-warning")} />
            <span className="truncate">{aiReady ? status.model : status.state === "starting" || status.state === "checking" ? "Starting AI…" : "Built-in coach"}</span>
          </button>
          <button
            type="submit"
            disabled={!input.trim() || busy}
            aria-label="Send"
            className="w-9 h-9 rounded-full bg-primary text-primary-fg flex items-center justify-center flex-shrink-0 transition-opacity disabled:opacity-30 hover:bg-primary-hover"
          >
            <ArrowUp className="w-4 h-4" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    </form>
  );

  // ── Conversation view ──────────────────────────────────────────────────────
  if (started) {
    const last = messages[messages.length - 1];
    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between h-14 px-5 flex-shrink-0">
          <span className="text-sm font-medium text-fg-muted">KAAL</span>
          <Button variant="ghost" size="sm" icon={<SquarePen className="w-4 h-4" />} onClick={newChat}>
            New chat
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto" aria-live="polite">
          <div className="mx-auto max-w-3xl px-5 pb-6 space-y-6">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-surface-2 text-fg text-[15px] leading-relaxed whitespace-pre-wrap">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="animate-fade-in">
                  <p className="text-[15px] leading-relaxed text-fg whitespace-pre-wrap">{m.text}</p>
                  {m.dump && <DumpCard msg={m} onToggle={toggleItem} onAdd={addTasks} onOpenTasks={() => navigate("/tasks")} />}
                  {m.source && !m.dump && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-subtle">
                      {m.source === "model" ? <Sparkles className="w-3 h-3" /> : <Cpu className="w-3 h-3" />}
                      {m.source === "model" ? "Local model" : "Built-in coach"}
                    </p>
                  )}
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-fg-muted" role="status">
                <Spinner /> {mode === "dump" ? "Sorting it out…" : "Thinking…"}
              </div>
            )}
            {!busy && last?.role === "kaal" && !!last.suggestions?.length && (
              <div className="flex flex-wrap gap-2">
                {last.suggestions.map((s) => (
                  <Chip key={s} onClick={() => { setMode("ask"); void ask(s); }}>
                    {s}
                  </Chip>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>
        <div className="flex-shrink-0 px-5 pb-20 md:pb-5">
          <div className="mx-auto max-w-3xl">{composer}</div>
        </div>
        <AISettingsModal isOpen={showAI} onClose={() => setShowAI(false)} />
      </div>
    );
  }

  // ── Start view ─────────────────────────────────────────────────────────────
  const top = assistant.ranked.slice(0, 4);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-5 pt-[14vh] pb-28 md:pb-12">
        <h1 className="text-center text-[2rem] sm:text-[2.25rem] font-semibold tracking-tight text-fg">
          {greeting()}
          {firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="text-center text-fg-muted mt-2 mb-8">
          {mode === "dump" ? "Get it all out. I'll turn it into a plan." : "Ask me anything, or tell me what you're working on."}
        </p>

        {composer}

        {starters.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2 mt-4">
            {starters.map((s) => (
              <Chip key={s} onClick={() => void ask(s)}>
                {s}
              </Chip>
            ))}
          </div>
        )}

        {/* Today at a glance */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-12">
          <Stat icon={<Zap className="w-4 h-4" />} label="Energy" value={assistant.hasEnergyCheckin ? `${assistant.energy}/5` : "Check in"} to="/energy" />
          <Stat icon={<Timer className="w-4 h-4" />} label="Focus today" value={`${assistant.focusMinutesToday} min`} to="/focus" />
          <Stat icon={<CircleCheck className="w-4 h-4" />} label="Done today" value={String(assistant.completedToday.length)} to="/tasks" />
          <Stat icon={<Flame className="w-4 h-4" />} label="Streak" value={`${assistant.streakDays} day${assistant.streakDays === 1 ? "" : "s"}`} to="/timeline" />
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="text-sm font-medium text-fg">Up next</h2>
            <Link to="/tasks" className="text-sm text-fg-muted hover:text-fg">
              All tasks{assistant.ranked.length > top.length ? ` (${assistant.ranked.length})` : ""}
            </Link>
          </div>
          <Card className="divide-y divide-border overflow-hidden">
            {top.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <ListTodo className="w-5 h-5 mx-auto text-fg-subtle mb-2" />
                <p className="text-sm text-fg">Nothing on your list.</p>
                <p className="text-sm text-fg-muted mt-0.5">Add a task, or brain dump and I'll make the list for you.</p>
              </div>
            ) : (
              top.map((t, i) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  highlight={i === 0}
                  onComplete={() => void assistant.toggleComplete(t.id)}
                  onFocus={() => {
                    localStorage.setItem(
                      "kaal_focus_intent",
                      JSON.stringify({ taskTitle: t.title, durationMinutes: Math.min(60, Math.max(10, t.estimatedMinutes || 25)), startedAt: Date.now() }),
                    );
                    navigate("/focus");
                  }}
                />
              ))
            )}
          </Card>
        </div>
      </div>
      <AISettingsModal isOpen={showAI} onClose={() => setShowAI(false)} />
    </div>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

function Chip({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-9 px-3.5 rounded-full border border-border bg-surface text-sm text-fg-muted hover:text-fg hover:border-border-strong transition-colors"
    >
      {children}
    </button>
  );
}

function Stat({ icon, label, value, to }: { icon: ReactNode; label: string; value: string; to: string }) {
  return (
    <Link to={to} className="rounded-2xl border border-border bg-surface px-4 py-3 hover:border-border-strong transition-colors">
      <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
        {icon}
        {label}
      </span>
      <span className="block mt-1 text-[15px] font-medium text-fg tabular">{value}</span>
    </Link>
  );
}

function TaskRow({ task, highlight, onComplete, onFocus }: { task: Task; highlight: boolean; onComplete: () => void; onFocus: () => void }) {
  const overdue = !!task.dueDate && new Date(task.dueDate).getTime() < Date.now();
  return (
    <div className="group flex items-center gap-3 px-4 py-3">
      <button
        onClick={onComplete}
        aria-label={`Complete "${task.title}"`}
        className="text-fg-subtle hover:text-success transition-colors flex-shrink-0"
      >
        <Circle className="w-5 h-5" strokeWidth={1.75} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg truncate">{task.title}</p>
        <p className="text-xs text-fg-subtle mt-0.5">
          {highlight && <span className="text-fg-muted">Best match for your energy now</span>}
          {highlight && (task.dueDate || task.estimatedMinutes) ? " · " : ""}
          {task.dueDate && <span className={overdue ? "text-danger" : undefined}>{overdue ? "Overdue · " : ""}{formatDue(task.dueDate)}</span>}
          {task.dueDate && task.estimatedMinutes ? " · " : ""}
          {task.estimatedMinutes ? `${task.estimatedMinutes} min` : ""}
        </p>
      </div>
      {(task.priority === "urgent" || task.priority === "high") && (
        <span className={cn("text-xs font-medium", task.priority === "urgent" ? "text-danger" : "text-warning")}>
          {task.priority === "urgent" ? "Urgent" : "High"}
        </span>
      )}
      <IconButton label={`Focus on "${task.title}"`} size="sm" onClick={onFocus} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
        <Play className="w-4 h-4" />
      </IconButton>
    </div>
  );
}

function DumpCard({
  msg,
  onToggle,
  onAdd,
  onOpenTasks,
}: {
  msg: Message;
  onToggle: (msgId: string, index: number) => void;
  onAdd: (msg: Message) => void;
  onOpenTasks: () => void;
}) {
  const d = msg.dump!;
  const selected = d.items.filter((i) => i.selected).length;
  const done = d.added !== undefined;
  if (!d.items.length && !d.worries.length && !d.ideas.length) return null;
  return (
    <Card className="mt-3 overflow-hidden">
      {d.items.length > 0 && (
        <ul className="divide-y divide-border">
          {d.items.map((it, i) => (
            <li key={i}>
              <label className={cn("flex items-start gap-3 px-4 py-3", !done && "cursor-pointer hover:bg-surface-2")}>
                <input
                  type="checkbox"
                  className="mt-0.5 w-4 h-4 accent-[var(--primary)]"
                  checked={it.selected}
                  disabled={done}
                  onChange={() => onToggle(msg.id, i)}
                />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", it.selected ? "text-fg" : "text-fg-subtle line-through")}>{it.text}</span>
                  {(it.dueAt || it.minutes) && (
                    <span className="block text-xs text-fg-subtle mt-0.5">
                      {it.dueAt ? formatDue(it.dueAt) : ""}
                      {it.dueAt && it.minutes ? " · " : ""}
                      {it.minutes ? `${it.minutes} min` : ""}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {(d.worries.length > 0 || d.ideas.length > 0) && (
        <div className={cn("px-4 py-3 space-y-3 bg-bg-subtle", d.items.length > 0 && "border-t border-border")}>
          {d.worries.length > 0 && <Notes title="On your mind" items={d.worries} />}
          {d.ideas.length > 0 && <Notes title="Ideas" items={d.ideas} />}
        </div>
      )}
      {d.items.length > 0 && (
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-border">
          {done ? (
            <>
              <span className="flex items-center gap-1.5 text-sm text-success mr-auto">
                <Check className="w-4 h-4" /> Added {d.added} task{d.added === 1 ? "" : "s"}
              </span>
              <Button size="sm" onClick={onOpenTasks}>
                View tasks
              </Button>
            </>
          ) : (
            <Button size="sm" variant="primary" disabled={selected === 0} onClick={() => onAdd(msg)}>
              Add {selected} task{selected === 1 ? "" : "s"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function Notes({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-xs font-medium text-fg-subtle uppercase tracking-wider mb-1">{title}</p>
      <ul className="space-y-1">
        {items.map((w, i) => (
          <li key={i} className="text-sm text-fg-muted">
            {w}
          </li>
        ))}
      </ul>
    </div>
  );
}
