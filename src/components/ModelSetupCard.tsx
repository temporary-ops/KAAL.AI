/**
 * Set up and manage KAAL's on-device AI model.
 * Used in onboarding (compact) and Settings → Local AI (full).
 */

import { useEffect, useState } from "react";
import { Check, Cpu, Download, Loader2, RefreshCw, Trash2, X, AlertCircle, Zap } from "lucide-react";
import { useLocalAI } from "../hooks/useLocalAI";
import {
  MODELS,
  detectProviders,
  installBundledModel,
  pullWithOllama,
  cancelInstall,
  removeBundledModel,
  recommendModel,
  isDesktop,
  systemInfo,
  getModel,
  ollamaHas,
  retryGpu,
  gpuEngineAvailable,
  type ProviderReport,
  type AISettings,
} from "../services/local-ai";

const PROVIDERS: { id: AISettings["provider"]; label: string; hint: string }[] = [
  { id: "auto", label: "Automatic", hint: "Built-in engine, then Ollama, then LM Studio" },
  { id: "bundled", label: "Built-in (llama.cpp)", hint: "Runs inside KAAL. Desktop app only." },
  { id: "ollama", label: "Ollama", hint: "Uses your Ollama install on localhost:11434" },
  { id: "lmstudio", label: "LM Studio", hint: "Uses the model loaded in LM Studio's server" },
  { id: "custom", label: "Custom server", hint: "Any OpenAI-compatible endpoint on your network" },
];

function formatBytes(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  return `${Math.round(n / 1e6)} MB`;
}

