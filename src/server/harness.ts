// Extension point for other local agent systems. No adapter ships with this version and none is simulated.
import type { LabEvent } from '../core/events.ts';

export interface HarnessInfo { id: string; name: string; state: 'ready' | 'offline' | 'refused'; detail: string }
/**
 * An adapter runs beside ALCHEMAX and never inside its core. It may look and it may be told about events.
 * To change a project it has to use the MCP tools, where the owner's permissions, limits and "AI suggestion" marking apply.
 */
export interface HarnessAdapter {
  readonly id: string; readonly name: string;
  /** Must answer quickly and must not start, configure or modify the other system. */
  probe(signal: AbortSignal): Promise<{ ok: boolean; detail: string }>;
  /** Optional. Receives stored events after they are committed. */
  notify?(event: LabEvent): void | Promise<void>;
}
const PROBE_MS = 1500;

export class Harnesses {
  private list = new Map<string, HarnessAdapter>();
  get size() { return this.list.size; }
  register(a: HarnessAdapter) { if (!/^[a-z][a-z0-9-]{1,30}$/.test(a.id)) throw new Error('An adapter needs a short lowercase id'); if (this.list.has(a.id)) throw new Error(`Adapter ${a.id} is already registered`); this.list.set(a.id, a); }
  /** A slow, absent or broken harness is reported as offline. It can never hold up or break ALCHEMAX. */
  async status(): Promise<HarnessInfo[]> {
    return Promise.all([...this.list.values()].map(async (a): Promise<HarnessInfo> => {
      try {
        const signal = AbortSignal.timeout(PROBE_MS); const late = new Promise<never>((_, no) => signal.addEventListener('abort', () => no(new Error('No answer in time')), { once: true }));
        const r = await Promise.race([a.probe(signal), late]); return { id: a.id, name: a.name, state: r.ok ? 'ready' : 'refused', detail: r.detail.slice(0, 200) };
      } catch (e) { return { id: a.id, name: a.name, state: 'offline', detail: (e as Error).message.slice(0, 200) }; }
    }));
  }
  publish(e: LabEvent) { for (const a of this.list.values()) { try { void Promise.resolve(a.notify?.(e)).catch(() => {}); } catch { /* an adapter must not affect the event that caused it */ } } }
}
