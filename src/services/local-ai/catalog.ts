/**
 * Open models KAAL can run on-device.
 *
 * `gguf` is what KAAL's bundled llama.cpp downloads; `ollama` is the tag used
 * when the user already runs Ollama. Sizes are the Q4 download.
 */

export interface ModelInfo {
  id: string;
  name: string;
  family: string;
  params: string;
  sizeGB: number;
  /** RAM below which the model will be slow or fail to load. */
  minRamGB: number;
  license: string;
  description: string;
  gguf: { repo: string; file: string };
  ollama: string;
}

export const MODELS: ModelInfo[] = [
  {
    id: 'qwen3.5-2b',
    name: 'Qwen3.5 2B',
    family: 'Qwen',
    params: '2B',
    sizeGB: 1.3,
    minRamGB: 4,
    license: 'Apache 2.0',
    description: 'Ships with KAAL. Fast and light, with good everyday quality.',
    // Keep in sync with scripts/fetch-model.mjs and src-tauri/tauri.model.conf.json
    gguf: { repo: 'unsloth/Qwen3.5-2B-GGUF', file: 'Qwen3.5-2B-Q4_K_M.gguf' },
    ollama: 'qwen3.5:2b',
  },
  {
    id: 'qwen3.5-4b',
    name: 'Qwen3.5 4B',
    family: 'Qwen',
    params: '4B',
    sizeGB: 3.0,
    minRamGB: 8,
    license: 'Apache 2.0',
    description: 'Best quality on most computers: stronger reasoning and more reliable task extraction.',
    gguf: { repo: 'ggml-org/Qwen3.5-4B-GGUF', file: 'Qwen3.5-4B-Q4_K_M.gguf' },
    ollama: 'qwen3.5:4b',
  },
  {
    id: 'gemma4-e4b',
    name: 'Gemma 4 E4B',
    family: 'Gemma',
    params: '4B effective',
    sizeGB: 4.6,
    minRamGB: 12,
    license: 'Apache 2.0',
    description: "Google's on-device model. Warm, natural writing; a bit heavier.",
    gguf: { repo: 'ggml-org/gemma-4-E4B-it-GGUF', file: 'gemma-4-E4B-it-Q4_0.gguf' },
    ollama: 'gemma4:e4b',
  },
  {
    id: 'gemma4-e2b',
    name: 'Gemma 4 E2B',
    family: 'Gemma',
    params: '2B effective',
    sizeGB: 2.8,
    minRamGB: 6,
    license: 'Apache 2.0',
    description: 'Lightweight and fast. Good for older or low-memory machines.',
    gguf: { repo: 'ggml-org/gemma-4-E2B-it-GGUF', file: 'gemma-4-E2B-it-Q4_0.gguf' },
    ollama: 'gemma4:e2b',
  },
  {
    id: 'phi4-mini',
    name: 'Phi-4 mini',
    family: 'Phi',
    params: '3.8B',
    sizeGB: 2.5,
    minRamGB: 6,
    license: 'MIT',
    description: 'Smallest download. Fine for coaching on machines with very little memory.',
    gguf: { repo: 'unsloth/Phi-4-mini-instruct-GGUF', file: 'Phi-4-mini-instruct-Q4_K_M.gguf' },
    ollama: 'phi4-mini:3.8b',
  },
];

/** The model inside KAAL's installers, and the default. */
export const BUNDLED_MODEL_ID = 'qwen3.5-2b';
export const DEFAULT_MODEL_ID = BUNDLED_MODEL_ID;
/** The suggested upgrade for machines with enough memory. */
export const UPGRADE_MODEL_ID = 'qwen3.5-4b';

export function getModel(id: string | undefined): ModelInfo {
  return MODELS.find((m) => m.id === id) ?? MODELS.find((m) => m.id === DEFAULT_MODEL_ID)!;
}

export function ggufUrl(m: ModelInfo): string {
  return `https://huggingface.co/${m.gguf.repo}/resolve/main/${m.gguf.file}`;
}

/** The best model for this machine's memory (shown as "Recommended"). */
export function recommendModel(totalRamGB: number | null): ModelInfo {
  if (totalRamGB != null && totalRamGB >= 8) return getModel(UPGRADE_MODEL_ID);
  return getModel(DEFAULT_MODEL_ID);
}
