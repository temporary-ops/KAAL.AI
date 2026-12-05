# KAAL — an offline personal assistant

KAAL is a desktop assistant for getting things done. Ask it anything about your
day, dump everything on your mind and get ranked tasks back, and let it learn
your energy rhythm and nudge you at the right moments, **entirely on your own
computer**. There is no account, no cloud and no tracking. The AI model is
included in the installer and runs locally.

## What it does

- **Brain dump → plan.** Type everything on your mind. A local 8-engine parser
  separates tasks, worries, ideas and blockers, detects deadlines ("by Friday",
  "tonight"), dependencies and duplicates, and schedules around your energy.
- **Ask KAAL.** The home screen is a chat that knows your tasks, energy and focus today.
  Replies stream from a local open model. Without a model, a built-in
  rule-based coach still answers.
- **Task ranking.** Tasks are scored against your current energy, cognitive
  mode, deadlines and an automatic cognitive-load estimate.
- **Energy learning.** Quick check-ins train a small on-device model that
  forecasts your energy for the next few hours (after about 10 check-ins).
- **Nudges.** 1,351 hand-written messages across 17 situations (overdue,
  stuck, energy dip, long session, coming back after a break, streaks…). Tone
  follows your energy and adapts to the tone you actually act on; wording fits
  your role (student, developer or knowledge worker). Delivered as native
  notifications when KAAL is in the tray.
- **Focus sessions, timeline, weekly insights, daily checkout** and more.

## Local AI

KAAL ships with [llama.cpp](https://github.com/ggml-org/llama.cpp)'s
`llama-server` and **includes the Qwen3.5 2B model in the installer**, so it
answers from the first launch with no download (installers are about 1.3 GB).
Larger models are optional downloads from Hugging Face, the only time KAAL goes
online. It also detects **Ollama** and **LM Studio**, or any
OpenAI-compatible server you point it at.

| Model | Size | Good for |
| --- | --- | --- |
| **Qwen3.5 2B** (included) | 1.3 GB | Any machine; fast replies |
| Qwen3.5 4B (optional upgrade) | 3.0 GB | 8 GB+ RAM; stronger reasoning and structured output |
| Gemma 4 E4B | 4.6 GB | 12 GB+ RAM; natural, warm writing |
| Gemma 4 E2B | 2.8 GB | Older or low-memory machines |
| Phi-4 mini | 2.5 GB | Smallest download |

All five are Apache 2.0 or MIT licensed. Switch any time in **Settings → Local AI**.

## Your data

Everything lives in an on-device database (IndexedDB inside the app). Use
**Settings → Your data** to export a JSON backup, restore one, or delete
everything.

## Windows

- **Installers:** `KAAL_x.y.z_x64-setup.exe` (per-user, no admin needed),
  built by the release workflow on `windows-latest`.
- **WebView2:** Windows 11 and up-to-date Windows 10 already have it; the
  installer includes the small bootstrapper for machines that don't.
- **Code signing:** release builds are signed automatically once the signing
  secrets are added (Azure Artifact Signing or another provider for Windows;
  Developer ID + notarization for macOS). See [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).
  Unsigned builds show SmartScreen's "Windows protected your PC": choose
  *More info → Run anyway*.
- **Storage:** models live in `%LOCALAPPDATA%\ai.kaal.desktop\models` (not the
  roaming profile).
- **Engine lifetime:** the bundled engine is placed in a job object, so Windows
  stops it whenever KAAL exits, even from Task Manager.
- **GPU (Vulkan):** release builds ship two engines: a Vulkan one for NVIDIA,
  AMD and Intel graphics, and a CPU one. With *Settings → Local AI → Use GPU
  acceleration* on (the default), KAAL checks for a Vulkan GPU, loads as much
  of the model into video memory as fits, and shows the GPU in use. If Vulkan
  is missing or the GPU fails to load the model, it switches to the CPU engine
  automatically and says why ("Try the GPU again" after a driver update).
  Vulkan comes with every current graphics driver; nothing extra to install.
- **Start at login:** Settings → Notifications → *Start KAAL when I log in*.
- **Windows on ARM (Snapdragon):** a native ARM64 installer
  (`KAAL_x.y.z_arm64-setup.exe`) is built alongside the x64 one. The x64
  version also runs on ARM through Windows' emulation, but the AI engine is
  much faster native. The ARM64 engine targets ARMv8.2 + dot-product, so it
  runs on every Windows 11 ARM device (Snapdragon 7c/8cx through X Elite), and
  the Vulkan engine can use the Adreno GPU.

## Development

Prerequisites: Node 20+, Rust (stable), CMake and a C++ compiler (on Windows:
Visual Studio Build Tools with "Desktop development with C++"). On Linux, also:
`libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev`.

```bash
npm install
```

Build the bundled AI engine for your platform (once; Macs get Metal GPU
support automatically):

```bash
npm run llama:build
```

On Windows and Linux, also build the Vulkan GPU engine (needs the
[Vulkan SDK](https://vulkan.lunarg.com/sdk/home); on Ubuntu:
`sudo apt install glslc libvulkan-dev spirv-headers`):

```bash
npm run llama:build:vulkan
```

and use `npm run desktop:dev:vulkan` / `npm run desktop:build:vulkan` to
include it. Without it, KAAL runs on the CPU.

Run the desktop app with hot reload:

```bash
npm run desktop:dev
```

Or just the web UI in a browser (uses Ollama/LM Studio for AI if running):

```bash
npm run dev
```

Checks:

```bash
npm run typecheck && npm test
```

Build installers for your OS (`.dmg`, `.exe`, `.deb`/`.AppImage`).
`desktop:build:full` fetches the bundled model first and includes GPU support;
`desktop:build` makes a small installer without the model:

```bash
npm run desktop:build:full
```

Pushing a `v*` tag runs `.github/workflows/desktop.yml`, which builds installers
for macOS (Apple Silicon and Intel), Windows (x64 and ARM64) and Linux.

## Project layout

```
src/
  components/        Screens and UI (kit.tsx holds the shared primitives)
  styles/globals.css Design tokens, light and dark themes (docs/DESIGN_SYSTEM.md)
  lib/
    local-db/        On-device database with a Supabase-compatible API
    brainDumpParser/ The brain-dump engines
    nudgeTemplates.ts, selectNudge.ts   The 1,351-message nudge library
    energyML.ts      On-device energy model
    rankTasks.ts, autoTag.ts, autoScoreCLS.ts, …
  services/
    local-ai/        Inference engine: bundled llama.cpp / Ollama / LM Studio
    kaal-ai-service.ts, kaal-brain.ts   Coaching
src-tauri/           Desktop shell (Rust): window, tray, model download, engine
scripts/             build-llama-server.mjs
docs/                Architecture and algorithm notes
```

## License

See [LICENSE](LICENSE).
