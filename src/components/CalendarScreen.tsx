import { useState } from "react";
import { 
  ChevronLeft, 
  ChevronRight,
  MoreVertical,
  Plus,
  UtensilsCrossed
} from "lucide-react";
import { EventCreationModal, EventData } from "./EventCreationModal";
import { FocusSessionPanel, SessionData } from "./FocusSessionPanel";
import { useProfile } from "../context/ProfileContext";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { NotificationCenter } from "./NotificationCenter";
import { UserAvatar } from "./UserAvatar";

type ViewMode = "week" | "month" | "day";

interface CalendarEvent {
  id: string;
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  day: number; // 0-6 for Mon-Sun
  top: number; // pixels from top
  height: number; // pixels
  color: string;
  borderColor: string;
  hasAttendees?: boolean;
  isLunch?: boolean;
  animationDelay?: string;
}

export function CalendarScreen() {
  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [weekOffset, setWeekOffset] = useState(0);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isSessionPanelOpen, setIsSessionPanelOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const { profile } = useProfile();
  const navigateRouter = useNavigate();

  // Calculate current week based on offset
  const baseDate = new Date();
  baseDate.setDate(baseDate.getDate() + (weekOffset * 7));
  const currentMonthDisplay = baseDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const startOfWeek = new Date(baseDate);
  const dayOfWeek = startOfWeek.getDay();
  startOfWeek.setDate(startOfWeek.getDate() - ((dayOfWeek + 6) % 7)); // Monday start
  const weekNumber = Math.ceil((startOfWeek.getDate() + new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), 1).getDay()) / 7);

  const handlePrevWeek = () => setWeekOffset(prev => prev - 1);
  const handleNextWeek = () => setWeekOffset(prev => prev + 1);
  const handleToday = () => setWeekOffset(0);

  const handleCreateEvent = (eventData: EventData) => {
    const newEvent: CalendarEvent = {
      id: `event-${Date.now()}`,
      title: eventData.title || 'New Event',
      category: eventData.category || 'General',
      startTime: eventData.startTime || '09:00',
      endTime: eventData.endTime || '10:00',
      day: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1, // Convert to Mon=0
      top: 120,
      height: 120,
      color: "var(--primary-fg)",
      borderColor: "var(--success)",
      animationDelay: "0s"
    };
    setCalendarEvents(prev => [...prev, newEvent]);
    toast.success(`"${newEvent.title}" added to calendar`);
  };

  const handleEventClick = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setIsSessionPanelOpen(true);
  };

  const handleDeleteEvent = (eventId: string) => {
    const eventToDelete = calendarEvents.find(e => e.id === eventId);
    if (eventToDelete) {
      const confirmDelete = window.confirm(
        `Are you sure you want to delete "${eventToDelete.title}"?\n\nThis action cannot be undone.`
      );
      
      if (confirmDelete) {
        setCalendarEvents(prev => prev.filter(e => e.id !== eventId));
        toast.success(`"${eventToDelete.title}" deleted from calendar`);
        
        // Close panel if the deleted event was selected
        if (selectedEvent?.id === eventId) {
          setIsSessionPanelOpen(false);
          setSelectedEvent(null);
        }
      }
    }
  };

  const handleStartSession = () => {
    if (selectedEvent) {
      toast.success(`Focus session started for "${selectedEvent.title}"`);
    }
    setIsSessionPanelOpen(false);
    navigateRouter("/focus");
  };

  // Convert CalendarEvent to SessionData format
  const convertToSessionData = (event: CalendarEvent | null): SessionData | undefined => {
    if (!event) return undefined;
    
    return {
      title: event.title,
      startTime: event.startTime,
      endTime: event.endTime,
      duration: calculateDuration(event.startTime, event.endTime),
      type: event.category === "Deep Work" ? "focus" : event.isLunch ? "break" : "meeting",
      participant: {
        name: event.hasAttendees ? "Team Session" : "Solo Focus",
        initials: "JS",
        type: event.hasAttendees ? "group" : "solo"
      },
      intentions: `Goal: Complete ${event.title}. ${event.category ? `Focus area: ${event.category}` : ""}`
    };
  };

  const calculateDuration = (start: string, end: string): number => {
    // Simple duration calculation - you can make this more sophisticated
    const startHour = parseInt(start.split(":")[0]);
    const endHour = parseInt(end.split(":")[0]);
    const startMin = parseInt(start.split(":")[1]);
    const endMin = parseInt(end.split(":")[1]);
    return (endHour - startHour) * 60 + (endMin - startMin);
  };

  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(d.getDate() + i);
    return {
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      date: d.getDate(),
      isToday: d.toDateString() === today.toDateString(),
      isWeekend: d.getDay() === 0 || d.getDay() === 6
    };
  });

  const hours = [
    { name: "08:00", label: "8 AM", offset: 0 },
    { name: "09:00", label: "9 AM", offset: 120 },
    { name: "10:00", label: "10 AM", offset: 240 },
    { name: "11:00", label: "11 AM", offset: 360 },
    { name: "12:00", label: "12 PM", offset: 480 },
    { name: "13:00", label: "1 PM", offset: 600 },
    { name: "14:00", label: "2 PM", offset: 720 },
    { name: "15:00", label: "3 PM", offset: 840 },
    { name: "16:00", label: "4 PM", offset: 960 },
    { name: "17:00", label: "5 PM", offset: 1080 }
  ];

  const events: CalendarEvent[] = [];

  const allEvents = [...events, ...calendarEvents];

  return (
    <div className="flex-1 overflow-hidden flex flex-col" style={{ backgroundColor: "var(--surface)" }}>
      {/* Header */}
      <header 
        className="h-24 border-b flex items-center justify-between px-10 sticky top-0 z-20"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-sm)"
        }}
      >
        <div className="flex flex-col">
          <h1 
            className="text-sm font-semibold tracking-wide uppercase opacity-60"
            style={{ color: "var(--fg-muted)" }}
          >
            Calendar View
          </h1>
          <div className="flex items-baseline gap-4">
            <div className="flex items-center gap-2">
              <button 
                onClick={handlePrevWeek}
                className="hover:bg-surface-2 rounded-full p-1 transition-colors"
              >
                <ChevronLeft className="w-7 h-7" strokeWidth={1.5} style={{ color: "var(--fg)" }} />
              </button>
              <span 
                className="text-3xl cursor-pointer hover:opacity-70 transition-opacity"
                style={{ color: "var(--fg)" }}
                onClick={handleToday}
              >
                {currentMonthDisplay}
              </span>
              <button 
                onClick={handleNextWeek}
                className="hover:bg-surface-2 rounded-full p-1 transition-colors"
              >
                <ChevronRight className="w-7 h-7" strokeWidth={1.5} style={{ color: "var(--fg)" }} />
              </button>
            </div>
            <span 
              className="text-sm font-medium uppercase tracking-widest"
              style={{ color: "var(--fg-muted)" }}
            >
              Week {weekNumber}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {/* View Mode Switcher */}
          <div 
            className="flex p-1 rounded-full border"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            {(["week", "month", "day"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className="px-4 py-1.5 rounded-full text-xs font-bold capitalize transition-colors"
                style={{
                  backgroundColor: viewMode === mode ? "var(--surface)" : "transparent",
                  color: viewMode === mode ? "var(--fg)" : "var(--fg-muted)",
                  boxShadow: viewMode === mode ? "0 1px 2px 0 rgba(0, 0, 0, 0.05)" : "none"
                }}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="h-10 w-px bg-surface-3"></div>

          <NotificationCenter />

          <UserAvatar />
        </div>
      </header>

      {/* Calendar Content */}
      <div className="flex-1 overflow-hidden flex flex-col relative">
        {/* Day Headers */}
        <div 
          className="grid grid-cols-8 border-b"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface-2)",
          }}
        >
          <div 
            className="col-span-1 h-20 border-r flex items-center justify-center"
            style={{ borderColor: "var(--border)" }}
          >
            <span 
              className="text-xs font-bold uppercase tracking-widest opacity-50"
              style={{ color: "var(--fg-muted)" }}
            >
              GMT+2
            </span>
          </div>

          <div className="col-span-7 grid grid-cols-7 h-20">
            {days.map((day, index) => (
              <div
                key={index}
                className={`border-r flex flex-col items-center justify-center p-2 group hover:bg-surface transition-colors cursor-pointer relative ${
                  day.isWeekend ? "bg-surface-2" : ""
                }`}
                style={{ borderColor: "var(--border)" }}
              >
                {day.isToday && (
                  <div 
                    className="absolute inset-x-2 bottom-2 top-2 rounded-xl bg-surface-2 group-hover:bg-surface transition-all duration-300"
                  ></div>
                )}
                <span 
                  className={`text-xs uppercase mb-1 z-10 ${
                    day.isToday ? "font-bold" : "font-medium"
                  }`}
                  style={{ color: day.isToday ? "var(--fg)" : "var(--fg-muted)" }}
                >
                  {day.label}
                </span>
                {day.isToday ? (
                  <div 
                    className="w-10 h-10 flex items-center justify-center rounded-full text-primary-fg z-10"
                    style={{
                      backgroundColor: "var(--primary)",
                      boxShadow: "var(--shadow-md)"
                    }}
                  >
                    <span 
                      className="text-2xl"
                      style={{ }}
                    >
                      {day.date}
                    </span>
                  </div>
                ) : (
                  <span 
                    className="text-2xl z-10"
                    style={{ 

                      color: day.isWeekend ? "var(--fg-muted)" : "var(--fg-muted)"
                    }}
                  >
                    {day.date}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="flex-1 overflow-y-auto scroll-smooth relative" style={{ scrollbarWidth: "none" }}>
          <div className="grid grid-cols-8 min-h-[1200px] relative">
            {/* Energy Wave Background on Tuesday (day 1) */}
            <div 
              className="absolute top-0 bottom-0 left-[calc(100%/8*2)] w-[calc(100%/8)] pointer-events-none z-0"
            >
              <svg className="w-full h-full opacity-30" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="waveGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="transparent" />
                    <stop offset="20%" stopColor="var(--accent)" />
                    <stop offset="50%" stopColor="var(--accent)" />
                    <stop offset="80%" stopColor="var(--accent)" />
                    <stop offset="100%" stopColor="transparent" />
                  </linearGradient>
                </defs>
                <path 
                  d="M40,0 C60,200 10,400 50,600 C90,800 20,1000 60,1200 L100,1200 L100,0 Z" 
                  fill="url(#waveGradient)" 
                  style={{ filter: "blur(20px)" }}
                />
                <path 
                  d="M40,0 C60,200 10,400 50,600 C90,800 20,1000 60,1200" 
                  fill="none" 
                  stroke="color-mix(in srgb, var(--accent) 30%, transparent)" 
                  strokeWidth="2"
                  style={{
                    strokeDasharray: "1000",
                    strokeDashoffset: "1000",
                    animation: "dash 3s ease-out forwards"
                  }}
                />
              </svg>
            </div>

            {/* Current Time Indicator (11:15) */}
            <div 
              className="absolute left-0 right-0 top-[380px] z-20 pointer-events-none flex items-center"
            >
              <div className="w-[12.5%] text-right pr-4">
                <span className="text-xs font-bold text-danger bg-danger-soft px-1.5 py-0.5 rounded">
                  11:15
                </span>
              </div>
              <div className="flex-1 h-px bg-danger relative">
                <div 
                  className="absolute left-0 -translate-y-1/2 w-2 h-2 rounded-full bg-danger"
                  style={{ boxShadow: "var(--shadow-sm)" }}
                ></div>
              </div>
            </div>

            {/* Time Column */}
            <div 
              className="col-span-1 border-r z-10"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface-2)",
              }}
            >
              {hours.map((hour, index) => (
                <div 
                  key={index}
                  className="h-[120px] border-b border-transparent relative"
                >
                  <span 
                    className="absolute -top-3 right-4 text-xs font-medium opacity-50"
                    style={{ 
                      color: "var(--fg-muted)",

                    }}
                  >
                    {hour.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Day Columns */}
            <div className="col-span-7 grid grid-cols-7 relative z-10">
              {/* Day Grid Background */}
              <div 
                className="absolute inset-0 pointer-events-none z-0 opacity-50"
                style={{
                  backgroundImage: "var(--surface)",
                  backgroundSize: "100% 120px"
                }}
              ></div>

              {/* Day Columns with Events */}
              {days.map((day, dayIndex) => (
                <div
                  key={dayIndex}
                  className={`border-r h-full relative group ${
                    dayIndex === 1 ? "bg-surface-2" : ""
                  } ${day.isWeekend ? "bg-surface-2" : ""}`}
                  style={{ borderColor: "var(--border)" }}
                >
                  {/* Render events for this day */}
                  {allEvents
                    .filter((event) => event.day === dayIndex)
                    .map((event) => (
                      <div
                        key={event.id}
                        className={`absolute left-2 right-2 rounded-2xl p-4 cursor-pointer hover:scale-[1.02] transition-transform duration-300 z-10 ${
                          event.isLunch ? "opacity-60 hover:opacity-100" : ""
                        }`}
                        style={{
                          top: `${event.top}px`,
                          height: `${event.height}px`,
                          background: "var(--surface)",
                          border: `1px solid var(--border)`,
                          borderLeft: event.borderColor ? `4px solid ${event.borderColor}` : "none",
                          boxShadow: "var(--shadow-md)",
                          animation: event.animationDelay ? `fadeInUp 0.8s ease-out ${event.animationDelay} forwards, floatPill 6s ease-in-out ${event.animationDelay} infinite` : "floatPill 6s ease-in-out infinite"
                        }}
                        onClick={() => handleEventClick(event)}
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
                          {event.isLunch ? (
                            <div className="flex items-center gap-3 h-full">
                              <UtensilsCrossed 
                                className="w-5 h-5"
                                style={{ color: "var(--fg-muted)" }}
                              />
                              <span className="font-medium text-sm" style={{ color: "var(--fg)" }}>
                                {event.title}
                              </span>
                            </div>
                          ) : event.hasAttendees ? (
                            <>
                              <div className="flex justify-between items-start mb-2">
                                <div className="flex items-center gap-2">
                                  <div 
                                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                                    style={{ backgroundColor: event.borderColor }}
                                  ></div>
                                  <span 
                                    className="text-[10px] font-bold tracking-widest uppercase"
                                    style={{ color: event.borderColor.replace("0.8)", "1)") }}
                                  >
                                    {event.category}
                                  </span>
                                </div>
                                <MoreVertical 
                                  className="w-4 h-4"
                                  style={{ color: "var(--fg-subtle)" }}
                                />
                              </div>
                              <h3 
                                className="font-semibold text-lg leading-tight mb-2"
                                style={{ 

                                  color: "var(--fg)"
                                }}
                              >
                                {event.title}
                              </h3>
                              <div className="flex -space-x-2 mb-3">
                                <div className="w-6 h-6 rounded-full border border-border bg-surface-3"></div>
                                <div className="w-6 h-6 rounded-full border border-border bg-surface-3"></div>
                                <div className="w-6 h-6 rounded-full border border-border bg-fg-muted flex items-center justify-center text-[8px] text-primary-fg font-bold">
                                  +2
                                </div>
                              </div>
                              <span 
                                className="text-xs font-medium"
                                style={{ color: "var(--fg-muted)" }}
                              >
                                {event.startTime} - {event.endTime}
                              </span>
                            </>
                          ) : event.category === "Deep Work" && event.height === 100 ? (
                            <div 
                              className="h-full border-l-2 pl-3 flex flex-col justify-center"
                              style={{ borderColor: event.borderColor }}
                            >
                              <span 
                                className="text-xs font-bold mb-1"
                                style={{ color: event.borderColor.replace("0.8)", "1)") }}
                              >
                                {event.category}
                              </span>
                              <span 
                                className="text-[10px] font-medium"
                                style={{ color: event.borderColor.replace("#", "rgba(") + ", 0.7)" }}
                              >
                                {event.startTime} - {event.endTime}
                              </span>
                            </div>
                          ) : (
                            <div 
                              className="h-full border-l-2 pl-3 flex flex-col justify-center"
                              style={{ borderColor: event.borderColor }}
                            >
                              <span 
                                className="text-xs font-bold mb-1"
                                style={{ color: event.borderColor.replace("0.8)", "1)") }}
                              >
                                {event.category}
                              </span>
                              <span 
                                className="text-sm mb-1"
                                style={{ 

                                  color: "var(--fg)"
                                }}
                              >
                                {event.title}
                              </span>
                              <span 
                                className="text-[10px] font-medium"
                                style={{ color: event.borderColor.replace("#", "rgba(") + ", 0.7)" }}
                              >
                                {event.startTime} - {event.endTime}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* New Event FAB */}
      <div className="fixed bottom-10 right-10 z-[60]">
        <button 
          className="rounded-full px-8 py-4 shadow-lg flex items-center gap-3 transition-all duration-500 hover:scale-105 active:scale-95 group border-none ring-1"
          style={{
            backgroundColor: "var(--primary)",
            color: "var(--primary-fg)",
            '--tw-ring-color': "var(--fg-subtle)",
            animation: "breathe 3s ease-in-out infinite",
            boxShadow: "var(--shadow-md)"
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "var(--primary)";
            e.currentTarget.style.boxShadow = "0 0 30px rgba(17, 24, 39, 0.3), 0 0 60px rgba(17, 24, 39, 0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "var(--primary)";
            e.currentTarget.style.boxShadow = "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)";
          }}
          onClick={() => setIsEventModalOpen(true)}
        >
          <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform" />
          <span className="font-bold tracking-wide text-xs uppercase">New Event</span>
        </button>
      </div>

      {/* Event Creation Modal */}
      <EventCreationModal
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        onCreateEvent={handleCreateEvent}
      />

      {/* Focus Session Panel */}
      <FocusSessionPanel
        isOpen={isSessionPanelOpen}
        onClose={() => setIsSessionPanelOpen(false)}
        onStartSession={handleStartSession}
        onDeleteEvent={
          selectedEvent && selectedEvent.id.startsWith('event-') 
            ? () => handleDeleteEvent(selectedEvent.id) 
            : undefined
        }
        sessionData={convertToSessionData(selectedEvent)}
        eventId={selectedEvent?.id}
      />

      {/* Animations */}
      <style>{`
        @keyframes fadeInUp {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes breathe {
          0%, 100% { transform: scale(1); box-shadow: 0 0 20px var(--fg-subtle); }
          50% { transform: scale(1.03); box-shadow: 0 0 35px var(--fg-subtle); }
        }
        @keyframes floatPill {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        @keyframes dash {
          to { stroke-dashoffset: 0; }
        }
      `}</style>
    </div>
  );
}