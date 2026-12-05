/**
 * First launch. KAAL has no accounts; it just needs to know who it's helping.
 */

import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { getLocalProfile, saveLocalProfile, LOCAL_USER_ID } from "../lib/local-db";
import { supabase } from "../services/supabase-client";
import { authService } from "../services/auth-service";
import { useProfile } from "../context/ProfileContext";
import { ModelSetupCard } from "./ModelSetupCard";
import { Button, cn, Input } from "./kit";

const ROLES = [
  { id: "Student", label: "Studying", hint: "Courses, assignments, exams" },
  { id: "Developer", label: "Building software", hint: "Code, reviews, releases" },
  { id: "Knowledge worker", label: "Office and meetings", hint: "Projects, documents, people" },
  { id: "", label: "Something else", hint: "Or a mix of everything" },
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
      .upsert({ user_id: LOCAL_USER_ID, email: "you@kaal.local", full_name: trimmed, professional_title: role }, { onConflict: "user_id" });
    authService.refresh();
    await refreshProfile?.();
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg text-fg flex flex-col">
      <header className="flex items-center justify-between h-14 px-5">
        <span className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-primary text-primary-fg flex items-center justify-center text-[13px] font-bold">K</span>
          <span className="text-[15px] font-semibold tracking-tight">KAAL</span>
        </span>
        <span className="text-xs text-fg-subtle tabular" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
          {index + 1} / {STEPS.length}
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 pb-16">
        <div className="w-full max-w-md animate-rise" key={step}>
          {step === "name" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) next();
              }}
            >
              <Heading
                title="Hi, I'm KAAL."
                subtitle="Your personal assistant for getting things done. I run entirely on this computer: no account, no cloud. What should I call you?"
              />
              <label htmlFor="name" className="sr-only">
                Your name
              </label>
              <Input
                id="name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={60}
                className="h-12 text-[15px] px-4"
              />
              <Nav canNext={!!name.trim()} submit />
            </form>
          )}

          {step === "role" && (
            <div>
              <Heading title={`Nice to meet you, ${firstName}.`} subtitle="What fills most of your days? I'll word things to match." />
              <div className="grid grid-cols-2 gap-2">
                {ROLES.map((r) => (
                  <Choice key={r.label} selected={role === r.id} onClick={() => setRole(r.id)} title={r.label} hint={r.hint} />
                ))}
              </div>
              <Nav onBack={back} onNext={next} canNext />
            </div>
          )}

          {step === "peak" && (
            <div>
              <Heading
                title="When do you do your best work?"
                subtitle="Just a starting guess. I'll learn your real rhythm from your energy check-ins."
              />
              <div className="grid grid-cols-2 gap-2">
                {PEAKS.map((p) => (
                  <Choice key={p.id} selected={peak === p.id} onClick={() => setPeak(p.id)} title={p.label} />
                ))}
              </div>
              <Nav onBack={back} onNext={next} canNext />
            </div>
          )}

          {step === "ai" && (
            <div>
              <Heading
                title="My AI runs on your computer."
                subtitle="Nothing you type is sent anywhere. You can change the model any time in Settings."
              />
              <ModelSetupCard compact />
              <div className="flex items-center justify-between mt-8">
                <Button variant="ghost" icon={<ArrowLeft className="w-4 h-4" />} onClick={back}>
                  Back
                </Button>
                <Button variant="primary" size="lg" loading={saving} onClick={finish}>
                  Start using KAAL {!saving && <Check className="w-4 h-4" />}
                </Button>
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
    <div className="mb-7">
      <h1 className="text-[1.75rem] font-semibold tracking-tight leading-tight">{title}</h1>
      <p className="text-fg-muted mt-2 leading-relaxed">{subtitle}</p>
    </div>
  );
}

function Choice({ selected, onClick, title, hint }: { selected: boolean; onClick: () => void; title: string; hint?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "text-left p-4 rounded-2xl border bg-surface transition-colors",
        selected ? "border-fg" : "border-border hover:border-border-strong",
      )}
    >
      <span className="block text-sm font-medium text-fg">{title}</span>
      {hint && <span className="block text-[13px] text-fg-muted mt-0.5">{hint}</span>}
    </button>
  );
}

function Nav({ onBack, onNext, canNext, submit }: { onBack?: () => void; onNext?: () => void; canNext: boolean; submit?: boolean }): ReactNode {
  return (
    <div className="flex items-center justify-between mt-8">
      {onBack ? (
        <Button variant="ghost" icon={<ArrowLeft className="w-4 h-4" />} onClick={onBack}>
          Back
        </Button>
      ) : (
        <span />
      )}
      <Button variant="primary" size="lg" type={submit ? "submit" : "button"} onClick={submit ? undefined : onNext} disabled={!canNext}>
        Continue <ArrowRight className="w-4 h-4" />
      </Button>
    </div>
  );
}
