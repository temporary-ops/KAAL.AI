#!/usr/bin/env node
/**
 * Code signing for KAAL's desktop builds (used by .github/workflows/desktop.yml).
 * Signs when credentials are present; otherwise builds stay unsigned (macOS
 * builds are then ad-hoc signed) and a warning is printed.
 *
 *   node scripts/configure-signing.mjs                 # decide + write src-tauri/tauri.signing.conf.json
 *   node scripts/configure-signing.mjs --sign-sidecars # Windows: sign the AI engine .exe files
 *   node scripts/configure-signing.mjs --verify        # check the built app is signed (and notarized)
 *
 * Windows, either:
 *   Azure Artifact Signing (formerly Trusted Signing):
 *     AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID,
 *     AZURE_ARTIFACT_SIGNING_ENDPOINT (e.g. https://eus.codesigning.azure.net),
 *     AZURE_ARTIFACT_SIGNING_ACCOUNT, AZURE_ARTIFACT_SIGNING_CERTIFICATE_PROFILE
 *   or any other provider:
 *     WINDOWS_SIGN_COMMAND  e.g. "smctl sign --keypair-alias=KEY --input %1"  (%1 = file)
 *
 * macOS:
 *   APPLE_CERTIFICATE (base64 .p12 "Developer ID Application"), APPLE_CERTIFICATE_PASSWORD,
 *   APPLE_SIGNING_IDENTITY (e.g. "Developer ID Application: Your Name (TEAMID)")
 *   notarization, either an App Store Connect API key (recommended):
 *     APPLE_API_ISSUER, APPLE_API_KEY, APPLE_API_PRIVATE_KEY (contents of the .p8)
 *   or an Apple ID:
 *     APPLE_ID, APPLE_PASSWORD (app-specific password), APPLE_TEAM_ID
 *
 * Results are exported for later steps through $GITHUB_ENV:
 *   KAAL_SIGNING=on|off, KAAL_SIGNING_ARGS (extra `tauri build` args), APPLE_* for Tauri.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const has = (...names) => names.every((n) => (env[n] ?? '').trim() !== '');
// KAAL_SIGNING_PLATFORM lets the logic be tested on any OS
const platform = env.KAAL_SIGNING_PLATFORM || { win32: 'windows', darwin: 'macos' }[process.platform] || 'linux';
const dryRun = env.KAAL_SIGNING_DRY_RUN === '1';
const overlayPath = join(root, 'src-tauri', 'tauri.signing.conf.json');
const overlayArg = '--config src-tauri/tauri.signing.conf.json';

/** Export a variable to later GitHub Actions steps (multi-line safe). */
function exportEnv(name, value) {
  if (!env.GITHUB_ENV) return; // local run: nothing to export to
  const delim = `KAAL_${Math.random().toString(36).slice(2)}`;
  appendFileSync(env.GITHUB_ENV, `${name}<<${delim}\n${value}\n${delim}\n`);
}

function warn(msg) {
  console.log(env.GITHUB_ACTIONS ? `::warning::${msg}` : `warning: ${msg}`);
}

// ── Windows ──────────────────────────────────────────────────────────────────

const AZURE = [
  'AZURE_CLIENT_ID',
  'AZURE_CLIENT_SECRET',
  'AZURE_TENANT_ID',
  'AZURE_ARTIFACT_SIGNING_ENDPOINT',
  'AZURE_ARTIFACT_SIGNING_ACCOUNT',
  'AZURE_ARTIFACT_SIGNING_CERTIFICATE_PROFILE',
];

/** The sign command as { cmd, args } with %1 as the file placeholder, or null. */
function windowsSignCommand() {
  if (has(...AZURE)) {
    return {
      cmd: 'artifact-signing-cli',
      args: [
        '-e', env.AZURE_ARTIFACT_SIGNING_ENDPOINT.trim(),
        '-a', env.AZURE_ARTIFACT_SIGNING_ACCOUNT.trim(),
        '-c', env.AZURE_ARTIFACT_SIGNING_CERTIFICATE_PROFILE.trim(),
        '%1',
      ],
      provider: 'azure',
    };
  }
  if (has('WINDOWS_SIGN_COMMAND')) {
    const parts = splitCommand(env.WINDOWS_SIGN_COMMAND.trim());
    if (!parts.some((p) => p.includes('%1'))) throw new Error('WINDOWS_SIGN_COMMAND must contain %1 where the file path goes.');
    return { cmd: parts[0], args: parts.slice(1), provider: 'custom' };
  }
  const partial = AZURE.filter((n) => has(n));
  if (partial.length) {
    throw new Error(`Azure Artifact Signing is partly configured. Missing: ${AZURE.filter((n) => !has(n)).join(', ')}`);
  }
  return null;
}

