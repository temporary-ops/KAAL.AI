import { useState } from "react";
import { 
  Share2, 
  Calendar,
  ChevronDown,
  Sun,
  Moon,
  Brain,
  CheckCircle,
  TrendingUp,
  AlertTriangle,
  Plus,
  Sparkles,
  ArrowLeft
} from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useWeeklyInsights } from "../hooks/useWeeklyInsights";
import { copyToClipboard } from "../utils/clipboard";

export function WeeklyInsights() {
  const navigate = useNavigate();
  const { stats, taskStats, bestDay, weakestDay, dateRange } = useWeeklyInsights();

  const handleShare = () => {
    copyToClipboard("https://kaal.work/insights/weekly-report");
    toast.success("Report link copied!", {
      description: "Share this link with your team for collaborative review."
    });
  };

  const handleActionSummary = () => {
    const actions = [];
    
    if (bestDay && bestDay.hours > 0) {
      actions.push(`Your peak performance was on ${bestDay.day} (${bestDay.hours}h)`);
    }
    
    if (stats.averageHours < 4) {
      actions.push(`Increase daily deep work to 4+ hours`);
    }
    
    if (taskStats.completionRate < 70) {
      actions.push(`Focus on task completion (currently ${taskStats.completionRate}%)`);
    }
    
    const description = actions.length > 0 
      ? actions.join(' • ')
      : 'Keep up the great work! Maintain your current momentum.';
    
    toast.success("Weekly Action Summary", {
      description
    });
  };

  // Generate dynamic insights based on real data
  const insights = [
    {
      icon: Sun,
      color: "var(--warning)",
      bgColor: "var(--warning)",
      title: stats.daysWithWork >= 5 ? "Excellent Consistency" : "Room for Improvement",
      statusColor: "var(--warning)",
      content: (
        <>
          You completed deep work on <span className="font-bold">{stats.daysWithWork} of 7 days</span> this week.
          {stats.daysWithWork >= 5 ? ' Excellent consistency!' : ' Try to maintain daily focus sessions.'}
        </>
      ),
      actionIcon: stats.daysWithWork >= 5 ? CheckCircle : AlertTriangle
    },
    {
      icon: Moon,
      color: "var(--accent)",
      bgColor: "var(--accent)",
      title: taskStats.completionRate >= 70 ? "Positive Trend" : "Needs Attention",
      statusColor: "var(--accent)",
      content: (
        <>
          Task completion rate: <span className="font-bold">{taskStats.completionRate}%</span> 
          {taskStats.total > 0 ? ` (${taskStats.completed}/${taskStats.total} completed)` : ' (no tasks this week)'}
          {taskStats.completionRate >= 70 ? '. Great progress!' : '. Focus on finishing started tasks.'}
        </>
      ),
      actionIcon: taskStats.completionRate >= 70 ? TrendingUp : AlertTriangle
    },
    {
      icon: Brain,
      color: "var(--fg)",
      bgColor: "var(--fg-subtle)",
      title: bestDay && bestDay.hours > 0 ? "Peak Performance Detected" : "Build Momentum",
      statusColor: "var(--fg)",
      content: (
        <>
          {bestDay && bestDay.hours > 0 ? (
            <>
              Your best day was <span className="font-bold">{bestDay.day}</span> with{' '}
              <span className="font-bold">{bestDay.hours}h</span> of deep work.
              {weakestDay && weakestDay.hours > 0 && weakestDay.hours < bestDay.hours && (
                <> Consider what worked well and apply it to {weakestDay.day}.</>
              )}
            </>
          ) : (
            <>
              No deep work sessions recorded this week. Start building your focus habit with daily sessions.
            </>
          )}
        </>
      ),
      actionIcon: bestDay && bestDay.hours > 0 ? CheckCircle : AlertTriangle
    }
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden" style={{ backgroundColor: "var(--surface)" }}>
      {/* Header */}
      <header 
        className="h-24 border-b flex items-center justify-between px-12 z-20"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div className="flex items-center gap-4">
          {/* Back Button */}
          <button
            onClick={() => navigate("/energy")}
            className="w-10 h-10 rounded-full flex items-center justify-center border transition-all hover:scale-105 group"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--fg-muted)"
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--primary)";
              e.currentTarget.style.borderColor = "var(--fg)";
              e.currentTarget.style.color = "var(--primary-fg)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "var(--surface)";
              e.currentTarget.style.borderColor = "var(--border)";
              e.currentTarget.style.color = "var(--fg-muted)";
            }}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <h1 
            className="text-3xl font-medium tracking-tight"
            style={{ 

              color: "var(--fg)",
              animation: "settle 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) forwards"
            }}
          >
            Weekly insights
          </h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div 
            className="flex items-center gap-3 px-4 py-2 rounded-full border shadow-sm text-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)"
            }}
          >
            <Calendar className="w-4 h-4" style={{ color: "var(--fg-muted)" }} />
            <span className="font-medium" style={{ color: "var(--fg-muted)" }}>{dateRange}</span>
            <ChevronDown className="w-4 h-4 cursor-pointer" style={{ color: "var(--fg-muted)" }} />
          </div>
          
          <button 
            className="w-10 h-10 rounded-full flex items-center justify-center text-primary-fg shadow-lg hover:scale-105 transition-transform"
            style={{ backgroundColor: "var(--primary)" }}
            onClick={handleShare}
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div 
        className="flex-1 overflow-y-auto p-12"
        style={{
          scrollbarWidth: "thin",
          scrollbarColor: "var(--fg-subtle) transparent"
        }}
      >
        <div className="max-w-7xl mx-auto space-y-10">
          {/* Focus Equilibrium & Energy Chart */}
          <section className="grid grid-cols-12 gap-8">
            {/* Focus Equilibrium */}
            <div 
              className="col-span-12 lg:col-span-5 rounded-[2.5rem] p-10 flex flex-col items-center justify-center"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                boxShadow: "var(--shadow-md)",
                animation: "fadeInUp 0.8s ease-out 0.1s forwards",
                opacity: 0
              }}
            >
              <h3 
                className="text-sm font-bold uppercase tracking-[0.2em] mb-8"
                style={{ color: "var(--fg-muted)" }}
              >
                Focus score
              </h3>
              
              <div className="relative w-64 h-64">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 256 256">
                  {/* Background circles */}
                  <circle cx="128" cy="128" r="110" fill="none" stroke="var(--border)" strokeWidth="12" />
                  {/* Gold circle (Consistency) - dynamically calculated */}
                  <circle 
                    cx="128" 
                    cy="128" 
                    r="110" 
                    fill="none" 
                    stroke="url(#goldGradient)" 
                    strokeWidth="12"
                    strokeDasharray="691"
                    strokeDashoffset={691 - (691 * stats.consistency / 100)}
                    strokeLinecap="round"
                    className="opacity-80"
                    style={{ transition: "stroke-dashoffset 1s ease-out" }}
                  />
                  
                  {/* Inner background */}
                  <circle cx="128" cy="128" r="90" fill="none" stroke="var(--border)" strokeWidth="8" />
                  {/* Violet circle (Intensity) - dynamically calculated */}
                  <circle 
                    cx="128" 
                    cy="128" 
                    r="90" 
                    fill="none" 
                    stroke="url(#violetGradient)" 
                    strokeWidth="8"
                    strokeDasharray="565"
                    strokeDashoffset={565 - (565 * stats.intensity / 100)}
                    strokeLinecap="round"
                    className="opacity-80"
                    style={{ transition: "stroke-dashoffset 1s ease-out" }}
                  />
                  
                  {/* Animated dot */}
                  <circle 
                    cx="238" 
                    cy="128" 
                    r="6" 
                    fill="var(--primary)"
                    style={{
                      animation: "liquidGlow 3s ease-in-out infinite"
                    }}
                  />
                  
                  <defs>
                    <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="var(--warning)" />
                      <stop offset="100%" stopColor="var(--warning)" />
                    </linearGradient>
                    <linearGradient id="violetGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="var(--accent)" />
                      <stop offset="100%" stopColor="var(--accent)" />
                    </linearGradient>
                  </defs>
                </svg>
                
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span 
                    className="text-6xl font-bold"
                    style={{ color: "var(--fg)" }}
                  >
                    {stats.focusEquilibrium}
                  </span>
                  <span 
                    className="text-xs font-bold tracking-widest mt-1"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    {stats.focusEquilibrium >= 80 ? 'OPTIMAL' : stats.focusEquilibrium >= 60 ? 'GOOD' : stats.focusEquilibrium >= 40 ? 'FAIR' : 'BUILDING'}
                  </span>
                </div>
              </div>
              
              <div className="mt-8 flex gap-8">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--warning)" }} />
                  <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
                    Consistency
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--accent)" }} />
                  <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
                    Intensity
                  </span>
                </div>
              </div>
            </div>

            {/* Energy vs Output Chart */}
            <div 
              className="col-span-12 lg:col-span-7 rounded-[2.5rem] p-10"
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                boxShadow: "var(--shadow-md)",
                animation: "fadeInUp 0.8s ease-out 0.2s forwards",
                opacity: 0
              }}
            >
              <div className="flex justify-between items-center mb-10">
                <h3 
                  className="text-xl font-medium "
                  style={{ color: "var(--fg)" }}
                >
                  Energy vs. Output
                </h3>
                <div className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-0.5" style={{ backgroundColor: "var(--warning)" }} />
                    <span className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>Energy</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-0.5" style={{ backgroundColor: "var(--accent)" }} />
                    <span className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>Productivity</span>
                  </div>
                </div>
              </div>
              
              <div className="h-64 w-full relative">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {/* Energy line */}
                  <path 
                    d="M0,60 C10,55 20,75 30,50 C40,25 50,45 60,35 C70,25 80,40 90,15 C95,5 100,10 100,10"
                    fill="none"
                    stroke="var(--warning)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {/* Productivity line */}
                  <path 
                    d="M0,80 C15,75 25,60 35,65 C45,70 55,40 65,45 C75,50 85,25 100,30"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {/* Animated dots */}
                  <circle cx="90" cy="15" r="2.5" fill="var(--warning)" className="animate-pulse" />
                  <circle cx="100" cy="30" r="2.5" fill="var(--accent)" className="animate-pulse" />
                </svg>
                
                <div className="absolute bottom-0 left-0 right-0 flex justify-between text-[10px] font-bold pt-4 uppercase tracking-widest" style={{ color: "var(--fg-subtle)" }}>
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                  <span>Sun</span>
                </div>
              </div>
            </div>
          </section>

          {/* Daily Deep Work Breakdown */}
          <section 
            style={{
              animation: "fadeInUp 0.8s ease-out 0.3s forwards",
              opacity: 0
            }}
          >
            <div className="flex items-center justify-between mb-6 px-2">
              <h3 className="text-sm font-bold uppercase tracking-[0.2em]" style={{ color: "var(--fg-muted)" }}>
                Daily Deep Work Breakdown
              </h3>
              <span 
                className="text-xs font-medium px-3 py-1 rounded-full border"
                style={{
                  color: "var(--fg)",
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                Average: {stats.averageHours}h
              </span>
            </div>
            
            <div className="grid grid-cols-7 gap-4">
              {stats.dailyData.map((data, index) => (
                <div
                  key={index}
                  className="rounded-2xl p-5 flex flex-col items-center gap-4 group hover:-translate-y-1 transition-transform cursor-pointer"
                  style={{
                    background: data.isHighlight ? "var(--surface)" : "var(--surface)",
                    border: "1px solid var(--border)",
                    boxShadow: "var(--shadow-md)"
                  }}
                >
                  <span className="text-[10px] font-bold uppercase" style={{ color: "var(--fg-muted)" }}>
                    {data.day}
                  </span>
                  <div className="w-1.5 h-24 bg-surface-2 rounded-full relative overflow-hidden">
                    <div 
                      className="absolute bottom-0 left-0 right-0 rounded-full transition-all duration-1000"
                      style={{ 
                        backgroundColor: "var(--primary)",
                        height: `${data.percentage}%`
                      }}
                    />
                  </div>
                  <span className="text-xs font-bold" style={{ color: "var(--fg)" }}>
                    {data.hours}h
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Cognitive Intelligence */}
          <section 
            style={{
              animation: "fadeInUp 0.8s ease-out 0.4s forwards",
              opacity: 0
            }}
          >
            <div className="flex items-center gap-3 mb-6 px-2">
              <Sparkles className="w-5 h-5" style={{ color: "var(--accent)" }} />
              <h3 className="text-sm font-bold uppercase tracking-[0.2em]" style={{ color: "var(--fg-muted)" }}>
                Cognitive Intelligence
              </h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {insights.map((insight, index) => {
                const Icon = insight.icon;
                const ActionIcon = insight.actionIcon;
                
                return (
                  <div
                    key={index}
                    className="rounded-3xl p-8 group hover:bg-surface transition-colors"
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      boxShadow: "var(--shadow-md)"
                    }}
                  >
                    <div 
                      className="w-10 h-10 rounded-xl flex items-center justify-center mb-6"
                      style={{
                        backgroundColor: insight.bgColor,
                        color: insight.color
                      }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    
                    <p className="leading-relaxed font-light" style={{ color: "var(--fg)" }}>
                      {insight.content}
                    </p>
                    
                    <div 
                      className="mt-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ color: insight.statusColor }}
                    >
                      <span>{insight.title}</span>
                      <ActionIcon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
        
        <div className="h-20" />
      </div>

      {/* Floating Action Button */}
      <div className="fixed bottom-10 right-10 z-50">
        <button 
          className="text-primary-fg rounded-full px-10 py-5 shadow-2xl flex items-center gap-3 hover:scale-105 active:scale-95 transition-all group relative overflow-hidden border"
          style={{
            backgroundColor: "var(--primary)",
            borderColor: "var(--border)"
          }}
          onClick={handleActionSummary}
          onMouseEnter={(e) => {
            const overlay = e.currentTarget.querySelector('.hover-overlay') as HTMLElement;
            if (overlay) overlay.style.opacity = '1';
          }}
          onMouseLeave={(e) => {
            const overlay = e.currentTarget.querySelector('.hover-overlay') as HTMLElement;
            if (overlay) overlay.style.opacity = '0';
          }}
        >
          <div 
            className="hover-overlay absolute inset-0 bg-surface-2 opacity-0 transition-opacity pointer-events-none"
          />
          <Plus className="w-5 h-5 group-hover:rotate-12 transition-transform" />
          <span className="font-bold tracking-widest text-xs uppercase">Action Summary</span>
        </button>
      </div>
    </div>
  );
}