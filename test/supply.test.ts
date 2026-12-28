// How high the voltage at a supply pin can get. One function answers it (src/core/supply.ts), and every case here is a way in which a part once passed although nobody had established that. Most of them are the inputs of the sixth separate review.
import { describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { Supply } from '../src/core/supply.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const S = 'https://example.com/datasheet.pdf'; const V = (o: object) => ({ basis: 'verified', src: S, ...o });
const mk = (id: string, family: string, name: string, x: object) => CatalogPart.parse({ id, family, name, manufacturer: 'Test', mpn: id, summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'verified', pinsSrc: S, ...x });
const out2 = [{ name: 'V+', role: 'power-out' }, { name: 'GND', role: 'ground' }]; const rp = [{ name: 'IN', role: 'power-in' }, { name: 'GND', role: 'ground' }, { name: 'OUT', role: 'power-out' }]; const two = [{ name: '1', role: 'passive' }, { name: '2', role: 'passive' }];
const load = (id: string, min: number, max: number, pin: object = {}) => mk(id, 'sensor', 'Load', { pins: [{ name: 'VCC', role: 'power-in', ...pin }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min, max }) } });
const LIB = [load('lx', 2.5, 4.44), load('ly', 2.5, 4.4), load('ld', 2.5, 4.0), load('ld55', 3, 5.5), load('ld36', 2.5, 3.6), load('ldpin', 2.5, 4.0, { volts: 3.7 }), load('ldpin5', 4.5, 5.5, { volts: 5 }),
  mk('ldtyp', 'sensor', 'Load with a usual voltage only', { pins: [{ name: 'VCC', role: 'power-in' }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ typ: 5 }) } }),
  mk('batok', 'power', 'LiPo cell', { pins: out2, ratings: { outputV: V({ min: 3, typ: 3.7, max: 4.2 }) } }), mk('battyp', 'power', 'LiPo cell', { pins: out2, ratings: { outputV: V({ typ: 3.7 }) } }), mk('nimh4', 'power', '4xAA NiMH pack', { pins: out2, ratings: { outputV: V({ min: 4, typ: 4.8, max: 5.8 }) } }),
  mk('pd', 'power', 'USB-C PD trigger board', { pins: out2, ratings: { outputV: V({ min: 5, max: 20 }) } }), mk('wall', 'power', 'USB wall adapter 5 V', { pins: [{ name: 'V+', role: 'power-out', volts: 5 }, { name: 'GND', role: 'ground' }], ratings: { outputV: V({ min: 4.75, typ: 5, max: 5.25 }) } }),
  mk('sw', 'button', 'Slide switch', { pins: two }), mk('res', 'passive', 'Resistor 1 kΩ', { pins: two, ratings: { resistanceOhm: V({ typ: 1000 }) } }), mk('dio', 'passive', 'Schottky diode', { pins: [{ name: 'A', role: 'passive' }, { name: 'K', role: 'passive' }] }), mk('odd', 'ic', 'Power path chip', { pins: two }),
  mk('ldo33', 'regulator', 'LDO 3.3 V', { pins: rp, ratings: { supplyV: V({ min: 3.5, max: 6 }), outputV: V({ typ: 3.3 }) } }), mk('adj', 'regulator', 'Adjustable buck', { pins: rp, ratings: { supplyV: V({ min: 3.5, max: 36 }), outputV: V({ min: 1.25, typ: 3.3, max: 30 }) } }),
  mk('lswpin', 'regulator', 'Load switch', { pins: [{ name: 'IN', role: 'power-in' }, { name: 'GND', role: 'ground' }, { name: 'OUT', role: 'power-out', volts: 3.7 }], ratings: { supplyV: V({ min: 2, max: 6 }) } }),
  mk('feather', 'esp32-board', 'Feather board', { pins: [{ name: 'USB', role: 'power-in', volts: 5 }, { name: 'BAT', role: 'power-out', volts: 3.7 }, { name: '3V', role: 'power-out', volts: 3.3 }, { name: 'GND', role: 'ground' }], ratings: {} }),
  mk('regpin', 'esp32-board', 'Board with a regulated pin', { pins: [{ name: 'VIN', role: 'power-in' }, { name: 'BAT', role: 'power-out', volts: 3.7, regulated: true }, { name: 'GND', role: 'ground' }], ratings: {} }),
];
const lookup = (id: string | undefined) => LIB.find((p) => p.id === id);
const w = (id: string, a: string, b: string) => { const [ar, ap] = a.split('.') as [string, string]; const [br, bp] = b.split('.') as [string, string]; return { id, from: { ref: ar, pin: ap }, to: { ref: br, pin: bp }, signal: /GND/.test(a) ? 'ground' : 'power', basis: 'user' }; };
const P = (ref: string, componentId: string | null, x: object = {}) => ({ ref, name: componentId ? lookup(componentId)!.name : ref, ...(componentId ? { componentId } : {}), basis: 'user', ...x });
const design = (parts: object[], wires: string[], rails: object[] = []) => ProjectDoc.parse({ ...emptyDoc('x'), rails: rails.map((r) => ({ source: 'external', basis: 'user', ...r })), parts, connections: wires.map((x, i) => { const [a, b] = x.split('-') as [string, string]; return w(`w${i + 1}`, a, b); }) });
/** What is said about one part by the two rules that speak of its supply voltage. Empty means that it passes. */
const said = (d: ProjectDoc, ref = 'U1') => runChecks(d, lookup).findings.filter((f) => (f.rule === 'supply.range' || f.rule === 'voltage.path') && f.refs.includes(ref)).map((f) => f.severity);
const G = (a: string, b: string) => `${a}.GND-${b}.GND`;

