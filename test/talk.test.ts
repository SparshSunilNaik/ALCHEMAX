import { request } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import type { Act, Block, Button } from '../src/core/talk.ts';
import { Engine } from '../src/server/engine.ts';
import { exportBundle } from '../src/server/bundle.ts';
import { COOKIE, seed, startApp, type App } from '../src/server/http.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk, type TalkNews } from '../src/server/talk.ts';
import { engine, tmp } from './kit.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';

const lab = (dir = tmp()) => { const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const orch = new Orchestrator(e, labRegistry(minds)); orch.recover(); const talk = new Talk(e, minds, orch, new Desk(e, dir)); const news: TalkNews[] = []; talk.on((n) => news.push(n)); return { e, talk, news, dir, orch }; };
const deck = (e: Engine, name = 'Deck') => e.store.createProject({ ...cyberdeck(e.store.parts()), name }, { origin: 'test' });
type Lab = ReturnType<typeof lab>;
const say = async (l: Lab, id: string, text: string, selected: string | null = null) => { const n = l.talk.threads.messages(id).length; l.talk.send(id, text, selected); await l.talk.rest(); return l.talk.threads.messages(id).slice(n + 1); };
const flat = (b: Block[]) => JSON.stringify(b); const buttons = (b: Block[]): Button[] => b.flatMap((x) => (x.t === 'do' ? x.buttons : []));

