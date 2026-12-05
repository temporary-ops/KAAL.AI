/**
 * Local persistence for KAAL's on-device database.
 *
 * Every table is an array of rows kept in memory and mirrored to IndexedDB
 * (one record per table). Writes are batched with a short debounce so bursts
 * of updates cost a single transaction. When IndexedDB is unavailable (tests,
 * private browsing) the data simply lives in memory.
 */

export type Row = Record<string, any>;

const DB_NAME = 'kaal-local';
const STORE = 'tables';
const DB_VERSION = 1;
const FLUSH_DELAY_MS = 150;

const tables = new Map<string, Row[]>();
const dirty = new Set<string>();
let db: IDBDatabase | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let readyPromise: Promise<void> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      console.warn('[local-db] IndexedDB unavailable, using memory only', req.error);
      resolve(null);
    };
  });
}

/** Load every table from disk. Safe to call repeatedly; resolves once. */
export function ready(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          tables.set(String(cursor.key), Array.isArray(cursor.value) ? cursor.value : []);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  })();
  return readyPromise;
}

export function getTable(name: string): Row[] {
  let t = tables.get(name);
  if (!t) {
    t = [];
    tables.set(name, t);
  }
  return t;
}

export function setTable(name: string, rows: Row[]): void {
  tables.set(name, rows);
  markDirty(name);
}

export function markDirty(name: string): void {
  dirty.add(name);
  if (!db) return;
  // Throttle, not debounce: a steady stream of writes must not postpone the flush forever
  if (flushTimer) return;
  flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
}

/** Write pending changes to IndexedDB now. */
export function flush(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!db || dirty.size === 0) return Promise.resolve();
  const names = [...dirty];
  dirty.clear();
  return new Promise((resolve) => {
    const tx = db!.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    for (const name of names) store.put(tables.get(name) ?? [], name);
    tx.oncomplete = () => resolve();
    tx.onerror = () => {
      console.error('[local-db] failed to persist', tx.error);
      names.forEach((n) => dirty.add(n));
      resolve();
    };
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    void flush();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
}

// ── Backup ────────────────────────────────────────────────────────────────────

export interface Backup {
  app: 'kaal';
  version: 1;
  exportedAt: string;
  tables: Record<string, Row[]>;
  localStorage: Record<string, string>;
}

/** Snapshot of all tables plus KAAL's localStorage keys. */
export function exportBackup(): Backup {
  const ls: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith('kaal')) ls[k] = localStorage.getItem(k) ?? '';
    }
  }
  return {
    app: 'kaal',
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: Object.fromEntries(tables),
    localStorage: ls,
  };
}

/** Replace all local data with a backup. */
export async function importBackup(backup: Backup): Promise<void> {
  if (backup?.app !== 'kaal' || typeof backup.tables !== 'object') {
    throw new Error('This file is not a KAAL backup.');
  }
  for (const name of [...tables.keys()]) setTable(name, []);
  for (const [name, rows] of Object.entries(backup.tables)) {
    setTable(name, Array.isArray(rows) ? rows : []);
  }
  if (typeof localStorage !== 'undefined') {
    for (const [k, v] of Object.entries(backup.localStorage ?? {})) {
      if (k.startsWith('kaal')) localStorage.setItem(k, v);
    }
  }
  await flush();
}

/** Delete everything stored locally. */
export async function wipeAll(): Promise<void> {
  for (const name of [...tables.keys()]) setTable(name, []);
  await flush();
}

/** Test helper: reset in-memory state. */
export function __resetForTests(): void {
  tables.clear();
  dirty.clear();
}
