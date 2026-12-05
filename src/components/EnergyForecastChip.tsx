/**
 * Shows KAAL's learned energy forecast for the next few hours, or progress
 * toward unlocking it. The model trains on-device (lib/energyML).
 */

import { useEffect, useState } from "react";
import { Sparkles, TrendingUp } from "lucide-react";
import { predictEnergy, getModelInfo, getEnergyLabel } from "../lib/energyML";
import { getCurrentContext } from "../lib/energyMLScheduler";
import { supabase } from "../services/supabase-client";
import { authService } from "../services/auth-service";

const UNLOCK_AT = 10;

interface Slot {
  label: string;
  level: 1 | 2 | 3;
}

const COLORS = { 1: "#EF4444", 2: "#F59E0B", 3: "#10B981" } as const;

export function EnergyForecastChip({ refreshKey }: { refreshKey?: unknown }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const userId = authService.getUser().id;
      const { count: n } = await supabase
        .from("energy_checkins")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      if (cancelled) return;
      setCount(n ?? 0);
      if (!getModelInfo()) return setSlots(null);
      const ctx = await getCurrentContext(userId).catch(() => null);
      const base = { tasks_done_last_2h: 0, session_duration_mins: 0, mins_since_last_break: 0, ...(ctx ?? {}) };
      const out: Slot[] = [];
      for (const h of [1, 2, 3]) {
        const at = new Date(Date.now() + h * 3600_000);
        const p = await predictEnergy(base, at);
        if (p) out.push({ label: at.toLocaleTimeString([], { hour: "numeric" }), level: p.predicted_energy });
      }
      if (!cancelled) setSlots(out.length ? out : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!slots) {
    const pct = Math.min(100, Math.round((count / UNLOCK_AT) * 100));
    return (
      <div
        className="px-4 py-2 rounded-xl border text-xs font-bold tracking-wide flex items-center gap-2"
        style={{ backgroundColor: "#FFFBEB", borderColor: "#FED7AA", color: "#92400E" }}
        title="KAAL learns your energy rhythm on this device after a few check-ins"
      >
        <TrendingUp className="w-3.5 h-3.5" />
        Forecast unlocks in {Math.max(0, UNLOCK_AT - count)} check-ins
        <span className="w-12 h-1.5 rounded-full bg-amber-200 overflow-hidden">
          <span className="block h-full bg-amber-600" style={{ width: `${pct}%` }} />
        </span>
      </div>
    );
  }

  return (
    <div
      className="px-4 py-2 rounded-xl border text-xs font-bold tracking-wide flex items-center gap-3"
      style={{ backgroundColor: "#F5F3FF", borderColor: "#DDD6FE", color: "#5B21B6" }}
      title="Learned on this device from your check-ins"
    >
      <Sparkles className="w-3.5 h-3.5" />
      {slots.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ background: COLORS[s.level] }} />
          {s.label} {getEnergyLabel(s.level)}
        </span>
      ))}
    </div>
  );
}
