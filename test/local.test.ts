import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { foreign, fromList, IDEA, libraryAsk } from '../src/core/listed.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { fromPlain } from '../src/core/rewrite.ts';
import { Clients } from '../src/server/clients.ts';
import { Gateway } from '../src/server/gateway.ts';
import { Handoff } from '../src/server/handoff.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { movesFor, unknownMoves, Worker } from '../src/server/worker.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

let server: Server | null = null; afterEach(() => { server?.closeAllConnections(); server?.close(); server = null; });
type Reply = (n: number, last: string) => object | string | null;
async function lab(reply: Reply) {
  let n = 0; const asked: string[] = []; server = createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { r.setHeader('content-type', 'application/json'); if (q.url !== '/api/chat') return void r.end(JSON.stringify(q.url === '/api/tags' ? { models: [{ name: 'small:1', size: 1 }] } : { capabilities: ['completion', 'tools'] })); const m = (JSON.parse(t) as { messages: { content: string }[] }).messages; asked.push(m.map((x) => x.content).join('\n')); const a = reply(n++, m.at(-1)!.content); if (a !== null) r.end(JSON.stringify({ message: { content: typeof a === 'string' ? a : JSON.stringify(a) } })); }); }); await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const e2 = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Secret Lamp' }, { origin: 'test' }); const g = new Gateway(e, new Ollama((server.address() as AddressInfo).port)); const desk = new Desk(e, dir); const h = new Handoff(e, g, new Clients('/nowhere'), new Worker(e, g, { desk })); const minds = new Minds(e, g); const k = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), desk);
  const task = async (request: string, x: object = {}) => { const { session } = await h.prepare({ projectId: p.id, provider: 'ollama', request, ...x }); await h.run(session.id); return session.id; }; return { e, p, e2, h, k, asked, s: e.sessions, task, calls: () => n };
}
const step = (next: string, words = '', part = '', id = '') => ({ reason: 'needed', next, part, id, words });

