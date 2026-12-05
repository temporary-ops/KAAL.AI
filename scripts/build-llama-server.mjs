#!/usr/bin/env node
/**
 * Build llama.cpp's `llama-server` as a single static binary and place it
 * where Tauri expects its sidecar: src-tauri/binaries/kaal-llama-server-<target>.
 *
 *   node scripts/build-llama-server.mjs            # CPU build (Metal on macOS)
 *   KAAL_LLAMA_GPU=vulkan node scripts/...         # + Vulkan (Windows/Linux GPUs)
 *   KAAL_LLAMA_GPU=cuda   node scripts/...         # + CUDA (NVIDIA, needs CUDA toolkit)
 *   LLAMA_CPP_TAG=b13004  node scripts/...         # pin a different llama.cpp release
 *
 * Requires: git, cmake, and a C++ compiler (Xcode CLT / MSVC Build Tools / g++).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TAG = process.env.LLAMA_CPP_TAG || 'b13004';
const GPU = (process.env.KAAL_LLAMA_GPU || '').toLowerCase();
const cacheDir = join(root, '.cache', `llama.cpp-${TAG}`);
const buildDir = join(cacheDir, 'build');
const isWin = process.platform === 'win32';

const run = (cmd, args, opts = {}) => {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { stdio: 'inherit', ...opts });
};

// Rust target triple decides the sidecar file name Tauri looks for
const target =
  process.env.TAURI_TARGET_TRIPLE ||
  execFileSync('rustc', ['-vV']).toString().match(/host: (\S+)/)?.[1];
if (!target) throw new Error('Could not determine the Rust target triple (is rustc installed?)');

if (!existsSync(join(cacheDir, 'CMakeLists.txt'))) {
  mkdirSync(dirname(cacheDir), { recursive: true });
  run('git', ['clone', '--depth', '1', '--branch', TAG, 'https://github.com/ggml-org/llama.cpp', cacheDir]);
}

const flags = [
  '-DCMAKE_BUILD_TYPE=Release',
  '-DBUILD_SHARED_LIBS=OFF', // one self-contained binary
  '-DLLAMA_OPENSSL=OFF', // localhost only: no HTTPS, no libssl dependency
  '-DGGML_OPENMP=OFF', // ggml's own thread pool: no libgomp dependency
  '-DLLAMA_BUILD_TESTS=OFF',
  '-DLLAMA_BUILD_EXAMPLES=OFF',
  '-DLLAMA_BUILD_SERVER=ON',
  '-DGGML_NATIVE=OFF', // portable across machines…
];
if (/x86_64|i686/.test(target)) {
  // …but keep the SIMD every CPU since ~2013 has
  flags.push('-DGGML_AVX=ON', '-DGGML_AVX2=ON', '-DGGML_FMA=ON', '-DGGML_F16C=ON');
}
if (target.includes('apple')) flags.push('-DGGML_METAL=ON', '-DGGML_METAL_EMBED_LIBRARY=ON');
if (GPU === 'vulkan') flags.push('-DGGML_VULKAN=ON');
if (GPU === 'cuda') flags.push('-DGGML_CUDA=ON');
if (isWin) flags.push('-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded'); // no VC++ redistributable needed

run('cmake', ['-S', cacheDir, '-B', buildDir, ...flags]);
// Compiling llama.cpp needs ~1.5 GB per job; unbounded -j can exhaust memory
const jobs = String(
  process.env.KAAL_BUILD_JOBS ||
    Math.max(1, Math.min(os.cpus().length, Math.floor(os.freemem() / 1.5e9))),
);
run('cmake', ['--build', buildDir, '--config', 'Release', '--target', 'llama-server', '--parallel', jobs]);

const exe = isWin ? 'llama-server.exe' : 'llama-server';
const candidates = [join(buildDir, 'bin', exe), join(buildDir, 'bin', 'Release', exe)];
const built = candidates.find(existsSync);
if (!built) throw new Error(`llama-server was not produced (looked in ${candidates.join(', ')})`);

const outDir = join(root, 'src-tauri', 'binaries');
mkdirSync(outDir, { recursive: true });
// Prefixed so the Linux package doesn't clash with a distro llama.cpp in /usr/bin
const out = join(outDir, `kaal-llama-server-${target}${isWin ? '.exe' : ''}`);
copyFileSync(built, out);
if (!isWin) chmodSync(out, 0o755);
console.log(`\n✔ llama-server (${TAG}${GPU ? `, ${GPU}` : ''}) → ${out}`);
