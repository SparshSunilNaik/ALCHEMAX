// Replays what an independent AI review found about models, their answers and the gateway before 1.2.0-rc.3.
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Clients } from '../src/server/clients.ts';
import { ROOT } from '../src/server/engine.ts';
import { Gateway } from '../src/server/gateway.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { ask, Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { providerViews } from '../src/server/providers.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const servers: Server[] = []; afterEach(() => { for (const s of servers.splice(0)) { s.closeAllConnections(); s.close(); } }); const nap = (n: number) => new Promise((r) => setTimeout(r, n));
interface Body { format?: { properties?: { sentences?: unknown } }; messages: { content: string }[] }
async function serve(f: (q: IncomingMessage, r: ServerResponse, body: string) => unknown) { const s = createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => void f(q, r, t)); }); servers.push(s); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok)); return (s.address() as AddressInfo).port; }
async function lab(chat: (b: Body) => unknown, o: { model?: string; show?: object; tags?: () => Promise<unknown> } = {}) {
  const st = { now: 0, peak: 0, asked: 0 }; const port = await serve(async (q, r, t) => { const send = (x: unknown) => r.end(JSON.stringify(x)); if (q.url === '/api/tags') { await o.tags?.(); return send({ models: [{ name: o.model ?? 'small:1', size: 1 }] }); } if (q.url === '/api/show') return send({ capabilities: ['completion', 'tools'], ...o.show }); st.asked++; st.now++; st.peak = Math.max(st.peak, st.now); const a = (await chat(JSON.parse(t) as Body)) as { raw?: object }; st.now--; send(a.raw ?? { message: { content: JSON.stringify(a) } }); });
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const g = new Gateway(e, new Ollama(port)); const minds = new Minds(e, g); const desk = new Desk(e, dir); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), desk);
  const say = async (...l: string[]) => { const id = talk.create(p.id).id; for (const t of l) { talk.send(id, t, null); await talk.rest(); } return { id, text: JSON.stringify(talk.threads.messages(id).filter((m) => m.role === 'lab').flatMap((m) => m.blocks)), open: e.store.proposals(p.id, true) }; }; return { dir, e, p, g, minds, desk, talk, st, say };
}
const wish = (kind: string, parts: string[] = [], new_part = '') => ({ start: 'zz', kind, parts, new_part }); const reads = (w: object, plain: string[] = ['x']) => (b: Body) => (b.format?.properties?.sentences ? { sentences: plain } : { wishes: [w] });

describe('a "no" that a model has missed', () => {
  it.each([['whatever happens, the fan and the big computer stay strangers, no cable between them', wish('connect', ['FAN1', 'U1'])], ['nobody should ever wire that knob to the big computer, understood?', wish('connect', ['ENC1', 'U1'])], ['no BME280 for me, thanks, that much is clear', wish('add', [], 'BME280')], ['please never ever put a BME280 in there', wish('add', [], 'BME280')], ['a BME280, never', wish('add', [], 'BME280')], ['the whirly thing must never be taken out', wish('remove', ['FAN1'])], ['never ever make this case tinier, please', wish('smaller')]])('in the form: %s', async (t, w) => { const l = await lab(reads(w)); const r = await l.say(t); expect(r.open, r.text).toEqual([]); expect(r.text).toMatch(/nothing was prepared|All right. Nothin/i); });
  it.each([['please never ever put a BME280 in there', 'Add a BME280'], ['nobody should ever wire that knob to the big computer, understood?', 'Connect the knob to the Raspberry Pi 5'], ['the whirly thing must never be taken out', 'Remove the active cooler'], ['do not touch the whirly thing, ever, I am serious about that', 'Remove the active cooler']])('in plain sentences: %s', async (t, s) => { const l = await lab(reads(wish('chat'), [s])); const r = await l.say(t); expect(r.open, r.text).toEqual([]); });
  it('does not stand in the way of a wish', async () => { const l = await lab(reads(wish('add', [], 'BME280'))); const r = await l.say('there is no way to feel the weather, so a BME280 would be the thing for that'); expect(r.open, r.text).toHaveLength(1); const k = await lab(reads(wish('remove', ['FAN1']))); expect((await k.say('that whirly thing drives me mad, out with it')).open).toHaveLength(1); });
});
it.each(['please do not make the enclosure smaller', 'Never ever make this case tinier, please', "Don't shrink the enclosure"])('fixed rules do not miss it either: %s', async (t) => { const l = await lab(reads(wish('chat'))); l.e.store.setSetting('talk.model', 'off'); expect((await l.say(t)).open).toEqual([]); });
it.each(['Make the enclosure smaller', "I don't want it any bigger, make the enclosure smaller", "why don't we make the enclosure smaller?"])('and still know a wish: %s', async (t) => { const l = await lab(reads(wish('chat'))); l.e.store.setSetting('talk.model', 'off'); expect((await l.say(t)).open, t).toHaveLength(1); });
describe('what a model may add to a message', () => {
  it('prepares no change that the words do not ask for', async () => { const l = await lab(reads(wish('chat'), ['Remove the active cooler'])); const r = await l.say('hmm honestly that whole thing feels meh to me'); expect(r.open).toEqual([]); });
  it.each([['get me some of those knobs in there', 'Add three rotary encoders'], ['put the pi 5 on a stronger plug please', 'Would it work with a 5 V supply?']])('uses no number that nobody wrote: %s', async (t, s) => { const l = await lab(reads(wish('chat'), [s])); expect((await l.say(t)).text).not.toContain('I read it as'); });
  it('reads no line that only repeats itself', async () => { const l = await lab(reads(wish('chat'), Array.from({ length: 4 }, (_, i) => `${i} and own`.slice(2) + ' and own'.repeat(22)))); const t0 = performance.now(); await l.say('hmm that thing over there, you know'); expect(performance.now() - t0).toBeLessThan(1500); });
  it('says that a model has read it, in the answer and in the proposal', async () => { const l = await lab(reads(wish('remove', ['FAN1']))); const r = await l.say('that whirly thing drives me mad, out with it'); expect(r.text).toContain('A local model read your message'); expect(r.open[0]!.reason).toContain('A local model read your message'); const k = await lab(reads(wish('chat'))); expect((await k.say('Remove the fan')).open[0]!.reason).not.toContain('model'); });
});
it('stop also stops what is remembered', async () => { let slow = 0; const l = await lab(reads(wish('chat')), { tags: () => nap(slow) }); slow = 700; const id = l.talk.create(l.p.id).id; l.talk.send(id, 'Remember that I hate soldering. Remove the active cooler.', null); await nap(150); await l.talk.cancel(id); await l.talk.rest(); expect(l.talk.memory.view(l.p.id).lines).toEqual([]); expect(l.e.store.proposals(l.p.id)).toEqual([]); });

