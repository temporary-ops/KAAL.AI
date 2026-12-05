/**
 * Set up and manage KAAL's on-device AI model.
 * Used in onboarding (compact) and Settings → Local AI (full).
 */

import { useEffect, useState } from "react";
import { AlertCircle, Check, Cpu, Download, RefreshCw, Trash2, X } from "lucide-react";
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
  type AIStatus,
} from "../services/local-ai";
import { modelFileStatus } from "../services/local-ai/desktop";
import { Badge, Button, Callout, cn, ProgressBar, SettingRow, Spinner, Switch } from "./kit";

const PROVIDERS: { id: AISettings["provider"]; label: string; hint: string }[] = [
  { id: "auto", label: "Automatic", hint: "KAAL's built-in engine, then Ollama, then LM Studio." },
  { id: "bundled", label: "Built-in engine", hint: "Runs inside KAAL (desktop app only)." },
  { id: "ollama", label: "Ollama", hint: "Uses your Ollama install on this computer." },
  { id: "lmstudio", label: "LM Studio", hint: "Uses the model loaded in LM Studio's local server." },
  { id: "custom", label: "Custom server", hint: "Any OpenAI-compatible server on your network." },
];

type FileState = Record<string, { installed: boolean; bundled: boolean }>;

function formatBytes(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`;
}

export function ModelSetupCard({ compact = false }: { compact?: boolean }) {
  const { status, settings, update, refresh } = useLocalAI();
  const [report, setReport] = useState<ProviderReport | null>(null);
  const [files, setFiles] = useState<FileState>({});
  const [ramGB, setRamGB] = useState<number | null>(null);
  const [gpuEngine, setGpuEngine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const desktop = isDesktop();
  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
  const model = getModel(settings.modelId);
  const recommended = recommendModel(ramGB);
  const usesBuiltIn = settings.provider === "auto" || settings.provider === "bundled";

  useEffect(() => {
    systemInfo().then((s) => setRamGB(s?.total_memory_gb || null)).catch(() => {});
    if (desktop) gpuEngineAvailable().then(setGpuEngine).catch(() => {});
    void refresh();
  }, [desktop, refresh]);

  // Which models are on disk (shipped with the app or downloaded)
  useEffect(() => {
    detectProviders(model).then(setReport).catch(() => setReport(null));
    if (!desktop) return;
    Promise.all(MODELS.map(async (m) => [m.id, await modelFileStatus(m.gguf.file).catch(() => null)] as const)).then((rows) =>
      setFiles(Object.fromEntries(rows.map(([id, st]) => [id, { installed: !!st?.installed, bundled: !!st?.bundled }]))),
    );
  }, [desktop, settings.modelId, settings.provider, status.state]);

  const run = async (fn: () => Promise<unknown>) => {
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
  const pct = status.progress?.total
    ? Math.min(100, Math.round((status.progress.downloaded / status.progress.total) * 100))
    : null;
  const selectedFile = files[model.id];
  const needsDownload = desktop && usesBuiltIn && !selectedFile?.installed;
  const canOllamaPull =
    !!report?.ollama.running &&
    (settings.provider === "auto" || settings.provider === "ollama") &&
    !ollamaHas(report.ollama.models, model.ollama) &&
    status.state !== "ready";
  const showGpu = desktop && (gpuEngine || isMac) && usesBuiltIn;

  return (
    <div className="space-y-5">
      <StatusLine status={status} />

      {downloading && (
        <div>
          <ProgressBar value={pct} />
          <div className="flex justify-between mt-1.5 text-xs text-fg-muted tabular">
            <span>
              {status.progress && formatBytes(status.progress.downloaded)}
              {status.progress?.total ? ` of ${formatBytes(status.progress.total)}` : ""}
            </span>
            <button onClick={() => run(cancelInstall)} className="flex items-center gap-1 hover:text-fg">
              <X className="w-3 h-3" /> Cancel
            </button>
          </div>
        </div>
      )}

      {/* Model */}
      <fieldset disabled={downloading} className="space-y-2">
        <legend className="text-sm font-medium text-fg mb-2">Model</legend>
        {MODELS.map((m) => {
          const selected = m.id === settings.modelId;
          const file = files[m.id];
          const tooBig = ramGB !== null && ramGB < m.minRamGB;
          return (
            <label
              key={m.id}
              className={cn(
                "flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors",
                selected ? "border-fg bg-surface" : "border-border bg-surface hover:border-border-strong",
              )}
            >
              <input
                type="radio"
                name="kaal-model"
                className="mt-1 accent-[var(--primary)]"
                checked={selected}
                onChange={() => update({ modelId: m.id })}
              />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-fg">{m.name}</span>
                  <span className="text-xs text-fg-subtle tabular">{m.sizeGB} GB</span>
                  {file?.bundled ? (
                    <Badge tone="success">Included</Badge>
                  ) : file?.installed ? (
                    <Badge tone="success">Downloaded</Badge>
                  ) : null}
                  {m.id === recommended.id && <Badge>Recommended</Badge>}
                  {tooBig && <Badge tone="warning">Needs {m.minRamGB} GB memory</Badge>}
                </span>
                {!compact && (
                  <span className="block text-[13px] text-fg-muted mt-0.5">
                    {m.description} {m.license} licence.
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      {/* Actions for the selected model */}
      {!downloading && (needsDownload || canOllamaPull) && (
        <div className="flex flex-wrap gap-2">
          {needsDownload && (
            <Button variant="primary" icon={<Download className="w-4 h-4" />} loading={busy} onClick={() => run(installBundledModel)}>
              Download {model.name} ({model.sizeGB} GB)
            </Button>
          )}
          {canOllamaPull && (
            <Button icon={<Download className="w-4 h-4" />} disabled={busy} onClick={() => run(pullWithOllama)}>
              Get {model.ollama} with Ollama
            </Button>
          )}
        </div>
      )}

      {/* GPU */}
      {showGpu && (
        <div className="rounded-xl border border-border px-4">
          <SettingRow
            title="Use the graphics card"
            description={
              isMac
                ? "Runs the model on your Mac's GPU (Metal) for much faster replies."
                : "Runs the model on your GPU with Vulkan (NVIDIA, AMD or Intel). KAAL falls back to the processor if it can't."
            }
          >
            <Switch
              label="Use the graphics card"
              checked={settings.gpu}
              disabled={downloading || status.state === "starting"}
              onChange={(gpu) => update({ gpu })}
            />
          </SettingRow>
          {settings.gpu && status.gpuError && status.state === "ready" && (
            <Callout tone="warning" icon={<AlertCircle className="w-4 h-4" />} className="mb-4">
              Running on the processor: {status.gpuError}{" "}
              <button onClick={() => run(retryGpu)} disabled={busy} className="font-medium underline hover:no-underline">
                Try the GPU again
              </button>
            </Callout>
          )}
        </div>
      )}

      {/* Engine (full view) */}
      {!compact && (
        <div className="space-y-2">
          <label htmlFor="kaal-provider" className="block text-sm font-medium text-fg">
            Engine
          </label>
          <select
            id="kaal-provider"
            value={settings.provider}
            onChange={(e) => update({ provider: e.target.value as AISettings["provider"] })}
            className="w-full h-10 px-3 rounded-xl border border-border bg-surface text-sm text-fg hover:border-border-strong focus:border-fg focus:outline-none"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="text-[13px] text-fg-muted">{PROVIDERS.find((p) => p.id === settings.provider)?.hint}</p>
          {settings.provider === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <input
                aria-label="Server address"
                placeholder="http://192.168.1.20:8080"
                defaultValue={settings.customUrl}
                onBlur={(e) => update({ customUrl: e.target.value.trim() })}
                className="h-10 px-3 rounded-xl border border-border bg-surface text-sm text-fg focus:border-fg focus:outline-none"
              />
              <input
                aria-label="Model name"
                placeholder="Model name (optional)"
                defaultValue={settings.customModel}
                onBlur={(e) => update({ customModel: e.target.value.trim() })}
                className="h-10 px-3 rounded-xl border border-border bg-surface text-sm text-fg focus:border-fg focus:outline-none"
              />
            </div>
          )}
          {report && (
            <p className="text-xs text-fg-subtle">
              Found: {report.bundled.available ? "built-in engine" : "no built-in engine (running in a browser)"} ·{" "}
              {report.ollama.running ? `Ollama (${report.ollama.models.length} models)` : "no Ollama"} ·{" "}
              {report.lmstudio.running ? "LM Studio" : "no LM Studio"}
            </p>
          )}
        </div>
      )}

      {!downloading && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            icon={<RefreshCw className={cn("w-3.5 h-3.5", status.state === "checking" && "animate-spin")} />}
            disabled={busy || status.state === "checking" || status.state === "starting"}
            onClick={() => run(refresh)}
          >
            Check again
          </Button>
          {!compact && selectedFile?.installed && !selectedFile.bundled && usesBuiltIn && (
            <Button size="sm" variant="danger" icon={<Trash2 className="w-3.5 h-3.5" />} disabled={busy} onClick={() => run(removeBundledModel)}>
              Remove {model.name}
            </Button>
          )}
        </div>
      )}

      {!desktop && status.state !== "ready" && (
        <p className="text-[13px] text-fg-muted leading-relaxed">
          You're using KAAL in a browser. Install Ollama and run{" "}
          <code className="px-1.5 py-0.5 rounded-md bg-surface-2 text-fg font-mono text-xs">ollama pull {model.ollama}</code>, or use the
          KAAL desktop app, which has the model built in.
        </p>
      )}

      {error && (
        <Callout tone="danger" icon={<AlertCircle className="w-4 h-4" />}>
          {error}
        </Callout>
      )}

      <p className="text-xs text-fg-subtle">
        Everything runs on this computer. Without a model, KAAL still ranks tasks, sends nudges and answers with its built-in coach.
      </p>
    </div>
  );
}

function StatusLine({ status }: { status: AIStatus }) {
  const ready = status.state === "ready";
  const working = status.state === "checking" || status.state === "starting" || status.state === "downloading";
  const label =
    {
      ready: `Ready · ${status.model ?? ""}${
        status.provider === "bundled" ? (status.accelerator ? ` · ${status.accelerator}` : " · processor") : ""
      }`,
      checking: "Looking for a model…",
      starting: status.detail ?? "Starting…",
      downloading: status.detail ?? "Downloading…",
      "needs-setup": status.detail ?? "Not set up yet",
      error: status.detail ?? "Something went wrong",
      disabled: "Local AI is turned off",
    }[status.state] ?? "";
  return (
    <div className="flex items-center gap-3 px-3.5 py-3 rounded-xl bg-surface-2" role="status" aria-live="polite">
      <span
        className={cn(
          "w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0",
          ready ? "bg-success-soft text-success" : status.state === "error" ? "bg-danger-soft text-danger" : "bg-surface-3 text-fg-muted",
        )}
      >
        {ready ? <Check className="w-4 h-4" /> : working ? <Spinner /> : status.state === "error" ? <AlertCircle className="w-4 h-4" /> : <Cpu className="w-4 h-4" />}
      </span>
      <span className="text-sm text-fg min-w-0">{label}</span>
    </div>
  );
}
