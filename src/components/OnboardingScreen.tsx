/**
 * First-launch onboarding. Replaces sign up / sign in: KAAL has no accounts,
 * it just needs to know who it's helping.
 */

import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Check, Cpu, HardDrive, Lock, WifiOff } from "lucide-react";
import { getLocalProfile, saveLocalProfile, LOCAL_USER_ID } from "../lib/local-db";
import { supabase } from "../services/supabase-client";
import { authService } from "../services/auth-service";
import { useProfile } from "../context/ProfileContext";
import { ModelSetupCard } from "./ModelSetupCard";

const ROLES = [
  { id: "Student", label: "Student", hint: "Assignments, lectures, exams" },
  { id: "Developer", label: "Developer", hint: "Code, bugs, deploys" },
  { id: "Knowledge worker", label: "Knowledge worker", hint: "Meetings, decks, deliverables" },
  { id: "", label: "Something else", hint: "Keep it general" },
] as const;

const PEAKS = [
  { id: "morning", label: "Mornings" },
  { id: "afternoon", label: "Afternoons" },
  { id: "evening", label: "Evenings" },
  { id: "varies", label: "It varies" },
] as const;

const STEPS = ["name", "role", "peak", "ai"] as const;
type Step = (typeof STEPS)[number];

export function OnboardingScreen() {
  const navigate = useNavigate();
  const { refreshProfile } = useProfile();
  const existing = getLocalProfile();
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState(existing?.name ?? "");
  const [role, setRole] = useState<string>(existing?.role ?? "");
  const [peak, setPeak] = useState<string>(localStorage.getItem("kaal_peak_window") ?? "");
  const [saving, setSaving] = useState(false);

  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]);
  const firstName = name.trim().split(/\s+/)[0];

  const finish = async () => {
    setSaving(true);
    const trimmed = name.trim();
    saveLocalProfile({ name: trimmed, role, onboardedAt: existing?.onboardedAt ?? new Date().toISOString() });
    if (peak) localStorage.setItem("kaal_peak_window", peak);
    await supabase
      .from("user_profiles")
      .upsert(
        { user_id: LOCAL_USER_ID, email: "you@kaal.local", full_name: trimmed, professional_title: role },
        { onConflict: "user_id" },
      );
    authService.refresh();
    await refreshProfile?.();
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Left: what KAAL is */}
      <aside className="hidden lg:flex lg:w-[44%] relative bg-[#111827] p-14 flex-col justify-between overflow-hidden">
        <div
          className="absolute inset-0 opacity-5"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.4) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 bg-white text-[#111827] rounded-2xl flex items-center justify-center shadow-lg">
            <span className="text-display text-xl">K</span>
          </div>
          <span className="text-white text-xl text-display tracking-tight">KAAL</span>
        </div>

        <div className="relative z-10 space-y-10">
          <h1 className="text-5xl text-accent-bold text-white leading-[1.1]">
            Focus.
            <br />
            Execute.
            <br />
            Excel.
          </h1>
          <p className="text-gray-400 text-lg leading-relaxed max-w-md">
            An executive-function assistant that lives on your computer. It ranks your tasks, reads
            your energy, and nudges you gently, without sending anything anywhere.
          </p>
          <ul className="space-y-4">
            <Point icon={<WifiOff className="w-4 h-4" />} title="Works offline" text="No account, no internet required." />
            <Point icon={<HardDrive className="w-4 h-4" />} title="Your data stays here" text="Everything is stored on this device." />
            <Point icon={<Cpu className="w-4 h-4" />} title="Local AI" text="An open model runs on your own hardware." />
          </ul>
        </div>

        <p className="relative z-10 text-gray-500 text-sm flex items-center gap-2">
          <Lock className="w-3.5 h-3.5" /> Private by design
        </p>
      </aside>

      {/* Right: steps */}
      <main className="flex-1 flex items-center justify-center p-8 lg:p-16">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2 mb-10" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <div
                key={s}
                className="h-1 flex-1 rounded-full transition-colors duration-300"
                style={{ background: i <= index ? "#111827" : "#E5E7EB" }}
              />
            ))}
          </div>

          {step === "name" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) next();
              }}
            >
              <Heading title="Hi. I'm KAAL." subtitle="What should I call you?" />
              <label htmlFor="name" className="sr-only">
                Your name
              </label>
              <input
                id="name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={60}
                className="w-full px-4 py-3.5 text-lg bg-white border-2 border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#111827] transition-colors"
              />
              <Actions canNext={!!name.trim()} nextType="submit" />
            </form>
          )}

          {step === "role" && (
            <div>
              <Heading
                title={`Nice to meet you, ${firstName}.`}
                subtitle="What fills most of your days? I'll tune my nudges to match."
              />
              <div className="grid grid-cols-2 gap-3">
                {ROLES.map((r) => (
                  <Choice key={r.label} selected={role === r.id} onClick={() => setRole(r.id)} title={r.label} hint={r.hint} />
                ))}
              </div>
              <Actions onBack={back} onNext={next} canNext />
            </div>
          )}

          {step === "peak" && (
            <div>
              <Heading
                title="When does your brain work best?"
                subtitle="A starting guess. I'll learn the real pattern from your energy check-ins."
              />
              <div className="grid grid-cols-2 gap-3">
                {PEAKS.map((p) => (
                  <Choice key={p.id} selected={peak === p.id} onClick={() => setPeak(p.id)} title={p.label} />
                ))}
              </div>
              <Actions onBack={back} onNext={next} canNext />
            </div>
          )}

          {step === "ai" && (
            <div>
              <Heading
                title="One last thing: my brain."
                subtitle="My coaching and brain-dump organizer use a small open model that runs on this computer. You can set it up now or later in Settings."
              />
              <ModelSetupCard compact />
              <div className="flex items-center justify-between mt-8">
                <button
                  type="button"
                  onClick={back}
                  className="flex items-center gap-1.5 text-sm text-[#6B7280] hover:text-[#111827] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={finish}
                  disabled={saving}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-black transition-colors disabled:opacity-60"
                >
                  {saving ? "Setting up…" : "Start using KAAL"} <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-8">
      <h2 className="text-[2.25rem] text-display leading-[1.15] text-[#111827] mb-3">{title}</h2>
      <p className="text-[#6B7280] text-base leading-relaxed">{subtitle}</p>
    </div>
  );
}

function Point({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center flex-shrink-0">{icon}</span>
      <span>
        <span className="block text-white text-sm font-semibold">{title}</span>
        <span className="block text-gray-400 text-sm">{text}</span>
      </span>
    </li>
  );
}

function Choice({ selected, onClick, title, hint }: { selected: boolean; onClick: () => void; title: string; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`text-left p-4 rounded-xl border-2 transition-all ${
        selected ? "border-[#111827] bg-white shadow-sm" : "border-[#E5E7EB] bg-white/60 hover:border-[#9CA3AF]"
      }`}
    >
      <span className="block text-sm font-semibold text-[#111827]">{title}</span>
      {hint && <span className="block text-xs text-[#6B7280] mt-1">{hint}</span>}
    </button>
  );
}

function Actions({
  onBack,
  onNext,
  canNext,
  nextType = "button",
}: {
  onBack?: () => void;
  onNext?: () => void;
  canNext: boolean;
  nextType?: "button" | "submit";
}) {
  return (
    <div className="flex items-center justify-between mt-8">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-[#6B7280] hover:text-[#111827] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      ) : (
        <span />
      )}
      <button
        type={nextType}
        onClick={nextType === "button" ? onNext : undefined}
        disabled={!canNext}
        className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Continue <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
