/**
 * Bridge to the Tauri (Rust) side of the desktop app.
 * Every function is safe to call in a plain browser: it reports "not desktop".
 *
 * Rust commands live in src-tauri/src/llm.rs.
 */

import { isTauri, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export const isDesktop = (): boolean => {
  try {
    return isTauri();
  } catch {
    return false;
  }
};

export interface SystemInfo {
  total_memory_gb: number;
  os: string;
  arch: string;
}

export interface ModelFileStatus {
  installed: boolean;
  /** Shipped inside the app (can't be removed) */
  bundled: boolean;
  path: string;
  size_bytes: number;
}

export interface ServerStatus {
  running: boolean;
  port: number | null;
  /** Per-launch key the engine requires */
  api_key: string | null;
  model_file: string | null;
  /** "vulkan" | "cpu" */
  engine: string | null;
  /** GPU in use, e.g. "NVIDIA GeForce RTX 3060" */
  accelerator: string | null;
  /** This build ships the Vulkan GPU engine (Windows/Linux) */
  gpu_engine_available: boolean;
  /** Why the GPU isn't being used */
  gpu_error: string | null;
}

export interface DownloadProgress {
  file: string;
  downloaded: number;
  total: number | null;
}

export async function systemInfo(): Promise<SystemInfo | null> {
  if (!isDesktop()) return null;
  return invoke<SystemInfo>('system_info');
}

export async function modelFileStatus(file: string): Promise<ModelFileStatus | null> {
  if (!isDesktop()) return null;
  return invoke<ModelFileStatus>('model_status', { file });
}

export async function downloadModel(
  url: string,
  file: string,
  onProgress: (p: DownloadProgress) => void,
): Promise<void> {
  if (!isDesktop()) throw new Error('Model download is only available in the desktop app.');
  const unlisten: UnlistenFn = await listen<DownloadProgress>('model-download-progress', (e) => {
    if (e.payload.file === file) onProgress(e.payload);
  });
  try {
    await invoke('download_model', { url, file });
  } finally {
    unlisten();
  }
}

export async function cancelDownload(): Promise<void> {
  if (isDesktop()) await invoke('cancel_download');
}

export async function deleteModel(file: string): Promise<void> {
  if (isDesktop()) await invoke('delete_model', { file });
}

export async function startServer(file: string, useGpu = true): Promise<ServerStatus> {
  if (!isDesktop()) throw new Error('The bundled AI engine is only available in the desktop app.');
  return invoke<ServerStatus>('start_llm_server', { file, useGpu });
}

/** Forget a GPU failure so the next start tries the GPU again. */
export async function resetGpuProbe(): Promise<void> {
  if (isDesktop()) await invoke('reset_gpu_probe');
}

export async function stopServer(): Promise<void> {
  if (isDesktop()) await invoke('stop_llm_server');
}

export async function serverStatus(): Promise<ServerStatus | null> {
  if (!isDesktop()) return null;
  return invoke<ServerStatus>('llm_server_status');
}

/**
 * fetch() that goes through Rust in the desktop app (no CORS limits when
 * talking to Ollama / LM Studio) and falls back to window.fetch in a browser.
 */
export async function localFetch(input: string, init?: RequestInit): Promise<Response> {
  if (isDesktop()) {
    const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http');
    return tauriFetch(input, init);
  }
  return fetch(input, init);
}
