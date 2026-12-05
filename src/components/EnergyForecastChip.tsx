/**
 * KAAL's learned energy forecast for the next few hours, or honest progress
 * toward unlocking it. The model trains on this device (lib/energyML) from the
 * check-ins in the local `energy_checkins` table and needs 10 of them.
 */

import { useEffect, useRef, useState } from "react";
import { predictEnergy, getModelInfo, getEnergyLabel } from "../lib/energyML";
import { getCurrentContext } from "../lib/energyMLScheduler";
import { supabase } from "../services/supabase-client";
import { authService } from "../services/auth-service";
import { Card, cn, ProgressBar } from "./kit";

const UNLOCK_AT = 10;

interface Slot {
  label: string;
  level: 1 | 2 | 3;
}

interface Forecast {
  count: number;
  trainedOn: number | null;
  slots: Slot[] | null;
}

async function loadForecast(): Promise<Forecast> {
  const userId = authService.getUser().id;
  const { count } = await supabase
    .from("energy_checkins")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);
  const info = getModelInfo();
  if (!info) return { count: count ?? 0, trainedOn: null, slots: null };

  const ctx = await getCurrentContext(userId).catch(() => null);
  const base = { tasks_done_last_2h: 0, session_duration_mins: 0, mins_since_last_break: 0, ...(ctx ?? {}) };
  const slots: Slot[] = [];
  for (const h of [1, 2, 3]) {
    const at = new Date(Date.now() + h * 3600_000);
    at.setMinutes(0, 0, 0);
    const p = await predictEnergy(base, at);
    if (p) slots.push({ label: at.toLocaleTimeString([], { hour: "numeric" }), level: p.predicted_energy });
  }
  return { count: count ?? 0, trainedOn: info.trainedOn, slots: slots.length ? slots : null };
}

/** Three small bars; the number filled shows the level alongside its word. */
function LevelBars({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span className="inline-flex items-end gap-0.5 h-4" aria-hidden>
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn("w-1.5 rounded-sm", n <= level ? "bg-fg" : "bg-surface-3", n === 1 ? "h-2" : n === 2 ? "h-3" : "h-4")}
        />
      ))}
    </span>
  );
}

export function EnergyForecastChip({ refreshKey }: { refreshKey?: unknown }) {
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const run = () =>
      loadForecast()
        .then((f) => !cancelled && setForecast(f))
        .catch(() => !cancelled && setForecast({ count: 0, trainedOn: null, slots: null }));
    void run();
    // A new check-in is written, and the model retrained, a moment after the
    // parent re-renders, so look again once that has settled.
    const later = mounted.current ? window.setTimeout(run, 1500) : undefined;
    mounted.current = true;
    return () => {
      cancelled = true;
      if (later) window.clearTimeout(later);
    };
  }, [refreshKey]);

  if (!forecast) {
    return (
      <Card className="px-5 py-4" aria-busy="true">
        <p className="text-sm text-fg-muted">Loading forecast…</p>
      </Card>
    );
  }

  if (forecast.slots) {
    return (
      <Card className="p-5" aria-live="polite">
        <ul className="grid grid-cols-3 gap-3">
          {forecast.slots.map((s) => (
            <li key={s.label} className="rounded-xl bg-surface-2 px-3.5 py-3">
              <p className="text-xs text-fg-subtle tabular">{s.label}</p>
              <p className="mt-1.5 flex items-center gap-2 text-sm font-medium text-fg">
                <LevelBars level={s.level} />
                {getEnergyLabel(s.level)}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-fg-subtle">
          Learned on this device from {forecast.trainedOn} of your check-ins. It is an estimate and improves as you log more.
        </p>
      </Card>
    );
  }

  const remaining = Math.max(0, UNLOCK_AT - forecast.count);
  const shown = Math.min(forecast.count, UNLOCK_AT);
  return (
    <Card className="p-5" aria-live="polite">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium text-fg">
          {remaining > 0
            ? `Forecast unlocks after ${remaining} more check-in${remaining === 1 ? "" : "s"}`
            : "Forecast is ready to build"}
        </p>
        <p className="text-xs text-fg-subtle tabular whitespace-nowrap">
          {remaining > 0 ? `${shown} of ${UNLOCK_AT}` : `${forecast.count} check-ins`}
        </p>
      </div>
      <ProgressBar value={(shown / UNLOCK_AT) * 100} className="mt-3" />
      <p className="mt-3 text-xs text-fg-subtle">
        {remaining > 0
          ? "KAAL learns your daily rhythm on this device, then predicts the next few hours."
          : "You have enough check-ins. KAAL builds the forecast the next time you log one."}
      </p>
    </Card>
  );
}