/** Split a command line, honouring double quotes. */
function splitCommand(s) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    else if (/\s/.test(ch) && !quoted) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function configureWindows() {
  const sign = windowsSignCommand();
  if (!sign) {
    warn('Windows build is NOT code signed: SmartScreen will warn users. See docs/CODE_SIGNING.md.');
    return { signing: false };
  }
  if (sign.provider === 'azure' && !dryRun) {
    // Prerequisites (.NET, Azure CLI, signtool) are preinstalled on GitHub's Windows runners
    execFileSync('cargo', ['install', 'artifact-signing-cli', '--locked'], { stdio: 'inherit' });
  }
  console.log(`Windows: signing with ${sign.provider === 'azure' ? 'Azure Artifact Signing' : sign.cmd}`);
  return { signing: true, overlay: { bundle: { windows: { signCommand: { cmd: sign.cmd, args: sign.args } } } } };
}

function signSidecars() {
  if (platform !== 'windows') return;
  const sign = windowsSignCommand();
  if (!sign) {
    console.log('No Windows signing configured; engines left unsigned.');
    return;
  }
  const dir = env.KAAL_BINARIES_DIR || join(root, 'src-tauri', 'binaries');
  const files = readdirSync(dir).filter((f) => f.endsWith('.exe'));
  if (!files.length) throw new Error(`No engine .exe files in ${dir}`);
  for (const f of files) {
    const path = join(dir, f);
    console.log(`Signing ${f}`);
    execFileSync(sign.cmd, sign.args.map((a) => a.replaceAll('%1', path)), { stdio: 'inherit', shell: dryRun });
  }
}

// ── macOS ────────────────────────────────────────────────────────────────────

function configureMac() {
  if (!has('APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_SIGNING_IDENTITY')) {
    if (has('APPLE_CERTIFICATE') || has('APPLE_SIGNING_IDENTITY')) {
      throw new Error('macOS signing needs APPLE_CERTIFICATE, APPLE_CERTIFICATE_PASSWORD and APPLE_SIGNING_IDENTITY together.');
    }
    warn('macOS build is ad-hoc signed only (not Developer ID / notarized): Gatekeeper will warn users. See docs/CODE_SIGNING.md.');
    return { signing: false };
  }
  for (const n of ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_SIGNING_IDENTITY']) exportEnv(n, env[n].trim());

  let notarized = true;
  if (has('APPLE_API_ISSUER', 'APPLE_API_KEY', 'APPLE_API_PRIVATE_KEY')) {
    const dir = join(env.RUNNER_TEMP || os.tmpdir(), 'kaal-apple');
    mkdirSync(dir, { recursive: true });
    const keyPath = join(dir, `AuthKey_${env.APPLE_API_KEY.trim()}.p8`);
    let key = env.APPLE_API_PRIVATE_KEY.trim();
    if (!key.includes('BEGIN PRIVATE KEY')) key = Buffer.from(key, 'base64').toString('utf8'); // allow base64
    writeFileSync(keyPath, key + '\n', { mode: 0o600 });
    exportEnv('APPLE_API_ISSUER', env.APPLE_API_ISSUER.trim());
    exportEnv('APPLE_API_KEY', env.APPLE_API_KEY.trim());
    exportEnv('APPLE_API_KEY_PATH', keyPath);
    console.log('macOS: Developer ID signing + notarization (App Store Connect API key)');
  } else if (has('APPLE_ID', 'APPLE_PASSWORD', 'APPLE_TEAM_ID')) {
    for (const n of ['APPLE_ID', 'APPLE_PASSWORD', 'APPLE_TEAM_ID']) exportEnv(n, env[n].trim());
    console.log('macOS: Developer ID signing + notarization (Apple ID)');
  } else {
    notarized = false;
    warn('macOS build is signed but NOT notarized: add App Store Connect API key secrets so Gatekeeper accepts it.');
  }
  exportEnv('KAAL_NOTARIZED', notarized ? 'on' : 'off');
  // The overlay makes the identity win over the ad-hoc "-" in tauri.conf.json
  return {
    signing: true,
    overlay: { bundle: { macOS: { signingIdentity: env.APPLE_SIGNING_IDENTITY.trim(), hardenedRuntime: true } } },
  };
}

// ── Verify ───────────────────────────────────────────────────────────────────

function findFiles(dir, pred, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (pred(e.name, e.isDirectory())) acc.push(p);
    else if (e.isDirectory()) findFiles(p, pred, acc);
  }
  return acc;
}