describe('a conversation', () => {
  it('keeps the message, the plan that ran and the answer', async () => { const l = lab(); const p = deck(l.e); const t = l.talk.create(p.id); const [a] = await say(l, t.id, 'Explain the current power budget'); expect(a!.runId).not.toBeNull(); expect(flat(a!.blocks)).toContain('"t":"rails"'); const v = l.talk.view(t.id); expect(v).toMatchObject({ busy: false, thread: { title: 'Explain the current power budget' } }); expect(v.runs[0]).toMatchObject({ status: 'done', docVersion: p.version }); expect(l.news.map((n) => n.is)).toEqual(expect.arrayContaining(['reading', 'message', 'run', 'idle'])); });
  it('knows what "it" and "this" stand for', async () => { const l = lab(); const t = l.talk.create(deck(l.e).id); await say(l, t.id, 'Explain the rotary encoder'); expect((await say(l, t.id, 'Show the connections of it'))[0]!.text).toContain('ENC1'); expect((await say(l, t.id, 'Show the connections for this component', 'U2'))[0]!.text).toContain('U2'); });
  it('asks one question, takes a short answer and goes on', async () => { const l = lab(); const p = deck(l.e); const t = l.talk.create(p.id); const [q] = await say(l, t.id, 'Replace the Raspberry Pi 5 with my Raspberry Pi 3'); expect(q!.blocks[0]).toMatchObject({ t: 'ask' }); const [a] = await say(l, t.id, 'the 3 Model B'); expect(flat(a!.blocks)).toContain('Raspberry Pi 3 Model B'); expect(l.talk.threads.state(t.id).pending).toBeNull(); expect(l.e.store.project(p.id).version).toBe(p.version); });
  it('lets go of its question when something else is asked', async () => { const l = lab(); const t = l.talk.create(deck(l.e).id); await say(l, t.id, 'Replace the Raspberry Pi 5 with my Raspberry Pi 3'); const [a] = await say(l, t.id, 'Check the design'); expect(flat(a!.blocks)).toContain('"t":"findings"'); expect(l.talk.threads.state(t.id).pending).toBeNull(); });
  it('works on one request at a time, and stops when asked', async () => { const l = lab(); const p = deck(l.e); const t = l.talk.create(p.id); l.talk.send(t.id, 'Check the design', null); expect(() => l.talk.send(t.id, 'And the power?', null)).toThrow(/still being worked on/); const v = await l.talk.cancel(t.id); expect(v.busy).toBe(false); expect(v.runs.every((r) => r.status !== 'running')).toBe(true); expect(l.e.store.project(p.id).version).toBe(p.version); expect((await say(l, t.id, 'Check the design')).length).toBe(1); });
  it('goes on after a restart, and says what was interrupted', async () => {
    const dir = tmp(); const a = lab(dir); const p = deck(a.e); const t = a.talk.create(p.id); await say(a, t.id, 'Explain the rotary encoder'); await say(a, t.id, 'Replace the Raspberry Pi 5 with my Raspberry Pi 3');
    const run = a.talk.view(t.id).runs[0]!.id; a.e.store.db.run("UPDATE runs SET status='running', pid=999999 WHERE id=?", run); a.e.close();
    const b = lab(dir); expect(b.talk.view(t.id).runs[0]).toMatchObject({ status: 'interrupted' }); const [r] = await say(b, t.id, 'the first one'); expect(flat(r!.blocks)).toMatch(/Raspberry Pi 3 Model/); expect((await say(b, t.id, 'Show the connections of it'))[0]!.text).toMatch(/ENC1|U1/);
  });
  it('can be cleared and deleted, and one project never sees another', async () => { const l = lab(); const [p, q] = [deck(l.e, 'One'), deck(l.e, 'Two')]; const t = l.talk.create(p.id); await say(l, t.id, 'Explain the rotary encoder'); expect(l.talk.threads.list(q.id)).toEqual([]); const u = l.talk.create(q.id); expect((await say(l, u.id, 'Show the connections of it'))[0]!.blocks[0]).toMatchObject({ t: 'ask' }); await l.talk.clear(t.id); expect(l.talk.view(t.id)).toMatchObject({ messages: [], runs: [] }); await l.talk.remove(t.id); expect(() => l.talk.view(t.id)).toThrow(/does not exist/); });
  it('stays out of the event log and out of an exported project', async () => { const l = lab(); const p = deck(l.e); const t = l.talk.create(p.id); await say(l, t.id, 'Explain the rotary encoder for my secret walrus club'); expect(JSON.stringify(l.e.store.events({ after: 0, limit: 1000 }))).not.toContain('walrus'); expect(JSON.stringify(exportBundle(l.e.store, p.id, 'x'))).not.toContain('walrus'); });
  it('refuses empty and endless messages', () => { const l = lab(); const t = l.talk.create(null); expect(() => l.talk.send(t.id, '   ', null)).toThrow(); expect(() => l.talk.send(t.id, 'x'.repeat(2001), null)).toThrow(/2000/); });
  it('helps without a project', async () => { const l = lab(); const t = l.talk.create(null); expect(flat((await say(l, t.id, 'Check the design'))[0]!.blocks)).toContain('open project'); expect(flat((await say(l, t.id, 'Compare the BME280 and the SHT45'))[0]!.blocks)).toContain('Supply voltage'); });
});
describe('buttons of an answer', () => {
  it('do only what the answer offered', async () => { const l = lab(); const p = deck(l.e); l.e.store.updateDoc(p.id, null, (d) => ({ ...d, summary: 'changed' })); const t = l.talk.create(p.id); const [a] = await say(l, t.id, 'Undo the last change'); expect(l.e.store.project(p.id).doc.summary).toBe('changed'); expect(() => l.talk.press(t.id, a!.id, { act: 'restore', revision: 1 })).toThrow(/does not offer/); const undo = buttons(a!.blocks).find((b) => b.do.act === 'undo')!; l.talk.press(t.id, a!.id, undo.do); await l.talk.rest(); expect(l.e.store.project(p.id).doc.summary).not.toBe('changed'); });
  it('do nothing when the design has moved on', async () => { const l = lab(); const p = deck(l.e); l.e.store.updateDoc(p.id, null, (d) => ({ ...d, summary: 'one' })); const t = l.talk.create(p.id); const [a] = await say(l, t.id, 'Undo the last change'); const undo = buttons(a!.blocks).find((b) => b.do.act === 'undo')!; l.e.store.createRevision(p.id, 'x', ''); l.e.store.updateDoc(p.id, null, (d) => ({ ...d, summary: 'two' })); const v = l.e.store.project(p.id).version; l.talk.press(t.id, a!.id, undo.do); await l.talk.rest(); expect(l.e.store.project(p.id).version).toBe(v); expect(flat(l.talk.threads.messages(t.id).at(-1)!.blocks)).toContain('has changed'); });
});
describe('over the network', () => {
  let app: App | null = null; afterEach(async () => { await app?.close(); app = null; });
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => new Promise<{ status: number; json: Record<string, never> }>((ok, no) => { const r = request({ host: '127.0.0.1', port: new URL(app!.url()).port, method, path, headers: { cookie: `${COOKIE}=${app!.token}`, 'x-alchemax': '1', 'content-type': 'application/json', ...headers } }, (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => ok({ status: res.statusCode!, json: JSON.parse(t || '{}') })); }); r.on('error', no); r.end(body === undefined ? undefined : JSON.stringify(body)); });
  it('needs the key and the marker, and tells open windows about each step', async () => {
    const dir = tmp(); const e = engine({ dir }); seed(e); app = await startApp({ port: 0, engine: e, dataDir: dir, ollama: new Ollama(1) }); const p = e.store.projects()[0]!; const v = (await call('POST', '/api/threads', { project: p.id })).json as unknown as { thread: { id: string } }; const id = v.thread.id;
    expect((await call('POST', `/api/threads/${id}/messages`, { text: 'Hi' }, { cookie: 'x=1' })).status).toBe(401); expect((await call('POST', `/api/threads/${id}/messages`, { text: 'Hi' }, { 'x-alchemax': '0' })).status).toBe(403); expect((await call('POST', `/api/threads/${id}/messages`, { text: 'Hi', selected: '../x' })).status).toBe(400);
    let heard = ''; const live = request({ host: '127.0.0.1', port: new URL(app.url()).port, path: '/api/stream', headers: { cookie: `${COOKIE}=${app.token}` } }, (res) => res.on('data', (c) => (heard += c))); live.on('error', () => {}); live.end(); await expect.poll(() => heard).toContain('retry');
    expect((await call('POST', `/api/threads/${id}/messages`, { text: 'Explain the rotary encoder' })).status).toBe(200); await expect.poll(() => heard).toContain('"is":"idle"'); expect(heard).toContain('event: talk'); live.destroy();
    const got = (await call('GET', `/api/threads/${id}`)).json as unknown as { messages: unknown[]; busy: boolean }; expect(got.messages).toHaveLength(2); expect(got.busy).toBe(false); expect((await call('POST', `/api/threads/${id}/press`, { message: 'ms_x', do: { act: 'undo' } satisfies { act: Act['act'] } })).status).toBe(404); expect((await call('DELETE', `/api/threads/${id}`)).status).toBe(200); expect((await call('GET', `/api/threads/${id}`)).status).toBe(404);
  });
});