describe('the three findings of the sixth look', () => {
  it.each<[string, object[], string[], string]>([
    ['a battery without a full voltage, behind a switch', [P('B1', 'battyp'), P('S1', 'sw'), P('U1', 'ld')], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['the same behind a resistor', [P('B1', 'battyp'), P('R1', 'res'), P('U1', 'ld')], ['B1.V+-R1.1', 'R1.2-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['behind a switch, a resistor and a diode in a row', [P('B1', 'battyp'), P('S1', 'sw'), P('R1', 'res'), P('D1', 'dio'), P('U1', 'ld')], ['B1.V+-S1.1', 'S1.2-R1.1', 'R1.2-D1.A', 'D1.K-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['four NiMH cells with a documented 5.8 V behind a switch, at a part for 5.5 V', [P('B1', 'nimh4'), P('S1', 'sw'), P('U1', 'ld55')], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], 'error'],
    ['a pack without any record and with pins of the owner, behind a switch', [P('B1', null, { name: '4xAA NiMH pack', pins: [{ name: 'V+', role: 'power-out', volts: 4.8 }, { name: 'GND', role: 'ground' }] }), P('S1', 'sw'), P('U1', 'ld55')], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['a supply pin that is labelled 3.7 V, on a cell with a documented 4.2 V', [P('B1', 'batok'), P('U1', 'ldpin')], ['B1.V+-U1.VCC', G('B1', 'U1')], 'error'],
    ['a supply pin that is labelled 5 V, on a source that can give 20 V', [P('B1', 'pd'), P('U1', 'ldpin5')], ['B1.V+-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['a part with only a usual voltage on record, on the same source', [P('B1', 'pd'), P('U1', 'ldtyp')], ['B1.V+-U1.VCC', G('B1', 'U1')], 'unknown'],
    ['a board pin labelled 3.7 V that hands a cell with 4.2 V on', [P('B1', 'batok'), P('X1', 'lswpin'), P('U1', 'ld')], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1')], 'error'],
    ['a board pin labelled 3.7 V, and nothing says what feeds the board', [P('X1', 'feather'), P('U1', 'ld')], ['X1.BAT-U1.VCC', G('X1', 'U1')], 'unknown'],
  ])('%s: is not passed', (_n, parts, wires, worst) => { const l = said(design(parts, wires)); expect(l.length).toBeGreaterThan(0); /* A source that can be set is a warning of the rule about paths, which is older and says the same. */ if (worst === 'error') expect(l).toContain('error'); });
  it('the same parts assigned to a supply called "USB", and wired to the battery through the switch: the wires count', () => { expect(said(design([P('B1', 'battyp'), P('S1', 'sw'), P('U1', 'ld', { railId: 'u' })], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], [{ id: 'u', name: 'USB', volts: 3.7 }]))).toContain('unknown'); });
});
describe('what each thing on the way does to a voltage', () => {
  const one = (parts: object[], wires: string[], rails: object[] = []) => new Supply(design(parts, wires, rails), lookup).ceilings().find((c) => c.ref === 'U1')!.feeds;
  it('a wire, a switch, a resistor and a diode hand the full voltage on, and are named on the way', () => { const f = one([P('B1', 'batok'), P('S1', 'sw'), P('R1', 'res'), P('D1', 'dio'), P('U1', 'ld')], ['B1.V+-S1.1', 'S1.2-R1.1', 'R1.2-D1.A', 'D1.K-U1.VCC', G('B1', 'U1')])[0]!; expect(f).toMatchObject({ standing: 'documented', top: 4.2, battery: true }); expect(f.via).toEqual(['D1', 'R1', 'S1']); });
  it('a regulator with one documented voltage holds it, whatever feeds it', () => { expect(one([P('B1', 'batok'), P('X1', 'ldo33'), P('U1', 'ld36')], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1')])[0]).toMatchObject({ standing: 'documented', top: 3.3 }); expect(said(design([P('B1', 'batok'), P('X1', 'ldo33'), P('U1', 'ld36')], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1')]))).toEqual([]); });
  it('a regulator that can be set is no ceiling', () => { expect(one([P('X1', 'adj'), P('U1', 'ld36')], ['X1.OUT-U1.VCC', G('X1', 'U1')])[0]).toMatchObject({ standing: 'nominal', settable: true, top: 30 }); expect(said(design([P('X1', 'adj'), P('U1', 'ld36')], ['X1.OUT-U1.VCC', G('X1', 'U1')])).length).toBeGreaterThan(0); });
  it('a part of unknown behaviour on the way leaves the answer open, and is named', () => { const f = one([P('B1', 'wall'), P('X1', 'odd'), P('U1', 'ld55')], ['B1.V+-X1.1', 'X1.2-U1.VCC', G('B1', 'U1')]); expect(f[0]!.standing).not.toBe('documented'); expect(f[0]!.missing).toMatch(/What X1 does to a voltage is not on record/); });
  it('a pin that a document calls regulated holds its voltage', () => { expect(one([P('X1', 'regpin'), P('U1', 'ld')], ['X1.BAT-U1.VCC', G('X1', 'U1')])[0]).toMatchObject({ standing: 'documented', top: 3.7 }); });
  it('a board pin with another voltage than what feeds the board is taken as made on the board', () => { expect(one([P('B1', 'wall'), P('X1', 'feather'), P('U1', 'ld36')], ['B1.V+-X1.USB', 'X1.3V-U1.VCC', G('B1', 'U1')])[0]).toMatchObject({ standing: 'accepted', nominal: 3.3 }); });
  it('two sources at one pin: both are judged, and the worse one is said', () => { const d = design([P('B1', 'wall'), P('B2', 'nimh4'), P('U1', 'ld55')], ['B1.V+-U1.VCC', 'B2.V+-U1.VCC', G('B1', 'U1')]); expect(new Supply(d, lookup).ceilings().find((c) => c.ref === 'U1')!.feeds).toHaveLength(2); expect(said(d)).toContain('error'); });
  it('a record that speaks of less than the supply was entered with is a contradiction, and no ceiling', () => { const v = new Supply(design([P('B1', 'batok'), P('U1', 'ld55', { railId: 'r' })], [], [{ id: 'r', name: 'Supply', volts: 5, partRef: 'B1' }]), lookup).verdicts(); expect(v[0]!.title).toMatch(/two records .* exclude each other/); expect(v[0]!.severity).toBe('unknown'); });
  it('several of one source leave it open, because nobody says whether they stand in a row', () => { expect(said(design([P('B1', 'batok', { qty: 2 }), P('U1', 'ld55', { railId: 'r' })], [], [{ id: 'r', name: 'Pack', volts: 3.7, partRef: 'B1' }]))).toContain('unknown'); });
});
describe('what passes, and has to', () => {
  it.each<[string, object[], string[], object[]]>([
    ['a documented wall adapter at a part with 10 % of room', [P('B1', 'wall'), P('U1', 'ld55')], ['B1.V+-U1.VCC', G('B1', 'U1')], []],
    ['a cell with a documented 4.2 V at a part for 5.5 V, through a switch', [P('B1', 'batok'), P('S1', 'sw'), P('U1', 'ld55')], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], []],
    ['a supply called "USB 5 V" with no part', [P('U1', 'ld55', { railId: 'r' })], [], [{ id: 'r', name: 'USB 5 V', volts: 5 }]],
    ['exactly 20 % of room on a supply that nobody described', [P('U1', 'lx', { railId: 'r' })], [], [{ id: 'r', name: 'Supply', volts: 3.7 }]],
  ])('%s', (_n, parts, wires, rails) => { expect(said(design(parts, wires, rails))).toEqual([]); });
  it('a little less than 20 % on the same supply is asked, with the sentence about the margin', () => { const f = runChecks(design([P('U1', 'ly', { railId: 'r' })], [], [{ id: 'r', name: 'Supply', volts: 3.7 }]), lookup).findings.find((x) => x.rule === 'supply.range' && x.refs.includes('U1'))!; expect(f.severity).toBe('unknown'); expect(f.explain).toMatch(/chosen for a lithium cell/); });
});
describe('a change is judged on the design that results', () => {
  const base = () => design([P('B1', 'wall'), P('U1', 'ld55')], ['B1.V+-U1.VCC', G('B1', 'U1')]); const with_ = (f: (d: Any) => void) => { const d = structuredClone(base()) as Any; f(d); return ProjectDoc.parse(d); };
  it('the supply is replaced by a battery', () => { expect(said(with_((d) => { d.parts[0] = P('B1', 'nimh4'); }))).toContain('error'); });
  it('a switch is put in, and nothing gets better or worse', () => { expect(said(with_((d) => { d.parts.push(P('S1', 'sw')); d.connections[0] = w('w1', 'B1.V+', 'S1.1'); d.connections.push(w('w9', 'S1.2', 'U1.VCC')); }))).toEqual([]); });
  it('a regulator is put in behind a battery', () => { expect(said(with_((d) => { d.parts[0] = P('B1', 'nimh4'); d.parts[1] = P('U1', 'ld36'); d.parts.push(P('X1', 'ldo33')); d.connections[0] = w('w1', 'B1.V+', 'X1.IN'); d.connections.push(w('w9', 'X1.OUT', 'U1.VCC')); }))).toEqual([]); });
  it('the wire moves to a battery', () => { expect(said(with_((d) => { d.parts.push(P('B2', 'battyp')); d.parts[1] = P('U1', 'ld'); d.connections[0] = w('w1', 'B2.V+', 'U1.VCC'); }))).toContain('unknown'); });
  it('the wire is taken away, and the supply that the part is assigned to speaks', () => { expect(said(with_((d) => { d.connections.shift(); d.rails = [{ id: 'r', name: 'VBAT', volts: 5, source: 'external', basis: 'user' }]; d.parts[1] = P('U1', 'ld55', { railId: 'r' }); }))).toContain('unknown'); });
  it('the part is replaced by one that stands less', () => { expect(said(with_((d) => { d.parts[1] = P('U1', 'ld'); }))).toContain('error'); });
});
