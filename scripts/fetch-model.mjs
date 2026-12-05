#!/usr/bin/env node
/**
 * Download the model that ships inside KAAL's installers to
 * src-tauri/resources/models/ (resumable, checksum-verified).
 *
 *   node scripts/fetch-model.mjs
 *
 * Then build with the model bundled:  npm run desktop:build:full
 * The file is pinned to an exact revision and SHA-256 so every build ships
 * the same bytes. Keep BUNDLED_MODEL_FILE in src/services/local-ai/catalog.ts
 * and src-tauri/tauri.model.conf.json in sync with FILE below.
 */

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const REPO = 'unsloth/Qwen3.5-2B-GGUF';
const REVISION = 'f6d5376be1edb4d416d56da11e5397a961aca8ae';
const FILE = 'Qwen3.5-2B-Q4_K_M.gguf';
const SIZE = 1280835840;
const SHA256 = 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src-tauri', 'resources', 'models');
const dest = join(dir, FILE);
const part = `${dest}.part`;
const url = `https://huggingface.co/${REPO}/resolve/${REVISION}/${FILE}`;

async function sha256(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

async function verified(path) {
  return existsSync(path) && statSync(path).size === SIZE && (await sha256(path)) === SHA256;
}

mkdirSync(dir, { recursive: true });

if (await verified(dest)) {
  console.log(`✔ ${FILE} already present and verified`);
  process.exit(0);
}

for (let attempt = 1; attempt <= 5; attempt++) {
  const have = existsSync(part) ? statSync(part).size : 0;
  if (have < SIZE) {
    console.log(`Downloading ${FILE} (${(SIZE / 1e9).toFixed(2)} GB)${have ? `, resuming at ${(have / 1e6).toFixed(0)} MB` : ''}…`);
    try {
      const res = await fetch(url, { headers: have ? { Range: `bytes=${have}-` } : {} });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const append = res.status === 206;
      await pipeline(Readable.fromWeb(res.body), createWriteStream(part, { flags: append ? 'a' : 'w' }));
    } catch (e) {
      console.warn(`  attempt ${attempt} failed: ${e.message}`);
      await new Promise((r) => setTimeout(r, attempt * 3000));
      continue;
    }
  }
  if (await verified(part)) {
    renameSync(part, dest);
    console.log(`✔ ${FILE} → ${dest}`);
    process.exit(0);
  }
  if (statSync(part).size >= SIZE) {
    console.warn('  checksum mismatch, starting over');
    unlinkSync(part);
  }
}
console.error(`error: could not download ${FILE}`);
process.exit(1);
