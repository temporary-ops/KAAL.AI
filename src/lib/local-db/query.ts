/**
 * A Supabase-compatible query builder over the local tables.
 *
 * Implements the subset of the PostgREST API that KAAL uses:
 *   select / insert / update / upsert / delete
 *   eq neq gt gte lt lte in is like ilike contains not or match filter
 *   order limit range single maybeSingle, { count: 'exact', head: true }
 * Results resolve to { data, error, count } exactly like supabase-js.
 */

import { getTable, setTable, markDirty, type Row } from './persistence';
import { emitChange } from './realtime';

export interface PostgrestError {
  message: string;
  code: string;
  details?: string | null;
  hint?: string | null;
}

export interface QueryResult<T = any> {
  data: T;
  error: PostgrestError | null;
  count: number | null;
  status: number;
  statusText: string;
}

type Predicate = (row: Row) => boolean;
type Action = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

/** Defaults the database would fill in (beyond id/created_at/updated_at). */
const TABLE_DEFAULTS: Record<string, Row> = {
  tasks: { status: 'todo', priority: 'medium', tags: [], completed: false },
  projects: { status: 'active' },
  focus_sessions: { status: 'active', interruptions: 0, context_switches: 0, completion_percentage: 0, tags: [] },
  reminders: { completed: false, is_recurring: false },
  backlog_items: { status: 'backlog' },
  nudge_events: {},
  energy_checkins: { prediction_offered: false, prediction_accepted: false },
  profiles: { streak_days: 0, focus_baseline: 75, preferences: {} },
  workspaces: { members: [] },
};

// ── Value helpers ────────────────────────────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

function toComparable(v: unknown): number | string | boolean | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (ISO_DATE.test(s)) {
    const t = Date.parse(s);
    if (!Number.isNaN(t)) return t;
  }
  if (s.trim() !== '' && !Number.isNaN(Number(s)) && /^-?\d+(\.\d+)?$/.test(s.trim())) return Number(s);
  return s;
}

function compare(a: unknown, b: unknown): number {
  const x = toComparable(a);
  const y = toComparable(b);
  if (x === y) return 0;
  if (x === null) return 1; // nulls last
  if (y === null) return -1;
  if (typeof x === typeof y) return x < y ? -1 : 1;
  // mixed types: compare as strings
  return String(a) < String(b) ? -1 : 1;
}

function equals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) return false;
  if (typeof a === 'boolean' || typeof b === 'boolean') return String(a) === String(b);
  return compare(a, b) === 0;
}

function likeToRegex(pattern: string, insensitive: boolean): RegExp {
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
  return new RegExp(`^${esc}$`, insensitive ? 'is' : 's');
}

function parseLiteral(v: string): unknown {
  if (v === 'null') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}

function makePredicate(column: string, op: string, value: unknown): Predicate {
  switch (op) {
    case 'eq': return (r) => equals(r[column], value);
    case 'neq': return (r) => !equals(r[column], value);
    case 'gt': return (r) => r[column] != null && compare(r[column], value) > 0;
    case 'gte': return (r) => r[column] != null && compare(r[column], value) >= 0;
    case 'lt': return (r) => r[column] != null && compare(r[column], value) < 0;
    case 'lte': return (r) => r[column] != null && compare(r[column], value) <= 0;
    case 'like': { const re = likeToRegex(String(value), false); return (r) => r[column] != null && re.test(String(r[column])); }
    case 'ilike': { const re = likeToRegex(String(value), true); return (r) => r[column] != null && re.test(String(r[column])); }
    case 'is': {
      const v = typeof value === 'string' ? parseLiteral(value) : value;
      return (r) => (v === null ? r[column] == null : r[column] === v);
    }
    case 'in': {
      const list = Array.isArray(value)
        ? value
        : String(value).replace(/^\(|\)$/g, '').split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
      return (r) => list.some((v) => equals(r[column], v));
    }
    case 'cs':
    case 'contains': {
      return (r) => {
        const cell = r[column];
        if (Array.isArray(value)) return Array.isArray(cell) && value.every((v) => cell.includes(v));
        if (value && typeof value === 'object') {
          return !!cell && typeof cell === 'object' && Object.entries(value).every(([k, v]) => equals(cell[k], v));
        }
        return Array.isArray(cell) ? cell.includes(value) : false;
      };
    }
    default:
      console.warn(`[local-db] unsupported filter operator "${op}" — ignoring`);
      return () => true;
  }
}

