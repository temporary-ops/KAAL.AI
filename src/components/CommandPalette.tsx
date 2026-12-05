import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router";
import {
  Search,
  Grid3x3,
  CheckCircle,
  User,
  Settings,
  Zap,
  Clock,
  Command,
  CornerDownLeft,
  Archive,
  BarChart2,
  Bell,
  Bookmark,
  Brain,
  Calendar,
  FolderKanban,
  HelpCircle,
  History,
  Inbox,
  LineChart,
  Moon,
  Plug,
  Users,
} from "lucide-react";
import { toast } from "sonner";

interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  action: () => void;
  category: "navigation" | "action";
  keywords?: string[];
}

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const commands: CommandItem[] = [
    // Quick Actions
    {
      id: "action-focus",
      label: "Start Focus Session",
      description: "Enter deep work mode",
      icon: <Zap className="w-4 h-4" />,
      action: () => navigate("/focus"),
      category: "action",
      keywords: ["focus", "deep work", "session", "start", "timer"],
    },
    // Navigation
    {
      id: "nav-home",
      label: "Home Dashboard",
      description: "Main overview",
      icon: <Grid3x3 className="w-4 h-4" />,
      action: () => navigate("/dashboard"),
      category: "navigation",
      keywords: ["home", "dashboard", "overview"],
    },
    {
      id: "nav-tasks",
      label: "Tasks",
      description: "Manage active tasks",
      icon: <CheckCircle className="w-4 h-4" />,
      action: () => navigate("/tasks"),
      category: "navigation",
      keywords: ["tasks", "todo", "checklist"],
    },
    {
      id: "nav-focus",
      label: "Focus Session",
      description: "Deep work timer",
      icon: <Clock className="w-4 h-4" />,
      action: () => navigate("/focus"),
      category: "navigation",
      keywords: ["focus", "session", "deep work", "timer"],
    },
    {
      id: "nav-profile",
      label: "Profile",
      description: "User settings",
      icon: <User className="w-4 h-4" />,
      action: () => navigate("/profile"),
      category: "navigation",
      keywords: ["profile", "account", "user"],
    },
    {
      id: "nav-settings",
      label: "Settings",
      description: "App preferences",
      icon: <Settings className="w-4 h-4" />,
      action: () => navigate("/settings"),
      category: "navigation",
      keywords: ["settings", "preferences", "config"],
    },
    {
      id: "nav-analytics",
      label: "Analytics",
      description: "Productivity trends",
      icon: <BarChart2 className="w-4 h-4" />,
      action: () => navigate("/analytics"),
      category: "navigation",
      keywords: ["analytics", "stats", "charts"],
    },
    {
      id: "nav-energy",
      label: "Energy Hub",
      description: "Track energy levels",
      icon: <Zap className="w-4 h-4" />,
      action: () => navigate("/energy"),
      category: "navigation",
      keywords: ["energy", "check-in", "fatigue"],
    },
    {
      id: "nav-agent",
      label: "KAAL Agent",
      description: "Brain dump & AI coach",
      icon: <Brain className="w-4 h-4" />,
      action: () => navigate("/agent"),
      category: "navigation",
      keywords: ["agent", "ai", "brain dump", "coach"],
    },
    {
      id: "nav-calendar",
      label: "Calendar",
      description: "Events & schedule",
      icon: <Calendar className="w-4 h-4" />,
      action: () => navigate("/calendar"),
      category: "navigation",
      keywords: ["calendar", "events", "schedule"],
    },
    {
      id: "nav-reminders",
      label: "Reminders",
      description: "Upcoming reminders",
      icon: <Bell className="w-4 h-4" />,
      action: () => navigate("/reminders"),
      category: "navigation",
      keywords: ["reminders", "alerts"],
    },
    {
      id: "nav-backlog",
      label: "Backlog",
      description: "Someday / later items",
      icon: <Archive className="w-4 h-4" />,
      action: () => navigate("/backlog"),
      category: "navigation",
      keywords: ["backlog", "later", "someday"],
    },
    {
      id: "nav-timeline",
      label: "Timeline",
      description: "Activity history",
      icon: <History className="w-4 h-4" />,
      action: () => navigate("/timeline"),
      category: "navigation",
      keywords: ["timeline", "history", "activity"],
    },
    {
      id: "nav-insights",
      label: "Weekly Insights",
      description: "Weekly report",
      icon: <LineChart className="w-4 h-4" />,
      action: () => navigate("/insights"),
      category: "navigation",
      keywords: ["insights", "weekly", "report"],
    },
    {
      id: "nav-checkout",
      label: "Daily Checkout",
      description: "End-of-day review",
      icon: <Moon className="w-4 h-4" />,
      action: () => navigate("/checkout"),
      category: "navigation",
      keywords: ["checkout", "review", "end of day", "shutdown"],
    },
    {
      id: "nav-save-states",
      label: "Save States",
      description: "Resume where you left off",
      icon: <Bookmark className="w-4 h-4" />,
      action: () => navigate("/save-states"),
      category: "navigation",
      keywords: ["save", "context", "resume"],
    },
    {
      id: "nav-help",
      label: "Help",
      description: "Guides & shortcuts",
      icon: <HelpCircle className="w-4 h-4" />,
      action: () => navigate("/help"),
      category: "navigation",
      keywords: ["help", "support", "shortcuts"],
    },
  ];

  const filteredCommands = query
    ? commands.filter((cmd) => {
        const q = query.toLowerCase();
        return (
          cmd.label.toLowerCase().includes(q) ||
          cmd.description?.toLowerCase().includes(q) ||
          cmd.keywords?.some((k) => k.includes(q))
        );
      })
    : commands;

  const groupedCommands = {
    action: filteredCommands.filter((c) => c.category === "action"),
    navigation: filteredCommands.filter((c) => c.category === "navigation"),
  };

  const flatFiltered = [...groupedCommands.action, ...groupedCommands.navigation];

  // Keyboard shortcut to open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Reset selected index when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current) {
      const selected = listRef.current.querySelector(`[data-index="${selectedIndex}"]`);
      selected?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  const executeCommand = useCallback(
    (cmd: CommandItem) => {
      setIsOpen(false);
      cmd.action();
      toast.success(`Navigated to ${cmd.label}`);
    },
    []
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, flatFiltered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (flatFiltered[selectedIndex]) {
        executeCommand(flatFiltered[selectedIndex]);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]">
      {/* Backdrop */}
      <div
        className="absolute inset-0 transition-opacity duration-200"
        style={{
          backgroundColor: "var(--overlay)",
        }}
        onClick={() => setIsOpen(false)}
      />

      {/* Palette */}
      <div
        className="relative w-full max-w-xl mx-4 rounded-2xl overflow-hidden"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          boxShadow:
            "var(--shadow-md)",
          animation: "commandPaletteIn 0.2s ease-out",
        }}
      >
        {/* Search Input */}
        <div
          className="flex items-center gap-3 px-5 py-4 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <Search className="w-5 h-5 flex-shrink-0" style={{ color: "var(--fg-subtle)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search screens, actions..."
            className="flex-1 bg-transparent outline-none text-[15px]"
            style={{
              color: "var(--fg)",
              fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
            }}
          />
          <kbd
            className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border"
            style={{
              color: "var(--fg-subtle)",
              backgroundColor: "var(--surface-2)",
              borderColor: "var(--border)",
            }}
          >
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="max-h-[50vh] overflow-y-auto py-2 scroll-smooth"
        >
          {flatFiltered.length === 0 && (
            <div className="py-12 text-center">
              <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                No results found for "{query}"
              </p>
            </div>
          )}

          {groupedCommands.action.length > 0 && (
            <>
              <div
                className="px-5 py-2 text-[10px] font-bold uppercase tracking-[0.15em]"
                style={{ color: "var(--fg-subtle)" }}
              >
                Quick Actions
              </div>
              {groupedCommands.action.map((cmd) => {
                const globalIdx = flatFiltered.indexOf(cmd);
                return (
                  <button
                    key={cmd.id}
                    data-index={globalIdx}
                    onClick={() => executeCommand(cmd)}
                    onMouseEnter={() => setSelectedIndex(globalIdx)}
                    className="w-full flex items-center gap-3 px-5 py-3 text-left transition-colors duration-100"
                    style={{
                      backgroundColor:
                        selectedIndex === globalIdx
                          ? "var(--surface-2)"
                          : "transparent",
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor:
                          selectedIndex === globalIdx
                            ? "var(--primary)"
                            : "var(--surface-2)",
                        color:
                          selectedIndex === globalIdx ? "var(--primary-fg)" : "var(--fg-muted)",
                      }}
                    >
                      {cmd.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span
                        className="block text-sm font-medium truncate"
                        style={{ color: "var(--fg)" }}
                      >
                        {cmd.label}
                      </span>
                      {cmd.description && (
                        <span
                          className="block text-xs truncate"
                          style={{ color: "var(--fg-subtle)" }}
                        >
                          {cmd.description}
                        </span>
                      )}
                    </div>
                    {selectedIndex === globalIdx && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <CornerDownLeft
                          className="w-3 h-3"
                          style={{ color: "var(--fg-subtle)" }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </>
          )}

          {groupedCommands.navigation.length > 0 && (
            <>
              <div
                className="px-5 py-2 text-[10px] font-bold uppercase tracking-[0.15em] mt-1"
                style={{ color: "var(--fg-subtle)" }}
              >
                Go To
              </div>
              {groupedCommands.navigation.map((cmd) => {
                const globalIdx = flatFiltered.indexOf(cmd);
                return (
                  <button
                    key={cmd.id}
                    data-index={globalIdx}
                    onClick={() => executeCommand(cmd)}
                    onMouseEnter={() => setSelectedIndex(globalIdx)}
                    className="w-full flex items-center gap-3 px-5 py-3 text-left transition-colors duration-100"
                    style={{
                      backgroundColor:
                        selectedIndex === globalIdx
                          ? "var(--surface-2)"
                          : "transparent",
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor:
                          selectedIndex === globalIdx
                            ? "var(--primary)"
                            : "var(--surface-2)",
                        color:
                          selectedIndex === globalIdx ? "var(--primary-fg)" : "var(--fg-muted)",
                      }}
                    >
                      {cmd.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span
                        className="block text-sm font-medium truncate"
                        style={{ color: "var(--fg)" }}
                      >
                        {cmd.label}
                      </span>
                      {cmd.description && (
                        <span
                          className="block text-xs truncate"
                          style={{ color: "var(--fg-subtle)" }}
                        >
                          {cmd.description}
                        </span>
                      )}
                    </div>
                    {selectedIndex === globalIdx && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <CornerDownLeft
                          className="w-3 h-3"
                          style={{ color: "var(--fg-subtle)" }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
        >
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1">
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                style={{
                  color: "var(--fg-subtle)",
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                &uarr;
              </kbd>
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                style={{
                  color: "var(--fg-subtle)",
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                &darr;
              </kbd>
              <span className="text-[10px] ml-1" style={{ color: "var(--fg-subtle)" }}>
                Navigate
              </span>
            </div>
            <div className="flex items-center gap-1">
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                style={{
                  color: "var(--fg-subtle)",
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                &crarr;
              </kbd>
              <span className="text-[10px] ml-1" style={{ color: "var(--fg-subtle)" }}>
                Select
              </span>
            </div>
          </div>
          <span className="text-[10px]" style={{ color: "var(--fg-subtle)" }}>
            {flatFiltered.length} result{flatFiltered.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      <style>{`
        @keyframes commandPaletteIn {
          0% {
            opacity: 0;
            transform: scale(0.96) translateY(-8px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
