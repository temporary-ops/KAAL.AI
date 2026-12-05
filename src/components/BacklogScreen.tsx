import { useState, useEffect } from "react";
import {
  GripVertical,
  Filter,
  Plus,
  Zap,
  Clock,
  ArrowRight,
  MoveDown,
  Trash2
} from "lucide-react";
import { AddBacklogModal } from "./AddBacklogModal";
import { storageService, BacklogItem } from "../services/storage-service";
import { createTask } from "../services/task-service";
import { toast } from "sonner";
import { useProfile } from "../context/ProfileContext";
import { NotificationCenter } from "./NotificationCenter";
import { useTasks } from "../hooks/useTasks";
import { UserAvatar } from "./UserAvatar";

export function BacklogScreen() {
  const [backlogItems, setBacklogItems] = useState<BacklogItem[]>([]);
  const [completedItems, setCompletedItems] = useState<Set<string>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [filterPriority, setFilterPriority] = useState<"all" | "high" | "medium" | "low">("all");
  const { profile } = useProfile();

  // Load backlog items from storage on mount
  useEffect(() => {
    const items = storageService.getBacklogItems();
    setBacklogItems(items);
  }, []);

  const toggleComplete = (id: string) => {
    setCompletedItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleDeleteItem = (itemId: string, itemTitle: string) => {
    storageService.deleteBacklogItem(itemId);
    const updatedItems = storageService.getBacklogItems();
    setBacklogItems(updatedItems);
    toast.success(`"${itemTitle}" removed from backlog`);
  };

  const handleAddItem = (newItem: BacklogItem) => {
    storageService.saveBacklogItem(newItem);
    const updatedItems = storageService.getBacklogItems();
    setBacklogItems(updatedItems);
    setIsModalOpen(false);
    toast.success("Item added to backlog!");
  };

  const handleQuickMoveToTasks = async (item: BacklogItem) => {
    // Create task with Supabase
    const result = await createTask({
      title: item.title,
      description: item.description,
      status: 'todo',
      priority: item.priority === 'high' ? 'urgent' : item.priority,
      tags: [],
      estimatedMinutes: parseInt(item.estimatedTime) || 30
    });

    if (result.success) {
      // Remove from backlog
      storageService.deleteBacklogItem(item.id);
      const updatedItems = storageService.getBacklogItems();
      setBacklogItems(updatedItems);
      toast.success(`"${item.title}" moved to active tasks!`);
    } else {
      toast.error(`Failed to move task: ${result.error}`);
    }
  };

  const handleQuickEstimate = () => {
    const totalMinutes = backlogItems.reduce((acc, item) => {
      const mins = parseInt(item.estimatedTime) || 30;
      return acc + mins;
    }, 0);
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    toast.success("Quick Estimate", {
      description: `Total estimated time for ${backlogItems.length} items: ${hours}h ${mins}m`
    });
  };

  const handleFilter = () => {
    setShowFilterMenu(!showFilterMenu);
  };

  const getPriorityStyle = (priority: string) => {
    switch (priority) {
      case "high":
        return {
          bg: "var(--primary-fg)",
          text: "var(--danger)",
          border: "color-mix(in srgb, var(--danger) 30%, transparent)"
        };
      case "medium":
        return {
          bg: "var(--border)",
          text: "var(--accent)",
          border: "color-mix(in srgb, var(--accent) 30%, transparent)"
        };
      case "low":
        return {
          bg: "var(--border)",
          text: "var(--border-strong)",
          border: "var(--border)"
        };
      default:
        return {
          bg: "var(--border)",
          text: "var(--border-strong)",
          border: "var(--border)"
        };
    }
  };

  const getEnergyColor = (energy: string) => {
    switch (energy) {
      case "high":
        return "var(--warning)";
      case "medium":
        return "var(--warning)";
      case "low":
        return "var(--success)";
      default:
        return "var(--fg-muted)";
    }
  };

  const getEnergyLabel = (energy: string) => {
    switch (energy) {
      case "high":
        return "High Energy";
      case "medium":
        return "Med Energy";
      case "low":
        return "Low Energy";
      default:
        return "Unknown";
    }
  };

  const filteredBacklogItems = backlogItems.filter(item => {
    if (filterPriority === "all") return true;
    return item.priority === filterPriority;
  });

  return (
    <div className="flex-1 overflow-hidden flex flex-col" style={{ backgroundColor: "var(--surface)" }}>
      {/* Noise Texture Overlay */}
      <div 
        className="absolute inset-0 z-0 pointer-events-none opacity-60"
        style={{
          backgroundImage: "url('data:image/svg+xml,%3Csvg viewBox=\"0 0 200 200\" xmlns=\"http://www.w3.org/2000/svg\"%3E%3Cfilter id=\"noiseFilter\"%3E%3CfeTurbulence type=\"fractalNoise\" baseFrequency=\"0.65\" numOctaves=\"3\" stitchTiles=\"stitch\"/%3E%3C/filter%3E%3Crect width=\"100%25\" height=\"100%25\" filter=\"url(%23noiseFilter)\" opacity=\"0.05\"/%3E%3C/svg%3E')"
        }}
      />

      {/* Header */}
      <header 
        className="h-24 border-b flex items-center justify-between px-10 z-20 sticky top-0 shadow-sm"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div className="flex flex-col">
          <h1 
            className="text-sm font-semibold tracking-wide uppercase"
            style={{ color: "var(--fg-muted)" }}
          >
            Backlog Hub
          </h1>
          <p 
            className="text-2xl "
            style={{ 

              color: "var(--fg)" 
            }}
          >
            Unscheduled Tasks
          </p>
        </div>

        <div className="flex items-center gap-6">
          <div 
            className="flex items-center gap-3 px-4 py-2 rounded-full border shadow-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)"
            }}
          >
            <Zap className="w-4 h-4 fill-warning" style={{ color: "var(--warning)" }} />
            <span className="text-xs font-bold tracking-wide" style={{ color: "var(--fg)" }}>
              ENERGY CAP: 80%
            </span>
          </div>

          <div className="h-10 w-px bg-surface-3"></div>

          <NotificationCenter />

          <UserAvatar />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-10 scroll-smooth">
        <div className="max-w-7xl mx-auto h-full flex flex-col gap-8">
          {/* Title Section */}
          <div className="flex justify-between items-end shrink-0">
            <div>
              <h2 
                className="text-5xl font-medium tracking-tight leading-tight"
                style={{

                  color: "var(--fg)",
                  animation: "settle 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) forwards"
                }}
              >
                Backlog
              </h2>
              <p 
                className="mt-3 text-lg font-light tracking-wide max-w-lg opacity-0"
                style={{
                  color: "var(--fg-muted)",
                  animation: "fadeInUp 0.8s ease-out 0.2s forwards"
                }}
              >
                Prioritize and move tasks to your active timeline.
              </p>
            </div>

            <div className="flex gap-4">
              <button 
                className="bg-surface hover:bg-surface-2 border px-6 py-4 rounded-xl shadow-sm transition-all duration-300 flex items-center gap-2 font-medium relative"
                style={{
                  color: filterPriority !== "all" ? "var(--primary-fg)" : "var(--fg)",
                  backgroundColor: filterPriority !== "all" ? "var(--primary)" : "var(--surface)",
                  borderColor: filterPriority !== "all" ? "var(--fg)" : "var(--border)"
                }}
                onClick={handleFilter}
              >
                <Filter className="w-4 h-4" />
                Filter {filterPriority !== "all" && `(${filterPriority})`}
              </button>
              {showFilterMenu && (
                <div 
                  className="absolute right-[180px] top-full mt-2 w-48 rounded-xl shadow-lg border p-2 z-50"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  {(["all", "high", "medium", "low"] as const).map((priority) => (
                    <button
                      key={priority}
                      className="w-full text-left px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize"
                      style={{ 
                        color: filterPriority === priority ? "var(--fg)" : "var(--fg-muted)",
                        backgroundColor: filterPriority === priority ? "var(--surface-2)" : "transparent"
                      }}
                      onClick={() => {
                        setFilterPriority(priority);
                        setShowFilterMenu(false);
                        toast.info(priority === "all" ? "Showing all items" : `Filtered by ${priority} priority`);
                      }}
                    >
                      {priority === "all" ? "All Priorities" : `${priority} Priority`}
                    </button>
                  ))}
                </div>
              )}

              <button 
                onClick={() => setIsModalOpen(true)}
                className="group relative overflow-hidden text-primary-fg px-7 py-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 hover:scale-[1.03] active:scale-95 flex items-center gap-2 font-medium"
                style={{
                  backgroundColor: "var(--primary)",
                  boxShadow: "var(--shadow-sm)"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--primary)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--primary)";
                }}
              >
                <div 
                  className="absolute inset-0 bg-surface-2 opacity-0 group-hover:opacity-100 transition-opacity"
                />
                <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
                New Item
              </button>
            </div>
          </div>

          {/* Main Content Grid */}
          <div className="flex gap-8 h-full pb-10">
            {/* Backlog Items List */}
            <div className="flex-1 space-y-4">
              <div 
                className="flex items-center justify-between text-sm uppercase tracking-wider font-bold pb-2 px-2"
                style={{ color: "var(--fg-muted)" }}
              >
                <span>Incoming Tasks ({backlogItems.length})</span>
                <span>Sort by: Energy</span>
              </div>

              {filteredBacklogItems.map((item, index) => {
                const priorityStyle = getPriorityStyle(item.priority);
                return (
                  <div
                    key={item.id}
                    className="group rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 cursor-pointer relative opacity-0"
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      boxShadow: "var(--shadow-md)",
                      animation: `fadeInUp 0.8s ease-out ${0.3 + index * 0.1}s forwards`
                    }}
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

                    <div className="flex items-center gap-5 relative z-10">
                      {/* Checkbox */}
                      <label className="relative flex items-center justify-center cursor-pointer group/checkbox">
                        <input
                          type="checkbox"
                          checked={completedItems.has(item.id)}
                          onChange={() => toggleComplete(item.id)}
                          className="sr-only peer"
                        />
                        <div 
                          className="w-6 h-6 rounded-lg border-2 transition-all duration-300 flex items-center justify-center peer-checked:bg-accent peer-checked:border-accent group-hover/checkbox:border-accent"
                          style={{
                            borderColor: completedItems.has(item.id) ? "var(--accent)" : "var(--border)",
                            backgroundColor: completedItems.has(item.id) ? "var(--accent)" : "var(--surface)"
                          }}
                        >
                          {completedItems.has(item.id) && (
                            <svg 
                              className="w-4 h-4 text-primary-fg animate-[checkmark_0.3s_ease-out]" 
                              fill="none" 
                              viewBox="0 0 24 24" 
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path 
                                strokeLinecap="round" 
                                strokeLinejoin="round" 
                                d="M5 13l4 4L19 7" 
                              />
                            </svg>
                          )}
                        </div>
                      </label>

                      <div 
                        className="text-fg-subtle hover:text-primary transition-colors p-1 cursor-grab active:cursor-grabbing"
                        style={{ color: "var(--fg-subtle)" }}
                      >
                        <GripVertical className="w-5 h-5" />
                      </div>

                      <div className={`flex-1 transition-all duration-300 ${completedItems.has(item.id) ? 'opacity-50' : 'opacity-100'}`}>
                        <div className="flex justify-between items-start mb-1">
                          <h3 
                            className="font-semibold text-xl group-hover:text-accent transition-colors"
                            style={{ 

                              color: "var(--fg)"
                            }}
                          >
                            {item.title}
                          </h3>
                          <span 
                            className="px-2 py-1 rounded text-[10px] font-bold border uppercase tracking-wider"
                            style={{
                              backgroundColor: priorityStyle.bg,
                              color: priorityStyle.text,
                              borderColor: priorityStyle.border
                            }}
                          >
                            {item.priority} Priority
                          </span>
                        </div>

                        <p 
                          className="text-sm font-light mb-4"
                          style={{ color: "var(--fg-muted)" }}
                        >
                          {item.description}
                        </p>

                        <div 
                          className="flex items-center gap-6 border-t pt-3"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <div 
                            className="flex items-center gap-2 text-xs font-medium"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            <Zap 
                              className="w-[18px] h-[18px]" 
                              style={{ color: getEnergyColor(item.energyLevel) }}
                            />
                            <span>{getEnergyLabel(item.energyLevel)}</span>
                          </div>

                          <div 
                            className="flex items-center gap-2 text-xs font-medium"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            <Clock className="w-[18px] h-[18px]" />
                            <span>{item.estimatedTime}</span>
                          </div>

                          <div className="flex-1"></div>

                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteItem(item.id, item.title);
                            }}
                            className="text-fg-subtle hover:text-danger transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          <button 
                            className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity hover:text-accent"
                            style={{ color: "var(--fg)" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickMoveToTasks(item);
                            }}
                          >
                            Quick Move <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Today: real tasks due today or in progress */}
            <TodayPanel />
          </div>
        </div>
      </div>

      {/* Floating Quick Estimate Button */}
      <div className="fixed bottom-10 right-10 z-50">
        <button 
          className="group text-primary-fg rounded-full px-8 py-4 shadow-lg flex items-center gap-3 transition-all duration-500 hover:scale-105 active:scale-95"
          style={{
            backgroundColor: "var(--primary)",
            boxShadow: "var(--shadow-md)",
            animation: "breathe 3s ease-in-out infinite"
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "var(--primary)";
            e.currentTarget.style.boxShadow = "0 0 30px rgba(17, 24, 39, 0.3), 0 0 60px rgba(17, 24, 39, 0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "var(--primary)";
            e.currentTarget.style.boxShadow = "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)";
          }}
          onClick={handleQuickEstimate}
        >
          <Zap className="w-5 h-5 group-hover:rotate-12 transition-transform" />
          <span className="font-bold tracking-wide text-xs uppercase">Quick Estimate</span>
        </button>
      </div>

      {/* Add Backlog Modal */}
      <AddBacklogModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onAddItem={handleAddItem} />

      {/* Animations */}
      <style>{`
        @keyframes fadeInUp {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes settle {
          0% { letter-spacing: 0.05em; opacity: 0; }
          100% { letter-spacing: 0; opacity: 1; }
        }
        @keyframes breathe {
          0%, 100% { transform: scale(1); box-shadow: 0 0 20px var(--fg-subtle); }
          50% { transform: scale(1.03); box-shadow: 0 0 35px var(--fg-subtle); }
        }
        @keyframes checkmark {
          0% { transform: scale(0); opacity: 0; }
          50% { transform: scale(1.1); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function TodayPanel() {
  const { tasks } = useTasks();
  const now = new Date();
  const isToday = (d?: string) => !!d && new Date(d).toDateString() === now.toDateString();
  const today = tasks
    .filter((t) => t.status !== "archived" && (t.status === "in-progress" || isToday(t.dueDate) || isToday(t.completedAt)))
    .sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"));

  return (
    <div className="w-80 shrink-0 hidden lg:block">
      <div
        className="rounded-3xl p-6 border flex flex-col"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-xl  font-medium" style={{ color: "var(--fg)" }}>
            Today
          </h3>
          <span className="text-xs font-bold px-2 py-1 rounded" style={{ color: "var(--fg-muted)", backgroundColor: "var(--surface)" }}>
            {today.filter((t) => t.status === "completed").length}/{today.length} DONE
          </span>
        </div>
        {today.length === 0 ? (
          <p className="text-sm leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            Nothing is due today. Pull something from your backlog when you have room for it.
          </p>
        ) : (
          <ul className="space-y-2">
            {today.map((t) => (
              <li
                key={t.id}
                className="px-3 py-2.5 rounded-xl border bg-surface text-sm flex items-start gap-2.5"
                style={{ borderColor: "var(--border)" }}
              >
                <span
                  className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0"
                  style={{ background: t.status === "completed" ? "var(--success)" : t.status === "in-progress" ? "var(--accent)" : "var(--surface-3)" }}
                />
                <span className="flex-1 min-w-0">
                  <span className={`block truncate ${t.status === "completed" ? "line-through text-fg-subtle" : "text-fg"}`}>{t.title}</span>
                  <span className="block text-xs text-fg-muted">
                    {t.status === "in-progress" ? "In progress" : t.status === "completed" ? "Done" : "Due today"}
                    {t.estimatedMinutes ? ` · ${t.estimatedMinutes} min` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
