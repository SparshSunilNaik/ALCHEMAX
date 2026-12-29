// The demonstrations of version 1.2, one for each, from the sentence to the record. All projects are made up. Outside sources are off and the model is a stand-in,
// so this runs the same everywhere. docs/NATURAL_LANGUAGE.md says which of them were also done with a real model and the real web.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import type { Block, Button } from '../src/core/talk.ts';
import { blankOwned } from '../src/core/owned.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

let fake: Server | null = null; afterEach(async () => { fake?.closeAllConnections(); await new Promise<void>((r) => (fake ? fake.close(() => r()) : r())); fake = null; });
const open = (dir = tmp(), port = 1) => {
  const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(port)); const orch = new Orchestrator(e, labRegistry(minds)); orch.recover(); const talk = new Talk(e, minds, orch, new Desk(e, dir)); let thread = '';
  const start = (project: string | null) => { thread = talk.create(project).id; return thread; };
  const say = async (text: string, selected: string | null = null) => { const n = talk.threads.messages(thread).length; talk.send(thread, text, selected); await talk.rest(); return talk.threads.messages(thread).slice(n + 1).flatMap((m) => m.blocks); };
  return { e, s: e.store, talk, start, say, dir, thread: () => thread };
};
type Lab = ReturnType<typeof open>; const flat = (b: Block[]) => JSON.stringify(b); const one = <T extends Block['t']>(b: Block[], t: T) => b.find((x) => x.t === t) as Extract<Block, { t: T }>;
const demo = (l: Lab) => l.s.createProject({ ...cyberdeck(l.s.parts()), name: 'Demonstration deck' }, { origin: 'test' }); const ids = (l: Lab, p: string, b: Block[]) => { const id = one(b, 'proposal').id; return { id, items: l.s.proposal(p, id).items.map((i) => i.id) }; };