export function ModelSetupCard({ compact = false }: { compact?: boolean }) {
  const { status, settings, update, refresh } = useLocalAI();
  const [report, setReport] = useState<ProviderReport | null>(null);
  const [ramGB, setRamGB] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const desktop = isDesktop();
  const [gpuEngine, setGpuEngine] = useState(false);
  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
  useEffect(() => {
    if (desktop) gpuEngineAvailable().then(setGpuEngine).catch(() => {});
  }, [desktop]);
  // GPU option applies to the built-in engine (Vulkan on Windows/Linux, Metal on Mac)
  const showGpu = desktop && (gpuEngine || isMac) && (settings.provider === "auto" || settings.provider === "bundled");
  const model = getModel(settings.modelId);
  const recommended = recommendModel(ramGB);

  useEffect(() => {
    systemInfo().then((s) => setRamGB(s?.total_memory_gb || null)).catch(() => {});
  }, []);

  useEffect(() => {
    detectProviders(model).then(setReport).catch(() => setReport(null));
  }, [settings.modelId, settings.provider, status.state]);

  useEffect(() => {
    void refresh();
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const downloading = status.state === "downloading";
  const pct =
    status.progress?.total ? Math.min(100, Math.round((status.progress.downloaded / status.progress.total) * 100)) : null;
  const ollamaMissingModel = !!report?.ollama.running && !ollamaHas(report.ollama.models, model.ollama);
  const canBundled = desktop && (settings.provider === "auto" || settings.provider === "bundled");
  const canOllamaPull = report?.ollama.running && (settings.provider === "auto" || settings.provider === "ollama") && ollamaMissingModel;

  return (
    <div className="space-y-5">
      {/* Status */}
      <StatusLine status={status} />

      {downloading && (
        <div>
          <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden" role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
            <div
              className={`h-full bg-[#111827] transition-all duration-300 ${pct === null ? "animate-pulse w-1/3" : ""}`}
              style={pct !== null ? { width: `${pct}%` } : undefined}
            />
          </div>
          <div className="flex justify-between mt-1.5 text-xs text-[#6B7280]">
            <span>
              {status.progress && formatBytes(status.progress.downloaded)}
              {status.progress?.total ? ` of ${formatBytes(status.progress.total)}` : ""}
            </span>
            <button onClick={() => run(cancelInstall)} className="flex items-center gap-1 hover:text-[#111827]">
              <X className="w-3 h-3" /> Cancel
            </button>
          </div>
        </div>
      )}

      {/* Model picker */}
      <fieldset disabled={downloading} className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6B7280] mb-2">Model</legend>
        {MODELS.map((m) => {
          const selected = m.id === settings.modelId;
          const tooBig = ramGB !== null && ramGB < m.minRamGB;
          return (
            <label
              key={m.id}
              className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${
                selected ? "border-[#111827] bg-white" : "border-[#E5E7EB] bg-white/60 hover:border-[#9CA3AF]"
              }`}
            >
              <input
                type="radio"
                name="kaal-model"
                className="mt-1 accent-[#111827]"
                checked={selected}
                onChange={() => update({ modelId: m.id })}
              />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-[#111827]">{m.name}</span>
                  <span className="text-xs text-[#6B7280]">{m.sizeGB} GB</span>
                  {m.id === recommended.id && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#111827] text-white">
                      Recommended
                    </span>
                  )}
                  {tooBig && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      Needs {m.minRamGB} GB RAM
                    </span>
                  )}
                </span>
                {!compact && <span className="block text-xs text-[#6B7280] mt-0.5">{m.description} · {m.license}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>

      {/* GPU acceleration (built-in engine) */}
      {showGpu && (
        <div className="space-y-2">
          <label className="flex items-start justify-between gap-4 p-3 rounded-xl border-2 border-[#E5E7EB] bg-white cursor-pointer">
            <span>
              <span className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                <Zap className="w-4 h-4" /> Use GPU acceleration
              </span>
              <span className="block text-xs text-[#6B7280] mt-0.5">
                {isMac
                  ? "Runs the model on your Mac's GPU with Metal. Much faster replies."
                  : "Runs the model on your graphics card with Vulkan (NVIDIA, AMD or Intel). Falls back to the CPU if the GPU can't be used."}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="mt-1 w-5 h-5 accent-[#111827] flex-shrink-0"
              checked={settings.gpu}
              disabled={downloading || status.state === "starting"}
              onChange={(e) => update({ gpu: e.target.checked })}
            />
          </label>
          {settings.gpu && status.gpuError && status.state === "ready" && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900" role="status">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span className="flex-1">
                Running on the CPU: {status.gpuError}
                <button
                  onClick={() => run(retryGpu)}
                  disabled={busy}
                  className="ml-2 font-semibold underline hover:no-underline disabled:opacity-60"
                >
                  Try the GPU again
                </button>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Provider (full view only) */}
      {!compact && (
        <div className="space-y-2">
          <label htmlFor="kaal-provider" className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6B7280]">
            Engine
          </label>
          <select
            id="kaal-provider"
            value={settings.provider}
            onChange={(e) => update({ provider: e.target.value as AISettings["provider"] })}
            className="w-full px-3 py-2.5 rounded-xl border-2 border-[#E5E7EB] bg-white text-sm focus:outline-none focus:border-[#111827]"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-[#6B7280]">{PROVIDERS.find((p) => p.id === settings.provider)?.hint}</p>
          {settings.provider === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <input
                aria-label="Server URL"
                placeholder="http://192.168.1.20:8080"
                defaultValue={settings.customUrl}
                onBlur={(e) => update({ customUrl: e.target.value.trim() })}
                className="px-3 py-2.5 rounded-xl border-2 border-[#E5E7EB] bg-white text-sm focus:outline-none focus:border-[#111827]"
              />
              <input
                aria-label="Model name"
                placeholder="Model name (optional)"
                defaultValue={settings.customModel}
                onBlur={(e) => update({ customModel: e.target.value.trim() })}
                className="px-3 py-2.5 rounded-xl border-2 border-[#E5E7EB] bg-white text-sm focus:outline-none focus:border-[#111827]"
              />
            </div>
          )}
          {report && (
            <p className="text-xs text-[#6B7280]">
              Detected: {report.bundled.available ? "built-in engine" : "no built-in engine (browser)"} ·{" "}
              {report.ollama.running ? `Ollama (${report.ollama.models.length} models)` : "no Ollama"} ·{" "}
              {report.lmstudio.running ? "LM Studio" : "no LM Studio"}
            </p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {status.state !== "ready" && !downloading && canBundled && !report?.bundled.installed && (
          <button
            onClick={() => run(installBundledModel)}
            disabled={busy}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-black disabled:opacity-60"
          >
            <Download className="w-4 h-4" /> Download {model.name} ({model.sizeGB} GB)
          </button>
        )}
        {status.state !== "ready" && !downloading && canOllamaPull && (
          <button
            onClick={() => run(pullWithOllama)}
            disabled={busy}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-[#111827] text-[#111827] text-sm font-semibold hover:bg-[#111827] hover:text-white disabled:opacity-60"
          >
            <Download className="w-4 h-4" /> Get {model.ollama} with Ollama
          </button>
        )}
        {!downloading && (
          <button
            onClick={() => run(async () => void (await refresh()))}
            disabled={busy || status.state === "checking" || status.state === "starting"}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-[#E5E7EB] text-[#374151] text-sm font-semibold hover:border-[#9CA3AF] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${status.state === "checking" ? "animate-spin" : ""}`} /> Check again
          </button>
        )}
        {!compact && report?.bundled.installed && !downloading && (
          <button
            onClick={() => run(removeBundledModel)}
            disabled={busy}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-red-600 text-sm font-semibold hover:bg-red-50 disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" /> Remove downloaded model
          </button>
        )}
      </div>

      {!desktop && status.state !== "ready" && (
        <p className="text-xs text-[#6B7280] leading-relaxed">
          You're running KAAL in a browser. Install{" "}
          <span className="font-semibold text-[#111827]">Ollama</span> and run{" "}
          <code className="px-1 py-0.5 rounded bg-[#F3F4F6] text-[#111827]">ollama pull {model.ollama}</code>, or use the
          KAAL desktop app, which includes its own engine.
        </p>
      )}

      {error && (
        <p className="text-xs text-red-600 flex items-start gap-1.5" role="alert">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> {error}
        </p>
      )}

      <p className="text-xs text-[#9CA3AF]">
        KAAL works without AI too: task ranking, nudges and the brain-dump organizer run on built-in algorithms.
      </p>
    </div>
  );
}

function StatusLine({ status }: { status: ReturnType<typeof useLocalAI>["status"] }) {
  const map: Record<string, { color: string; label: string; icon: JSX.Element }> = {
    ready: {
      color: "#10B981",
      label: `Ready · ${status.model ?? ""}${
        status.provider === "bundled"
          ? status.accelerator
            ? ` · GPU: ${status.accelerator}`
            : " · CPU"
          : ""
      }`,
      icon: <Check className="w-4 h-4" />,
    },
    checking: { color: "#9CA3AF", label: "Looking for a local model…", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
    starting: { color: "#6366F1", label: status.detail ?? "Starting…", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
    downloading: { color: "#6366F1", label: status.detail ?? "Downloading…", icon: <Download className="w-4 h-4" /> },
    "needs-setup": { color: "#F59E0B", label: status.detail ?? "Not set up yet", icon: <Cpu className="w-4 h-4" /> },
    error: { color: "#EF4444", label: status.detail ?? "Something went wrong", icon: <AlertCircle className="w-4 h-4" /> },
    disabled: { color: "#9CA3AF", label: "Local AI is turned off", icon: <Cpu className="w-4 h-4" /> },
  };
  const s = map[status.state] ?? map.checking;
  return (
    <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E5E7EB]" role="status" aria-live="polite">
      <span
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 text-white"
        style={{ background: s.color }}
      >
        {s.icon}
      </span>
      <span className="text-sm text-[#111827] leading-snug pt-1.5">{s.label}</span>
    </div>
  );
}
