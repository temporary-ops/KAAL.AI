/**
 * Help: how KAAL works, shortcuts, privacy and troubleshooting.
 * Everything here is answerable offline.
 */

import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Brain, ChevronDown, Keyboard, Lock, Search, Sparkles, Zap } from "lucide-react";
import { ScreenHeader, SCREEN_ANIMATIONS } from "./ui/ScreenHeader";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

const SHORTCUTS = [
  { keys: [MOD, "K"], label: "Search and jump anywhere" },
  { keys: [MOD, "Shift", "B"], label: "Open the brain dump" },
  { keys: [MOD, "Enter"], label: "Add an item in the Creative Canvas" },
  { keys: ["Esc"], label: "Close a dialog or panel" },
];

const GUIDES = [
  {
    icon: Brain,
    title: "Empty your head",
    text: "Type everything on your mind into the brain dump. KAAL splits it into tasks, worries and ideas, spots deadlines like “by Friday”, and schedules around your energy.",
    action: { label: "Open brain dump", to: "/agent" },
  },
  {
    icon: Zap,
    title: "Check in on your energy",
    text: "A quick check-in a few times a day. After about 10, KAAL learns your rhythm on this device and forecasts your energy for the next few hours.",
    action: { label: "Log energy", to: "/energy" },
  },
  {
    icon: Sparkles,
    title: "Ask KAAL",
    text: "Stuck or overwhelmed? Ask for a next step. KAAL sees your tasks, energy and focus for today and answers with a local AI model, or its built-in coach.",
    action: { label: "Ask KAAL", to: "/agent?tab=chat" },
  },
];

const FAQ = [
  {
    q: "Where is my data stored?",
    a: "Only on this computer, in KAAL's local database. There is no account and no cloud copy. Use Settings → Your data to export a backup file.",
  },
  {
    q: "Does KAAL need the internet?",
    a: "No. The only time it goes online is when you choose to download an AI model (from Hugging Face). Everything else, including the model itself, runs offline.",
  },
  {
    q: "Which AI model should I use?",
    a: "Qwen3.5 4B is the default and works well on laptops with 8 GB of memory or more. On older or low-memory machines, pick Gemma 4 E2B or Phi-4 mini. Change it any time in Settings → Local AI.",
  },
  {
    q: "The AI answers slowly. What can I do?",
    a: "Replies are fastest on Apple Silicon Macs and PCs with a graphics card. On a CPU-only laptop, choose a smaller model, close heavy apps, or let KAAL use Ollama if you already run it with GPU support.",
  },
  {
    q: "Can I use Ollama or LM Studio instead?",
    a: "Yes. KAAL detects them automatically on this computer. In Settings → Local AI, set the engine to Ollama or LM Studio, or point it at any OpenAI-compatible server on your network.",
  },
  {
    q: "Does KAAL work without any AI model?",
    a: "Yes. Task ranking, nudges, the brain-dump organizer and the coach's built-in answers all run on algorithms that need no model. The model makes coaching more personal.",
  },
  {
    q: "What happens when I close the window?",
    a: "KAAL keeps running in the system tray so it can still nudge you. Choose Quit from the tray icon to close it completely.",
  },
  {
    q: "How do nudges choose their tone?",
    a: "Nudges come from a library of 1,351 messages. KAAL picks a tone from your current energy and learns which tone you actually act on, and uses wording for your role (student, developer or knowledge worker).",
  },
];

export function HelpScreen() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(0);

  const faq = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? FAQ.filter((f) => (f.q + " " + f.a).toLowerCase().includes(q)) : FAQ;
  }, [query]);

  return (
    <div className="flex-1 overflow-y-auto" style={{ backgroundColor: "#F8F9FA" }}>
      <ScreenHeader label="Help" title="How KAAL works" />

      <div className="max-w-5xl mx-auto px-6 md:px-10 py-10 space-y-12">
        {/* Getting started */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#6B7280] mb-4">Getting started</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {GUIDES.map((g) => (
              <div key={g.title} className="p-6 rounded-2xl bg-white border border-[#E5E7EB] flex flex-col">
                <div className="w-10 h-10 rounded-xl bg-[#111827] text-white flex items-center justify-center mb-4">
                  <g.icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg text-[#111827] mb-2" style={{ fontFamily: "Playfair Display, serif" }}>
                  {g.title}
                </h3>
                <p className="text-sm text-[#4B5563] leading-relaxed flex-1">{g.text}</p>
                <button
                  onClick={() => navigate(g.action.to)}
                  className="mt-4 self-start text-sm font-semibold text-[#111827] hover:underline"
                >
                  {g.action.label} →
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Shortcuts + privacy */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-6 rounded-2xl bg-white border border-[#E5E7EB]">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111827] mb-4">
              <Keyboard className="w-4 h-4" /> Keyboard shortcuts
            </h2>
            <ul className="space-y-3">
              {SHORTCUTS.map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-[#4B5563]">{s.label}</span>
                  <span className="flex gap-1">
                    {s.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-2 py-0.5 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] text-xs font-medium text-[#111827]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="p-6 rounded-2xl bg-[#111827] text-white">
            <h2 className="flex items-center gap-2 text-base font-semibold mb-3">
              <Lock className="w-4 h-4" /> Private by design
            </h2>
            <ul className="space-y-2 text-sm text-gray-300 leading-relaxed">
              <li>• No account, no sign-in, no analytics or trackers.</li>
              <li>• Your tasks, check-ins and history never leave this computer.</li>
              <li>• The AI model runs locally; prompts are never sent anywhere.</li>
              <li>• Delete everything any time from Settings → Your data.</li>
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#6B7280]">Questions</h2>
            <label className="relative w-full sm:w-72">
              <span className="sr-only">Search questions</span>
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search questions…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5E7EB] bg-white text-sm focus:outline-none focus:border-[#111827]"
              />
            </label>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] divide-y divide-[#F3F4F6]">
            {faq.length === 0 && <p className="p-5 text-sm text-[#6B7280]">No questions match “{query}”.</p>}
            {faq.map((f, i) => (
              <div key={f.q}>
                <button
                  onClick={() => setOpen(open === i ? null : i)}
                  aria-expanded={open === i}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-medium text-[#111827]">{f.q}</span>
                  <ChevronDown className={`w-4 h-4 text-[#6B7280] transition-transform ${open === i ? "rotate-180" : ""}`} />
                </button>
                {open === i && <p className="px-5 pb-4 -mt-1 text-sm text-[#4B5563] leading-relaxed">{f.a}</p>}
              </div>
            ))}
          </div>
        </section>
      </div>

      <style>{SCREEN_ANIMATIONS}</style>
    </div>
  );
}