/** Split a PostgREST `or` expression on top-level commas. */
function splitTopLevel(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of expr) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseCondition(cond: string): Predicate {
  // and(a.eq.1,b.eq.2) / or(...) nesting
  const group = cond.match(/^(and|or)\((.*)\)$/s);
  if (group) {
    const preds = splitTopLevel(group[2]).map(parseCondition);
    return group[1] === 'and' ? (r) => preds.every((p) => p(r)) : (r) => preds.some((p) => p(r));
  }
  const [column, maybeNot, ...rest] = cond.split('.');
  let negate = false;
  let op = maybeNot;
  let valueParts = rest;
  if (maybeNot === 'not') {
    negate = true;
    op = rest[0];
    valueParts = rest.slice(1);
  }
  const raw = valueParts.join('.');
  const value = op === 'in' ? raw : parseLiteral(raw);
  const p = makePredicate(column, op, value);
  return negate ? (r) => !p(r) : p;
}

function project(row: Row, columns: string): Row {
  const cols = columns.trim();
  if (!cols || cols === '*') return { ...row };
  const out: Row = {};
  for (const c of cols.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (c === '*') Object.assign(out, row);
    else if (c === 'count') out.count = 1;
    else {
      const [name, alias] = c.split(':').map((s) => s.trim());
      // "alias:column" is PostgREST's rename syntax
      if (alias) out[name] = row[alias];
      else out[name] = row[name];
    }
  }
  return out;
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function withDefaults(table: string, row: Row): Row {
  const now = nowIso();
  return {
    id: newId(),
    created_at: now,
    updated_at: now,
    ...structuredCloneSafe(TABLE_DEFAULTS[table] ?? {}),
    ...stripUndefined(row),
  };
}

function stripUndefined(row: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(row ?? {})) if (v !== undefined) out[k] = v;
  return out;
}

function structuredCloneSafe<T>(v: T): T {
  return v === undefined ? v : JSON.parse(JSON.stringify(v));
}

function ok<T>(data: T, count: number | null = null, status = 200): QueryResult<T> {
  return { data, error: null, count, status, statusText: 'OK' };
}

function fail(message: string, code = 'LOCAL', status = 400): QueryResult<any> {
  return { data: null, error: { message, code, details: null, hint: null }, count: null, status, statusText: 'Error' };
}

// ── Builder ──────────────────────────────────────────────────────────────────

export class LocalQueryBuilder<T = any[]> implements PromiseLike<QueryResult<T>> {
  private action: Action = 'select';
  private filters: Predicate[] = [];
  private columns = '*';
  private returning = false;
  private payload: Row[] = [];
  private patch: Row = {};
  private onConflict: string[] = ['id'];
  private ignoreDuplicates = false;
  private orders: { column: string; ascending: boolean; nullsFirst?: boolean }[] = [];
  private limitN: number | null = null;
  private offsetN = 0;
  private singleMode: 'single' | 'maybeSingle' | null = null;
  private countMode: 'exact' | null = null;
  private headOnly = false;

  constructor(private readonly table: string) {}

