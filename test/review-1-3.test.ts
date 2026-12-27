import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { circuitIssues } from '../src/core/circuit.ts';
import { electrical, sound } from '../src/core/electrical.ts';
import { impact } from '../src/core/impact.ts';
import { lift } from '../src/core/lift.ts';
import { powerPlan, whyRail } from '../src/core/power.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { Dossier, editDossier } from '../src/core/research.ts';
import { judge } from '../src/core/verdict.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { example } from '../starters/examples.ts';
import { design, engine, lookup, PARTS, tmp } from './kit.ts';

// Every finding of the security review of 1.3 has its test here. All parts are made up.
const SRC = 'https://example.com/made-up.pdf'; const V = (o: object) => ({ ...o, basis: 'verified', src: SRC }); const pin = (name: string, role: string, x: object = {}) => ({ name, role, ...x }); const had = PARTS.length;
const add = (id: string, family: string, x: object) => { PARTS.push(CatalogPart.parse({ id, family, name: id, manufacturer: 'T', mpn: id, summary: 's', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, ...x })); };
const supply = (id: string, v: number, range?: object, ma = 1000) => add(id, 'power', { ratings: { outputMaxMa: V({ max: ma }), ...(range ? { outputV: V(range) } : {}) }, pins: [pin('OUT', 'power-out', { volts: v }), pin('GND', 'ground')] });
const device = (id: string, supplyV: object, x: object = {}) => add(id, 'sensor', { ratings: { supplyV: V(supplyV), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 5.5 }), supplyMa: V({ typ: 1, max: 2 }), ...x }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('IN', 'signal', { dir: 'in', fns: ['gpio'] })] });
const two = (id: string, name: string, ratings: object = {}, family = 'passive') => add(id, family, { name, ratings, pins: [pin('1', 'passive'), pin('2', 'passive')] });
beforeAll(() => {
  supply('v5', 5); supply('v12', 12); supply('lipo', 3.7, { min: 3, typ: 3.7, max: 4.2 }); supply('wart', 12, { min: 11, typ: 12, max: 16 }); supply('weak', 5, undefined, 100);
  device('dev5', { min: 3, max: 5.5 }); device('dev38', { min: 2.5, max: 3.8 }); device('dev13', { min: 5, max: 13 }); device('devabs', { min: 3, max: 5.1, limit: 'absolute' }); device('devhalf', { max: 5.5 }); device('dev20', { min: 3, max: 20 });
  two('fuse', 'Fuse 1 A'); two('button', 'Button', {}, 'button'); two('r10', 'Resistor 10 ohm 5 W', { resistanceOhm: V({ typ: 10 }), powerW: V({ max: 5 }) }); two('r1k', 'Resistor 1 kohm', { resistanceOhm: V({ typ: 1000 }) }); two('r10k', 'Resistor 10 kohm', { resistanceOhm: V({ typ: 10_000 }) }); two('rx', 'Resistor');
  two('coil', 'Inductor 10 uH', { resistanceOhm: V({ typ: 0.1 }) }); two('cap', 'Capacitor 100 uF', { capacitanceNf: V({ typ: 100_000 }), resistanceOhm: V({ typ: 0.5 }) });
  add('isolated', 'regulator', { ratings: { supplyV: V({ min: 4, max: 13 }), outputMaxMa: V({ max: 500 }) }, pins: [pin('IN', 'power-in'), pin('GND1', 'ground'), pin('GND2', 'ground'), pin('OUT', 'power-out', { volts: 5 })] });
  add('plain', 'regulator', { ratings: { supplyV: V({ min: 4, max: 13 }), outputMaxMa: V({ max: 500 }) }, pins: [pin('IN', 'power-in'), pin('GND', 'ground'), pin('GND (2)', 'ground'), pin('OUT', 'power-out', { volts: 5 })] });
  add('module', 'sensor', { interfaces: ['i2c'], i2cAddresses: [0x20], ratings: { supplyV: V({ min: 3, max: 5.5 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 5.5 }), busPullupOhm: V({ typ: 10_000 }), supplyMa: V({ typ: 1, max: 2 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('SDA', 'signal', { dir: 'io', fns: ['i2c-sda'] }), pin('SCL', 'signal', { dir: 'io', fns: ['i2c-scl'] })] });
});
afterAll(() => { PARTS.splice(had); });
const G = (a: string, b: string) => `${a}.GND-${b}.GND:ground`; type D = Parameters<typeof design>[0];
const see = (o: D) => { const d = design(o); const r = runChecks(d, lookup); return { d, f: r.findings, hard: r.findings.filter((x) => x.severity === 'error'), kinds: [...judge(d, lookup, r).values()].map((x) => x.kind), text: r.findings.map((x) => `${x.title}. ${x.explain}`).join('\n') }; };

describe('two supplies that something joins', () => {
  it.each(['fuse', 'button'])('12 V and 5 V through a %s is a confirmed problem', (x) => { const r = see({ parts: ['P1=v5', 'P2=v12', `F1=${x}`], wires: ['P1.OUT-F1.1:power', 'P2.OUT-F1.2:power', G('P1', 'P2')] }); expect(r.hard.map((f) => f.rule)).toContain('output.path'); expect(r.kinds).toContain('incompatible'); /* It is no load, so no made-up current stands in the power budget. */ expect(r.f.filter((f) => f.rule === 'power.budget' && f.severity === 'error')).toEqual([]); });
  it('two equal supplies through a fuse are one, too', () => { const r = see({ parts: ['P1=v5', 'P2=v5', 'U1=dev5', 'F1=fuse'], wires: ['P1.OUT-U1.VCC:power', 'P2.OUT-F1.1:power', 'F1.2-U1.VCC:power', G('P1', 'U1'), G('P2', 'U1')] }); expect(r.hard.some((f) => f.rule === 'output.path')).toBe(true); });
  it('a resistor between them gets its current calculated', () => { const r = see({ parts: ['P1=v12', 'P2=v5', 'R1=r10'], wires: ['P1.OUT-R1.1:power', 'R1.2-P2.OUT:power', G('P1', 'P2')] }); expect(r.text).toContain('700 mA'); });
  it('a large resistor and one supply behind a fuse are no alarm', () => { expect(see({ parts: ['P1=v12', 'P2=v5', 'R1=r10k'], wires: ['P1.OUT-R1.1:power', 'R1.2-P2.OUT:power', G('P1', 'P2')] }).f.filter((f) => f.rule === 'output.path')).toEqual([]); expect(see({ parts: ['P1=v5', 'F1=fuse', 'U1=dev5'], wires: ['P1.OUT-F1.1:power', 'F1.2-U1.VCC:power', G('P1', 'U1')] }).hard).toEqual([]); });
});
describe('a supply that goes higher than its name', () => {
  it('up to 16 V on a part for 13 V', () => { const r = see({ parts: ['P1=wart', 'U1=dev13'], wires: ['P1.OUT-U1.VCC:power', G('P1', 'U1')] }); expect(r.hard.length).toBeGreaterThan(0); expect(r.text).toContain('16 V'); });
  it('a full battery on a part for 3.8 V, also behind a fuse', () => { for (const wires of [['P1.OUT-U1.VCC:power'], ['P1.OUT-F1.1:power', 'F1.2-U1.VCC:power']]) { const r = see({ parts: ['P1=lipo', 'U1=dev38', 'F1=fuse'], wires: [...wires, G('P1', 'U1')] }); expect(r.text).toContain('4.2 V'); expect(r.kinds.some((k) => k === 'incompatible' || k === 'possible')).toBe(true); } });
  it('is quiet when the part takes the highest value', () => { expect(see({ parts: ['P1=wart', 'U1=dev20'], wires: ['P1.OUT-U1.VCC:power', G('P1', 'U1')] }).hard).toEqual([]); });
});
describe('limits that are no working values', () => {
  it('an absolute maximum is never offered as a range to work in', () => { const o = { parts: ['U1=devabs@r5'] }; const w = whyRail(design(o), lookup, 'U1')!; expect(JSON.stringify(w)).toMatch(/damage/i); expect(see({ parts: ['P1=v5', 'U1=devabs'], wires: ['P1.OUT-U1.VCC:power', G('P1', 'U1')] }).text).toMatch(/absolute maximum/); });
  it('half a range stays open when it is only wired', () => { const r = see({ parts: ['P1=v5', 'U1=devhalf'], wires: ['P1.OUT-U1.VCC:power', G('P1', 'U1')] }); expect(r.text).toContain('only half a supply range'); expect(r.kinds).toContain('missing'); });
});
describe('loads that nobody listed', () => {
  const o = (r: string): D => ({ parts: ['P1=weak', `R1=${r}`, 'U1=dev5@r5'], wires: ['P1.OUT-R1.1:power', 'R1.2-P1.GND:ground', 'P1.OUT-U1.VCC:power', G('P1', 'U1')], rails: [{ id: 'r5', name: '5 V', volts: 5, maxMa: 100, partRef: 'P1' }] });
  it('10 ohms across a supply for 100 mA are counted', () => { const p = powerPlan(design(o('r10')), lookup); expect(JSON.stringify(p)).toContain('straight on the supply'); expect(p.supplies[0]!.fit).toBe('over'); });
  it('a resistor without a value stays unknown', () => { const p = powerPlan(design(o('rx')), lookup); expect(p.supplies[0]!.fit).not.toBe('fits'); expect(JSON.stringify(p)).toContain('R1'); });
  it('a pull-up without a way to ground takes nothing', () => { const p = powerPlan(design({ ...o('r1k'), wires: ['P1.OUT-R1.1:power', 'R1.2-U1.IN:gpio', 'P1.OUT-U1.VCC:power', G('P1', 'U1')] }), lookup); expect(JSON.stringify(p)).not.toContain('straight on the supply'); });
});
describe('grounds and pull-ups', () => {
  const far = (id: string, back: string): D => ({ parts: ['P1=v12', `Q1=${id}`, 'U1=dev5'], wires: ['P1.OUT-Q1.IN:power', back, 'Q1.OUT-U1.VCC:power', id === 'isolated' ? 'P1.GND-U1.GND:ground' : 'Q1.GND (2)-U1.GND:ground'] });
  it('an isolated side is not taken for joined', () => { const r = see(far('isolated', 'P1.GND-Q1.GND1:ground')); const v = [...judge(r.d, lookup).values()]; expect(v.flatMap((x) => x.open)).toContain('A ground that Q1 and U1 share is not on record.'); });
  it('two ground pins of an ordinary part are joined', () => { const r = see(far('plain', 'P1.GND-Q1.GND:ground')); expect(r.hard, r.text).toEqual([]); expect(r.text).not.toMatch(/ground.*(?:not|no) (?:joined|common|shared)/i); });
  it('pull-ups of a module on a higher supply are an open point', () => { const r = see({ parts: ['P1=v5', 'U1=mcu3@r3', 'U2=module'], wires: ['P1.OUT-U2.VCC:power', G('P1', 'U2'), G('P1', 'U1'), 'U1.IO1-U2.SDA:i2c', 'U1.IO2-U2.SCL:i2c'] }); expect(r.text).toContain('pull-ups of U2 go is not on record'); });
});
describe('a simulation that stands for the wiring', () => {
  const l = (o: D) => lift(design(o), lookup); const says = (x: { says: string }[]) => x.map((y) => y.says).join(' ');
  it('a capacitor with a loss inside stays a capacitor', () => { const r = l({ parts: ['P1=v5', 'R1=r1k', 'C1=cap'], wires: ['P1.OUT-R1.1:power', 'R1.2-C1.1:analog', 'C1.2-P1.GND:ground'] }); expect(r.elements.find((e) => e.id === 'C1')).toMatchObject({ kind: 'capacitor', farads: 1e-4 }); expect(r.used.find((u) => u.ref === 'C1')!.from).toContain('left out'); });
  it('a coil is no resistor and is named', () => { const r = l({ parts: ['P1=v5', 'L1=coil', 'R1=r1k'], wires: ['P1.OUT-L1.1:power', 'L1.2-R1.1:analog', 'R1.2-P1.GND:ground'] }); expect(r.elements.some((e) => e.id === 'L1')).toBe(false); expect(r.left.find((x) => x.ref === 'L1')!.why).toContain('no simulation model'); });
  it('an open way back is not closed in silence', () => { const r = l({ parts: ['P1=v5', 'P2=v12', 'R1=r1k'], wires: ['P1.OUT-R1.1:power', 'R1.2-P2.GND:ground'] }); expect(r.ready).toBe(false); expect(says(r.missing)).toContain('The ground of P1 is not wired'); });
});
describe('calls in quick succession', () => {
  it('every wire of an older tool gets a name of its own', async () => { const e = engine(); const p = e.store.createProject(design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3'] }), { origin: 'test' }); const t = MCP_TOOLS.find((x) => x.name === 'wiring_connect')!; for (const [a, b, signal] of [['IO1', 'SDA', 'i2c'], ['IO2', 'SCL', 'i2c'], ['GND', 'GND', 'ground']]) await t.run(e, { project: p.id, from: { ref: 'U1', pin: a }, to: { ref: 'U2', pin: b }, signal } as never, {} as never); const ids = e.store.project(p.id).doc.connections.map((c) => c.id); expect(new Set(ids).size).toBe(3); });
});
describe('names of items', () => {
  const e0 = () => { const e = engine(); const p = e.store.createProject(design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3'] }), { origin: 'test' }); return { e, p }; }; const wire = { op: 'connection.add' as const, from: { ref: 'U1', pin: 'IO1' }, to: { ref: 'U2', pin: 'SDA' }, signal: 'i2c' as const };
  it.each(['constructor', 'toString', 'hasOwnProperty'])('%s cannot jam a proposal', (id) => { const { e, p } = e0(); expect(() => e.store.addProposal(p.id, { title: 't', reason: '', items: [{ id, op: wire, why: '' }] }, { source: 'client', author: 'x', actor: 'mcp' })).toThrow(/reserved/); });
});

const lab = () => { const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); const p = e.store.createProject(example('temperature', e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); const before = JSON.stringify(e.store.project(p.id).doc);
  return { ask: async (text: string) => { const n = talk.threads.messages(t.id).length; talk.send(t.id, text, null); await talk.rest(); const blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); expect(JSON.stringify(e.store.project(p.id).doc), 'the design is untouched').toBe(before); const pr = blocks.find((b) => b.t === 'proposal') as { id: string } | undefined; return { text: JSON.stringify(blocks), items: pr ? e.store.proposal(p.id, pr.id).items.map((i) => i.op) : null }; } }; };
describe('what a sentence about one pin sets off', () => {
  it.each(['Can I connect VIN of DS1 to GND of U1?', 'Is it OK if VIN of DS1 goes to GND of U1?', 'May I tie VIN of DS1 to GND of U1?', 'What if I connect VIN of DS1 to GND of U1?'])('"%s" is judged for exactly that wire', async (t) => { const r = await lab().ask(t); expect(r.items).toBeNull(); expect(r.text).toMatch(/"No\. Do not connect/); });
  it.each(['Can I connect the display the wrong way round?', 'Can I power U1 with two power supplies in parallel?'])('"%s" gets a warning', async (t) => { const r = await lab().ask(t); expect(r.items).toBeNull(); expect(r.text).toMatch(/Do not (?:do this|join)/); });
  it.each(['Remove the SDA wire between U1 and DS1', 'Remove only the SDA wire of the display', 'Disconnect only SDA of the display', 'Connect the display to U1 but not the SDA line'])('"%s" never touches more than it says', async (t) => { const r = await lab().ask(t); for (const o of r.items ?? []) expect(['connection.add', 'connection.remove', 'connection.set']).toContain(o.op); expect((r.items ?? []).filter((o) => o.op === 'connection.remove').length).toBeLessThan(2); });
  it.each(['What if I remove the display?', 'Can I remove the display?', 'I wonder whether I should remove the display', 'Someone told me to remove the display', 'Removing the display worries me'])('"%s" prepares nothing', async (t) => { const r = await lab().ask(t); expect(r.items, r.text.slice(0, 400)).toBeNull(); });
  it.each(['Remove the display', 'Could you remove the display?', 'Please remove the display'])('"%s" is still a request', async (t) => { const r = await lab().ask(t); expect(r.items?.some((o) => o.op === 'part.reject'), r.text.slice(0, 400)).toBe(true); });
});

describe('what a small file can hold up', () => {
  /** 200 made-up parts and 1000 wires on one net. Every output there can reach every input. */
  const wide = () => ProjectDoc.parse({ ...emptyDoc('wide'), parts: Array.from({ length: 200 }, (_, i) => ({ ref: `J${i + 1}`, name: 'src', basis: 'user', pins: [...Array.from({ length: 60 }, (_, k) => ({ name: `O${k}`, role: 'power-out', fns: [], volts: 5 + ((i * k) % 97) / 10 })), ...Array.from({ length: 60 }, (_, k) => ({ name: `I${k}`, role: 'signal', dir: 'in', fns: [], maxV: 3 }))] })), connections: Array.from({ length: 1000 }, (_, i) => ({ id: `c${i}`, from: { ref: 'J1', pin: 'O0' }, to: { ref: `J${2 + (i % 199)}`, pin: `${i % 2 ? 'O' : 'I'}${Math.floor(i / 20)}` }, signal: 'power', basis: 'user' })) });
  it('the largest design is checked, modelled and compared in a few seconds', () => { const d = wide(); const t = performance.now(); const r = runChecks(d, lookup); expect(r.findings.length).toBeGreaterThan(300); const m = electrical(d, lookup, r); expect(sound(m)).toEqual([]); impact({ ...d, connections: d.connections.slice(0, 500) }, d, lookup); expect(performance.now() - t).toBeLessThan(20_000); }, 60_000);
});
describe('who a document comes from', () => {
  const at = '2026-01-01T00:00:00Z'; const url = 'https://forum.example.com/x'; const row = (open: string[]) => [{ pos: '1', name: 'VDD', type: 'P', role: 'power-in', dir: null, fns: [], description: 'Supply', original: '1 VDD Supply', open: [] }, { pos: '2', name: 'OUT', type: 'O', role: 'signal', dir: 'out', fns: [], description: 'Output', original: '2 OUT Output', open }];
  const file = (open: string[] = []) => Dossier.parse({ query: 'x', identity: { name: 'Made-up', manufacturer: 'T', mpn: 'X1' }, documents: [{ id: 'd1', title: 'Sheet', url, kind: 'page', origin: 'maker', sha256: 'a'.repeat(64), bytes: 10, pages: null, retrieved: at, scope: 'single' }], facts: [], sheet: { facts: [{ id: 'd1-1', kind: 'condition', name: 'Supply voltage', min: 3, max: 3.6, unit: 'V', original: 'Supply voltage 3 3.6 V', where: 'table 1', docId: 'd1', origin: 'maker', status: 'approved', retrieved: at }], tables: [{ id: 'd1-t1', docId: 'd1', where: 'table 2', title: 'Pins', package: '', header: 'Pin Name', rows: row(open), notes: [], origin: 'maker', retrieved: at }] } });
  const edit = (d: ReturnType<typeof file>, e: object) => editDossier(d, e as never, () => undefined, at);
  it('a document that turns out not to be from the maker takes its lines and pins along', () => { let d = edit(file(), { table: { id: 'd1-t1', choose: {}, leave: [] } }); expect(d.pins!.basis).toBe('verified'); d = edit(d, { origin: { docId: 'd1', origin: 'third-party' } }); expect(d.sheet!.facts[0]!.origin).toBe('third-party'); expect(d.sheet!.tables[0]!.origin).toBe('third-party'); expect(d.pins).toMatchObject({ basis: 'user', from: { origin: 'third-party' } }); d = edit(d, { origin: { docId: 'd1', origin: 'maker' } }); expect(d.pins!.basis, 'nothing is lifted by itself').toBe('user'); });
  it('a row that has to be read in the document is no verified one', () => { const d = edit(file(['Read it there.']), { table: { id: 'd1-t1', choose: {}, leave: [] } }); expect(d.pins!.basis).toBe('user'); expect(d.pins!.note).toContain('could not be read clearly'); expect(edit(file(['Read it there.']), { table: { id: 'd1-t1', choose: {}, leave: ['1'] } }).pins!.basis).toBe('verified'); });
});
describe('a circuit that is too much work, and odd names', () => {
  const sq = (i: number, hz: number) => [{ kind: 'voltage' as const, id: `V${i}`, a: `a${i}`, b: '0', volts: 5, square: { hz, duty: 0.5 } }, { kind: 'resistor' as const, id: `R${i}`, a: `a${i}`, b: '0', ohms: 1000 }];
  it('the periods of all sources count together', () => { expect(circuitIssues({ elements: Array.from({ length: 10 }, (_, i) => sq(i, 180)).flat(), analysis: { kind: 'time', seconds: 1 } }).join()).toContain('periods together'); expect(circuitIssues({ elements: [...sq(1, 180), ...sq(2, 180)], analysis: { kind: 'time', seconds: 1 } })).toEqual([]); });
  it('a node called constructor gets its voltage', async () => { const t = await engine().circuit(null, { id: 'c1', name: 'n', basis: 'user', note: '', elements: [{ kind: 'voltage', id: 'V1', a: 'in', b: '0', volts: 5 }, { kind: 'resistor', id: 'R1', a: 'in', b: 'constructor', ohms: 1000 }, { kind: 'resistor', id: 'R2', a: 'constructor', b: '0', ohms: 1000 }], analysis: { kind: 'dc' } } as never); expect(t.status, t.summary ?? '').toBe('succeeded'); expect(JSON.stringify(t.result)).toContain('2.5 V'); });
});
