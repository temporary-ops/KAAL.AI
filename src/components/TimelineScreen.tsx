import { useState, useEffect } from "react";
import { 
  ChevronLeft, 
  ChevronRight, 
  History,
  TrendingUp,
  Minus,
  FileText,
  Brain,
  CheckCircle2,
  Trash2,
  PlusCircle,
  Clock
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { getTimelineEvents, TimelineEvent } from "../services/timeline-service";
import { supabase } from "../services/supabase-client";

interface TimelineEntry {
  id: string;
  day: string;
  date: string;
  score: number;
  tasks: number;
  deepWork: string;
  type: "full" | "medium" | "minimal";
  milestone?: {
    title: string;
    description: string;
    time: string;
    tag: string;
  };
  description?: string;
  opacity: number;
  dotSize: "large" | "medium" | "small";
}

export function TimelineScreen() {
  const { user } = useAuth();
  const currentMonth = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  
  // Load timeline events
  useEffect(() => {
    if (user) {
      const events = getTimelineEvents(user.id);
      setTimelineEvents(events);
    }
  }, [user]);
  
  // Real day-by-day history from the local database (last 14 days with activity)
  const [timelineEntries, setTimelineEntries] = useState<TimelineEntry[]>([]);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    buildDailyEntries(user.id).then((entries) => !cancelled && setTimelineEntries(entries));
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <div className="flex-1 overflow-y-auto p-10 scroll-smooth">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Title + Month Navigation */}
        <div className="flex justify-between items-end">
          <div>
            <h2 
              className="text-5xl font-medium tracking-tight leading-tight"
              style={{

                color: "var(--fg)",
                animation: "settle 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) forwards"
              }}
            >
              Activity <span className="" style={{ color: "var(--fg-muted)" }}>Timeline.</span>
            </h2>
            <p 
              className="mt-3 text-lg font-light tracking-wide max-w-lg opacity-0"
              style={{ 
                color: "var(--fg-muted)",
                animation: "fadeInUp 0.8s ease-out 0.2s forwards"
              }}
            >
              Track all your task activities and milestones.
            </p>
          </div>

          {/* Month Navigation */}
          <div 
            className="flex gap-3 items-center p-2 rounded-2xl border shadow-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <button 
              className="w-10 h-10 flex items-center justify-center rounded-xl transition-all"
              style={{ color: "var(--fg-muted)" }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--surface)";
                e.currentTarget.style.color = "var(--fg)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
                e.currentTarget.style.color = "var(--fg-muted)";
              }}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            
            <div 
              className="px-4 font-medium text-lg min-w-[140px] text-center"
              style={{ color: "var(--fg)" }}
            >
              {currentMonth}
            </div>
            
            <button 
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-surface shadow-sm transition-all"
              style={{ color: "var(--fg)" }}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Timeline Events - Recent Activity */}
        {timelineEvents.length > 0 && (
          <div 
            className="rounded-3xl p-8 border relative overflow-hidden opacity-0"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-md)",
              animation: "fadeInUp 0.8s ease-out 0.5s forwards"
            }}
          >
            {/* Blur Orbs */}
            <div 
              className="absolute -top-20 -right-20 w-80 h-80 rounded-full pointer-events-none"
              style={{ 
                backgroundColor: "var(--accent-soft)",
                filter: "blur(80px)",
                opacity: 0.3
              }}
            />
            
            <div className="relative z-10">
              <h3 
                className="text-2xl  font-medium flex items-center gap-3 mb-6"
                style={{ color: "var(--fg)" }}
              >
                <History className="w-7 h-7" style={{ color: "var(--fg-muted)" }} />
                Recent Activity
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {timelineEvents.slice(0, 9).map((event) => (
                  <TimelineEventCard key={event.id} event={event} />
                ))}
              </div>

              {timelineEvents.length > 9 && (
                <button 
                  className="mt-5 w-full py-2.5 rounded-xl border transition-all text-sm font-medium"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--fg-muted)"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "var(--surface)";
                    e.currentTarget.style.color = "var(--fg)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "var(--surface)";
                    e.currentTarget.style.color = "var(--fg-muted)";
                  }}
                >
                  View All {timelineEvents.length} Events
                </button>
              )}
            </div>
          </div>
        )}

        {/* Timeline Panel */}
        <div 
          className="rounded-3xl p-10 border relative overflow-hidden opacity-0"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-md)",
            animation: "fadeInUp 0.8s ease-out 0.7s forwards"
          }}
        >
          {/* Blur Orbs */}
          <div 
            className="absolute top-0 right-0 w-64 h-64 rounded-full pointer-events-none"
            style={{ 
              backgroundColor: "var(--surface-2)",
              filter: "blur(80px)",
              opacity: 0.4
            }}
          />
          <div 
            className="absolute bottom-0 left-0 w-96 h-96 rounded-full pointer-events-none"
            style={{ 
              backgroundColor: "var(--surface-2)",
              filter: "blur(100px)",
              opacity: 0.4
            }}
          />

          {/* Header */}
          <div className="flex items-center justify-between mb-12 relative z-10">
            <h3 
              className="text-xl  font-medium flex items-center gap-2"
              style={{ color: "var(--fg)" }}
            >
              <History className="w-6 h-6" style={{ color: "var(--fg-muted)" }} />
              History Log
            </h3>

            <div className="flex gap-4 text-xs font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
              <span className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-success"></div>
                High Productivity
              </span>
              <span className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-warning"></div>
                Moderate
              </span>
            </div>
          </div>

          {/* Timeline */}
          <div className="relative pl-8 pr-4 pb-4 max-h-[800px] overflow-y-auto scroll-smooth" style={{ scrollbarWidth: "thin", scrollbarColor: "var(--fg-subtle) var(--fg-subtle)" }}>
            {/* Vertical Line */}
            <div 
              className="absolute top-4 bottom-10 w-[2px] z-0"
              style={{
                left: "139px",
                background: "var(--border)"
              }}
            />

            {/* Timeline Entries */}
            <div className="space-y-14">
              {timelineEntries.length === 0 && (
                <p className="py-8 text-sm text-center" style={{ color: "var(--fg-muted)" }}>
                  Your history fills in as you complete tasks and focus sessions.
                </p>
              )}
              {timelineEntries.map((entry) => (
                <TimelineItem key={entry.id} entry={entry} />
              ))}
            </div>
          </div>
        </div>

        <div className="h-24"></div>
      </div>
    </div>
  );
}

