import { useState } from "react";
import { 
  X, 
  Clock, 
  Edit,
  Zap,
  MoreHorizontal
} from "lucide-react";

interface FocusSessionPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onStartSession?: () => void;
  onDeleteEvent?: () => void;
  sessionData?: SessionData;
  eventId?: string;
}

export interface SessionData {
  title: string;
  startTime: string;
  endTime: string;
  duration: number;
  type: "focus" | "meeting" | "break";
  participant?: {
    name: string;
    initials: string;
    type: "solo" | "group";
  };
  intentions?: string;
}

interface PrepTask {
  id: string;
  text: string;
  completed: boolean;
}

export function FocusSessionPanel({ 
  isOpen, 
  onClose, 
  onStartSession,
  onDeleteEvent,
  sessionData = {
    title: "Deep Work Context",
    startTime: "10:00 AM",
    endTime: "11:30 AM",
    duration: 90,
    type: "focus",
    participant: {
      name: "Solo Focus",
      initials: "JS",
      type: "solo"
    },
    intentions: "Goal: Finalize the primary component library for the mobile dashboard. Focus on accessibility contrast ratios."
  }
}: FocusSessionPanelProps) {
  const [prepTasks, setPrepTasks] = useState<PrepTask[]>([
    { id: "1", text: "Silence all Slack notifications", completed: false },
    { id: "2", text: "Review previous session notes", completed: true },
    { id: "3", text: "Open Figma design tokens file", completed: false },
  ]);

  if (!isOpen) return null;

  const toggleTask = (taskId: string) => {
    setPrepTasks(prepTasks.map(task => 
      task.id === taskId ? { ...task, completed: !task.completed } : task
    ));
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-40"
        style={{
          backgroundColor: "var(--surface-2)",
        }}
        onClick={onClose}
      />

      {/* Side Panel */}
      <div 
        className="fixed top-0 right-0 h-full w-full max-w-md z-50"
        style={{
          animation: "slideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1)"
        }}
      >
        <div 
          className="h-full flex flex-col relative overflow-hidden shadow-2xl"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-md)"
          }}
        >
          {/* Top Gradient Bar */}
          <div 
            className="absolute top-0 left-0 w-full h-1.5 opacity-80"
            style={{
              background: "var(--accent)"
            }}
          />

          {/* Header */}
          <div className="px-8 pt-12 pb-6 shrink-0">
            <div className="flex justify-between items-start mb-4">
              <div className="flex flex-col gap-1">
                <span 
                  className="inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    color: "var(--accent)",
                    borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)"
                  }}
                >
                  Focus Block
                </span>
                <h2 
                  className="text-3xl font-bold tracking-tight"
                  style={{ 

                    color: "var(--fg)"
                  }}
                >
                  {sessionData.title}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full hover:bg-surface transition-colors"
                style={{ color: "var(--fg-muted)" }}
                onMouseEnter={(e) => e.currentTarget.style.color = "var(--fg)"}
                onMouseLeave={(e) => e.currentTarget.style.color = "var(--fg-muted)"}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div 
              className="flex items-center gap-3 text-sm font-medium"
              style={{ color: "var(--fg-muted)" }}
            >
              <Clock className="w-4.5 h-4.5" />
              <span>{sessionData.startTime} — {sessionData.endTime}</span>
              <span 
                className="w-1 h-1 rounded-full"
                style={{ backgroundColor: "var(--surface-3)" }}
              />
              <span>{sessionData.duration} min</span>
            </div>
          </div>

          {/* Scrollable Content */}
          <div 
            className="flex-1 overflow-y-auto px-8 space-y-8 pb-10"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {/* Daily Flow Context */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 
                  className="text-xs font-bold uppercase tracking-[0.1em]"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Daily Flow Context
                </h3>
                <span 
                  className="text-[10px] font-bold px-2 py-0.5 rounded border"
                  style={{
                    color: "var(--success)",
                    backgroundColor: "var(--surface-2)",
                    borderColor: "color-mix(in srgb, var(--success) 30%, transparent)"
                  }}
                >
                  High Recovery Zone
                </span>
              </div>

              <div 
                className="border rounded-2xl p-5 space-y-6"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                <div className="space-y-3">
                  <div 
                    className="flex justify-between text-[10px] font-bold uppercase tracking-widest"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    <span>Morning Routine</span>
                    <span style={{ color: "var(--fg)" }}>This Session</span>
                    <span>Deep Work 2</span>
                  </div>

                  <div 
                    className="h-4 rounded-full flex overflow-hidden p-0.5 ring-1"
                    style={{
                      backgroundColor: "var(--surface-2)",
                      '--tw-ring-color': "var(--fg-subtle)"
                    }}
                  >
                    <div 
                      className="h-full rounded-l-full"
                      style={{ 
                        backgroundColor: "var(--accent-soft)",
                        width: "20%"
                      }}
                    />
                    <div className="h-full bg-transparent w-[2%]" />
                    <div 
                      className="h-full rounded-md shadow-lg"
                      style={{ 
                        backgroundColor: "var(--accent)",
                        width: "45%",
                        boxShadow: "var(--shadow-sm)"
                      }}
                    />
                    <div className="h-full bg-transparent w-[3%]" />
                    <div 
                      className="h-full rounded-r-full"
                      style={{ 
                        backgroundColor: "var(--accent-soft)",
                        width: "30%"
                      }}
                    />
                  </div>

                  <p 
                    className="text-[11px] leading-relaxed "
                    style={{ color: "var(--fg-muted)" }}
                  >
                    This 90-minute block is situated in your peak cognitive window. Avoid meetings immediately following to preserve momentum.
                  </p>
                </div>
              </div>
            </section>

            {/* Session Focus */}
            <section className="space-y-3">
              <h3 
                className="text-xs font-bold uppercase tracking-[0.1em]"
                style={{ color: "var(--fg-muted)" }}
              >
                Session Focus
              </h3>
              <div 
                className="flex items-center gap-3 p-3 border rounded-xl"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                <div 
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 shadow-sm"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                    '--tw-ring-color': "var(--primary-fg)"
                  }}
                >
                  {sessionData.participant?.initials}
                </div>
                <div className="flex-1">
                  <p 
                    className="text-xs font-bold"
                    style={{ color: "var(--fg)" }}
                  >
                    {sessionData.participant?.name}
                  </p>
                  <p 
                    className="text-[10px]"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    Private session
                  </p>
                </div>
                <button 
                  className="transition-colors"
                  style={{ color: "var(--fg-muted)" }}
                  onMouseEnter={(e) => e.currentTarget.style.color = "var(--fg)"}
                  onMouseLeave={(e) => e.currentTarget.style.color = "var(--fg-muted)"}
                >
                  <Edit className="w-4.5 h-4.5" />
                </button>
              </div>
            </section>

            {/* Preparation Checklist */}
            <section className="space-y-4">
              <div className="flex justify-between items-center">
                <h3 
                  className="text-xs font-bold uppercase tracking-[0.1em]"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Preparation
                </h3>
                <button 
                  className="text-[10px] font-bold hover:underline"
                  style={{ color: "var(--fg)" }}
                >
                  Add Task
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {prepTasks.map((task) => (
                  <label
                    key={task.id}
                    className="flex items-center gap-3 group cursor-pointer py-1.5"
                    style={{ borderBottom: "1px solid var(--border)" }}
                  >
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => toggleTask(task.id)}
                      className="shrink-0 appearance-none w-[1.15rem] h-[1.15rem] rounded-full border-[1.5px] cursor-pointer relative transition-all"
                      style={{
                        borderColor: task.completed ? "var(--fg)" : "var(--border)",
                        backgroundColor: task.completed ? "var(--primary)" : "transparent"
                      }}
                    />
                    <span 
                      className={`text-xs transition-colors ${
                        task.completed ? "line-through opacity-50" : ""
                      }`}
                      style={{ 
                        color: task.completed ? "var(--fg-muted)" : "var(--fg-muted)"
                      }}
                      onMouseEnter={(e) => {
                        if (!task.completed) e.currentTarget.style.color = "var(--fg)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.color = "var(--fg-muted)";
                      }}
                    >
                      {task.text}
                    </span>
                  </label>
                ))}
              </div>
            </section>

            {/* Intentions */}
            <section className="space-y-3">
              <h3 
                className="text-xs font-bold uppercase tracking-[0.1em]"
                style={{ color: "var(--fg-muted)" }}
              >
                Intentions
              </h3>
              <div 
                className="p-4 border rounded-2xl"
                style={{
                  backgroundColor: "var(--surface-2)",
                  borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)"
                }}
              >
                <p 
                  className="text-xs leading-relaxed font-medium"
                  style={{ color: "var(--accent)" }}
                >
                  {sessionData.intentions}
                </p>
              </div>
            </section>
          </div>

          {/* Footer Actions */}
          <div 
            className="px-8 py-8 border-t shrink-0"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
            }}
          >
            <div className="space-y-4">
              <div className="flex gap-3">
                <button
                  onClick={onStartSession}
                  className="flex-1 py-3 rounded-xl shadow-lg transition-all font-bold tracking-wide text-xs uppercase flex items-center justify-center gap-2 group"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                    boxShadow: "var(--shadow-sm)"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = "0 20px 25px -5px rgba(17, 24, 39, 0.3)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = "0 10px 15px -3px rgba(17, 24, 39, 0.2)";
                  }}
                >
                  <Zap className="w-4 h-4" />
                  Start Session
                </button>
                <button 
                  className="w-12 h-12 flex items-center justify-center rounded-xl border shadow-sm transition-all"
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
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>

              <div className="flex justify-between items-center px-1">
                {onDeleteEvent && (
                  <button 
                    onClick={onDeleteEvent}
                    className="text-[10px] font-bold uppercase tracking-widest transition-colors"
                    style={{ color: "var(--fg-muted)" }}
                    onMouseEnter={(e) => e.currentTarget.style.color = "var(--danger)"}
                    onMouseLeave={(e) => e.currentTarget.style.color = "var(--fg-muted)"}
                  >
                    Delete Event
                  </button>
                )}
                <span 
                  className="text-[10px] font-medium "
                  style={{ color: "var(--fg-subtle)" }}
                >
                  Synced with Google Calendar
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Custom Checkbox Styles */}
      <style>{`
        @keyframes slideIn {
          from { 
            transform: translateX(100%); 
            opacity: 0; 
          }
          to { 
            transform: translateX(0); 
            opacity: 1; 
          }
        }
        
        input[type="checkbox"]:checked::after {
          content: '✓';
          color: white;
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          font-size: 0.75rem;
          font-weight: bold;
        }

        /* Hide scrollbar */
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
      `}</style>
    </>
  );
}