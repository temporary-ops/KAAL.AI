import { useState } from "react";
import {
  Brain, PieChart, Target, Filter,
  Mail, MessageSquare, Users, RotateCw, TrendingUp, Clock,
  CheckCircle2, Zap, Sparkles, Calendar
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Legend
} from "recharts";
import { TimelineScreen } from "./TimelineScreen";
import { toast } from "sonner";
import { useAnalytics } from "../hooks/useAnalytics";
import { ScreenHeader, SCREEN_ANIMATIONS } from "./ui/ScreenHeader";

type TimeRange = "daily" | "weekly" | "monthly";

// ─── Custom recharts tooltip ──────────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "var(--primary)", borderRadius: 12, padding: "10px 14px",
      boxShadow: "var(--shadow-md)", border: "1px solid var(--border)"
    }}>
      <p style={{ color: "var(--fg-subtle)", fontSize: 11, marginBottom: 6 }}>{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color, fontSize: 12, fontWeight: 600 }}>
          {p.name}: {Number(p.value).toFixed(1)}h
        </p>
      ))}
    </div>
  );
};

const EnergyTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "var(--primary)", borderRadius: 12, padding: "10px 14px",
      boxShadow: "var(--shadow-md)", border: "1px solid var(--border)"
    }}>
      <p style={{ color: "var(--fg-subtle)", fontSize: 11, marginBottom: 6 }}>{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color, fontSize: 12, fontWeight: 600 }}>
          {p.name}: {Number(p.value).toFixed(0)} min
        </p>
      ))}
    </div>
  );
};

