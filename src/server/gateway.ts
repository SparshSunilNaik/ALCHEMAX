// The one door to everything that can think. Whoever answers, a request has the same form, the same limits, the same words for trouble, and is counted.
// The door knows nothing about engineering. What comes back is a form that rules check, and it never changes a project.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { z } from 'zod';
import { LOCAL_ID, mayBeAutomatic, PROVIDERS, providerOf, type ProviderSpec } from '../core/providers.ts';
import type { Engine } from './engine.ts';
import { Ollama, ProviderError, type LocalModel, type Trouble, type Used } from './ollama.ts';

/** What a request is for. It decides how long it may take and how much may come back. */
export const PURPOSES = { sort: { ms: 60_000, room: 500 }, rewrite: { ms: 60_000, room: 400 }, step: { ms: 90_000, room: 700 }, answer: { ms: 180_000, room: 1400 }, suggest: { ms: 180_000, room: 1400 }, document: { ms: 180_000, room: 1400 } } as const;
export type Purpose = keyof typeof PURPOSES;
export interface Message { role: 'system' | 'user' | 'assistant'; content: string }
export interface Ask<T> { purpose: Purpose; messages: Message[]; schema: z.ZodType<T>; temperature?: number; room?: number }
export interface Reply<T> { value: T; provider: string; model: string; usage: { in: number; out: number; ms: number } }
/** A provider that ALCHEMAX can ask directly. One that cannot be asked simply has no such driver, and nothing pretends otherwise. */
export interface Driver { readonly spec: ProviderSpec; models(): Promise<{ running: boolean; models: LocalModel[] }>; ask<T>(model: string, a: Ask<T>, signal: AbortSignal): Promise<Reply<T>> }
export interface UseRow { provider: string; model: string; purpose: string; calls: number; failed: number; tokensIn: number; tokensOut: number; ms: number }

/** Two requests at a time and eight that wait. A model on this computer gets slower for everybody beyond that. */
const LANES = 2; const QUEUE = 8;

class LocalDriver implements Driver {
  readonly spec = providerOf(LOCAL_ID)!; readonly ollama: Ollama; constructor(o: Ollama) { this.ollama = o; }
  models() { return this.ollama.models(); }
  async ask<T>(model: string, a: Ask<T>, signal: AbortSignal): Promise<Reply<T>> { const p = PURPOSES[a.purpose]; const r = await this.ollama.guided(model, a.messages, a.schema, signal, { purpose: a.purpose, ms: p.ms, room: a.room ?? p.room, ...(a.temperature === undefined ? {} : { temperature: a.temperature }) }); return { value: r.value, provider: this.spec.id, model, usage: { in: r.in, out: r.tokens, ms: r.ms } }; }
}

export class Gateway {
  readonly ollama: Ollama; private cap = new AsyncLocalStorage<{ left: number }>(); private e: Engine; private drivers = new Map<string, Driver>(); private busy = new Map<string, number>(); private line = new Map<string, (() => void)[]>(); private last: { provider: string; kind: Trouble; says: string; at: string } | null = null;
  constructor(e: Engine, o: Ollama = new Ollama()) { this.e = e; this.ollama = o; this.add(new LocalDriver(o)); o.meter = (u) => { const cap = this.cap.getStore(); if (cap) cap.left--; this.count(LOCAL_ID, u); }; }
  /** For a provider that comes later. Its description has to be in the list of providers first. */
  add(d: Driver) { if (!PROVIDERS.includes(d.spec) && providerOf(d.spec.id)) throw new Error(`${d.spec.id} is described in another way in the list`); if (this.drivers.has(d.spec.id)) throw new Error(`${d.spec.id} is there already`); this.drivers.set(d.spec.id, d); }
  driver(id: string): Driver { const d = this.drivers.get(id); if (!d) { const p = providerOf(id); throw new ProviderError('refused', p ? `${p.name} cannot be asked from here. You start it yourself, and it connects to ALCHEMAX.` : 'That provider is not known here.'); } return d; }
  canAsk(id: string) { return this.drivers.has(id); }
  /** What "automatic" may choose from. A provider that costs an allowance or sends words away is never in here. */
  automatic(): Driver[] { return [...this.drivers.values()].filter((d) => mayBeAutomatic(d.spec)); }

