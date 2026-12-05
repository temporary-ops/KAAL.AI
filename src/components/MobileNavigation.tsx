import { useState } from "react";
import { NavLink } from "react-router";
import {
  Archive,
  BarChart3,
  Bell,
  Bookmark,
  CalendarDays,
  CircleHelp,
  History,
  LineChart,
  ListTodo,
  Menu,
  MessageCircle,
  Moon,
  NotebookPen,
  Settings,
  Timer,
  User,
  X,
  Zap,
} from "lucide-react";
import { cn } from "./kit";

const TABS = [
  { to: "/dashboard", label: "KAAL", icon: MessageCircle },
  { to: "/tasks", label: "Tasks", icon: ListTodo },
  { to: "/focus", label: "Focus", icon: Timer },
  { to: "/energy", label: "Energy", icon: Zap },
];

const MORE = [
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/agent", label: "Brain dump", icon: NotebookPen },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/backlog", label: "Backlog", icon: Archive },
  { to: "/timeline", label: "Timeline", icon: History },
  { to: "/insights", label: "Weekly insights", icon: LineChart },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/checkout", label: "Daily checkout", icon: Moon },
  { to: "/save-states", label: "Save states", icon: Bookmark },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/help", label: "Help", icon: CircleHelp },
];

/** Bottom tab bar on small screens, with a sheet for everything else. */
export function MobileNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-bg border-t border-border flex justify-around px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        {TABS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 min-w-16 h-12 rounded-xl text-[11px] font-medium",
                isActive ? "text-fg" : "text-fg-subtle",
              )
            }
          >
            <Icon className="w-5 h-5" strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
        <button
          onClick={() => setOpen(true)}
          aria-label="More"
          className="flex flex-col items-center justify-center gap-0.5 min-w-16 h-12 rounded-xl text-[11px] font-medium text-fg-subtle"
        >
          <Menu className="w-5 h-5" strokeWidth={1.75} />
          More
        </button>
      </nav>

      {open && (
        <div className="md:hidden fixed inset-0 z-50 bg-overlay animate-fade-in" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            className="absolute bottom-0 inset-x-0 bg-surface border-t border-border rounded-t-3xl p-4 pb-8 max-h-[80vh] overflow-y-auto animate-rise"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-sm font-semibold text-fg">More</span>
              <button onClick={() => setOpen(false)} aria-label="Close" className="w-9 h-9 rounded-lg flex items-center justify-center text-fg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {MORE.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn("flex items-center gap-3 h-12 px-3 rounded-xl text-sm", isActive ? "bg-surface-2 text-fg font-medium" : "text-fg-muted")
                  }
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  {label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
