/**
 * The bundled engine path of the local AI service, with the Tauri bridge
 * mocked: GPU preference, GPU status/fallback reporting, and the per-launch
 * API key on every request.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls: { startServer: any[]; fetch: { url: string; headers: Record<string, string> }[] } = {
  startServer: [],
  fetch: [],
};
let serverReply: any;

vi.mock('../services/local-ai/desktop', () => ({
  isDesktop: () => true,
  systemInfo: async () => ({ total_memory_gb: 16, os: 'windows', arch: 'x86_64' }),
  modelFileStatus: async () => ({ installed: true, path: 'C:\\m.gguf', size_bytes: 3e9 }),
  serverStatus: async () => ({ ...serverReply, running: false }),
  startServer: async (file: string, useGpu: boolean) => {
    calls.startServer.push({ file, useGpu });
    return serverReply;
  },
  stopServer: async () => {},
  resetGpuProbe: async () => {},
  downloadModel: async () => {},
  cancelDownload: async () => {},
  deleteModel: async () => {},
  localFetch: async (url: string, init?: RequestInit) => {
    calls.fetch.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    // Ollama / LM Studio are not running
    if (url.includes(':11434') || url.includes(':1234')) throw new Error('connection refused');
    if (url.endsWith('/v1/chat/completions') && init?.body && JSON.parse(String(init.body)).stream) {
      const enc = new TextEncoder();
      const body = new ReadableStream({
        start(c) {
          c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Start "}}]}\n'));
          c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"with Priya."}}]}\n'));
          c.enqueue(enc.encode('data: [DONE]\n'));
          c.close();
        },
      });
      return new Response(body, { status: 200 });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
  },
}));

const engine = await import('../services/local-ai/engine');

const baseReply = {
  running: true,
  port: 45000,
  api_key: 'k-123',
  model_file: 'Qwen3.5-4B-Q4_K_M.gguf',
  engine: 'vulkan',
  accelerator: 'NVIDIA GeForce RTX 3060',
  gpu_engine_available: true,
  gpu_error: null,
};

beforeEach(() => {
  localStorage.clear();
  calls.startServer.length = 0;
  calls.fetch.length = 0;
  serverReply = { ...baseReply };
});

describe('bundled engine', () => {
  it('starts with the GPU by default and reports the GPU', async () => {
    engine.saveSettings({ provider: 'bundled' });
    await engine.refresh();
    expect(calls.startServer.at(-1)).toEqual({ file: 'Qwen3.5-4B-Q4_K_M.gguf', useGpu: true });
    const s = engine.getStatus();
    expect(s.state).toBe('ready');
    expect(s.accelerator).toBe('NVIDIA GeForce RTX 3060');
    expect(s.gpuError).toBeUndefined();
  });

  it('reports a CPU fallback and its reason', async () => {
    serverReply = { ...baseReply, engine: 'cpu', accelerator: null, gpu_error: 'Vulkan isn’t available on this computer.' };
    engine.saveSettings({ provider: 'bundled' });
    await engine.refresh();
    const s = engine.getStatus();
    expect(s.state).toBe('ready');
    expect(s.accelerator).toBeUndefined();
    expect(s.gpuError).toMatch(/Vulkan/);
  });

  it('passes the GPU setting through and hides GPU errors when the GPU is off', async () => {
    serverReply = { ...baseReply, engine: 'cpu', accelerator: null, gpu_error: 'whatever' };
    engine.saveSettings({ provider: 'bundled', gpu: false });
    await engine.refresh();
    expect(calls.startServer.at(-1).useGpu).toBe(false);
    expect(engine.getStatus().gpuError).toBeUndefined();
  });

  it('defaults to the bundled 2B model, but keeps a previously downloaded 4B', async () => {
    // Nothing chosen and the upgrade model is on disk (mock reports every file installed)
    engine.saveSettings({ provider: 'bundled' });
    await engine.refresh();
    expect(calls.startServer.at(-1).file).toBe('Qwen3.5-4B-Q4_K_M.gguf');
    // An explicit choice always wins
    engine.saveSettings({ modelId: 'qwen3.5-2b' });
    await engine.refresh();
    expect(calls.startServer.at(-1).file).toBe('Qwen3.5-2B-Q4_K_M.gguf');
    expect(engine.getSettings().modelId).toBe('qwen3.5-2b');
  });

  it('sends the per-launch API key on chat and streaming requests', async () => {
    engine.saveSettings({ provider: 'bundled' });
    await engine.refresh();
    expect(await engine.complete('hi')).toBe('ok');
    let seen = '';
    const streamed = await engine.chatStream([{ role: 'user', content: 'stuck' }], (t) => (seen = t));
    expect(streamed).toBe('Start with Priya.');
    expect(seen).toBe('Start with Priya.');
    const chatCalls = calls.fetch.filter((c) => c.url === 'http://127.0.0.1:45000/v1/chat/completions');
    expect(chatCalls).toHaveLength(2);
    for (const c of chatCalls) expect(c.headers.Authorization).toBe('Bearer k-123');
  });
});