function verify() {
  if (env.KAAL_SIGNING !== 'on') {
    console.log('Signing not configured; nothing to verify.');
    return;
  }
  const target = env.TAURI_TARGET_TRIPLE;
  const release = join(root, 'src-tauri', 'target', ...(target ? [target] : []), 'release');
  if (platform === 'windows') {
    const files = [
      ...findFiles(release, (n, d) => !d && /^kaal(-llama-server(-vulkan)?)?(-[\w-]+)?\.exe$/.test(n), []).filter((p) => !p.includes(join('release', 'deps'))),
      ...findFiles(join(release, 'bundle'), (n, d) => !d && /\.(exe|msi)$/.test(n)),
    ];
    if (!files.length) throw new Error(`No built Windows files found under ${release}`);
    const ps = files
      .map((f) => `$s = Get-AuthenticodeSignature -LiteralPath '${f.replaceAll("'", "''")}'; "{0} | {1} | {2}" -f $s.Status, $s.SignerCertificate.Subject, '${f.replaceAll("'", "''")}'`)
      .join('; ');
    const out = execFileSync('pwsh', ['-NoProfile', '-Command', ps]).toString();
    console.log(out);
    const bad = out.split('\n').filter((l) => l.trim() && !l.startsWith('Valid'));
    if (bad.length) throw new Error(`Unsigned or invalid:\n${bad.join('\n')}`);
  } else if (platform === 'macos') {
    const apps = findFiles(join(release, 'bundle', 'macos'), (n, d) => d && n.endsWith('.app'));
    if (!apps.length) throw new Error('No .app bundle found');
    for (const app of apps) {
      execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
      for (const bin of findFiles(join(app, 'Contents', 'MacOS'), (_n, d) => !d)) {
        // codesign prints its details on stderr
        const r = spawnSync('codesign', ['-dv', '--verbose=4', bin], { encoding: 'utf8' });
        const text = `${r.stdout ?? ''}${r.stderr ?? ''}`;
        const ok = /Authority=Developer ID Application/.test(text) && /flags=.*runtime/.test(text);
        console.log(`${ok ? 'ok ' : 'BAD'} ${bin}`);
        if (!ok) throw new Error(`${bin} is not signed with Developer ID + hardened runtime:\n${text}`);
      }
      if (env.KAAL_NOTARIZED === 'on') {
        execFileSync('spctl', ['--assess', '--type', 'execute', '--verbose=4', app], { stdio: 'inherit' });
        execFileSync('xcrun', ['stapler', 'validate', app], { stdio: 'inherit' });
      }
    }
  }
  console.log('Signatures verified.');
}

// ── Main ─────────────────────────────────────────────────────────────────────

const mode = process.argv.includes('--sign-sidecars') ? 'sign' : process.argv.includes('--verify') ? 'verify' : 'configure';
try {
  if (mode === 'sign') signSidecars();
  else if (mode === 'verify') verify();
  else {
    const result = platform === 'windows' ? configureWindows() : platform === 'macos' ? configureMac() : { signing: false };
    if (result.overlay) {
      writeFileSync(overlayPath, JSON.stringify(result.overlay, null, 2) + '\n');
      console.log(`Wrote ${overlayPath}`);
    }
    exportEnv('KAAL_SIGNING', result.signing ? 'on' : 'off');
    exportEnv('KAAL_SIGNING_ARGS', result.overlay ? overlayArg : '');
  }
} catch (e) {
  console.error(env.GITHUB_ACTIONS ? `::error::${e.message}` : `error: ${e.message}`);
  process.exit(1);
}
