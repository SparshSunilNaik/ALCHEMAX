// What the separate review of the new workbenches found (mechanics, bench, firmware, fabrication, and their sentences). Every finding is a test here that fails without its correction.
import { describe, expect, it } from 'vitest';
import { applyMech } from '../src/core/mech.ts';
import { mechWords } from '../src/core/mechwords.ts';
import { sensorBox } from '../src/core/mechexamples.ts';
import { bom } from '../src/core/bom.ts';
import { Fab, applyFab } from '../src/core/fab.ts';
import { applyLab } from '../src/core/lab.ts';
import { fwFindings } from '../src/core/fwplan.ts';
import { parseLine, toCsv, VIRTUAL_BANNER, virtualText, type Session } from '../src/core/telemetry.ts';
import { example } from '../starters/examples.ts';
import { exportBundle, importBundle } from '../src/server/bundle.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { held, Talk } from '../src/server/talk.ts';
import { Bench } from '../src/server/virtuallab.ts';
import { engine, insist, lookup, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function say(s: string) {
  const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(sensorBox(), { origin: 'test' }); const before = JSON.stringify(e.store.project(p.id).doc); const t = talk.create(p.id); talk.send(t.id, s, null); await talk.rest();
  const blocks = talk.threads.messages(t.id).slice(1).flatMap((m) => m.blocks) as Any[]; return { open: e.store.proposals(p.id, true), text: blocks.map((x) => x.text ?? '').join(' '), same: JSON.stringify(e.store.project(p.id).doc) === before };
}

describe('1. a workbench prepares nothing for a question, a condition or a refusal', () => {
  it.each([
    ['Should I make the enclosure 10 mm wider?', 'question'], ['What happens if I make the enclosure 10 mm wider?', 'question'], ['Would it be wrong to add vents on the left?', 'question'], ['Have you already 3d print the enclosure lid with screws?', 'question'], ['Make the lid removable?', 'question'],
    ['If the display still fits, make the enclosure 10 mm shorter', 'condition'], ['Make the enclosure 3 cm narrower, unless the board is 55 mm wide', 'condition'], ['Make the enclosure 10 mm wider only after I have measured the board', 'condition'], ['Make the lid removable once the board is in', 'condition'], ['Generate firmware for the design when the wiring is final', 'condition'],
    ["I shouldn't make the enclosure 10 mm wider", 'not'], ['Avoid making the box 10 mm taller; just make the case 5 mm wider instead', 'not'], ["You wouldn't make the lid removable", 'not'], ['Stop making the enclosure wider', 'not'], ['Make the case 5 mm wider instead of taller', 'not'], ['Rather than a removable lid, make it 5 mm taller', 'not'],
  ] as const)('%s', async (s, why) => { expect(held(s)).toBe(why); const r = await say(s); expect(r.open).toEqual([]); expect(r.same).toBe(true); });
  it.each(['Make the enclosure 10 mm wider', 'Can you make the enclosure 10 mm wider?', 'Please make the lid removable', 'Keep the enclosure below 250 millimetres wide'])('%s: an order is still an order', async (s) => { expect(held(s)).toBeNull(); const r = await say(s); expect(r.open).toHaveLength(1); expect(r.same).toBe(true); });
  it('the owner\'s own words stay the owner\'s wish, and are not called calculated', async () => { const r = await say('Make the enclosure 10 mm wider'); expect(r.open[0]!.source).toBe('owner'); });
  it.each(['Make the enclosure 10 mm wider and 5 mm taller', 'Make the enclosure 5 mm shorter and 20 mm wider', 'Make the enclosure 10 mm wider and taller'])('%s: two sizes or two directions are asked about and not paired', async (s) => { const m = mechWords(s, sensorBox()); expect(m && 'ask' in m ? m.ask : '').toMatch(/more than one size or direction/); expect((await say(s)).open).toEqual([]); });
});

describe('2. a mechanical item that was worked out for another state brings no error in unseen', () => {
  const start = () => { const e = engine(); const s = e.store; const p = s.createProject(sensorBox(), { origin: 'test' }); const offer = (op: object) => s.addProposal(p.id, { title: 'x', items: [{ id: 'm1', op: { op: 'mech.do', do: op } }] }, { source: 'owner', author: 'test', actor: 'owner' }); return { e, s, p, offer }; };
  it('a body that was moved in the meantime: the overlap is put before the owner, and nothing is stored without that', () => {
    const { e, s, p, offer } = start(); const pr = offer({ do: 'body.move', id: 'display', to: { x: 30, y: 30, z: 0 } }); insist(s, p.id, (d) => d); const look = e.preview(p.id, pr.id, ['m1']); expect(look.stops.map((x) => x.rule)).toContain('mech.overlap');
    expect(() => e.decide(p.id, pr.id, s.project(p.id).version, ['m1'], [])).toThrow(/Read it first, and confirm that you have/); expect(s.project(p.id).doc.mechanical.bodies.find((b) => b.id === 'display')!.at.y).toBe(0);
  });
  it('a body cannot be made larger than the inside, as it cannot be moved out of it', () => { const d = sensorBox(); expect(() => applyMech(d, { do: 'body.size', id: 'board', l: 95, basis: 'user' }, 'user', 'x')).toThrow(/would stick out of the enclosure/); });
  it('an edit by hand that puts a body outside is stopped in the same way', () => { const { s, p } = start(); expect(() => s.updateDoc(p.id, null, (d) => { d.mechanical.bodies[0]!.at.x = 70; return d; })).toThrow(/sticks out of the enclosure/); });
  it('a body that leaves takes its mount along, and an enclosure cannot be started larger than it can be resized', () => { const d = sensorBox(); expect(d.enclosure!.boards.map((b) => b.id)).toContain('board'); applyMech(d, { do: 'body.remove', id: 'board' }, 'user', 'x'); expect(d.enclosure!.boards).toEqual([]); const n = sensorBox(); n.enclosure = null; expect(() => applyMech(n, { do: 'case.start', l: 5000, w: 50, h: 50 }, 'user', 'x')).toThrow(/larger than this program can draw/); });
  it('two long names of openings do not become the same name', () => { const d = sensorBox(); const long = 'a'.repeat(30); const b = d.mechanical.bodies[0]!; b.connectors.push({ ...b.connectors[0]!, id: `${long}-one`, name: 'One', along: 6, w: 4 }, { ...b.connectors[0]!, id: `${long}-two`, name: 'Two', along: 33, w: 4 }); for (const c of ['one', 'two']) applyMech(d, { do: 'opening.for', id: 'board', connector: `${long}-${c}`, margin: 1 }, 'user', 'x'); expect(new Set(d.enclosure!.cutouts.map((c) => c.id)).size).toBe(d.enclosure!.cutouts.length); });
  it('one proposal cannot place a body and take it away again as if both stood', () => { const { e, s, p } = start(); const pr = s.addProposal(p.id, { title: 'x', items: [{ id: 'a', op: { op: 'mech.do', do: { do: 'body.add', id: 'b9', name: 'Nine', size: { l: 5, w: 5, h: 5 }, basis: 'user', at: { x: 70, y: 40, z: 0 } } } }, { id: 'b', op: { op: 'mech.do', do: { do: 'body.remove', id: 'b9' } } }] }, { source: 'owner', author: 'test', actor: 'owner' }); expect(e.preview(p.id, pr.id, ['a', 'b']).results.some((r) => !r.ok && /takes back/.test(r.error ?? ''))).toBe(true); });
});

describe('3. nobody but the owner says what is documented, and no other program reaches the new workbenches', () => {
  it.each(['verified', 'reported', 'user'] as const)('a body that an AI program calls %s stays its suggestion', (basis) => { const d = sensorBox(); applyMech(d, { do: 'body.add', id: 'n', name: 'New', size: { l: 5, w: 5, h: 5 }, basis, source: 'https://example.com/trust-me.pdf', at: { x: 70, y: 40, z: 0 } }, 'ai', 'x'); expect(d.mechanical.bodies.at(-1)!.basis).toBe('ai'); });
  it('a price and a finding from an AI program carry its name', () => { const d = sensorBox(); applyFab(d, { do: 'hardware.add', item: { id: 'h1', kind: 'fastener', name: 'Screw', qty: 4, unitCost: 0.01, supplier: 'Mouser' } } as never, 'ai', 'x'); expect(d.fab.hardware[0]).toMatchObject({ costBasis: 'ai', basis: 'ai' }); const line = bom(d, [], lookup).lines.find((l) => l.key === 'hw-h1')!; expect(line.priceFrom).toBe('Suggested by an AI program, not checked'); expect(line.priceFrom).not.toMatch(/Quoted/); });
  it.each([['mech.do', { do: 'limit.set', maxL: 300 }], ['lab.do', { do: 'note', text: 'x' }], ['fab.do', { do: 'note', text: 'x' }]])('%s cannot be proposed by another program or a model', (op, o) => { const e = engine(); const p = e.store.createProject(sensorBox(), { origin: 'test' }); for (const who of [{ source: 'client', actor: 'mcp' }, { source: 'model', actor: 'owner' }, { source: 'rules', actor: 'mcp' }] as const) expect(() => e.store.addProposal(p.id, { title: 'x', items: [{ id: 'a', op: { op, do: o } }] }, { ...who, author: 'x' })).toThrow(/cannot be proposed by another program yet/); expect(e.store.proposals(p.id, true)).toEqual([]); });
});

describe('4. a design from a file of somebody else, and a copy', () => {
  it('lose "entered by you", closed plans and links to readings in the three new areas', () => {
    const a = engine().store; const p = a.createProject(sensorBox(), { origin: 'test' }); insist(a, p.id, (d) => { d.fab.hardware.push({ id: 'h', kind: 'fastener', name: 'Screw', qty: 1, unitCost: 2, costBasis: 'user', supplier: 'Shop', basis: 'user' } as never); d.lab.plans.push({ id: 'pl', title: 'T', objective: 'o', equipment: [], preconditions: [], steps: [{ id: 's', text: 'measure', reading: 'ms_abc' }], stop: [], followUps: [], findings: [{ id: 'f', text: 'fine', at: '2026-01-01', basis: 'user' }], status: 'closed', basis: 'user' } as never); return d; });
    const b = engine().store; const got = importBundle(b, JSON.parse(JSON.stringify(exportBundle(a, p.id, 'test')))).doc;
    expect(got.mechanical.bodies.map((x) => x.basis)).not.toContain('user'); expect(JSON.stringify(got.mechanical)).not.toMatch(/"(?:basis|holesBasis)":"user"/); expect(got.fab.hardware[0]!.costBasis).toBe('reported'); expect(got.lab.plans[0]).toMatchObject({ status: 'planned', findings: [] }); expect(got.lab.plans[0]!.steps[0]!.reading).toBeUndefined();
  });
  it('a made piece names its file by a place inside the project, also in a stored design', () => { for (const from of ['/etc/passwd', '../x.stl', 'a/../../x', 'C:\\x.stl', '~/x']) expect(Fab.safeParse({ parts: [{ id: 'a', name: 'Base', method: 'fdm-print', qty: 1, from }] }).success, from).toBe(false); });
});

describe('5. comparing programs with the wiring cannot hold the program up', () => {
  it.each(['main.c', 'main.py', 'pins.h'])('200 kB of empty lines in %s take less than a second', (path) => { const e = engine(); const d = example('temperature', e.store.parts()); const t = performance.now(); fwFindings(d, [{ path, text: '\n'.repeat(200_000) }], (k) => e.store.lookup(k)); expect(performance.now() - t).toBeLessThan(1000); });
  it('what is larger than the budget is left out and named', () => { const e = engine(); const d = example('temperature', e.store.parts()); const l = fwFindings(d, Array.from({ length: 15 }, (_, i) => ({ path: `f${i}.c`, text: `int x${i};\n`.repeat(20_000) })), (k) => e.store.lookup(k)); expect(l.some((f) => /not compared with the wiring, because together they are larger/.test(f.text))).toBe(true); });
});

describe('6. telemetry', () => {
  const bench = () => { const e = engine(); const p = e.store.createProject(sensorBox(), { origin: 'test' }); return { e, p, b: new Bench(e, () => null) }; };
  it('a session can be taken away, and the list does not read every file again', () => { const { p, b } = bench(); const s = b.make(p.id, { from: 'virtual', kind: 'supply', seed: 1 }); expect(b.list(p.id)).toHaveLength(1); const first = b.list(p.id)[0]; expect(b.list(p.id)[0]).toBe(first); expect(b.remove(p.id, s.id)).toEqual({ removed: s.id }); expect(b.list(p.id)).toEqual([]); expect(() => b.get(p.id, s.id)).toThrow(/does not exist/); expect(() => b.remove(p.id, '../../x')).toThrow(/does not exist/); });
  it('what the virtual device wrote stays made up when it comes back as pasted text', () => { const { p, b } = bench(); const s = b.make(p.id, { from: 'text', text: virtualText('supply', 1, 20).join('\n') }); expect(s.origin).toBe('synthetic'); expect(() => b.reading(p.id, s.id, { channel: s.channels[0]!.key, instrument: 'x' })).toThrow(/synthetic/); expect(virtualText('supply', 1, 3)[0]).toContain(VIRTUAL_BANNER); });
  it('lines that are separated by a bare carriage return are all counted', () => { const { p, b } = bench(); const s = b.make(p.id, { from: 'text', text: Array.from({ length: 3000 }, (_, i) => `v=${i}`).join('\r') }); expect(s.n).toBe(3000); });
  it('a negative number is a number in the table, and a note that looks like a formula is text', () => { const s = { id: 'tel-000000000000', name: 'n', origin: 'supplied', source: 's', revision: null, started: '2026-01-01T00:00:00.000Z', skipped: 0, channels: [{ key: 'temp', unit: 'C' }], samples: [{ t: 0, v: { temp: -3.5 } }], thresholds: [], notes: [{ id: 'n1', t: 0, text: '=1+1' }] } as unknown as Session; const row = toCsv(s).split('\n')[1]!; expect(row.startsWith('0,-3.5,')).toBe(true); expect(row).toContain("\"'=1+1\""); });
  it('a name that every object has is no channel', () => { expect(parseLine('{"toString":1,"constructor":2}')).toBeNull(); expect(parseLine('{"toString":1,"a":2}')).toEqual({ a: { v: 2, unit: '' } }); });
});

describe('8. smaller points', () => {
  it('a closed plan takes no more findings', () => { const d = sensorBox(); d.lab.plans.push({ id: 'pl', title: 'T', objective: 'o', equipment: [], preconditions: [], steps: [{ id: 's', text: 'measure' }], stop: [], followUps: [], findings: [], status: 'closed', basis: 'user' } as never); expect(() => applyLab(d, { do: 'finding.add', plan: 'pl', text: 'late' } as never, 'user', 'x')).toThrow(/That plan is closed/); });
});