interface TimelineEventCardProps {
  event: TimelineEvent;
}

function TimelineEventCard({ event }: TimelineEventCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const getEventIcon = (type: TimelineEvent['type']) => {
    switch (type) {
      case 'task_created':
        return <PlusCircle className="w-3.5 h-3.5" />;
      case 'task_completed':
        return <CheckCircle2 className="w-3.5 h-3.5" />;
      case 'task_deleted':
        return <Trash2 className="w-3.5 h-3.5" />;
      case 'milestone':
        return <Brain className="w-3.5 h-3.5" />;
      default:
        return <FileText className="w-3.5 h-3.5" />;
    }
  };

  const getEventColor = (type: TimelineEvent['type']) => {
    switch (type) {
      case 'task_created':
        return { bg: 'var(--fg-subtle)', text: 'var(--accent)', border: 'color-mix(in srgb, var(--accent) 30%, transparent)' };
      case 'task_completed':
        return { bg: 'color-mix(in srgb, var(--success) 30%, transparent)', text: 'var(--success)', border: 'color-mix(in srgb, var(--success) 30%, transparent)' };
      case 'task_deleted':
        return { bg: 'var(--border)', text: 'var(--danger)', border: 'color-mix(in srgb, var(--danger) 30%, transparent)' };
      case 'milestone':
        return { bg: 'var(--border)', text: 'var(--accent)', border: 'color-mix(in srgb, var(--accent) 30%, transparent)' };
      default:
        return { bg: 'var(--border)', text: 'var(--border-strong)', border: 'var(--border-strong)' };
    }
  };

  const color = getEventColor(event.type);

  return (
    <div
      className="group p-3.5 rounded-xl border transition-all duration-300 cursor-pointer relative"
      style={{
        backgroundColor: isHovered ? "var(--surface)" : "var(--surface)",
        borderColor: isHovered ? color.border : "var(--border)",
        boxShadow: isHovered ? "0 6px 12px -2px rgba(0,0,0,0.08)" : "0 1px 2px 0 rgba(0,0,0,0.04)",
        transform: isHovered ? "translateY(-1px)" : "translateY(0)"
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Refraction Border Effect */}
      <div 
        className="absolute inset-0 rounded-xl opacity-80 pointer-events-none"
        style={{
          padding: "1px",
          background: "var(--surface)",
          WebkitMask: "linear-gradient(var(--surface) 0 0) content-box, linear-gradient(var(--surface) 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude"
        }}
      />

      <div className="flex items-start gap-2.5 relative z-10">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform duration-300"
          style={{ 
            backgroundColor: color.bg, 
            color: color.text,
            transform: isHovered ? "scale(1.05)" : "scale(1)"
          }}
        >
          {getEventIcon(event.type)}
        </div>
        
        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-xs truncate leading-tight mb-0.5" style={{ color: "var(--fg)" }}>
            {event.title}
          </h4>
          {event.description && (
            <p className="text-[11px] line-clamp-1 mb-1.5" style={{ color: "var(--fg-muted)", lineHeight: "1.4" }}>
              {event.description}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-medium" style={{ color: "var(--fg-subtle)" }}>
              {event.day}, {event.date}
            </span>
            {event.metadata?.priority && (
              <span 
                className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: event.metadata.priority === 'urgent' ? 'var(--danger-soft)' :
                                   event.metadata.priority === 'high' ? 'var(--warning-soft)' :
                                   event.metadata.priority === 'medium' ? 'var(--accent-soft)' :
                                   'var(--fg-subtle)',
                  color: event.metadata.priority === 'urgent' ? 'var(--danger)' :
                         event.metadata.priority === 'high' ? 'var(--warning)' :
                         event.metadata.priority === 'medium' ? 'var(--accent)' :
                         'var(--fg-muted)'
                }}
              >
                {event.metadata.priority}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface TimelineItemProps {
  entry: TimelineEntry;
}

function TimelineItem({ entry }: TimelineItemProps) {
  const [isHovered, setIsHovered] = useState(false);

  const getScoreColor = (score: number) => {
    if (score >= 80) return { bg: "var(--success)", light: "var(--success)", text: "var(--success)" };
    return { bg: "var(--warning)", light: "var(--warning)", text: "var(--warning)" };
  };

  const scoreColor = getScoreColor(entry.score);
  const isDayMuted = entry.day === "Fri" || entry.day === "Thu";

  return (
    <div 
      className="flex group relative z-10"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ opacity: entry.opacity }}
    >
      {/* Date Column */}
      <div className="w-[120px] pr-10 text-right pt-2 flex flex-col items-end">
        <span 
          className="block text-2xl font-medium"
          style={{ 

            color: isDayMuted ? "var(--fg-muted)" : "var(--fg)"
          }}
        >
          {entry.day}
        </span>
        <span 
          className="block text-xs font-bold tracking-widest uppercase mt-0.5"
          style={{ color: isDayMuted ? "var(--fg-muted)" : "var(--fg-muted)" }}
        >
          {entry.date}
        </span>
      </div>

      {/* Content */}
      <div className="relative flex-1">
        {/* Timeline Dot */}
        <div 
          className="absolute top-3 z-20 rounded-full border transition-transform duration-300"
          style={{
            left: entry.dotSize === "large" ? "-9px" : "-7px",
            width: entry.dotSize === "large" ? "20px" : "16px",
            height: entry.dotSize === "large" ? "20px" : "16px",
            backgroundColor: entry.dotSize === "large" ? "var(--surface)" : "var(--surface-3)",
            borderWidth: entry.dotSize === "large" ? "4px" : "2px",
            borderColor: entry.dotSize === "large" ? "var(--border)" : "var(--border)",
            boxShadow: entry.dotSize === "large" ? "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)" : "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
            transform: isHovered ? "scale(1.1)" : "scale(1)"
          }}
        />

        {/* Content Cards */}
        <div 
          className="ml-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-start transition-opacity"
          style={{ 
            opacity: isHovered ? 1 : (entry.type === "full" ? 1 : entry.opacity)
          }}
        >
          {/* Full Type */}
          {entry.type === "full" && (
            <>
              <ProductivityCard 
                score={entry.score}
                tasks={entry.tasks}
                deepWork={entry.deepWork}
                scoreColor={scoreColor}
              />
              {entry.milestone && (
                <MilestoneCard milestone={entry.milestone} isHovered={isHovered} />
              )}
            </>
          )}

          {/* Medium Type */}
          {entry.type === "medium" && (
            <>
              <ProductivityCard 
                score={entry.score}
                tasks={entry.tasks}
                deepWork={entry.deepWork}
                scoreColor={scoreColor}
                muted
              />
              <SimpleEventCard 
                title="Documentation Day"
                description={entry.description || ""}
              />
            </>
          )}

          {/* Minimal Type */}
          {entry.type === "minimal" && (
            <div className="col-span-12 p-5 rounded-2xl border flex items-center justify-between" style={{ backgroundColor: "transparent", borderColor: "var(--border)" }}>
              <div className="flex items-center gap-4">
                <span className="text-2xl font-serif" style={{ color: "var(--fg)" }}>{entry.score}%</span>
                <div className="h-8 w-px bg-surface-3"></div>
                <p className="text-sm" style={{ color: "var(--fg-muted)" }}>{entry.description}</p>
              </div>
              <button className="text-xs font-bold uppercase tracking-wider hover:text-fg transition-colors" style={{ color: "var(--fg-muted)" }}>
                Expand Details
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ProductivityCardProps {
  score: number;
  tasks: number;
  deepWork: string;
  scoreColor: { bg: string; light: string; text: string };
  muted?: boolean;
}

function ProductivityCard({ score, tasks, deepWork, scoreColor, muted }: ProductivityCardProps) {
  return (
    <div 
      className="col-span-12 md:col-span-4 p-6 rounded-2xl border shadow-sm flex flex-col justify-between h-full transition-all duration-300"
      style={{
        backgroundColor: muted ? "var(--surface)" : "var(--surface)",
        borderColor: muted ? "var(--border)" : "var(--border)",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = "0 1px 2px 0 rgba(0, 0, 0, 0.05)";
      }}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="flex flex-col">
          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            Productivity Score
          </span>
          <span 
            className="text-3xl font-bold mt-1"
            style={{ 

              color: muted ? "var(--fg-muted)" : "var(--fg)"
            }}
          >
            {score}%
          </span>
        </div>
        <div 
          className="w-8 h-8 rounded-full flex items-center justify-center border"
          style={{ 
            backgroundColor: scoreColor.light,
            color: scoreColor.text,
            borderColor: scoreColor.text + "33"
          }}
        >
          {score >= 80 ? <TrendingUp className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
        </div>
      </div>

      <div className="w-full bg-surface-3 rounded-full h-1">
        <div 
          className="h-1 rounded-full transition-all duration-500"
          style={{ 
            width: `${score}%`,
            backgroundColor: scoreColor.bg
          }}
        ></div>
      </div>

      <div className="mt-3 flex gap-4 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
        <span>{tasks} Tasks Done</span>
        <span>•</span>
        <span>{deepWork} Deep Work</span>
      </div>
    </div>
  );
}

interface MilestoneCardProps {
  milestone: {
    title: string;
    description: string;
    time: string;
    tag: string;
  };
  isHovered: boolean;
}

function MilestoneCard({ milestone, isHovered }: MilestoneCardProps) {
  return (
    <div 
      className="col-span-12 md:col-span-8 p-0.5 rounded-2xl relative overflow-hidden transition-transform duration-500"
      style={{
        background: "var(--surface)",
        boxShadow: "var(--shadow-md)",
        transform: isHovered ? "translateY(-4px)" : "translateY(0)"
      }}
    >
      {/* Shimmer Effect */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: "var(--surface)",
          opacity: isHovered ? 1 : 0,
          animation: isHovered ? "shimmer 3s infinite" : "none"
        }}
      />

      <div 
        className="p-6 rounded-[14px] h-full flex flex-col justify-center relative overflow-hidden"
        style={{
          backgroundColor: "var(--surface)",
        }}
      >
        {/* Purple Blur */}
        <div 
          className="absolute -right-10 -top-10 w-40 h-40 rounded-full mix-blend-multiply"
          style={{ 
            backgroundColor: "var(--accent-soft)",
            filter: "blur(48px)",
            opacity: 0.3
          }}
        />

        <div className="flex justify-between items-start mb-2 relative z-10">
          <span 
            className="px-2 py-1 rounded text-[10px] font-bold border uppercase tracking-wider"
            style={{
              backgroundColor: "var(--surface)",
              color: "var(--accent)",
              borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)"
            }}
          >
            {milestone.tag}
          </span>
          <span 
            className="text-xs "
            style={{ 
              color: "var(--fg-muted)",

            }}
          >
            {milestone.time}
          </span>
        </div>

        <h4 className="font-bold text-lg mb-1 relative z-10" style={{ color: "var(--fg)" }}>
          {milestone.title}
        </h4>
        <p 
          className="text-sm relative z-10 line-clamp-2"
          style={{ color: "var(--fg-muted)" }}
        >
          {milestone.description}
        </p>
      </div>
    </div>
  );
}

interface SimpleEventCardProps {
  title: string;
  description: string;
}

function SimpleEventCard({ title, description }: SimpleEventCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div 
      className="col-span-12 md:col-span-8 rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer relative"
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        boxShadow: "var(--shadow-md)"
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Refraction Border Effect */}
      <div 
        className="absolute inset-0 rounded-2xl opacity-80 pointer-events-none"
        style={{
          padding: "1px",
          background: "var(--surface)",
          WebkitMask: "linear-gradient(var(--surface) 0 0) content-box, linear-gradient(var(--surface) 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude"
        }}
      />

      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-2">
          <div 
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: "var(--surface-2)", color: "var(--accent)" }}
          >
            <FileText className="w-4 h-4" />
          </div>
          <h4 
            className="font-semibold text-lg group-hover:text-accent transition-colors"
            style={{ 

              color: "var(--fg)" 
            }}
          >
            {title}
          </h4>
        </div>

        <p 
          className="text-sm font-light ml-12"
          style={{ color: "var(--fg-muted)" }}
        >
          {description}
        </p>
      </div>
    </div>
  );
}

/** Summarise each recent day from completed tasks and focus sessions. */
async function buildDailyEntries(userId: string): Promise<TimelineEntry[]> {
  const since = Date.now() - 14 * 86_400_000;
  const [{ data: tasks }, { data: sessions }] = await Promise.all([
    supabase.from("tasks").select("title, completed_at, updated_at, status").eq("user_id", userId).eq("status", "completed"),
    supabase.from("focus_sessions").select("start_time, actual_duration, planned_duration, status").eq("user_id", userId),
  ]);
  const days = new Map<string, { date: Date; done: string[]; focusMin: number }>();
  const bucket = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    const k = d.toDateString();
    if (!days.has(k)) days.set(k, { date: d, done: [], focusMin: 0 });
    return days.get(k)!;
  };
  for (const t of tasks ?? []) {
    const at = Date.parse(t.completed_at ?? t.updated_at);
    if (!Number.isNaN(at) && at >= since) bucket(at).done.push(t.title);
  }
  for (const s of sessions ?? []) {
    const at = typeof s.start_time === "number" ? s.start_time : Date.parse(s.start_time);
    if (Number.isNaN(at) || at < since || s.status !== "completed") continue;
    bucket(at).focusMin += (s.actual_duration ?? s.planned_duration ?? 0) / 60000;
  }
  return [...days.values()]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .map((d, i) => {
      const score = Math.min(100, Math.round(d.done.length * 12 + d.focusMin / 3));
      const big = d.done.length >= 5 || d.focusMin >= 180;
      return {
        id: d.date.toISOString(),
        day: d.date.toLocaleDateString(undefined, { weekday: "short" }),
        date: d.date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        score,
        tasks: d.done.length,
        deepWork: `${(d.focusMin / 60).toFixed(1)}h`,
        type: big ? "full" : d.done.length >= 2 ? "medium" : "minimal",
        ...(big
          ? {
              milestone: {
                title: d.done.length >= 5 ? `${d.done.length} tasks done` : "Deep work day",
                description: d.done.slice(0, 3).join(" · ") || `${Math.round(d.focusMin)} minutes of focus`,
                time: "",
                tag: "Strong day",
              },
            }
          : { description: d.done.slice(0, 2).join(" · ") || `${Math.round(d.focusMin)} minutes of focus` }),
        opacity: Math.max(0.5, 1 - i * 0.08),
        dotSize: big ? "large" : d.done.length >= 2 ? "medium" : "small",
      } as TimelineEntry;
    });
}