describe('a local model that works on a task', () => {
  it('takes one checked step at a time and hands in an answer', async () => {
    const l = await lab((n) => [step('search_library', 'supply'), step('search_library', 'supply'), step('finish', 'At least 4.479 A, and two loads are unknown.')][n]!); const id = await l.task('Is the supply strong enough?'); await l.h.rest(); const x = l.s.get(id); expect(x).toMatchObject({ state: 'done', model: 'small:1', used: { steps: 3 } }); expect(x.result!.summary).toContain('4.479');
    // The same step twice is not run twice.
    expect(l.s.lines(id).filter((q) => q.tool === 'component_search')).toHaveLength(1); expect(l.asked[2]).toContain('You have done this already'); expect(l.asked[0]).not.toContain('Secret Lamp'); expect(l.e.store.project(l.p.id).version).toBe(1);
  });
  it('only proposes, and only when the owner has allowed it', async () => {
    const go: Reply = (n) => [step('search_library', 'OLED display'), step('compare_replacement', '', 'DS1', 'adafruit-326'), step('propose_replacement', '', 'DS1', 'adafruit-326'), step('finish', 'Proposed.')][n]!; const l = await lab(go); const id = await l.task('Find a smaller display'); await l.h.rest(); expect(l.s.get(id).proposals).toHaveLength(1); expect(l.e.store.proposals(l.p.id)[0]!.status).toBe('open'); expect(l.e.store.project(l.p.id).doc.parts.find((q) => q.ref === 'DS1')!.componentId).not.toBe('adafruit-326');
    expect(movesFor({ propose: false, calculate: false, owned: false, research: false })).toEqual(['search_library', 'read_part', 'next_steps', 'compare_replacement']); expect(unknownMoves()).toEqual([]);
  });
  it('never swaps a part for another kind of part, and compares first', async () => { const l = await lab((n) => [step('search_library', 'OLED display'), step('compare_replacement', '', 'R1', 'adafruit-326'), step('propose_replacement', '', 'DS1', 'adafruit-326'), step('finish', 'Nothing proposed.')][n]!); const id = await l.task('Find a smaller display'); await l.h.rest(); expect(l.asked[2]).toContain('another kind of part'); expect(l.asked[3]).toContain('compare_replacement with the same part'); expect(l.s.get(id)).toMatchObject({ state: 'done', proposals: [] }); });
  it('cannot name a step that it may not take', async () => { const l = await lab((n) => (n < 5 ? step('propose_replacement', '', 'DS1', 'adafruit-326') : step('finish', 'No'))); const id = await l.task('Swap it', { scope: { propose: false } }); await l.h.rest(); expect(l.s.get(id).state).toBe('failed'); expect(l.e.store.proposals(l.p.id)).toEqual([]); expect(l.s.get(id).used.retries).toBe(2); });
  it('can only pick parts that a tool has really found', async () => { const l = await lab((n) => (n ? step('finish', 'Nothing') : step('search_library', 'BME280'))); const id = await l.task('Read a sensor'); await l.h.rest(); expect(l.s.get(id).state).toBe('done'); const m = await lab((n) => (n < 4 ? step('read_part', '', '', 'made-up-part') : step('finish', 'x'))); const k = await m.task('Read one'); await m.h.rest(); expect(m.s.get(k).state).toBe('failed'); expect(m.s.lines(k).some((q) => q.tool === 'component_inspect')).toBe(false); });
  it('ends when the steps are used up, and is told before', async () => { const l = await lab((n) => (n < 3 ? step('search_library', `sensor ${n}`) : step('finish', ''))); const id = await l.task('Look for ever', { budget: { steps: 4 } }); await l.h.rest(); expect(l.s.get(id)).toMatchObject({ state: 'failed', says: 'It finished without an answer.', used: { steps: 4 } }); expect(l.asked[3]).toContain('This is your last step'); expect(l.calls()).toBe(4); });
  it('waits for the answer of the owner, and goes on with it', async () => { const l = await lab((n, last) => (n === 0 ? step('ask_owner', 'Which display do you mean?') : step('finish', last.slice(0, 60)))); const id = await l.task('Make the display better'); await expect.poll(() => l.s.get(id).state, { timeout: 5000 }).toBe('asking'); l.s.answer(id, 'The small one'); await l.h.rest(); expect(l.s.get(id).result!.summary).toContain('The owner answers: The small one'); });
  it('stops at once when the owner stops it, and leaves nothing running', async () => { const l = await lab(() => null); const id = await l.task('Wait for ever'); await expect.poll(() => l.calls()).toBe(1); await expect(l.task('A second one')).rejects.toThrow(/another task/); l.s.cancel(id); await l.h.rest(); expect(l.s.get(id).state).toBe('cancelled'); });
  it('stands still while it is paused', async () => { const l = await lab((n) => (n < 2 ? step('search_library', `x${n}`) : step('finish', 'Done with it'))); const { session } = await l.h.prepare({ projectId: l.p.id, provider: 'ollama', request: 'Look at sensors' }); await l.h.run(session.id); l.s.pause(session.id); await new Promise((r) => setTimeout(r, 500)); const n = l.calls(); await new Promise((r) => setTimeout(r, 400)); expect(l.calls()).toBe(n); l.s.resume(session.id); await l.h.rest(); expect(l.s.get(session.id).state).toBe('done'); });
});
describe('a message that a model said again in plain words', () => {
  const e = engine(); const parts = e.store.parts(); const w = { doc: cyberdeck(parts), parts }; const say = (l: string[], text: string, before: string[] = [], said = nothingSaid()) => fromPlain(l, text, before, w, said, new Set());
  it('is read by the same rules', () => { expect(say(['Make the case thinner'], 'the case feels like a brick. slimmer please?')!.intents).toMatchObject([{ kind: 'modify', aim: 'smaller' }]); });
  it('never brings in a number that nobody said', () => { expect(say(['It must be under 4 cm thick'], 'the case feels like a brick')).toBeNull(); expect(say(['It must be under 4 cm thick'], 'under 4 cm please, it is a brick')).not.toBeNull(); });
  it('keeps a "not" of the owner, whatever the model wrote', () => { for (const t of ["whatever you do, don't take the fan out", 'the fan stays in, no discussion']) expect((say(['Remove the fan'], t)?.intents ?? []).some((i) => i.kind === 'remove')).toBe(false); });
  it('never starts an undo or an approval, and asks instead', () => { expect(say(['Undo the last change'], 'hm, that was better before')).toMatchObject({ intents: [{ kind: 'question' }], ask: ['Undo the last change'] }); expect(say(['I own an Arduino Uno'], 'there is an uno in my drawer')!.ask).toEqual(['I own an Arduino Uno']); });
  it('is not used when the rules are not sure of it either, or when nothing was changed', () => { expect(say(['Blorp the frobnicator'], 'well, you know')).toBeNull(); expect(say(['well, you know'], 'well, you know')).toBeNull(); });
  it('is shown to the owner', async () => { const l = await lab((n) => (n ? { sentences: ['Make the case thinner'] } : { wishes: [{ start: 'hmm honestly', kind: 'chat', parts: [], new_part: '' }] })); const id = l.k.create(l.p.id).id; l.k.send(id, 'hmm honestly that whole thing feels like carrying a brick around with me all day', null); await l.k.rest(); expect(JSON.stringify(l.k.threads.messages(id).at(-1)!.blocks)).toContain('I read it as: \\"Make the case thinner\\"'); });
});
describe('a list that was shown', () => {
  const e = engine(); const parts = e.store.parts(); const doc = cyberdeck(parts); const w = { doc, parts }; const said = { ...nothingSaid(), options: [{ id: 'adafruit-2652', name: 'Adafruit BME280 Sensor' }, { id: 'adafruit-3660', name: 'Adafruit BME680 Sensor' }] };
  it('is what "the second one" means', () => { expect(fromList('tell me more about the second one', w, said, false)).toEqual({ kind: 'explain', about: ['adafruit-3660'] }); expect(fromList('ok, the first one goes in', w, said, false)).toEqual({ kind: 'add', about: ['Adafruit BME280 Sensor'] }); });
  it('is left alone when the message is about something else', () => { for (const t of ["I don't want the second one", 'replace the fan with the second one', 'the second key', 'what about the second one?']) expect(fromList(t, w, said, false), t).toBeNull(); expect(fromList('the second one is nice', w, nothingSaid(), false)).toBeNull(); });
  it('can be a list of ideas', () => { const i = { ...nothingSaid(), options: [{ id: `${IDEA}focus-timer`, name: 'A focus timer' }] }; expect(fromList('the first one sounds fun', { doc: null, parts }, i, false)).toMatchObject({ kind: 'create' }); });
  it('is asked for in the library, not in the design', () => { expect(libraryAsk('Which sensors do you know for humidity?')).toBe('humidity sensor'); expect(libraryAsk('and what displays are there?')).toBe('display'); for (const t of ['what connections are there?', 'what is wrong with the sensors?', 'which board is the main one?']) expect(libraryAsk(t), t).toBeNull(); });
  it('a part of the library with its whole name is never taken for one on the table', async () => { expect(foreign('how big is the Waveshare 7inch HDMI LCD?', w).map((x) => x.id)).toEqual(['waveshare-7inch-hdmi-lcd-c']); const l = await lab(() => null); l.e.store.setSetting('talk.model', 'off'); const id = l.k.create(l.p.id).id; l.k.send(id, 'how big is the Waveshare 7inch HDMI LCD?', null); await l.k.rest(); const a = JSON.stringify(l.k.threads.messages(id).at(-1)!.blocks); expect(a).toContain('Waveshare'); expect(a).not.toContain('DS1'); });
});
