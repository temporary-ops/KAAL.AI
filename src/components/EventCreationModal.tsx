import { useState } from "react";
import { X, Edit, Calendar, Clock, FileText, ArrowRight, CheckSquare } from "lucide-react";
import { useTasks } from "../hooks/useTasks";

interface EventCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateEvent?: (event: EventData) => void;
}

export interface EventData {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  focusIntensity: number;
  notes: string;
  category?: string;
  taskIds?: string[]; // Associated task IDs
}

export function EventCreationModal({ isOpen, onClose, onCreateEvent }: EventCreationModalProps) {
  const [title, setTitle] = useState("Deep Work Session");
  
  // Get today's date in YYYY-MM-DD format
  const today = new Date();
  const defaultDate = today.toISOString().split('T')[0];
  const defaultStartTime = today.toTimeString().slice(0, 5); // HH:MM format
  const defaultEndTime = new Date(today.getTime() + 90 * 60000).toTimeString().slice(0, 5); // 90 minutes later
  
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [endTime, setEndTime] = useState(defaultEndTime);
  const [focusIntensity, setFocusIntensity] = useState(75);
  const [notes, setNotes] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [showTaskSelector, setShowTaskSelector] = useState(false);

  // Fetch tasks from Supabase
  const { tasks } = useTasks({ realtime: true });

  // Filter tasks that are not completed
  const availableTasks = tasks.filter(t => t.status !== 'completed' && t.status !== 'archived');

  if (!isOpen) return null;

  const getFocusLabel = (value: number) => {
    if (value < 33) return "Casual";
    if (value < 67) return "Deep";
    return "Intense";
  };

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds(prev => 
      prev.includes(taskId) 
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleCreate = () => {
    const eventData: EventData = {
      title,
      date: selectedDate,
      startTime,
      endTime,
      focusIntensity,
      notes,
      taskIds: selectedTaskIds
    };
    
    if (onCreateEvent) {
      onCreateEvent(eventData);
    }
    onClose();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        background: "var(--surface-3)",
      }}
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg rounded-[32px] shadow-2xl border relative overflow-hidden transform transition-all max-h-[90vh] flex flex-col"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-md)",
          animation: "fadeInUp 0.3s ease-out forwards"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top gradient bar */}
        <div 
          className="absolute top-0 left-0 right-0 h-1"
          style={{
            background: "var(--border)",
            opacity: 0.5
          }}
        ></div>

        <div className="p-8 md:p-10 relative z-10 flex flex-col h-full overflow-y-auto">
          {/* Header */}
          <div className="flex justify-between items-start mb-8 flex-shrink-0">
            <div className="pr-8">
              <h2 
                className="text-3xl md:text-4xl font-medium tracking-tight leading-none mb-2"
                style={{ color: "var(--fg)" }}
              >
                Schedule New Event
              </h2>
              <p className="text-sm font-light tracking-wide" style={{ color: "var(--fg-muted)" }}>
                Plan your next focus block with precision.
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-fg-muted hover:text-fg transition-colors p-2 rounded-full hover:bg-surface-2 -mt-2 -mr-2"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="space-y-6 flex-1 overflow-y-auto pr-2" style={{ scrollbarWidth: "thin" }}>
            {/* Event Title */}
            <div className="group relative">
              <label 
                className="block text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ml-1"
                style={{ color: "var(--fg-muted)" }}
              >
                Event Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full border rounded-2xl px-5 py-4 text-lg placeholder-fg-subtle focus:outline-none focus:ring-1 focus:ring-border-strong shadow-sm transition-all font-medium"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--fg)"
                }}
                placeholder="Deep Work Session"
              />
              <div className="absolute right-4 top-[2.4rem] text-fg-subtle pointer-events-none group-focus-within:text-fg transition-colors">
                <Edit className="w-5 h-5" />
              </div>
            </div>

            {/* Date and Time */}
            <div className="space-y-4">
              <div>
                <label 
                  className="block text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ml-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Date
                </label>
                <div className="relative">
                  <Calendar 
                    className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-fg-subtle" 
                  />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full border rounded-2xl pl-12 pr-5 py-4 text-base font-medium focus:outline-none focus:ring-1 focus:ring-border-strong shadow-sm transition-all"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--fg)"
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label 
                    className="block text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ml-1"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    Start Time
                  </label>
                  <div className="relative">
                    <Clock 
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-fg-subtle" 
                    />
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full border rounded-2xl pl-12 pr-5 py-4 text-base font-medium focus:outline-none focus:ring-1 focus:ring-border-strong shadow-sm transition-all"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--fg)"
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label 
                    className="block text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ml-1"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    End Time
                  </label>
                  <div className="relative">
                    <Clock 
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-fg-subtle" 
                    />
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full border rounded-2xl pl-12 pr-5 py-4 text-base font-medium focus:outline-none focus:ring-1 focus:ring-border-strong shadow-sm transition-all"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--fg)"
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Focus Intensity Slider */}
            <div>
              <div className="flex justify-between items-center mb-3 px-1">
                <label 
                  className="text-[10px] font-bold uppercase tracking-[0.2em] flex items-center gap-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Focus Intensity
                </label>
                <span 
                  className="text-xs font-semibold bg-surface px-2 py-0.5 rounded-md border shadow-sm"
                  style={{ color: "var(--fg)", borderColor: "var(--border)" }}
                >
                  {getFocusLabel(focusIntensity)}
                </span>
              </div>
              <div 
                className="border rounded-2xl p-5 "
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "none"
                }}
              >
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={focusIntensity}
                  onChange={(e) => setFocusIntensity(Number(e.target.value))}
                  className="w-full h-1 rounded-lg appearance-none cursor-pointer focus:outline-none focus:ring-0"
                  style={{
                    background: "var(--accent-soft)",
                  }}
                />
                <div className="flex justify-between mt-3 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                  <span>Casual</span>
                  <span>Deep</span>
                  <span>Intense</span>
                </div>
              </div>
            </div>

            {/* Notes Input */}
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <FileText className="w-5 h-5 text-fg-subtle group-focus-within:text-fg transition-colors" />
              </div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-transparent border-b py-3 pl-12 pr-4 text-sm placeholder-fg-subtle focus:outline-none transition-colors"
                style={{
                  color: "var(--fg)",
                  borderColor: "var(--border)"
                }}
                placeholder="Add notes or drag files here..."
                onFocus={(e) => e.currentTarget.style.borderColor = "var(--fg)"}
                onBlur={(e) => e.currentTarget.style.borderColor = "var(--border)"}
              />
            </div>

            {/* Task Selector */}
            <div className="space-y-3">
              <label 
                className="block text-[10px] font-bold uppercase tracking-[0.2em] mb-2 ml-1"
                style={{ color: "var(--fg-muted)" }}
              >
                Link Tasks {selectedTaskIds.length > 0 && `(${selectedTaskIds.length} selected)`}
              </label>
              <div className="relative">
                <div className="absolute left-4 top-4 pointer-events-none z-10">
                  <CheckSquare className="w-5 h-5 text-fg-subtle" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowTaskSelector(!showTaskSelector)}
                  className="w-full border rounded-2xl pl-12 pr-5 py-4 text-base text-left font-medium focus:outline-none focus:ring-1 focus:ring-border-strong shadow-sm transition-all"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: selectedTaskIds.length > 0 ? "var(--fg)" : "var(--fg-subtle)"
                  }}
                >
                  {selectedTaskIds.length > 0 
                    ? `${selectedTaskIds.length} task${selectedTaskIds.length > 1 ? 's' : ''} linked` 
                    : "Select tasks to work on..."}
                </button>
                
                {showTaskSelector && availableTasks.length > 0 && (
                  <div 
                    className="absolute left-0 right-0 top-full mt-2 border rounded-2xl shadow-xl overflow-hidden z-20 max-h-60 overflow-y-auto"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)"
                    }}
                  >
                    {availableTasks.map(task => (
                      <label
                        key={task.id}
                        className="flex items-start gap-3 px-5 py-3 hover:bg-surface-2 cursor-pointer transition-colors border-b last:border-b-0"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleTaskSelection(task.id)}
                          className="mt-1 w-4 h-4 rounded border-border-strong text-fg focus:ring-border-strong"
                        />
                        <div className="flex-1">
                          <div className="text-sm font-medium" style={{ color: "var(--fg)" }}>
                            {task.title}
                          </div>
                          {task.description && (
                            <div className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
                              {task.description}
                            </div>
                          )}
                          <div className="flex items-center gap-2 mt-1">
                            <span 
                              className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: task.priority === 'high' ? 'var(--danger-soft)' : task.priority === 'medium' ? 'var(--warning-soft)' : 'var(--accent-soft)',
                                color: task.priority === 'high' ? 'var(--danger)' : task.priority === 'medium' ? 'var(--warning)' : 'var(--accent)'
                              }}
                            >
                              {task.priority}
                            </span>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
                
                {showTaskSelector && availableTasks.length === 0 && (
                  <div 
                    className="absolute left-0 right-0 top-full mt-2 border rounded-2xl shadow-xl p-5 text-center"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)"
                    }}
                  >
                    <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                      No available tasks. Create tasks first in the Tasks screen.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-10 pt-0 flex flex-col items-center justify-center space-y-4">
            <button
              onClick={handleCreate}
              className="w-full py-4 rounded-2xl shadow-lg hover:shadow-xl hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-3 group"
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
              <span 
                className="font-medium text-lg tracking-wide"
                style={{ }}
              >
                Create Event
              </span>
              <ArrowRight className="w-5 h-5 opacity-70 group-hover:translate-x-1 transition-transform" />
            </button>
            <button
              onClick={onClose}
              className="text-xs font-bold uppercase tracking-widest transition-colors"
              style={{ color: "var(--fg-muted)" }}
              onMouseEnter={(e) => e.currentTarget.style.color = "var(--fg)"}
              onMouseLeave={(e) => e.currentTarget.style.color = "var(--fg-muted)"}
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Noise texture overlay */}
        <div 
          className="absolute inset-0 z-0 pointer-events-none mix-blend-multiply"
          style={{
            backgroundImage: "url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.65%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22 opacity=%220.05%22/%3E%3C/svg%3E')",
            opacity: 0.03
          }}
        ></div>
      </div>

      <style>{`
        input[type=range] {
          -webkit-appearance: none;
          background: transparent;
        }
        input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none;
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: var(--surface);
          cursor: pointer;
          margin-top: -8px;
          box-shadow: 0 2px 6px var(--surface-3);
          border: 2px solid var(--border);
        }
        input[type=range]::-webkit-slider-runnable-track {
          width: 100%;
          height: 4px;
          cursor: pointer;
          background: var(--accent-soft);
          border-radius: 2px;
        }
        input[type=range]::-moz-range-thumb {
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: var(--surface);
          cursor: pointer;
          box-shadow: 0 2px 6px var(--surface-3);
          border: 2px solid var(--border);
        }
        input[type=range]::-moz-range-track {
          width: 100%;
          height: 4px;
          cursor: pointer;
          background: var(--accent-soft);
          border-radius: 2px;
        }
      `}</style>
    </div>
  );
}