/**
 * KAAL's local inference engine.
 *
 * Providers, in "auto" order:
 *   bundled  – llama.cpp's llama-server shipped inside the desktop app
 *   ollama   – an Ollama install on this machine (localhost:11434)
 *   lmstudio – LM Studio's local server (localhost:1234)
 *   custom   – any OpenAI-compatible endpoint the user points at
 * Nothing here ever talks to a remote API.
 */

import { getModel, ggufUrl, DEFAULT_MODEL_ID, UPGRADE_MODEL_ID, type ModelInfo } from './catalog';
import * as desktop from './desktop';

export type ProviderId = 'bundled' | 'ollama' | 'lmstudio' | 'custom';

export interface AISettings {
  enabled: boolean;
  provider: 'auto' | ProviderId;
  modelId: string;
  customUrl: string;
  customModel: string;
  /** Use the GPU (Vulkan on Windows/Linux, Metal on macOS) for the bundled engine */
  gpu: boolean;
}

export type AIState = 'checking' | 'ready' | 'needs-setup' | 'starting' | 'downloading' | 'error' | 'disabled';

export interface AIStatus {
  state: AIState;
  provider?: ProviderId;
  model?: string;
  detail?: string;
  progress?: { downloaded: number; total: number | null };
  /** Bundled engine only: GPU in use, e.g. "NVIDIA GeForce RTX 3060" */
  accelerator?: string;
  /** Bundled engine only: why the GPU isn't used */
  gpuError?: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const SETTINGS_KEY = 'kaal_ai_settings';
const OLLAMA = 'http://127.0.0.1:11434';
const LMSTUDIO = 'http://127.0.0.1:1234';

const DEFAULT_SETTINGS: AISettings = {
  enabled: true,
  provider: 'auto',
  modelId: DEFAULT_MODEL_ID,
  customUrl: '',
  customModel: '',
  gpu: true,
};

// ── Settings ─────────────────────────────────────────────────────────────────

export function getSettings(): AISettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Has the user (or KAAL, once) picked a model, or are we on the default? */
function modelChosen(): boolean {
  try {
    return 'modelId' in JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    return false;
  }
}

/**
 * The model to use. If none was ever chosen and a better model is already
 * downloaded (e.g. from an earlier KAAL version), keep using that one instead
 * of silently dropping to the bundled default.
 */
async function currentModel(settings: AISettings): Promise<ModelInfo> {
  if (!modelChosen() && desktop.isDesktop()) {
    const upgrade = getModel(UPGRADE_MODEL_ID);
    const st = await desktop.modelFileStatus(upgrade.gguf.file).catch(() => null);
    if (st?.installed) {
      saveSettingsQuiet({ modelId: upgrade.id });
      return upgrade;
    }
  }
  return getModel(settings.modelId);
}

function saveSettingsQuiet(patch: Partial<AISettings>): void {
  let stored: Partial<AISettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    /* start fresh */
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...stored, ...patch }));
}

export function saveSettings(patch: Partial<AISettings>): AISettings {
  // Persist only what was explicitly set, so defaults can still change later
  saveSettingsQuiet(patch);
  resolved = null;
  void refresh();
  return getSettings();
}

// ── Status store ─────────────────────────────────────────────────────────────

let status: AIStatus = { state: 'checking' };
const listeners = new Set<(s: AIStatus) => void>();

function setStatus(next: AIStatus) {
  status = next;
  listeners.forEach((l) => l(status));
}

export function getStatus(): AIStatus {
  return status;
}

