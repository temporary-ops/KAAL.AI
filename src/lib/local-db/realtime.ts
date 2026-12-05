/**
 * Local stand-in for Supabase Realtime: writes made through the local
 * database notify channels subscribed with `.on('postgres_changes', …)`.
 */

import type { Row } from './persistence';

type EventType = 'INSERT' | 'UPDATE' | 'DELETE';

interface Binding {
  event: EventType | '*';
  table?: string;
  filter?: (row: Row) => boolean;
  callback: (payload: any) => void;
}

const channels = new Set<LocalChannel>();

function parseFilter(filter?: string): ((row: Row) => boolean) | undefined {
  // Supports the "column=eq.value" form used with postgres_changes
  if (!filter) return undefined;
  const m = filter.match(/^(\w+)=(eq|neq)\.(.*)$/);
  if (!m) return undefined;
  const [, col, op, value] = m;
  return op === 'eq' ? (r) => String(r?.[col]) === value : (r) => String(r?.[col]) !== value;
}

export class LocalChannel {
  private bindings: Binding[] = [];
  private subscribed = false;

  constructor(public readonly topic: string) {}

  on(
    type: string,
    opts: { event?: EventType | '*'; schema?: string; table?: string; filter?: string } | any,
    callback: (payload: any) => void,
  ): this {
    if (type === 'postgres_changes') {
      this.bindings.push({
        event: opts?.event ?? '*',
        table: opts?.table,
        filter: parseFilter(opts?.filter),
        callback,
      });
    }
    return this;
  }

  subscribe(cb?: (status: string, err?: Error) => void): this {
    this.subscribed = true;
    channels.add(this);
    if (cb) queueMicrotask(() => cb('SUBSCRIBED'));
    return this;
  }

  unsubscribe(): Promise<'ok'> {
    this.subscribed = false;
    channels.delete(this);
    return Promise.resolve('ok');
  }

  /** @internal */
  dispatch(table: string, eventType: EventType, newRow: Row | null, oldRow: Row | null) {
    if (!this.subscribed) return;
    for (const b of this.bindings) {
      if (b.table && b.table !== table) continue;
      if (b.event !== '*' && b.event !== eventType) continue;
      if (b.filter && !b.filter(newRow ?? oldRow ?? {})) continue;
      const payload = {
        schema: 'public',
        table,
        eventType,
        commit_timestamp: new Date().toISOString(),
        new: newRow ? { ...newRow } : {},
        old: oldRow ? { ...oldRow } : {},
        errors: null,
      };
      // async, like a real network event, so writers finish first
      setTimeout(() => {
        try {
          b.callback(payload);
        } catch (e) {
          console.error('[local-db] realtime callback failed', e);
        }
      }, 0);
    }
  }
}

export function emitChange(table: string, eventType: EventType, newRow: Row | null, oldRow: Row | null) {
  channels.forEach((c) => c.dispatch(table, eventType, newRow, oldRow));
}

export function createChannel(topic: string): LocalChannel {
  return new LocalChannel(topic);
}

export function removeChannel(channel: LocalChannel): Promise<'ok'> {
  return channel.unsubscribe();
}

export function removeAllChannels(): Promise<'ok'[]> {
  return Promise.all([...channels].map((c) => c.unsubscribe()));
}