  /** Everything that happens inside may ask a model only so many times, second attempts included. Without it a loop could keep the computer busy for ever. */
  capped<T>(calls: number, work: () => Promise<T>): Promise<T> { return this.cap.run({ left: calls }, work); }
  async ask<T>(id: string, model: string, a: Ask<T>, signal: AbortSignal): Promise<Reply<T>> {
    const cap = this.cap.getStore(); if (cap && cap.left < 1) throw new ProviderError('busy', 'This message has asked the model as often as it may. Say it in other words, or in smaller steps.');
    const d = this.driver(id); await this.enter(id, signal);
    try { const r = await d.ask(model, a, signal); if (this.last?.provider === id) this.last = null; return r; }
    catch (err) { const x = err instanceof ProviderError ? err : new ProviderError('broken', `${d.spec.name} did not give an answer that can be used.`); if (!(err instanceof ProviderError)) console.error(err); if (x.kind !== 'cancelled') this.last = { provider: id, kind: x.kind, says: x.message, at: new Date().toISOString() }; throw x; }
    finally { this.leave(id); }
  }
  /** For the few places that ask the local model without a purpose of the gateway. They wait in the same line. */
  readonly direct: Pick<Ollama, 'chat'> = { chat: async (model, messages, schema, signal, o) => { await this.enter(LOCAL_ID, signal); try { return await this.ollama.chat(model, messages, schema, signal, o); } finally { this.leave(LOCAL_ID); } } };
  /** The last thing that went wrong, until it works again. */
  trouble(id: string) { return this.last?.provider === id ? this.last : null; }
  private async enter(id: string, signal: AbortSignal) {
    if (signal.aborted) throw new ProviderError('cancelled', 'Cancelled'); const n = this.busy.get(id) ?? 0; if (n < LANES) { this.busy.set(id, n + 1); return; }
    const l = this.line.get(id) ?? []; this.line.set(id, l); if (l.length >= QUEUE) throw new ProviderError('busy', 'Too many requests are waiting for the model. Try again in a moment.');
    // Whoever leaves hands over the place, so the number of busy lanes stays right.
    await new Promise<void>((ok, no) => { const go = () => { signal.removeEventListener('abort', stop); ok(); }; const stop = () => { const i = l.indexOf(go); if (i >= 0) l.splice(i, 1); no(new ProviderError('cancelled', 'Cancelled')); }; l.push(go); signal.addEventListener('abort', stop, { once: true }); });
  }
  private leave(id: string) { const next = this.line.get(id)?.shift(); if (next) next(); else this.busy.set(id, Math.max(0, (this.busy.get(id) ?? 1) - 1)); }

  private count(provider: string, u: Used) { this.e.store.db.run('INSERT INTO provider_use(day,provider,model,purpose,calls,failed,tokens_in,tokens_out,ms) VALUES(?,?,?,?,1,?,?,?,?) ON CONFLICT(day,provider,model,purpose) DO UPDATE SET calls=calls+1, failed=failed+excluded.failed, tokens_in=tokens_in+excluded.tokens_in, tokens_out=tokens_out+excluded.tokens_out, ms=ms+excluded.ms', new Date().toISOString().slice(0, 10), provider, u.model.slice(0, 120), u.purpose.slice(0, 40), u.ok ? 0 : 1, Math.round(u.in), Math.round(u.out), Math.round(u.ms)); }
  /** Requests of the last days. Only numbers are kept, never a word of a request. */
  use(days = 7): UseRow[] { return this.e.store.db.all<UseRow>('SELECT provider, model, purpose, SUM(calls) AS calls, SUM(failed) AS failed, SUM(tokens_in) AS tokensIn, SUM(tokens_out) AS tokensOut, SUM(ms) AS ms FROM provider_use WHERE day>? GROUP BY provider, model, purpose ORDER BY calls DESC', new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)); }
}
