// ═══════════════════════════════════════════════════════════════════════════
// KAAL TinyML Energy Prediction
// On-device learning · no dependencies · nothing leaves the device
// ═══════════════════════════════════════════════════════════════════════════


export interface CheckinRow {
  created_at: string;
  energy_level: 1 | 2 | 3;
  tasks_done_last_2h: number;
  session_duration_mins: number;
  mins_since_last_break: number;
}

export interface CurrentContext {
  tasks_done_last_2h: number;
  session_duration_mins: number;
  mins_since_last_break: number;
}

export interface EnergyPrediction {
  predicted_energy: 1 | 2 | 3;
  confidence: number;
}

/**
 * Extract features from a check-in row
 * Uses cyclical encoding for temporal features (hour, day)
 * This ensures 11pm and midnight are treated as 1 hour apart, not 23 hours apart
 */
export function extractFeatures(row: CheckinRow): number[] {
  const date = new Date(row.created_at);
  const hour = date.getHours();
  const dow = date.getDay(); // day of week (0-6)
  const dom = date.getDate(); // day of month (1-31)

  // Cyclical encoding for hour (11pm and midnight stay close together)
  // Scale to 0-1 range for better neural network training
  const hour_sin = (Math.sin((2 * Math.PI * hour) / 24) + 1) / 2;
  const hour_cos = (Math.cos((2 * Math.PI * hour) / 24) + 1) / 2;

  // Cyclical encoding for day of week
  const day_sin = (Math.sin((2 * Math.PI * dow) / 7) + 1) / 2;
  const day_cos = (Math.cos((2 * Math.PI * dow) / 7) + 1) / 2;

  return [
    hour_sin, // 0-1
    hour_cos, // 0-1
    day_sin, // 0-1
    day_cos, // 0-1
    dom / 31, // day of month normalized (0-1)
    Math.min(row.tasks_done_last_2h / 10, 1), // task completion rate (0-1)
    Math.min(row.session_duration_mins / 240, 1), // session length normalized (0-1, max 4 hours)
    Math.min(row.mins_since_last_break / 90, 1), // break gap normalized (0-1, max 90 min)
  ];
}

// ── On-device model ─────────────────────────────────────────────────────────
// Multinomial logistic regression (softmax) trained with gradient descent.
// Tiny, dependency-free and fast enough to retrain on every few check-ins.

const MODEL_KEY = 'kaal_energy_model';
const N_FEATURES = 8;
const N_CLASSES = 3;

interface SoftmaxModel {
  version: 1;
  weights: number[][]; // [class][feature + bias]
  trainedOn: number;
  accuracy: number;
}

function softmax(z: number[]): number[] {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

function scores(w: number[][], x: number[]): number[] {
  return w.map((row) => row.reduce((acc, wi, i) => acc + wi * (i < N_FEATURES ? x[i] : 1), 0));
}

/**
 * Train the energy model on check-in history (needs 10+ check-ins).
 * The model is saved to localStorage and returned.
 */
export async function trainModel(checkinHistory: CheckinRow[]): Promise<SoftmaxModel | null> {
  if (checkinHistory.length < 10) return null;
  const X = checkinHistory.map(extractFeatures);
  const y = checkinHistory.map((r) => Math.min(3, Math.max(1, r.energy_level)) - 1);
  const w: number[][] = Array.from({ length: N_CLASSES }, () => new Array(N_FEATURES + 1).fill(0));

  const epochs = 400;
  const lr = 0.5;
  const l2 = 1e-3;
  for (let epoch = 0; epoch < epochs; epoch++) {
    const grad = w.map((row) => row.map(() => 0));
    for (let n = 0; n < X.length; n++) {
      const p = softmax(scores(w, X[n]));
      for (let c = 0; c < N_CLASSES; c++) {
        const err = p[c] - (y[n] === c ? 1 : 0);
        for (let i = 0; i <= N_FEATURES; i++) grad[c][i] += err * (i < N_FEATURES ? X[n][i] : 1);
      }
    }
    for (let c = 0; c < N_CLASSES; c++) {
      for (let i = 0; i <= N_FEATURES; i++) {
        w[c][i] -= lr * (grad[c][i] / X.length + (i < N_FEATURES ? l2 * w[c][i] : 0));
      }
    }
    // keep the UI responsive on large histories
    if (epoch % 100 === 99) await new Promise((r) => setTimeout(r, 0));
  }

  const correct = X.filter((x, n) => {
    const p = scores(w, x);
    return p.indexOf(Math.max(...p)) === y[n];
  }).length;
  const model: SoftmaxModel = { version: 1, weights: w, trainedOn: X.length, accuracy: correct / X.length };
  try {
    localStorage.setItem(MODEL_KEY, JSON.stringify(model));
  } catch {
    /* storage full: keep in memory only */
  }
  return model;
}

function loadModel(): SoftmaxModel | null {
  try {
    const raw = localStorage.getItem(MODEL_KEY);
    const m = raw ? (JSON.parse(raw) as SoftmaxModel) : null;
    return m?.version === 1 ? m : null;
  } catch {
    return null;
  }
}

/** Predict energy (1 low, 2 steady, 3 high) for the current moment. */
export async function predictEnergy(currentContext: CurrentContext, at: Date = new Date()): Promise<EnergyPrediction | null> {
  const model = loadModel();
  if (!model) return null;
  const x = extractFeatures({ created_at: at.toISOString(), energy_level: 2, ...currentContext });
  const p = softmax(scores(model.weights, x));
  const best = p.indexOf(Math.max(...p));
  return { predicted_energy: (best + 1) as 1 | 2 | 3, confidence: p[best] };
}

/** Training accuracy and sample size of the saved model, if any. */
export function getModelInfo(): { trainedOn: number; accuracy: number } | null {
  const m = loadModel();
  return m ? { trainedOn: m.trainedOn, accuracy: m.accuracy } : null;
}

/**
 * Get energy level label for display
 */
export function getEnergyLabel(level: 1 | 2 | 3): string {
  return level === 1 ? 'Low' : level === 2 ? 'Steady' : 'High';
}

/**
 * Get confidence level for display
 */
export function getConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' {
  if (confidence >= 0.7) return 'high';
  if (confidence >= 0.5) return 'medium';
  return 'low';
}

/**
 * Check if model exists in localStorage
 */
export function hasTrainedModel(): boolean {
  return loadModel() !== null;
}

/**
 * Clear trained model from localStorage
 */
export function clearModel(): void {
  try {
    localStorage.removeItem(MODEL_KEY);
    localStorage.removeItem('kaal_last_train_count');
    console.log('KAAL: Energy model cleared');
  } catch (error) {
    console.error('KAAL: Error clearing model:', error);
  }
}