export function AnalyticsScreen() {
  const [timeRange, setTimeRange] = useState<TimeRange>("weekly");
  const [activeTab, setActiveTab] = useState<"analytics" | "timeline">("analytics");

  const { metrics, chartData, cognitiveLoadBars, lastUpdated, refresh, loading } = useAnalytics(timeRange);

  const handleRefreshData = () => { refresh(); toast.success("Analytics refreshed"); };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ backgroundColor: "var(--surface)" }}>
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-7 w-7 border-b-2 border-border-strong mb-3" />
          <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>Loading analytics</p>
        </div>
      </div>
    );
  }

  const hasSessions = chartData.some(d => d.deepWork > 0 || d.shallowWork > 0);
  const totalInterruptions = metrics.interruptions.email + metrics.interruptions.slack + metrics.interruptions.meetings;

  // Convert chartData to recharts-friendly format
  const rechartsData = chartData.map(d => ({
    day:         d.day,
    "Deep Work": Math.round(d.deepWork * 10) / 10,
    "Shallow":   Math.round(d.shallowWork * 10) / 10,
  }));

  const peakHour = parseInt(metrics.peakPerformanceTime.split(":")[0]);
  const peakLabel = peakHour < 12 ? `${peakHour} AM` : peakHour === 12 ? "12 PM" : `${peakHour - 12} PM`;

  return (
    <div className="flex-1 flex flex-col" style={{ backgroundColor: "var(--surface)" }}>

      {/* Header */}
      <ScreenHeader
        label="Analytics"
        title="Performance"
        actions={
          activeTab === "analytics" ? (
            <div className="flex items-center gap-1.5">
              {(["daily", "weekly", "monthly"] as TimeRange[]).map(range => (
                <button key={range} onClick={() => setTimeRange(range)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize"
                  style={{
                    background: timeRange === range ? "var(--primary)" : "transparent",
                    color:      timeRange === range ? "var(--primary-fg)" : "var(--fg-subtle)",
                    border:     timeRange === range ? "1px solid var(--fg)" : "1px solid var(--border)",
                  }}>
                  {range}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />

      {/* Tab bar */}
      <div className="flex-shrink-0 border-b px-10 sticky top-24 z-10"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
        <div className="flex items-center gap-1 max-w-7xl mx-auto">
          {[
            { key: "analytics" as const, label: "Analytics", icon: TrendingUp },
            { key: "timeline"  as const, label: "Timeline",  icon: Clock      },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className="flex items-center gap-2 px-4 py-3.5 text-xs font-medium relative transition-colors"
                style={{ color: active ? "var(--fg)" : "var(--fg-subtle)" }}>
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
                {active && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full" style={{ backgroundColor: "var(--primary)" }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {activeTab === "timeline" ? (
        <TimelineScreen />
      ) : (
        <div className="flex-1 overflow-y-auto p-10 scroll-smooth">
          <div className="max-w-7xl mx-auto space-y-8">

            {/* Title row */}
            <div className="opacity-0" style={{ animation: "fadeInUp 0.8s ease-out forwards" }}>
              <h2 className="text-3xl font-medium " style={{ color: "var(--fg)" }}>
                {timeRange === "daily" ? "Today's" : timeRange === "weekly" ? "Weekly" : "Monthly"} Performance
              </h2>
              <p className="mt-1 text-sm" style={{ color: "var(--fg-subtle)" }}>
                Last updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>

            {/* NEW: Comprehensive Productivity Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Tasks Completed */}
              <div className="p-5 rounded-2xl border opacity-0"
                style={{
                  background: "var(--success-soft)",
                  borderColor: "color-mix(in srgb, var(--success) 30%, transparent)",
                  boxShadow: "var(--shadow-sm)",
                  animation: "fadeInUp 0.6s ease-out 0.05s forwards",
                }}>
                <div className="flex items-center justify-between mb-3">
                  <CheckCircle2 className="w-5 h-5" style={{ color: "var(--success)" }} />
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--success-soft)", color: "var(--success)" }}>
                    {metrics.tasksCompletedToday} today
                  </span>
                </div>
                <p className="text-2xl font-bold mb-1" style={{ color: "var(--fg)" }}>
                  {metrics.tasksCompleted}
                </p>
                <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Tasks · {metrics.completionRate}% rate
                </p>
                {metrics.currentStreak > 0 && (
                  <div className="mt-2 flex items-center gap-1 text-xs" style={{ color: "var(--success)" }}>
                    <Calendar className="w-3 h-3" />
                    <span className="font-bold">{metrics.currentStreak} day streak</span>
                  </div>
                )}
              </div>

              {/* Energy Level */}
              <div className="p-5 rounded-2xl border opacity-0"
                style={{
                  background: "var(--warning-soft)",
                  borderColor: "color-mix(in srgb, var(--warning) 30%, transparent)",
                  boxShadow: "var(--shadow-sm)",
                  animation: "fadeInUp 0.6s ease-out 0.1s forwards",
                }}>
                <div className="flex items-center justify-between mb-3">
                  <Zap className="w-5 h-5" style={{ color: "var(--warning)" }} />
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${metrics.energyTrend >= 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                    {metrics.energyTrend >= 0 ? "+" : ""}{metrics.energyTrend}%
                  </span>
                </div>
                <p className="text-2xl font-bold mb-1" style={{ color: "var(--fg)" }}>
                  {metrics.averageEnergy.toFixed(1)}<span className="text-lg" style={{ color: "var(--fg-muted)" }}>/10</span>
                </p>
                <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Avg Energy · {metrics.totalCheckIns} check-ins
                </p>
              </div>

              {/* KAAL Agent Usage */}
              <div className="p-5 rounded-2xl border opacity-0"
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
                  boxShadow: "var(--shadow-sm)",
                  animation: "fadeInUp 0.6s ease-out 0.15s forwards",
                }}>
                <div className="flex items-center justify-between mb-3">
                  <Sparkles className="w-5 h-5" style={{ color: "var(--accent)" }} />
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                    {metrics.itemsGenerated} items
                  </span>
                </div>
                <p className="text-2xl font-bold mb-1" style={{ color: "var(--fg)" }}>
                  {metrics.brainDumpsProcessed}
                </p>
                <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Brain Dumps · KAAL Agent
                </p>
              </div>

              {/* Activity Score */}
              <div className="p-5 rounded-2xl border opacity-0"
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
                  boxShadow: "var(--shadow-sm)",
                  animation: "fadeInUp 0.6s ease-out 0.2s forwards",
                }}>
                <div className="flex items-center justify-between mb-3">
                  <TrendingUp className="w-5 h-5" style={{ color: "var(--accent)" }} />
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                    {metrics.activeDays} active days
                  </span>
                </div>
                <p className="text-2xl font-bold mb-1" style={{ color: "var(--fg)" }}>
                  {metrics.totalActivityScore}
                </p>
                <p className="text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Activity Score · Peak {metrics.mostProductiveDay}
                </p>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Deep Work Ratio */}
              <div className="p-6 rounded-3xl border opacity-0"
                style={{
                  background: "var(--surface)", borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.1s forwards",
                }}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-surface rounded-2xl shadow-sm border border-border">
                    <Brain className="w-6 h-6" style={{ color: "var(--fg)" }} />
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full border ${
                    metrics.trends.deepWorkChange >= 0
                      ? "text-success bg-success-soft border-success/30"
                      : "text-danger bg-danger-soft border-danger/30"}`}>
                    {metrics.trends.deepWorkChange >= 0 ? "+" : ""}{metrics.trends.deepWorkChange}%
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>Deep Work Ratio</h3>
                  <p className="text-4xl font-bold" style={{ color: "var(--fg)" }}>
                    {metrics.deepWorkRatio}<span className="text-xl align-top opacity-60" style={{ color: "var(--fg-muted)" }}>%</span>
                  </p>
                </div>
                <div className="mt-6 h-1 w-full bg-surface-2 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${metrics.deepWorkRatio}%`, backgroundColor: "var(--primary)" }} />
                </div>
                <p className="mt-3 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Target: 65% · <span style={{ color: metrics.deepWorkRatio >= 65 ? "var(--fg)" : "var(--danger)" }}>
                    {metrics.deepWorkRatio >= 65 ? "Exceeded" : hasSessions ? "Below Target" : "No data"}
                  </span>
                </p>
              </div>

              {/* Cognitive Load */}
              <div className="p-6 rounded-3xl border opacity-0"
                style={{
                  background: "var(--surface)", borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.2s forwards",
                }}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-surface rounded-2xl shadow-sm border border-border">
                    <PieChart className="w-6 h-6" style={{ color: "var(--fg)" }} />
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full border ${
                    metrics.cognitiveLoad >= 7 ? "text-warning bg-warning-soft border-warning/30"
                    : metrics.cognitiveLoad >= 4 ? "text-warning bg-warning-soft border-warning/30"
                    : "text-success bg-success-soft border-success/30"}`}>
                    {metrics.cognitiveLoad >= 7 ? "High" : metrics.cognitiveLoad >= 4 ? "Medium" : hasSessions ? "Low" : "—"}
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>Cognitive Load</h3>
                  <p className="text-4xl font-bold" style={{ color: "var(--fg)" }}>
                    {metrics.cognitiveLoad}<span className="text-xl align-top opacity-60" style={{ color: "var(--fg-muted)" }}>/10</span>
                  </p>
                </div>
                <div className="mt-6 flex items-end gap-1 h-8">
                  {cognitiveLoadBars.map((height, i) => (
                    <div key={i} className="flex-1 rounded-t-sm"
                      style={{
                        height: `${Math.max(height, 4)}%`,
                        backgroundColor: i === 6 ? "var(--primary)" : `rgba(17,24,39,${0.15 + (height / 100) * 0.45})`,
                      }} />
                  ))}
                </div>
                <p className="mt-3 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  Peak at {metrics.peakPerformanceTime} ·{" "}
                  <span className={metrics.cognitiveLoad >= 7 ? "text-warning" : "text-fg-muted"}>
                    {metrics.cognitiveLoad >= 7 ? "Take a break" : hasSessions ? "Steady pace" : "No sessions yet"}
                  </span>
                </p>
              </div>

              {/* Focus Score */}
              <div className="p-6 rounded-3xl border opacity-0"
                style={{
                  background: "var(--surface)", borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.3s forwards",
                }}>
                <div className="flex justify-between items-start mb-4">
                  <div className="p-3 bg-surface rounded-2xl shadow-sm border border-border">
                    <Target className="w-6 h-6" style={{ color: "var(--fg)" }} />
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full border ${
                    metrics.trends.focusScoreChange >= 0
                      ? "text-success bg-success-soft border-success/30"
                      : "text-danger bg-danger-soft border-danger/30"}`}>
                    {metrics.trends.focusScoreChange >= 0 ? "+" : ""}{metrics.trends.focusScoreChange}%
                  </span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>Focus Score</h3>
                  <p className="text-4xl font-bold" style={{ color: "var(--fg)" }}>
                    {metrics.focusScore}
                  </p>
                </div>
                <div className="mt-6">
                  <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                    {metrics.totalDeepWorkHours.toFixed(1)}h deep work · avg {metrics.averageSessionDuration} min/session
                  </p>
                </div>
                <p className="mt-3 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
                  {hasSessions
                    ? (metrics.trends.focusScoreChange >= 0 ? "Improving" : "Declining") + " trend"
                    : "Complete a session to score"}{" "}
                  · <span style={{ color: metrics.focusScore >= 800 ? "var(--fg)" : "var(--fg-muted)" }}>
                    {metrics.focusScore >= 800 ? "Excellent" : metrics.focusScore > 0 ? "Good" : "—"}
                  </span>
                </p>
              </div>
            </div>

            {/* ── Real Focus Trend Chart (recharts) ── */}
            <div className="rounded-3xl p-8 border opacity-0"
              style={{
                background: "var(--surface)", borderColor: "var(--border)",
                boxShadow: "var(--shadow-md)",
                animation: "fadeInUp 0.8s ease-out 0.4s forwards",
              }}>
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <h3 className="text-xl  font-medium" style={{ color: "var(--fg)" }}>
                    Focus Trend
                  </h3>
                  <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
                      <span style={{ color: "var(--fg)" }}>Deep Work</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-surface-3" />
                      <span style={{ color: "var(--fg-muted)" }}>Shallow</span>
                    </span>
                  </div>
                </div>
                <button className="p-2 rounded-full transition-colors" style={{ color: "var(--fg-muted)" }} onClick={handleRefreshData}>
                  <Filter className="w-5 h-5" />
                </button>
              </div>

              {hasSessions ? (
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%" minWidth={300} minHeight={300}>
                    <AreaChart data={rechartsData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="deepGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="var(--fg)" stopOpacity={0.12} />
                          <stop offset="95%" stopColor="var(--fg)" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="shallowGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="var(--fg-subtle)" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="var(--fg-subtle)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--border-strong)" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--border-strong)" }} axisLine={false} tickLine={false} unit="h" />
                      <Tooltip content={<ChartTooltip />} />
                      <Area type="monotone" dataKey="Shallow"   stroke="var(--border)" strokeDasharray="4 4" strokeWidth={2} fill="url(#shallowGrad)" />
                      <Area type="monotone" dataKey="Deep Work" stroke="var(--fg)"  strokeWidth={3}   fill="url(#deepGrad)"
                        dot={{ r: 4, fill: "var(--surface)", stroke: "var(--fg)", strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: "var(--primary)" }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center gap-3" style={{ color: "var(--fg-subtle)" }}>
                  <TrendingUp className="w-10 h-10 opacity-30" />
                  <p className="text-sm">No sessions yet — start a focus session to see your trend</p>
                  <p className="text-xs opacity-70">Data populates automatically after each completed session</p>
                </div>
              )}
            </div>

            {/* ── Bottom Row ── */}
            <div className="grid grid-cols-12 gap-6 pb-8">
              {/* Focus Quality Metrics */}
              <div className="col-span-12 lg:col-span-7 rounded-3xl p-8 opacity-0"
                style={{
                  background: "var(--surface)", borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.5s forwards",
                }}>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg  font-medium" style={{ color: "var(--fg)" }}>
                    Focus Quality Trends
                  </h3>
                  <span className="text-xs font-bold uppercase tracking-widest border border-border rounded-full px-3 py-1" style={{ color: "var(--fg-muted)" }}>
                    This period
                  </span>
                </div>

                <div className="space-y-5">
                  {[
                    { label: "Deep Work Sessions",    count: metrics.totalSessions,    percentage: hasSessions ? Math.round((metrics.totalDeepWorkHours / (metrics.totalDeepWorkHours + metrics.totalShallowWorkHours)) * 100) : 0, color: "var(--fg)" },
                    { label: "Avg. Session Length",   count: `${metrics.averageSessionDuration}m`, percentage: Math.min(100, Math.round(metrics.averageSessionDuration / 60 * 100)), color: "var(--fg-muted)" },
                    { label: "Focus Consistency",     count: `${hasSessions ? Math.round((chartData.filter(d => d.deepWork > 0).length / chartData.length) * 100) : 0}%`, percentage: hasSessions ? Math.round((chartData.filter(d => d.deepWork > 0).length / chartData.length) * 100) : 0, color: "var(--fg-subtle)" },
                  ].map((item, index) => {
                    return (
                      <div key={index}>
                        <div className="flex justify-between text-sm mb-2">
                          <span className="font-medium flex items-center gap-2" style={{ color: "var(--fg)" }}>
                            <TrendingUp className="w-[18px] h-[18px]" style={{ color: "var(--fg-muted)" }} />
                            {item.label}
                          </span>
                          <span className="font-bold" style={{ color: "var(--fg)" }}>
                            {typeof item.count === 'number' ? `${item.count} sessions` : item.count}
                          </span>
                        </div>
                        <div className="w-full bg-surface-2 rounded-full h-1.5 overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${item.percentage}%`, backgroundColor: item.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sessions bar chart */}
                {hasSessions && (
                  <div className="mt-8">
                    <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "var(--fg-muted)" }}>
                      Focus Minutes by Day
                    </p>
                    <div style={{ width: "100%", height: 120 }}>
                      <ResponsiveContainer width="100%" height="100%" minWidth={300} minHeight={120}>
                        <BarChart data={chartData.map(d => ({ day: d.day, min: Math.round((d.deepWork + d.shallowWork) * 60) }))}>
                          <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--border-strong)" }} axisLine={false} tickLine={false} />
                          <Tooltip content={<EnergyTooltip />} />
                          <Bar dataKey="min" name="Focus" fill="var(--primary)" radius={[4, 4, 0, 0]} opacity={0.8} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>

              {/* Peak Performance */}
              <div className="col-span-12 lg:col-span-5 rounded-3xl p-8 flex flex-col justify-between opacity-0"
                style={{
                  background: "var(--surface)", borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.6s forwards",
                }}>
                <h3 className="text-lg  font-medium mb-4" style={{ color: "var(--fg)" }}>
                  Peak Performance
                </h3>

                <div className="flex items-center justify-center relative py-4">
                  <div className="relative w-48 h-48 rounded-full border border-border flex items-center justify-center"
                    style={{ background: "var(--surface)", }}>
                    <div className="absolute inset-0 rounded-full transform rotate-45"
                      style={{
                        borderWidth: "10px", borderStyle: "solid",
                        borderTopColor: hasSessions ? "var(--border-strong)" : "var(--border-strong)",
                        borderRightColor: hasSessions ? "var(--border-strong)" : "var(--border)",
                        borderBottomColor: "var(--border)", borderLeftColor: "var(--border)",
                      }} />
                    <div className="text-center relative z-10">
                      <span className="block text-3xl font-bold" style={{ color: "var(--fg)" }}>
                        {hasSessions ? peakLabel : "—"}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--fg-muted)" }}>
                        {hasSessions ? "peak time" : "no data yet"}
                      </span>
                    </div>
                  </div>

                  <div className="absolute w-56 h-56 border border-dashed border-border-strong rounded-full"
                    style={{ animation: "spin 20s linear infinite" }}>
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
                      style={{ backgroundColor: "var(--primary)" }} />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="p-3 rounded-xl" style={{ background: "var(--surface-2)" }}>
                    <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                      {hasSessions
                        ? `Your peak deep work hour is ${peakLabel} based on ${chartData.reduce((a,d)=>a+d.deepWork,0).toFixed(1)}h tracked this period.`
                        : "Complete focus sessions to discover your peak performance window."}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-3 rounded-xl" style={{ background: "var(--surface-2)" }}>
                      <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Deep Work</p>
                      <p className="text-lg font-bold" style={{ color: "var(--fg)" }}>
                        {metrics.totalDeepWorkHours.toFixed(1)}<span className="text-xs font-normal" style={{ color: "var(--fg-subtle)" }}>h</span>
                      </p>
                    </div>
                    <div className="p-3 rounded-xl" style={{ background: "var(--surface-2)" }}>
                      <p className="text-xs" style={{ color: "var(--fg-subtle)" }}>Avg Session</p>
                      <p className="text-lg font-bold" style={{ color: "var(--fg)" }}>
                        {metrics.averageSessionDuration}<span className="text-xs font-normal" style={{ color: "var(--fg-subtle)" }}>m</span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refresh FAB */}
      <div className="fixed bottom-10 right-10 z-50">
        <button
          className="rounded-full px-5 py-3.5 shadow-lg flex items-center gap-2.5 transition-all duration-300 hover:scale-105 active:scale-95 group"
          style={{ backgroundColor: "var(--primary)", color: "var(--primary-fg)", boxShadow: "var(--shadow-md)" }}
          onClick={handleRefreshData}>
          <RotateCw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
          <span className="text-xs font-bold uppercase tracking-wider">Refresh</span>
        </button>
      </div>

      <style>{`
        ${SCREEN_ANIMATIONS}
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}