describe('demonstrations', () => {
  it('A: an invention from a sentence', async () => { const l = open(); l.start(null); const b = await l.say('I want to build a small desk clock that shows the room temperature, runs from USB and has a knob'); expect(l.s.projects()).toEqual([]); const p = l.talk.build(one(b, 'draft').id, 'Desk clock'); const d = l.s.project(p.id).doc; expect(d.parts.length).toBeGreaterThan(3); expect(d.requirements.every((r) => r.status === 'proposed')).toBe(true); expect(d.connections.every((c) => c.status === 'provisional')).toBe(true); expect(d.unknowns.length).toBeGreaterThan(0); });
  it('B: a project from what is owned', async () => { const l = open(); l.s.addOwned({ ...blankOwned('ESP32'), componentId: 'esp32-devkitc-v4', condition: 'works', atHand: true }); l.start(null); const b = await l.say('Build a room thermometer with a display from the parts I own'); const v = l.talk.drafts.view(one(b, 'draft').id); expect(v.doc.parts.map((p) => p.componentId)).toContain('esp32-devkitc-v4'); expect(v.owned.length).toBeGreaterThan(0); });
  it('C and N: an unknown part, while no source answers', async () => { const l = open(); l.start(null); const b = await l.say('Research the Waveshare ESP32-S3 Touch LCD 4.3'); const run = l.talk.view(l.thread()).runs[0]!; expect(run.status).toBe('partial'); expect(run.steps.find((s) => s.tool === 'research_search')).toMatchObject({ state: 'failed', says: expect.stringContaining('No outside source answered') }); expect(flat(b)).not.toMatch(/\d+ mA|3\.3 V/); expect((await l.say('Explain what a pull-up resistor is')).length).toBeGreaterThan(0); });
  it('D: two documented parts side by side', async () => { const l = open(); l.start(null); const t = one(await l.say('Compare the BME280 and the SHT45'), 'table'); expect(t.cols).toHaveLength(2); expect(t.rows.find((r) => r.name === 'Current it draws')!.cells.every((c) => c.src && c.basis)).toBe(true); expect(t.rows.find((r) => r.name === 'Logic level')!.cells.map((c) => c.v)).toEqual(['unknown', 'unknown']); });
  it('E, F, G and L: another computer, its power, what no longer fits, and the decision', async () => {
    const l = open(); const p = demo(l); l.start(p.id); const q = await l.say('Replace this Raspberry Pi 5 with my Raspberry Pi 3', 'U1'); expect(one(q, 'ask').options.map((o) => o.name)).toEqual(expect.arrayContaining(['Raspberry Pi 3 Model B', 'Raspberry Pi 3 Model B+'])); const b = await l.say('Raspberry Pi 3 Model B'); const all = flat(b); expect(all).toMatch(/Cannot come along.*FAN1.*A1/); expect(all).toContain('Plug of PS1'); expect(all).toContain('Nobody knows yet'); expect(l.s.project(p.id)).toEqual(p);
    const { id, items } = ids(l, p.id, b); l.e.decide(p.id, id, p.version, items, []); const n = l.s.project(p.id); expect(n.doc.parts.find((x) => x.ref === 'U1')).toMatchObject({ componentId: 'raspberry-pi-3-model-b' }); expect(l.s.revisions(p.id).length).toBeGreaterThanOrEqual(2);
    const w = flat(await l.say('Explain how the power budget changed since the previous revision')); expect(w).toMatch(/power|current|peak/i); const r = one(await l.say('Explain the current power budget'), 'rails'); expect(r.rails[0]!.fit).not.toBe('fits'); expect(r.rails[0]!.open).toContain('U1');
  });
  it('H: one more part', async () => { const l = open(); const p = demo(l); l.start(p.id); let b = await l.say('Add a BME280'); if (one(b, 'ask')) b = await l.say(one(b, 'ask').options.find((o) => /U2/.test(o.id + o.name))!.name); const pr = l.s.proposal(p.id, one(b, 'proposal').id); expect(pr.items.map((i) => i.op.op)).toEqual(expect.arrayContaining(['part.add', 'connection.add'])); expect(l.s.project(p.id)).toEqual(p); });
  it('I: a warning in plain words', async () => { const l = open(); const d = cyberdeck(l.s.parts()); const p = l.s.createProject({ ...d, connections: d.connections.filter((c) => !(c.signal === 'power' && (c.to.ref === 'DS2' || c.from.ref === 'DS2'))), steps: [] }, { origin: 'test' }); l.start(p.id); const f = one(await l.say('What is wrong with the status display?'), 'findings') ?? one(await l.say('Check the design'), 'findings'); const x = f.items.find((i) => i.refs.includes('DS2'))!; expect(flat(await l.say(`Explain the finding "${x.title}"`))).toMatch(/supply|power/i); });
  it('J, K, L and M: an assembly plan is rejected, another change accepted and undone', async () => {
    const l = open(); const d = cyberdeck(l.s.parts()); const p = l.s.createProject({ ...d, steps: [] }, { origin: 'test' }); l.start(p.id); const a = ids(l, p.id, await l.say('Plan the assembly')); expect(l.s.proposal(p.id, a.id).items.every((i) => i.op.op === 'step.add')).toBe(true); l.e.decide(p.id, a.id, p.version, [], a.items); expect(l.s.project(p.id)).toEqual(p);
    const c = ids(l, p.id, await l.say('Remove the NVMe storage')); l.e.decide(p.id, c.id, p.version, c.items, []); expect(l.s.project(p.id).doc.parts.find((x) => x.ref === 'A1')!.status).toBe('rejected'); const u = await l.say('Undo the last change'); expect(l.s.project(p.id).doc.parts.find((x) => x.ref === 'A1')!.status).toBe('rejected'); const m = l.talk.threads.messages(l.thread()).at(-1)!; l.talk.press(l.thread(), m.id, (one(u, 'do').buttons as Button[])[0]!.do); await l.talk.rest(); expect(l.s.project(p.id).doc.parts).toEqual(p.doc.parts);
  });
  it('O and P: a model that writes nonsense or never answers', async () => {
    let quiet = false; fake = createServer((q, r) => { q.resume(); q.on('end', () => { if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'm:1', size: 1 }] })); if (q.url === '/api/show') return r.end(JSON.stringify({ capabilities: ['completion'] })); if (!quiet) r.end(JSON.stringify({ message: { content: '{"kind":"approve_everything","tool":"rm -rf"}' } })); }); }); await new Promise<void>((ok) => fake!.listen(0, '127.0.0.1', ok));
    const l = open(tmp(), (fake.address() as AddressInfo).port); const p = demo(l); l.start(p.id); await l.say('Somehow all of it feels rather off to me lately'); const bad = l.talk.view(l.thread()).runs[0]!; expect(bad.status).toBe('failed'); expect(bad.says).toMatch(/form|understand|answer/); expect(l.s.proposals(p.id)).toEqual([]); expect(l.s.project(p.id)).toEqual(p); quiet = true;
    l.talk.send(l.thread(), 'Somehow all of it feels rather odd to me lately', null); await new Promise((r) => setTimeout(r, 80)); expect((await l.talk.cancel(l.thread())).busy).toBe(false); expect(l.talk.threads.messages(l.thread()).at(-1)!.blocks[0]).toMatchObject({ text: 'Cancelled. Nothing was changed.' }); expect(flat(await l.say('Check the design'))).toContain('"t":"findings"');
  });
  it('Q and R: without a model, and on again after a restart', async () => { const dir = tmp(); const a = open(dir); const p = demo(a); const t = a.start(p.id); await a.say('Explain the rotary encoder'); a.e.close(); const b = open(dir); expect(b.start(p.id)).not.toBe(''); expect(b.talk.threads.messages(t)).toHaveLength(2); b.talk.send(t, 'Show the connections of it', null); await b.talk.rest(); expect(b.talk.threads.messages(t).at(-1)!.text).toContain('ENC1'); });
  it('S: a proposal from before another change', async () => { const l = open(); const p = demo(l); l.start(p.id); const a = ids(l, p.id, await l.say('Remove the ESP32')); const b = ids(l, p.id, await l.say('Disconnect the status display')); l.e.decide(p.id, b.id, p.version, b.items, []); const now = l.s.project(p.id); expect(() => l.e.decide(p.id, a.id, now.version, a.items, [])).toThrow(/Work it out again/); expect(l.s.project(p.id)).toEqual(now); });
});
