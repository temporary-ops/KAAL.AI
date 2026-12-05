#!/usr/bin/env node
/**
 * Build llama.cpp's `llama-server` as a single static binary and place it
 * where Tauri expects its sidecars (src-tauri/binaries/).
 *
 *   node scripts/build-llama-server.mjs           # CPU engine  → kaal-llama-server-<target>
 *                                                  #   (on macOS this one uses Metal)
 *   node scripts/build-llama-server.mjs --vulkan  # GPU engine  → kaal-llama-server-vulkan-<target>
 *                                                  #   (Windows/Linux; needs the Vulkan SDK)
 *   LLAMA_CPP_TAG=b13004 node scripts/...         # pin a different llama.cpp release
 *
 * Windows on ARM (aarch64-pc-windows-msvc) is cross-compiled with clang from
 * an x64 machine: run this from a "vcvarsall amd64_arm64" prompt with Ninja
 * and LLVM installed, and TAURI_TARGET_TRIPLE=aarch64-pc-windows-msvc.
 *
 * KAAL ships both engines on Windows/Linux: it starts the Vulkan one when GPU
 * acceleration is on and falls back to the CPU one if Vulkan can't start.
 * Bundle the Vulkan engine with `npm run desktop:build:vulkan`.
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
const VULKAN = process.argv.includes('--vulkan') || (process.env.KAAL_LLAMA_GPU || '').toLowerCase() === 'vulkan';
const cacheDir = join(root, '.cache', `llama.cpp-${TAG}`);
const buildDir = join(cacheDir, VULKAN ? 'build-vulkan' : 'build');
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

if (VULKAN) {
  if (target.includes('apple')) {
    throw new Error('macOS uses Metal, which the default build already includes. --vulkan is for Windows and Linux.');
  }
  try {
    execFileSync('glslc', ['--version'], { stdio: 'ignore' });
  } catch {
    throw new Error(
      'The Vulkan SDK is needed to build the GPU engine (glslc was not found).\n' +
        '  Windows: install it from https://vulkan.lunarg.com/sdk/home and reopen the terminal\n' +
        '  Ubuntu:  sudo apt install glslc libvulkan-dev spirv-headers',
    );
  }
}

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
if (target === 'aarch64-pc-windows-msvc') {
  // Windows on ARM: clang cross-build (run inside an amd64_arm64 MSVC dev
  // environment). armv8.2-a + dotprod + fp16 is supported by every Windows 11
  // ARM chip (Snapdragon 7c/8c/8cx through X Elite), unlike llama.cpp's own
  // armv8.7-a default, which would crash on older Surface Pro X-class devices.
  flags.push(
    '-G',
    'Ninja',
    `-DCMAKE_TOOLCHAIN_FILE=${join(root, 'scripts', 'cmake', 'arm64-windows-clang.cmake')}`,
    '-DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16',
  );
}
// The Vulkan loader (vulkan-1.dll / libvulkan.so.1) comes with GPU drivers;
// if it's missing the engine won't start and KAAL falls back to the CPU engine.
if (VULKAN) flags.push('-DGGML_VULKAN=ON');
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
const name = VULKAN ? 'kaal-llama-server-vulkan' : 'kaal-llama-server';
const out = join(outDir, `${name}-${target}${isWin ? '.exe' : ''}`);
copyFileSync(built, out);
if (!isWin) chmodSync(out, 0o755);
console.log(`\n✔ llama-server (${TAG}${VULKAN ? ', Vulkan' : ''}) → ${out}`);
