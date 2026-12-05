/**
 * Energy: log how you feel, see the forecast and your own pattern.
 *
 * Everything shown here comes from the user's check-ins (useEnergyTracking)
 * or the on-device forecast model. Nothing is estimated or made up.
 */

import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Activity, Check } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { useEnergyTracking, type EnergyLog } from "../hooks/useEnergyTracking";
import { EnergyForecastChip } from "./EnergyForecastChip";
import { Button, Card, cn, EmptyState, Page, PageHeader, SectionLabel, Segmented } from "./kit";

// ── Levels ───────────────────────────────────────────────────────────────────
// The hook stores 0–100 and files each check-in as 1–5 (level / 20), so the
// five steps map exactly onto what the rest of the app reads.

const STEPS = [
  { value: 20, label: "Drained", hint: "Running on empty" },
  { value: 40, label: "Low", hint: "Easy tasks only" },
  { value: 60, label: "Steady", hint: "Ticking along" },
  { value: 80, label: "Good", hint: "Ready to focus" },
  { value: 100, label: "Peak", hint: "At my best" },
] as const;

const stepIndex = (level: number) => Math.min(5, Math.max(1, Math.round(level / 20)));
const levelWord = (level: number) => STEPS[stepIndex(level) - 1].label;

/** Five small bars; the number filled shows the level alongside its word. */
function LevelMeter({ step, className }: { step: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-end gap-0.5 h-4", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn("w-1 rounded-sm", n <= step ? "bg-fg" : "bg-surface-3")}
          style={{ height: `${4 + n * 2.4}px` }}
        />
      ))}
    </span>
  );
}

// ── Time helpers ─────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;
}

function ago(t: number): string {
  const mins = Math.floor((Date.now() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const days = Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY);
  if (days === 0) return `${Math.floor(mins / 60)} h ago`;
  if (days === 1) return `yesterday at ${clock(t)}`;
  return `${new Date(t).toLocaleDateString([], { month: "short", day: "numeric" })} at ${clock(t)}`;
}

// ── Patterns from the user's own check-ins ───────────────────────────────────

const average = (logs: EnergyLog[]) => Math.round(logs.reduce((a, l) => a + l.level, 0) / logs.length);

/** Days in a row with at least one check-in, counting back from today (or yesterday if today is still empty). */
function streakDays(logs: EnergyLog[]): number {
  const days = new Set(logs.map((l) => startOfDay(l.timestamp)));
  const cursor = new Date(startOfDay(Date.now()));
  if (!days.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(cursor.getTime())) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

/** Hour of day with the highest average, among hours logged at least twice. */
function peakHour(logs: EnergyLog[]): number | null {
  if (logs.length < 5) return null;
  const byHour = new Map<number, EnergyLog[]>();
  for (const l of logs) {
    const h = new Date(l.timestamp).getHours();
    byHour.set(h, [...(byHour.get(h) ?? []), l]);
  }
  let best: { hour: number; avg: number } | null = null;
  for (const [hour, group] of [...byHour].sort((a, b) => a[0] - b[0])) {
    if (group.length < 2) continue;
    const avg = average(group);
    if (!best || avg > best.avg) best = { hour, avg };
  }
  return best?.hour ?? null;
}

/** One plain sentence comparing parts of the day, or null without enough data. */
function dayPattern(logs: EnergyLog[]): string | null {
  const parts = [
    { name: "morning", test: (h: number) => h >= 5 && h < 12 },
    { name: "afternoon", test: (h: number) => h >= 12 && h < 17 },
    { name: "evening", test: (h: number) => h >= 17 || h < 5 },
  ]
    .map((p) => ({ name: p.name, logs: logs.filter((l) => p.test(new Date(l.timestamp).getHours())) }))
    .filter((p) => p.logs.length >= 2)
    .map((p) => ({ name: p.name, avg: average(p.logs) }))
    .sort((a, b) => b.avg - a.avg);
  if (parts.length < 2) return null;
  const hi = parts[0];
  const lo = parts[parts.length - 1];
  if (hi.avg - lo.avg < 10) return "Your energy is fairly even across the day.";
  return `Your energy is usually highest in the ${hi.name} (${levelWord(hi.avg)}, ${hi.avg} on average) and lowest in the ${lo.name} (${levelWord(lo.avg)}, ${lo.avg}).`;
}

// ── Chart pieces ─────────────────────────────────────────────────────────────

const AXIS_TICK = { fill: "var(--fg-subtle)", fontSize: 12 };
const Y_TICKS = [20, 40, 60, 80, 100];

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: { name: string; energy: number } }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point || !point.energy) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 shadow-md">
      <p className="text-xs text-fg-subtle">{point.name}</p>
      <p className="text-sm font-medium text-fg tabular">
        {levelWord(point.energy)} · {point.energy}
      </p>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <Card className="px-4 py-3.5">
      <p className="text-xs text-fg-subtle">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight text-fg tabular">{value}</p>
      <p className="mt-0.5 text-xs text-fg-subtle">{note}</p>
    </Card>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────