describe('the way to the model', () => {
  it('goes around a proxy from the environment', async () => {
    const proxied: string[] = []; const proxy = await serve((q, r) => { proxied.push(q.url!); r.end('{}'); }); const real: string[] = []; const port = await serve((q, r) => { real.push(q.url!); r.end(JSON.stringify(q.url === '/api/tags' ? { models: [{ name: 'small:1', size: 1 }] } : { capabilities: ['completion'] })); });
    const to = `http://127.0.0.1:${proxy}`; const k = spawn(process.execPath, ['--input-type=module', '-e', `const { Ollama } = await import(${JSON.stringify(join(ROOT, 'src/server/ollama.ts'))}); console.log(JSON.stringify(await new Ollama(${port}).models()));`], { env: { PATH: process.env.PATH ?? '', NODE_USE_ENV_PROXY: '1', HTTP_PROXY: to, http_proxy: to }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; k.stdout.on('data', (c) => (out += c)); await new Promise((ok) => k.on('exit', ok)); expect(out).toContain('small:1'); expect(proxied).toEqual([]); expect(real).toContain('/api/tags');
  });
  it('refuses a redirect', async () => { const away: string[] = []; const far = await serve((q, r) => { away.push(q.url!); r.end('{}'); }); const port = await serve((_q, r) => { r.writeHead(302, { location: `http://127.0.0.1:${far}/x` }); r.end(); }); expect(await new Ollama(port).models()).toEqual({ running: false, models: [] }); expect(away).toEqual([]); });
  it.each([['that only says so when it is asked itself', 'small:1', { remote_host: 'https://ollama.com' }], ['with a telling name', 'gpt-cloud:latest', {}]])('never uses a model %s', async (_n, model, show) => { const l = await lab(() => ({ a: 'x' }), { model, show }); await expect(l.g.ollama.chat(model, [{ role: 'user', content: 'secret' }], z.object({ a: z.string() }), new AbortController().signal)).rejects.toThrow(/computer of Ollama/); expect(l.st.asked).toBe(0); });
  it('counts no impossible number of tokens', async () => { let n: number = 9e18; const l = await lab(() => ({ raw: { message: { content: '{"a":"x"}' }, eval_count: n, prompt_eval_count: -5 } })); const go = () => l.g.ollama.chat('small:1', [{ role: 'user', content: 'x' }], z.object({ a: z.string() }), new AbortController().signal); await go(); n = 7; await go(); expect(l.g.use()[0]).toMatchObject({ calls: 2, tokensIn: 0, tokensOut: 7 }); });
  it('has one line for everybody', async () => { const l = await lab(async () => { await nap(120); return { answer: 'Yes', verify: [] }; }); const one = () => l.g.ask('ollama', 'small:1', { purpose: 'answer', messages: [{ role: 'user', content: 'x' }], schema: z.object({ answer: z.string() }) } as never, new AbortController().signal); await Promise.all([ask(l.e, l.g.direct, null, 'small:1', 'Is it good?'), ask(l.e, l.g.direct, null, 'small:1', 'Is it bad?'), one(), one()]); expect(l.st.peak).toBeLessThanOrEqual(2); });
});
it('a local model is no other program, whatever its name is', async () => { const l = await lab(() => ({})); l.e.store.emit('mcp.call', { tool: 'component_search', ok: true, client: 'claude-3-gemma:12b', provider: 'ollama' }, { actor: 'model', projectId: l.p.id }); const v = await providerViews(l.e, l.minds, new Clients('/nowhere')); expect(JSON.stringify(v.providers.find((p) => p.id === 'claude-code'))).not.toContain('component_search'); expect((await l.minds.status()).minds.find((m) => m.id === 'claude-code')!.state).not.toBe('seen'); });
it('a deleted conversation leaves no words in the files of the database', async () => { const l = await lab(reads(wish('chat'))); const word = 'zanzibarquokka'; const r = await l.say(`What about the ${word} thing?`, `Explain ${word}`); const files = () => readdirSync(l.dir).filter((f) => f.startsWith('alchemax.db')).some((f) => readFileSync(join(l.dir, f)).includes(word)); expect(files()).toBe(true); await l.talk.remove(r.id); expect(files()).toBe(false); });