  // ── actions ──
  select(columns = '*', opts?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }): this {
    if (this.action === 'select') {
      this.columns = columns;
    } else {
      this.returning = true;
      this.columns = columns;
    }
    if (opts?.count) this.countMode = 'exact';
    if (opts?.head) this.headOnly = true;
    return this;
  }

  insert(values: Row | Row[], _opts?: { count?: string }): this {
    this.action = 'insert';
    this.payload = Array.isArray(values) ? values : [values];
    return this;
  }

  upsert(values: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    this.action = 'upsert';
    this.payload = Array.isArray(values) ? values : [values];
    if (opts?.onConflict) this.onConflict = opts.onConflict.split(',').map((s) => s.trim());
    this.ignoreDuplicates = !!opts?.ignoreDuplicates;
    return this;
  }

  update(values: Row): this {
    this.action = 'update';
    this.patch = stripUndefined(values);
    return this;
  }

  delete(): this {
    this.action = 'delete';
    return this;
  }

  // ── filters ──
  eq(column: string, value: unknown) { this.filters.push(makePredicate(column, 'eq', value)); return this; }
  neq(column: string, value: unknown) { this.filters.push(makePredicate(column, 'neq', value)); return this; }
  gt(column: string, value: unknown) { this.filters.push(makePredicate(column, 'gt', value)); return this; }
  gte(column: string, value: unknown) { this.filters.push(makePredicate(column, 'gte', value)); return this; }
  lt(column: string, value: unknown) { this.filters.push(makePredicate(column, 'lt', value)); return this; }
  lte(column: string, value: unknown) { this.filters.push(makePredicate(column, 'lte', value)); return this; }
  like(column: string, pattern: string) { this.filters.push(makePredicate(column, 'like', pattern)); return this; }
  ilike(column: string, pattern: string) { this.filters.push(makePredicate(column, 'ilike', pattern)); return this; }
  is(column: string, value: unknown) { this.filters.push(makePredicate(column, 'is', value)); return this; }
  in(column: string, values: unknown[]) { this.filters.push(makePredicate(column, 'in', values)); return this; }
  contains(column: string, value: unknown) { this.filters.push(makePredicate(column, 'contains', value)); return this; }
  match(query: Row) {
    for (const [k, v] of Object.entries(query)) this.filters.push(makePredicate(k, 'eq', v));
    return this;
  }
  not(column: string, op: string, value: unknown) {
    const p = makePredicate(column, op, value);
    this.filters.push((r) => !p(r));
    return this;
  }
  or(expr: string, _opts?: { foreignTable?: string }) {
    const preds = splitTopLevel(expr).map(parseCondition);
    this.filters.push((r) => preds.some((p) => p(r)));
    return this;
  }
  filter(column: string, op: string, value: unknown) {
    if (op.startsWith('not.')) return this.not(column, op.slice(4), value);
    this.filters.push(makePredicate(column, op, value));
    return this;
  }

  // ── modifiers ──
  order(column: string, opts?: { ascending?: boolean; nullsFirst?: boolean; foreignTable?: string }) {
    this.orders.push({ column, ascending: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) { this.limitN = n; return this; }
  range(from: number, to: number) { this.offsetN = from; this.limitN = to - from + 1; return this; }
  single() { this.singleMode = 'single'; return this as unknown as LocalQueryBuilder<any>; }
  maybeSingle() { this.singleMode = 'maybeSingle'; return this as unknown as LocalQueryBuilder<any>; }
  abortSignal(_s: AbortSignal) { return this; }
  returns<U>() { return this as unknown as LocalQueryBuilder<U>; }
  throwOnError() { return this; }

  // ── execution ──
  private matches(row: Row): boolean {
    return this.filters.every((p) => p(row));
  }

  private finish(rows: Row[], count: number | null): QueryResult<any> {
    let out = rows;
    if (this.orders.length) {
      out = [...out].sort((a, b) => {
        for (const o of this.orders) {
          const av = a[o.column];
          const bv = b[o.column];
          if (av == null && bv == null) continue;
          if (av == null) return o.nullsFirst ? -1 : 1;
          if (bv == null) return o.nullsFirst ? 1 : -1;
          const c = compare(av, bv);
          if (c !== 0) return o.ascending ? c : -c;
        }
        return 0;
      });
    }
    if (this.offsetN || this.limitN !== null) {
      out = out.slice(this.offsetN, this.limitN === null ? undefined : this.offsetN + this.limitN);
    }
    const projected = out.map((r) => project(r, this.columns));

    if (this.headOnly) return ok(null, count);
    if (this.singleMode) {
      if (projected.length === 1) return ok(projected[0], count);
      if (projected.length === 0 && this.singleMode === 'maybeSingle') return ok(null, count);
      return fail(
        projected.length === 0
          ? 'JSON object requested, multiple (or no) rows returned'
          : 'JSON object requested, multiple (or no) rows returned',
        'PGRST116',
        406,
      );
    }
    return ok(projected, count);
  }

  execute(): QueryResult<any> {
    try {
      const rows = getTable(this.table);
      switch (this.action) {
        case 'select': {
          const found = rows.filter((r) => this.matches(r));
          return this.finish(found, this.countMode ? found.length : null);
        }
        case 'insert': {
          const inserted = this.payload.map((r) => withDefaults(this.table, r));
          for (const r of inserted) {
            if (rows.some((x) => x.id === r.id)) {
              return fail(`duplicate key value violates unique constraint "${this.table}_pkey"`, '23505', 409);
            }
          }
          rows.push(...inserted);
          markDirty(this.table);
          inserted.forEach((r) => emitChange(this.table, 'INSERT', r, null));
          return this.returning || this.singleMode
            ? this.finish(inserted, inserted.length)
            : ok(null, this.countMode ? inserted.length : null, 201);
        }
        case 'upsert': {
          const result: Row[] = [];
          for (const incoming of this.payload) {
            const keyCols = this.onConflict;
            const existing = rows.find((r) => keyCols.every((k) => incoming[k] !== undefined && equals(r[k], incoming[k])));
            if (existing) {
              if (this.ignoreDuplicates) continue;
              const old = { ...existing };
              Object.assign(existing, stripUndefined(incoming), { updated_at: nowIso() });
              result.push(existing);
              emitChange(this.table, 'UPDATE', existing, old);
            } else {
              const row = withDefaults(this.table, incoming);
              rows.push(row);
              result.push(row);
              emitChange(this.table, 'INSERT', row, null);
            }
          }
          markDirty(this.table);
          return this.returning || this.singleMode ? this.finish(result, result.length) : ok(null, null, 201);
        }
        case 'update': {
          const updated: Row[] = [];
          for (const r of rows) {
            if (!this.matches(r)) continue;
            const old = { ...r };
            Object.assign(r, this.patch);
            if (!('updated_at' in this.patch)) r.updated_at = nowIso();
            updated.push(r);
            emitChange(this.table, 'UPDATE', r, old);
          }
          if (updated.length) markDirty(this.table);
          return this.returning || this.singleMode ? this.finish(updated, updated.length) : ok(null, this.countMode ? updated.length : null, 204);
        }
        case 'delete': {
          const keep: Row[] = [];
          const removed: Row[] = [];
          for (const r of rows) (this.matches(r) ? removed : keep).push(r);
          if (removed.length) {
            setTable(this.table, keep);
            removed.forEach((r) => emitChange(this.table, 'DELETE', null, r));
          }
          return this.returning || this.singleMode ? this.finish(removed, removed.length) : ok(null, this.countMode ? removed.length : null, 204);
        }
      }
    } catch (e: any) {
      return fail(e?.message ?? String(e));
    }
  }

  then<R1 = QueryResult<T>, R2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: any) => R2 | PromiseLike<R2>) | null,
  ): Promise<R1 | R2> {
    return Promise.resolve()
      .then(() => this.execute() as QueryResult<T>)
      .then(onfulfilled, onrejected);
  }
}