export function subscribe(listener: (s: AIStatus) => void): () => void {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

// ── Provider detection ───────────────────────────────────────────────────────

async function getJson(url: string, timeoutMs = 1500): Promise<any | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await desktop.localFetch(url, { signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export interface ProviderReport {
  bundled: { available: boolean; installed: boolean; running: boolean; shippedWithApp: boolean };
  ollama: { running: boolean; models: string[] };
  lmstudio: { running: boolean; models: string[] };
}

export async function detectProviders(model: ModelInfo = getModel(getSettings().modelId)): Promise<ProviderReport> {
  const [fileStatus, server, ollamaTags, lmModels] = await Promise.all([
    desktop.modelFileStatus(model.gguf.file).catch(() => null),
    desktop.serverStatus().catch(() => null),
    getJson(`${OLLAMA}/api/tags`),
    getJson(`${LMSTUDIO}/v1/models`),
  ]);
  return {
    bundled: {
      available: desktop.isDesktop(),
      installed: !!fileStatus?.installed,
      shippedWithApp: !!fileStatus?.bundled,
      running: !!server?.running && server.model_file === model.gguf.file,
    },
    ollama: {
      running: !!ollamaTags,
      models: (ollamaTags?.models ?? []).map((m: any) => String(m.name ?? m.model)),
    },
    lmstudio: {
      running: !!lmModels,
      models: (lmModels?.data ?? []).map((m: any) => String(m.id)),
    },
  };
}

/** "models/Qwen3.5-4B-Q4_K_M.gguf" → "Qwen3.5-4B" */
export function prettyModelName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  return base.replace(/\.gguf$/i, '').replace(/[-_.](Q\d[\w]*|F16|BF16|IQ\d\w*)$/i, '');
}

// ── Resolution ───────────────────────────────────────────────────────────────

interface Resolved {
  provider: ProviderId;
  baseUrl: string;
  model: string;
  label: string;
  /** Bundled engine: required Authorization key */
  apiKey?: string;
  accelerator?: string;
  gpuError?: string;
}

let resolved: Resolved | null = null;
let resolving: Promise<Resolved | null> | null = null;

export function ollamaHas(models: string[], tag: string): boolean {
  const [name, variant = 'latest'] = tag.split(':');
  return models.some((m) => {
    const [n, v = 'latest'] = m.split(':');
    return n === name && (v === variant || v.startsWith(variant + '-'));
  });
}

async function resolveProvider(): Promise<Resolved | null> {
  const settings = getSettings();
  if (!settings.enabled) {
    setStatus({ state: 'disabled' });
    return null;
  }
  const model = await currentModel(settings);

  if (settings.provider === 'custom') {
    if (!settings.customUrl) {
      setStatus({ state: 'needs-setup', detail: 'Add your server URL in Settings → Local AI.' });
      return null;
    }
    const base = settings.customUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
    const ok = await getJson(`${base}/v1/models`, 3000);
    if (!ok) {
      setStatus({ state: 'error', provider: 'custom', detail: `Can't reach ${base}.` });
      return null;
    }
    const name = settings.customModel || ok?.data?.[0]?.id || 'default';
    return { provider: 'custom', baseUrl: base, model: name, label: prettyModelName(name) };
  }

  const report = await detectProviders(model);
  const want = settings.provider;

  // 1. Bundled engine
  if ((want === 'auto' || want === 'bundled') && report.bundled.available && report.bundled.installed) {
    // start_llm_server reuses a running engine when the model and GPU choice
    // are unchanged, and switches engine when the GPU setting changed
    if (!report.bundled.running) {
      setStatus({
        state: 'starting',
        provider: 'bundled',
        model: model.name,
        detail: settings.gpu ? 'Loading the model (checking for a GPU)…' : 'Loading the model into memory…',
      });
    }
    let st: desktop.ServerStatus;
    try {
      st = await desktop.startServer(model.gguf.file, settings.gpu);
    } catch (e: any) {
      setStatus({ state: 'error', provider: 'bundled', model: model.name, detail: String(e?.message ?? e) });
      return null;
    }
    if (st.port) {
      return {
        provider: 'bundled',
        baseUrl: `http://127.0.0.1:${st.port}`,
        model: model.gguf.file,
        label: model.name,
        apiKey: st.api_key ?? undefined,
        accelerator: st.accelerator ?? undefined,
        gpuError: settings.gpu ? st.gpu_error ?? undefined : undefined,
      };
    }
  }

  // 2. Ollama
  if ((want === 'auto' || want === 'ollama') && report.ollama.running) {
    if (ollamaHas(report.ollama.models, model.ollama)) {
      return { provider: 'ollama', baseUrl: OLLAMA, model: model.ollama, label: `${model.name} (Ollama)` };
    }
    if (want === 'ollama') {
      setStatus({ state: 'needs-setup', provider: 'ollama', model: model.name, detail: `Ollama is running but doesn't have ${model.ollama} yet.` });
      return null;
    }
  }

  // 3. LM Studio (uses whatever model is loaded)
  if ((want === 'auto' || want === 'lmstudio') && report.lmstudio.running && report.lmstudio.models.length) {
    const name = report.lmstudio.models[0];
    return { provider: 'lmstudio', baseUrl: LMSTUDIO, model: name, label: `${prettyModelName(name)} (LM Studio)` };
  }

  setStatus({
    state: 'needs-setup',
    model: model.name,
    detail: report.bundled.available
      ? `Download ${model.name} (${model.sizeGB} GB) to turn on KAAL's AI.`
      : 'Install Ollama or LM Studio, or use the KAAL desktop app, to turn on local AI.',
  });
  return null;
}

/** Re-detect providers and update status. */
export async function refresh(): Promise<Resolved | null> {
  if (resolving) return resolving;
  setStatus({ ...status, state: status.state === 'downloading' ? 'downloading' : 'checking' });
  resolving = resolveProvider()
    .then((r) => {
      resolved = r;
      if (r) {
        setStatus({
          state: 'ready',
          provider: r.provider,
          model: r.label,
          accelerator: r.accelerator,
          gpuError: r.gpuError,
        });
      }
      return r;
    })
    .finally(() => {
      resolving = null;
    });
  return resolving;
}

async function ensureReady(): Promise<Resolved> {
  const r = resolved ?? (await refresh());
  if (!r) throw new Error(status.detail || 'Local AI is not set up yet.');
  return r;
}

export function isReady(): boolean {
  return status.state === 'ready';
}

// ── Inference ────────────────────────────────────────────────────────────────

function authHeaders(r: Resolved): Record<string, string> {
  return r.apiKey
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${r.apiKey}` }
    : { 'Content-Type': 'application/json' };
}

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
}

export async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const r = await ensureReady();
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 120_000);
  opts.signal?.addEventListener('abort', () => ctrl.abort());

  try {
    let res: Response;
    if (r.provider === 'ollama') {
      // Native API: lets us switch "thinking" off and request JSON reliably
      res = await desktop.localFetch(`${r.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: r.model,
          messages,
          stream: false,
          think: false,
          ...(opts.json ? { format: 'json' } : {}),
          options: { temperature: opts.temperature ?? 0.7, num_predict: opts.maxTokens ?? 1024 },
        }),
      });
      if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      return stripThinking(String(data?.message?.content ?? ''));
    }

    res = await desktop.localFetch(`${r.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: authHeaders(r),
      signal: ctrl.signal,
      body: JSON.stringify({
        model: r.model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens ?? 1024,
        stream: false,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
        // Disable reasoning traces for hybrid-thinking models (llama.cpp / LM Studio honour this)
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    if (!res.ok) throw new Error(`AI server error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    return stripThinking(String(data?.choices?.[0]?.message?.content ?? ''));
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('The local model took too long to answer.');
    // Server may have died (e.g. machine slept): re-detect next time
    resolved = null;
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

/** Hides a leading <think>…</think> block while text streams in. */
function visibleText(raw: string): string {
  const t = raw.trimStart();
  if (t.startsWith('<think>')) {
    const end = t.indexOf('</think>');
    return end === -1 ? '' : t.slice(end + 8).trimStart();
  }
  return raw;
}

/**
 * Streaming chat. Calls onText with the full visible text so far as tokens
 * arrive, and resolves with the final text.
 */
export async function chatStream(
  messages: ChatMessage[],
  onText: (textSoFar: string) => void,
  opts: ChatOptions = {},
): Promise<string> {
  const r = await ensureReady();
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 180_000);
  opts.signal?.addEventListener('abort', () => ctrl.abort());

  const isOllama = r.provider === 'ollama';
  const url = isOllama ? `${r.baseUrl}/api/chat` : `${r.baseUrl}/v1/chat/completions`;
  const body = isOllama
    ? {
        model: r.model,
        messages,
        stream: true,
        think: false,
        options: { temperature: opts.temperature ?? 0.7, num_predict: opts.maxTokens ?? 400 },
      }
    : {
        model: r.model,
        messages,
        stream: true,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens ?? 400,
        chat_template_kwargs: { enable_thinking: false },
      };

  let raw = '';
  try {
    const res = await desktop.localFetch(url, {
      method: 'POST',
      headers: authHeaders(r),
      signal: ctrl.signal,
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) throw new Error(`AI server error ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const l = line.trim();
        if (!l) continue;
        let piece = '';
        if (isOllama) {
          piece = JSON.parse(l)?.message?.content ?? '';
        } else if (l.startsWith('data:')) {
          const data = l.slice(5).trim();
          if (data === '[DONE]') continue;
          piece = JSON.parse(data)?.choices?.[0]?.delta?.content ?? '';
        }
        if (piece) {
          raw += piece;
          const visible = visibleText(raw);
          if (visible) onText(visible);
        }
      }
    }
    return stripThinking(raw);
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      if (raw) return stripThinking(raw);
      throw new Error('The local model took too long to answer.');
    }
    resolved = null;
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

/** Single-prompt convenience wrapper. */
export function complete(prompt: string, opts: ChatOptions & { system?: string } = {}): Promise<string> {
  const messages: ChatMessage[] = [];
  if (opts.system) messages.push({ role: 'system', content: opts.system });
  messages.push({ role: 'user', content: prompt });
  return chat(messages, opts);
}

// ── Setup actions ────────────────────────────────────────────────────────────

/** Download the selected model for the bundled engine, then start it. */
export async function installBundledModel(): Promise<void> {
  const model = getModel(getSettings().modelId);
  setStatus({ state: 'downloading', model: model.name, progress: { downloaded: 0, total: null }, detail: `Downloading ${model.name}…` });
  try {
    await desktop.downloadModel(ggufUrl(model), model.gguf.file, (p) =>
      setStatus({
        state: 'downloading',
        model: model.name,
        progress: { downloaded: p.downloaded, total: p.total },
        detail: `Downloading ${model.name}…`,
      }),
    );
  } catch (e: any) {
    setStatus({ state: 'error', model: model.name, detail: String(e?.message ?? e) });
    throw e;
  }
  resolved = null;
  await refresh();
}

/** Ask Ollama to pull the selected model, reporting progress. */
export async function pullWithOllama(): Promise<void> {
  const model = getModel(getSettings().modelId);
  setStatus({ state: 'downloading', provider: 'ollama', model: model.name, progress: { downloaded: 0, total: null }, detail: `Ollama is downloading ${model.ollama}…` });
  try {
    const res = await desktop.localFetch(`${OLLAMA}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model.ollama, stream: true }),
    });
    if (!res.ok || !res.body) throw new Error(`Ollama pull failed (${res.status})`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.error) throw new Error(ev.error);
        if (ev.total) {
          setStatus({
            state: 'downloading',
            provider: 'ollama',
            model: model.name,
            progress: { downloaded: ev.completed ?? 0, total: ev.total },
            detail: `Ollama is downloading ${model.ollama}…`,
          });
        }
      }
    }
  } catch (e: any) {
    setStatus({ state: 'error', provider: 'ollama', model: model.name, detail: String(e?.message ?? e) });
    throw e;
  }
  resolved = null;
  await refresh();
}

/** Try the GPU again after it failed (e.g. after a driver update). */
export async function retryGpu(): Promise<void> {
  await desktop.resetGpuProbe();
  await desktop.stopServer();
  resolved = null;
  await refresh();
}

/** Whether this desktop build ships the Vulkan GPU engine. */
export async function gpuEngineAvailable(): Promise<boolean> {
  return (await desktop.serverStatus().catch(() => null))?.gpu_engine_available ?? false;
}

export async function cancelInstall(): Promise<void> {
  await desktop.cancelDownload();
  resolved = null;
  await refresh();
}

export async function removeBundledModel(): Promise<void> {
  const model = getModel(getSettings().modelId);
  await desktop.stopServer();
  await desktop.deleteModel(model.gguf.file);
  resolved = null;
  await refresh();
}

/** Parse JSON out of a model reply (tolerates code fences and extra prose). */
export function parseJsonReply<T = any>(raw: string): T {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('The model did not return valid JSON.');
  }
}