type View = "today" | "week";

export function EnergyHubScreen() {
  const { energyLogs, logEnergy, getTodayChartData, getWeekChartData, stats } = useEnergyTracking();
  const [choice, setChoice] = useState<number | null>(null);
  const [view, setView] = useState<View>("today");
  const groupName = useId();
  const chartTitleId = useId();

  const last = energyLogs.length ? energyLogs[energyLogs.length - 1] : null;
  const chosen = STEPS.find((s) => s.value === choice) ?? null;

  const streak = useMemo(() => streakDays(energyLogs), [energyLogs]);
  const peak = useMemo(() => peakHour(energyLogs), [energyLogs]);
  const pattern = useMemo(() => dayPattern(energyLogs), [energyLogs]);

  // The hook fills an empty day with placeholder points, so only ask it for
  // today's series when there are real check-ins behind it.
  const todayData = useMemo(
    () => (stats.todayLogCount > 0 ? getTodayChartData().map((d) => ({ name: hourLabel(d.hour), hour: d.hour, energy: d.energy })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [energyLogs, stats.todayLogCount],
  );
  const weekData = useMemo(
    () => getWeekChartData().map((d) => ({ name: d.time, energy: d.energy })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [energyLogs],
  );
  const hasData = view === "today" ? todayData.length > 0 : weekData.some((d) => d.energy > 0);

  const hours = todayData.map((d) => d.hour);
  const fromHour = Math.min(6, ...hours);
  const toHour = Math.max(22, ...hours.map((h) => h + 1));
  const hourTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24].filter((h) => h >= fromHour && h <= toHour);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    const log = logEnergy(chosen.value);
    setChoice(null);
    setView("today");
    toast.success("Check-in logged", { description: `${chosen.label} at ${clock(log.timestamp)}` });
  };

  return (
    <Page width="md">
      <PageHeader title="Energy" description="Log how you feel so KAAL can plan around your day." />

      {/* Check-in */}
      <Card className="p-5 sm:p-6 mb-8">
        <form onSubmit={submit}>
          <fieldset>
            <legend className="text-[15px] font-medium text-fg">How's your energy right now?</legend>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
              {STEPS.map((s, i) => {
                const checked = choice === s.value;
                return (
                  <label key={s.value} className="relative block cursor-pointer">
                    <input
                      type="radio"
                      name={groupName}
                      value={s.value}
                      checked={checked}
                      onChange={() => setChoice(s.value)}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        "flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2.5 rounded-xl border px-3.5 py-3 transition-colors",
                        "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                        checked ? "border-fg bg-surface-2" : "border-border hover:border-border-strong hover:bg-surface-2",
                      )}
                    >
                      <span className="flex items-center justify-between sm:w-full">
                        <LevelMeter step={i + 1} />
                        <Check
                          className={cn("hidden sm:block w-4 h-4 text-fg", !checked && "invisible")}
                          strokeWidth={2}
                          aria-hidden
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-fg">{s.label}</span>
                        <span className="block text-xs text-fg-subtle">{s.hint}</span>
                      </span>
                      <Check className={cn("sm:hidden w-4 h-4 text-fg", !checked && "invisible")} strokeWidth={2} aria-hidden />
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="text-sm text-fg-muted" role="status" aria-live="polite">
              {last ? (
                <>
                  Last check-in: <span className="font-medium text-fg">{levelWord(last.level)}</span>, {ago(last.timestamp)}
                </>
              ) : (
                "No check-ins yet."
              )}
            </p>
            <div className="flex items-center gap-3">
              {!chosen && <span className="text-xs text-fg-subtle">Pick a level first</span>}
              <Button type="submit" variant="primary" disabled={!chosen}>
                {chosen ? `Log check-in: ${chosen.label}` : "Log check-in"}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Forecast */}
      <section className="mb-8">
        <SectionLabel>Next few hours</SectionLabel>
        <EnergyForecastChip refreshKey={energyLogs.length} />
      </section>

      {/* Chart */}
      <section className="mb-8">
        <div className="flex items-center justify-between gap-4 mb-3">
          <SectionLabel className="mb-0">
            <span id={chartTitleId}>Your check-ins</span>
          </SectionLabel>
          <Segmented<View>
            label="Chart range"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "today", label: "Today" },
              { value: "week", label: "This week" },
            ]}
          />
        </div>
        <Card className="p-4 sm:p-5">
          {hasData ? (
            <figure aria-labelledby={chartTitleId}>
              <div className="h-56" aria-hidden>
                <ResponsiveContainer width="100%" height="100%">
                  {view === "today" ? (
                    <LineChart data={todayData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="hour"
                        type="number"
                        domain={[fromHour, toHour]}
                        ticks={hourTicks}
                        tickFormatter={hourLabel}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: "var(--border)" }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={Y_TICKS}
                        tickFormatter={levelWord}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={false}
                        width={60}
                      />
                      <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--border-strong)" }} />
                      <Line
                        dataKey="energy"
                        type="monotone"
                        stroke="var(--fg)"
                        strokeWidth={2}
                        dot={{ r: 4, fill: "var(--fg)", stroke: "var(--surface)", strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: "var(--fg)", stroke: "var(--surface)", strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  ) : (
                    <BarChart data={weekData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: "var(--border)" }} />
                      <YAxis
                        domain={[0, 100]}
                        ticks={Y_TICKS}
                        tickFormatter={levelWord}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={false}
                        width={60}
                      />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--surface-2)" }} />
                      <Bar dataKey="energy" fill="var(--fg)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
              <figcaption className="mt-3 text-xs text-fg-subtle">
                {view === "today"
                  ? "Each point is the average of your check-ins in that hour."
                  : "Each bar is the average of that day's check-ins. Days without a bar have none."}
              </figcaption>
              <table className="sr-only">
                <caption>{view === "today" ? "Energy today by hour" : "Average energy by day this week"}</caption>
                <thead>
                  <tr>
                    <th scope="col">{view === "today" ? "Hour" : "Day"}</th>
                    <th scope="col">Energy</th>
                  </tr>
                </thead>
                <tbody>
                  {(view === "today" ? todayData : weekData).map((d) => (
                    <tr key={d.name}>
                      <th scope="row">{d.name}</th>
                      <td>{d.energy > 0 ? `${levelWord(d.energy)}, ${d.energy} out of 100` : "No check-ins"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
          ) : (
            <EmptyState
              className="py-10"
              icon={<Activity className="w-5 h-5" strokeWidth={1.75} />}
              title={view === "today" ? "No check-ins today" : "No check-ins this week"}
              description={
                view === "today"
                  ? "Log how you feel above and it shows up here. A few a day is enough to see your rhythm."
                  : "Log how you feel above and each day's average shows up here."
              }
            />
          )}
        </Card>
      </section>

      {/* Stats */}
      {energyLogs.length > 0 && (
        <section>
          <SectionLabel>Summary</SectionLabel>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat
              label="Today"
              value={stats.todayLogCount > 0 ? levelWord(stats.todayAverage) : "No data"}
              note={
                stats.todayLogCount > 0
                  ? `Average ${stats.todayAverage} from ${stats.todayLogCount} check-in${stats.todayLogCount === 1 ? "" : "s"}`
                  : "Nothing logged yet today"
              }
            />
            <Stat
              label="This week"
              value={stats.weekLogCount > 0 ? levelWord(stats.weekAverage) : "No data"}
              note={
                stats.weekLogCount > 0
                  ? `Average ${stats.weekAverage} from ${stats.weekLogCount} check-in${stats.weekLogCount === 1 ? "" : "s"}`
                  : "Nothing logged yet this week"
              }
            />
            <Stat
              label="Usual peak"
              value={peak === null ? "Not yet known" : `Around ${hourLabel(peak)}`}
              note={peak === null ? "Needs a few more check-ins" : `From all ${energyLogs.length} check-ins`}
            />
            <Stat
              label="Streak"
              value={`${streak} day${streak === 1 ? "" : "s"}`}
              note={streak > 0 ? "In a row with a check-in" : "Log today to start one"}
            />
          </div>
          {pattern && <p className="mt-4 text-sm text-fg-muted">{pattern}</p>}
        </section>
      )}
    </Page>
  );
}
