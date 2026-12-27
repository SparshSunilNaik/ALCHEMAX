import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { mayBeAutomatic, PROVIDERS, providerOf } from '../src/core/providers.ts';
import { Gateway } from '../src/server/gateway.ts';
import { Ollama, ProviderError } from '../src/server/ollama.ts';
import { engine } from './kit.ts';

let server: Server | null = null; afterEach(async () => { server?.closeAllConnections(); await new Promise<void>((r) => (server ? server.close(() => r()) : r())); server = null; });
interface Tag { name: string; remote_host?: string; remote_model?: string }
/** Stands in for Ollama. "hold" keeps answers back until it is called. */
async function lab(o: { tags?: Tag[]; answer?: (n: number) => string; status?: number; hold?: boolean } = {}) {
  let n = 0; const open: (() => void)[] = []; let closed = 0; const tags = o.tags ?? [{ name: 'small:1' }];
  server = createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { const send = (x: unknown) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); }; if (q.url === '/api/tags') return send({ models: tags.map((m) => ({ size: 1, ...m })) }); if (q.url === '/api/show') return send({ capabilities: ['completion'] }); const k = n++; if (o.status) { r.statusCode = o.status; return r.end('{}'); } r.on('close', () => { if (!r.writableFinished) closed++; }); const go = () => send({ message: { content: o.answer?.(k) ?? '{"word":"yes"}' }, eval_count: 7, prompt_eval_count: 40 }); if (o.hold) open.push(go); else go(); }); });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r)); const e = engine(); const g = new Gateway(e, new Ollama((server.address() as AddressInfo).port)); return { e, g, calls: () => n, open, closed: () => closed };
}
const Word = z.object({ word: z.string() }).strict(); const never = new AbortController().signal; const ask = (g: Gateway, id = 'ollama', model = 'small:1', signal = never) => g.ask(id, model, { purpose: 'sort', messages: [{ role: 'user', content: 'x' }], schema: Word }, signal);
const trouble = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return e instanceof ProviderError ? e.kind : String(e); } };

describe('the gateway', () => {
  it('asks a provider that can be asked, and counts it without a word of the request', async () => {
    const l = await lab(); expect(await ask(l.g)).toMatchObject({ value: { word: 'yes' }, provider: 'ollama', model: 'small:1', usage: { in: 40, out: 7 } });
    expect(l.g.use()).toEqual([expect.objectContaining({ provider: 'ollama', model: 'small:1', purpose: 'sort', calls: 1, failed: 0, tokensIn: 40, tokensOut: 7 })]);
  });
  it('never pretends that a client can be asked', async () => { const l = await lab(); for (const id of ['claude-code', 'codex', 'opencode', 'rules', 'made-up']) expect(await trouble(ask(l.g, id)), id).toBe('refused'); expect(l.calls()).toBe(0); expect(l.g.canAsk('claude-code')).toBe(false); });
  it('sends nothing to a model that runs elsewhere', async () => {
    const l = await lab({ tags: [{ name: 'big:120b', remote_host: 'https://ollama.com' }, { name: 'gpt-oss:120b-cloud' }, { name: 'alias', remote_model: 'big' }, { name: 'small:1' }] });
    for (const m of ['big:120b', 'gpt-oss:120b-cloud', 'alias']) expect(await trouble(ask(l.g, 'ollama', m)), m).toBe('refused'); expect(l.calls()).toBe(0); const m = await l.g.ollama.models(); expect(m.models.map((x) => [x.name, x.chat, x.remote])).toEqual([['big:120b', false, true], ['gpt-oss:120b-cloud', false, true], ['alias', false, true], ['small:1', true, false]]);
  });
  it('sends nothing to a model that is not in the list', async () => { const l = await lab(); expect(await trouble(ask(l.g, 'ollama', 'unknown'))).toBe('absent'); expect(l.calls()).toBe(0); });
  it('says in the same words what went wrong, and forgets it when it works again', async () => {
    const off = new Gateway(engine(), new Ollama(1)); expect(await trouble(ask(off))).toBe('absent'); expect(off.trouble('ollama')).toMatchObject({ kind: 'absent' });
    const l = await lab({ status: 500 }); expect(await trouble(ask(l.g))).toBe('refused');
    await new Promise<void>((r) => { server!.closeAllConnections(); server!.close(() => r()); }); const k = await lab({ answer: (n) => (n < 2 ? 'Sure!' : '{"word":"ok"}') }); expect(await trouble(ask(k.g))).toBe('misfit'); expect(k.calls()).toBe(2); expect(k.g.trouble('ollama')?.kind).toBe('misfit'); await ask(k.g); expect(k.g.trouble('ollama')).toBeNull(); expect(k.g.use()[0]).toMatchObject({ calls: 3, failed: 2 });
  });
  it('lets two requests run, makes others wait, and refuses a crowd', async () => {
    const l = await lab({ hold: true }); const a = Array.from({ length: 10 }, () => ask(l.g)); await expect.poll(() => l.calls()).toBe(2); expect(await trouble(ask(l.g))).toBe('busy'); for (let i = 0; i < 10; i++) { await expect.poll(() => l.open.length).toBeGreaterThan(0); expect(l.calls() - i).toBeLessThanOrEqual(2); l.open.shift()!(); await expect.poll(() => l.calls()).toBeGreaterThanOrEqual(Math.min(10, i + 3)); } await Promise.all(a);
  });
  it('stops at once when it is cancelled, while it waits and while it is asked', async () => {
    const l = await lab({ hold: true }); const s = Array.from({ length: 3 }, () => new AbortController()); const p = s.map((x) => trouble(ask(l.g, 'ollama', 'small:1', x.signal))); await expect.poll(() => l.calls()).toBe(2); s[2]!.abort(); expect(await p[2]).toBe('cancelled'); s[0]!.abort(); s[1]!.abort(); expect(await Promise.all(p)).toEqual(['cancelled', 'cancelled', 'cancelled']);
    // The connection is closed, which is what makes Ollama stop. And the places are free again.
    await expect.poll(() => l.closed()).toBe(2); const n = l.calls(); const q = ask(l.g); await expect.poll(() => l.calls()).toBe(n + 1); l.open.at(-1)!(); await q; expect(l.g.trouble('ollama')).toBeNull();
  });
  it('chooses by itself only among providers that cost nothing and keep everything here', async () => { const l = await lab(); expect(l.g.automatic().map((d) => d.spec.id)).toEqual(['ollama']); expect(PROVIDERS.filter(mayBeAutomatic).map((p) => p.id)).toEqual(['rules', 'ollama']); });
  it('takes a new provider without a change anywhere else, and never one that is described in two ways', async () => {
    const l = await lab(); const spec = { ...providerOf('ollama')!, id: 'other', name: 'Another', data: 'leaves' as const, cost: 'plan' as const }; l.g.add({ spec, models: async () => ({ running: true, models: [] }), ask: async (model, a) => ({ value: a.schema.parse({ word: model }), provider: 'other', model, usage: { in: 0, out: 0, ms: 0 } }) });
    expect((await ask(l.g, 'other', 'm')).value).toEqual({ word: 'm' }); expect(l.g.automatic().map((d) => d.spec.id)).toEqual(['ollama']); expect(() => l.g.add({ spec: { ...providerOf('codex')!, cost: 'free' }, models: async () => ({ running: true, models: [] }), ask: async () => { throw new Error(); } })).toThrow(/described/);
  });
});
