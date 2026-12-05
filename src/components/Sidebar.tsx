/**
 * App sidebar: the assistant first, then the tools, then everything else.
 * Collapses to an icon rail (remembered between launches).
 */

import { useEffect, useState, type ElementType } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import {
  Archive,
  BarChart3,
  Bell,
  Bookmark,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  History,
  LineChart,
  ListTodo,
  Moon,
  NotebookPen,
  PanelLeft,
  Search,
  Settings,
  SquarePen,
  Timer,
  Zap,
} from "lucide-react";
import { useProfile } from "../context/ProfileContext";
import { cn, Kbd } from "./kit";

interface Item {
  to: string;
  label: string;
  icon: ElementType;
}

const MAIN: Item[] = [
  { to: "/tasks", label: "Tasks", icon: ListTodo },
  { to: "/focus", label: "Focus", icon: Timer },
  { to: "/energy", label: "Energy", icon: Zap },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
];

const MORE: Item[] = [
  { to: "/agent", label: "Brain dump", icon: NotebookPen },
  { to: "/reminders", label: "Reminders", icon: Bell },
  { to: "/backlog", label: "Backlog", icon: Archive },
  { to: "/timeline", label: "Timeline", icon: History },
  { to: "/insights", label: "Weekly insights", icon: LineChart },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/checkout", label: "Daily checkout", icon: Moon },
  { to: "/save-states", label: "Save states", icon: Bookmark },
];

const COLLAPSED_KEY = "kaal_sidebar_collapsed";
const MORE_KEY = "kaal_sidebar_more";
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function Row({ item, collapsed }: { item: Item; collapsed: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 h-9 rounded-lg text-sm transition-colors",
          collapsed ? "justify-center w-9 mx-auto" : "px-2.5",
          isActive ? "bg-surface-2 text-fg font-medium" : "text-fg-muted hover:text-fg hover:bg-surface-2",
        )
      }
    >
      <Icon className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.75} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useProfile();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const [moreOpen, setMoreOpen] = useState(() => localStorage.getItem(MORE_KEY) === "1");

  useEffect(() => localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"), [collapsed]);
  useEffect(() => localStorage.setItem(MORE_KEY, moreOpen ? "1" : "0"), [moreOpen]);

  const name = profile.fullName?.trim() || "You";
  const initials =
    name
      .split(/\s+/)
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "K";
  const onHome = location.pathname === "/dashboard";
  const moreActive = MORE.some((m) => location.pathname.startsWith(m.to));

  const openSearch = () =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, ctrlKey: true, bubbles: true }));

  return (
    <aside
      className={cn(
        "hidden md:flex flex-col flex-shrink-0 h-full bg-bg-subtle border-r border-border transition-[width] duration-200",
        collapsed ? "w-[60px]" : "w-[248px]",
      )}
      aria-label="Main navigation"
    >
      {/* Brand + collapse */}
      <div className={cn("flex items-center h-14 flex-shrink-0", collapsed ? "justify-center" : "justify-between px-3")}>
        {!collapsed && (
          <button onClick={() => navigate("/dashboard")} className="flex items-center gap-2 px-1.5 h-9 rounded-lg hover:bg-surface-2">
            <span className="w-6 h-6 rounded-md bg-primary text-primary-fg flex items-center justify-center text-[13px] font-bold">K</span>
            <span className="text-[15px] font-semibold tracking-tight text-fg">KAAL</span>
          </button>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-2"
        >
          <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </button>
      </div>

      {/* New chat + search */}
      <div className={cn("space-y-1 flex-shrink-0", collapsed ? "px-0" : "px-3")}>
        <button
          onClick={() => navigate("/dashboard?new=1")}
          title={collapsed ? "New chat" : undefined}
          className={cn(
            "flex items-center gap-3 h-9 rounded-lg text-sm transition-colors",
            collapsed ? "justify-center w-9 mx-auto" : "w-full px-2.5",
            onHome ? "bg-surface-2 text-fg font-medium" : "text-fg-muted hover:text-fg hover:bg-surface-2",
          )}
        >
          <SquarePen className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.75} />
          {!collapsed && <span>Ask KAAL</span>}
        </button>
        <button
          onClick={openSearch}
          title={collapsed ? "Search" : undefined}
          className={cn(
            "flex items-center gap-3 h-9 rounded-lg text-sm text-fg-muted hover:text-fg hover:bg-surface-2 transition-colors",
            collapsed ? "justify-center w-9 mx-auto" : "w-full px-2.5",
          )}
        >
          <Search className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.75} />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Search</span>
              <span className="flex gap-0.5">
                <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
                <Kbd>K</Kbd>
              </span>
            </>
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className={cn("flex-1 overflow-y-auto mt-4 pb-3", collapsed ? "px-0" : "px-3")}>
        <div className="space-y-0.5">
          {MAIN.map((i) => (
            <Row key={i.to} item={i} collapsed={collapsed} />
          ))}
        </div>

        {collapsed ? (
          <div className="mt-3 pt-3 border-t border-border space-y-0.5">
            {MORE.map((i) => (
              <Row key={i.to} item={i} collapsed />
            ))}
          </div>
        ) : (
          <div className="mt-5">
            <button
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              className="flex items-center justify-between w-full h-8 px-2.5 text-xs font-medium text-fg-subtle hover:text-fg-muted uppercase tracking-wider"
            >
              More
              <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", !(moreOpen || moreActive) && "-rotate-90")} />
            </button>
            {(moreOpen || moreActive) && (
              <div className="space-y-0.5 mt-0.5">
                {MORE.map((i) => (
                  <Row key={i.to} item={i} collapsed={false} />
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className={cn("flex-shrink-0 border-t border-border py-2 space-y-0.5", collapsed ? "px-0" : "px-3")}>
        <Row item={{ to: "/settings", label: "Settings", icon: Settings }} collapsed={collapsed} />
        <Row item={{ to: "/help", label: "Help", icon: CircleHelp }} collapsed={collapsed} />
        <NavLink
          to="/profile"
          title={collapsed ? name : undefined}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2.5 h-11 rounded-lg transition-colors",
              collapsed ? "justify-center w-9 mx-auto" : "px-2",
              isActive ? "bg-surface-2" : "hover:bg-surface-2",
            )
          }
        >
          {profile.profileImage ? (
            <img src={profile.profileImage} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
          ) : (
            <span className="w-7 h-7 rounded-full bg-surface-3 text-fg text-[11px] font-semibold flex items-center justify-center flex-shrink-0">
              {initials}
            </span>
          )}
          {!collapsed && <span className="text-sm text-fg truncate">{name}</span>}
        </NavLink>
      </div>
    </aside>
  );
}
