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
  mk('pico', 'rp2-board', 'Board with a 3.3 V output', { pins: [{ name: 'VSYS', role: 'power-in' }, { name: '3V3', role: 'power-out', volts: 3.3 }, { name: 'GP1', role: 'signal', dir: 'io' }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min: 1.8, max: 5.5 }) } }),
  mk('c3', 'esp32-board', 'Board with two 5 V pins', { pins: [{ name: '5V.1', role: 'power-in', volts: 5 }, { name: '5V.2', role: 'power-in', volts: 5 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min: 4.5, max: 5.25 }) } }),
  mk('fet', 'other', 'MOSFET', { pins: [{ name: 'D', role: 'signal' }, { name: 'S', role: 'signal' }, { name: 'G', role: 'signal', dir: 'in' }] }),
  mk('hat', 'other', 'Board with four 5 V pins', { pins: [{ name: '5V', role: 'power-in', volts: 5 }, { name: '5V (2)', role: 'power-in', volts: 5 }, { name: '5V (header)', role: 'power-out', volts: 5 }, { name: '5V (header 2)', role: 'power-out', volts: 5 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min: 4.75, max: 5.25 }) } }),
  mk('esp', 'esp32-board', 'Board with a 3.3 V output and a 5 V input', { pins: [{ name: '5V', role: 'power-in', volts: 5 }, { name: '3V3', role: 'power-out', volts: 3.3 }, { name: 'IO21', role: 'signal', dir: 'io' }, { name: 'IO22', role: 'signal', dir: 'io' }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ typ: 5 }) } }),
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
    ['a board pin labelled 3.7 V that hands a cell with 4.2 V on', [P('B1', 'batok'), P('X1', 'lswpin'), P('U1', 'ld')], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1')], 'unknown'],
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

// What the review of this function found (two high, six medium), with its own inputs.
LIB.push(
  mk('pi', 'raspberry-pi', 'Board that is fed through its 5V pin', { pins: [{ name: '5V', role: 'power-out', volts: 5 }, { name: '3V3', role: 'power-out', volts: 3.3 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ typ: 5 }) } }),
  mk('esp', 'esp32-board', 'Board with a 3V3 output', { pins: [{ name: '5V', role: 'power-in', volts: 5 }, { name: '3V3', role: 'power-out', volts: 3.3 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ typ: 5 }) } }),
  mk('fetsig', 'ic', 'P-MOSFET', { pins: [{ name: 'G', role: 'signal' }, { name: 'D', role: 'signal' }, { name: 'S', role: 'signal' }] }),
  mk('batpas', 'power', 'LiPo cell', { pins: [{ name: '+', role: 'passive' }, { name: 'N', role: 'passive' }], ratings: { outputV: V({ min: 3, typ: 3.7, max: 4.2 }) } }),
  mk('holder', 'passive', '4xAA battery holder', { pins: [{ name: '+', role: 'passive' }, { name: 'N', role: 'passive' }], ratings: {} }),
  mk('mod', 'sensor', 'Module with a regulator', { pins: [{ name: 'VIN', role: 'power-in' }, { name: '3Vo', role: 'power-out', volts: 3.3 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min: 3, max: 5 }) } }),
  mk('uno', 'arduino-board', 'Board with a 5 V regulator', { pins: [{ name: 'VIN', role: 'power-in' }, { name: '+5V', role: 'power-out', volts: 5 }, { name: 'GND', role: 'ground' }], ratings: { supplyV: V({ min: 6, max: 20 }) } }),
  mk('aa4', 'power', '4xAA battery holder with cells', { pins: out2, ratings: { outputV: V({ min: 4, typ: 6, max: 6.4 }) } }),
  mk('batrep', 'power', 'LiPo cell', { pins: out2, ratings: { outputV: { min: 3, typ: 3.7, max: 3.9, basis: 'reported', src: S } } }), mk('batrephi', 'power', 'LiPo cell', { pins: out2, ratings: { outputV: { min: 3, typ: 3.7, max: 4.2, basis: 'reported', src: S } } }),
  CatalogPart.parse({ id: 'regrep', family: 'esp32-board', name: 'Board from a file', manufacturer: 'Test', mpn: 'regrep', summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'reported', pinsSrc: S, pins: [{ name: 'VIN', role: 'power-in' }, { name: 'BAT', role: 'power-out', volts: 3.7, regulated: true }, { name: 'GND', role: 'ground' }], ratings: {} }),
  CatalogPart.parse({ id: 'psu', family: 'power', name: 'Official 27W USB-C Power Supply', manufacturer: 'Test', mpn: 'psu', summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'unknown', pins: [], ratings: { outputV: V({ typ: 5.1 }) } }), mk('conn', 'connector', 'JST 2-pin', { pins: two }), mk('ldnone', 'sensor', 'Load without a rating', { pins: [{ name: 'VCC', role: 'power-in' }, { name: 'GND', role: 'ground' }], ratings: {} }),
);
const own = (ref: string, name: string, pins: object[]) => ({ ref, name, basis: 'user', pins });
describe('the review of the supply paths, corrected', () => {
  it.each<[string, object[], string[], string, string]>([
    ['a battery of 5.8 V on the 5V pin of a board that stands 5.25 V', [P('B1', 'nimh4'), P('U1', 'pi')], ['B1.V+-U1.5V', G('B1', 'U1')], 'error', 'U1 5V can get more voltage than it stands'],
    ['a source of 5 to 20 V on that pin', [P('B1', 'pd'), P('U1', 'pi')], ['B1.V+-U1.5V', G('B1', 'U1')], 'unknown', 'can give more than it stands'],
    ['a cell of 4.2 V on the 3V3 output of a board', [P('B1', 'batok'), P('U1', 'esp')], ['B1.V+-U1.3V3', G('B1', 'U1')], 'error', 'U1 3V3 can get more voltage than it stands'],
  ])('a pin that is recorded as an output is judged when a source stands on its wire: %s', (_n, parts, wires, sev, title) => { const f = runChecks(design(parts, wires), lookup).findings.filter((x) => x.rule === 'supply.range' && x.refs[0] === 'U1'); expect(f.map((x) => x.severity)).toContain(sev); expect(f.map((x) => x.title).join(' | ')).toContain(title); });
  it('the same board on a wall adapter for 5 V passes, and so does a board that is also assigned to a USB supply only when its wire agrees', () => { expect(said(design([P('W1', 'wall'), P('U1', 'pi')], ['W1.V+-U1.5V', G('W1', 'U1')]))).toEqual([]); expect(said(design([P('B1', 'nimh4'), P('U1', 'pi', { railId: 'u' })], ['B1.V+-U1.5V', G('B1', 'U1')], [{ id: 'u', name: 'USB 5 V', volts: 5 }]))).toContain('error'); });
  it.each<[string, object[], string[]]>([
    ['a switch without a record whose contacts the owner entered', [P('B1', 'nimh4'), own('S1', 'Slide switch', two), P('U1', 'ld55')], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')]],
    ['a transistor whose contacts are recorded as signals', [P('B1', 'nimh4'), P('Q1', 'fetsig'), P('U1', 'ld55')], ['B1.V+-Q1.S', 'Q1.D-U1.VCC', G('B1', 'U1')]],
    ['a cell whose contacts are recorded as plain ones', [P('B1', 'batpas'), P('U1', 'ld')], ['B1.+-U1.VCC', 'U1.GND-B1.N']],
    ['a battery holder of the passive family', [P('B1', 'holder'), P('U1', 'ld55')], ['B1.+-U1.VCC', 'U1.GND-B1.N']],
    ['a pack without a record, with contacts entered by the owner', [own('B1', '4xAA NiMH pack', [{ name: '+', role: 'passive' }, { name: 'N', role: 'passive' }]), P('U1', 'ld55')], ['B1.+-U1.VCC', 'U1.GND-B1.N']],
  ])('the way back never ends without a word: %s', (_n, parts, wires) => { expect(said(design(parts, wires)).length).toBeGreaterThan(0); });
  it('the same holds when the part is also assigned to a USB supply', () => { expect(said(design([P('B1', 'nimh4'), own('S1', 'Slide switch', two), P('U1', 'ld55', { railId: 'u' })], ['B1.V+-S1.1', 'S1.2-U1.VCC', G('B1', 'U1')], [{ id: 'u', name: 'USB 5 V', volts: 5 }]))).toContain('error'); });
  it('a capacitor in series ends a path for good, and a transistor names itself', () => { const f = runChecks(design([P('B1', 'nimh4'), P('Q1', 'fetsig'), P('U1', 'ld55')], ['B1.V+-Q1.S', 'Q1.D-U1.VCC', G('B1', 'U1')]), lookup).findings.find((x) => x.rule === 'supply.range' && x.refs[0] === 'U1')!; expect(f.explain).toMatch(/ends at Q1 D/); });
  it.each([59, 61, 200])('%i resistors on the wire of a switched battery change nothing', (n) => { const parts: object[] = [P('B1', 'battyp'), P('S1', 'sw'), P('U1', 'ld')]; const wires = ['B1.V+-S1.1', 'S1.2-U1.VCC']; for (let i = 0; i < n && parts.length < 199; i++) { parts.push(P(`R${i}`, 'res')); wires.push(`U1.VCC-R${i}.1`); } wires.push(G('B1', 'U1')); expect(said(design(parts, wires))).toContain('unknown'); });
  it('a row of 100 switches is followed to its end', () => { const parts: object[] = [P('B1', 'battyp'), P('U1', 'ld')]; const wires: string[] = []; let at = 'B1.V+'; for (let i = 0; i < 100; i++) { parts.push(P(`S${i}`, 'sw')); wires.push(`${at}-S${i}.1`); at = `S${i}.2`; } wires.push(`${at}-U1.VCC`, G('B1', 'U1')); expect(said(design(parts, wires))).toContain('unknown'); });
  it.each([12, 40])('%i modules whose input and output both hang on one wire are worked out in a moment', (n) => { const parts: object[] = [P('W1', 'wall'), P('X1', 'esp')]; const wires = ['W1.V+-X1.5V', G('W1', 'X1')]; for (let i = 0; i < n; i++) { parts.push(P(`M${i}`, 'mod')); wires.push(`X1.3V3-M${i}.VIN`, `X1.3V3-M${i}.3Vo`); } const d = design(parts, wires); const t = performance.now(); const v = new Supply(d, lookup).verdicts(); /* Since the last look only an answer that no circle cut short is kept, so that the order of wires cannot change it. That costs time here, and the work is bounded. */ expect(performance.now() - t).toBeLessThan(600); expect(Array.isArray(v)).toBe(true); });
  it.each<[string, object[], string[]]>([
    ['a module with a regulator behind a board that runs on a cell', [P('B1', 'batok'), P('X1', 'ldo33'), P('U1', 'ld36')], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1'), G('B1', 'X1')]],
    ['the 5 V pin of a board that is fed with 6.4 V', [P('B1', 'aa4'), P('X1', 'uno'), P('U1', 'ld55')], ['B1.V+-X1.VIN', 'X1.+5V-U1.VCC', G('B1', 'U1'), G('B1', 'X1')]],
    ['the 3.3 V pin of a module that is fed by a cell', [P('B1', 'batok'), P('X1', 'mod'), P('U1', 'ld36')], ['B1.V+-X1.VIN', 'X1.3Vo-U1.VCC', G('B1', 'U1'), G('B1', 'X1')]],
  ])('a pin that a board makes from another voltage is no error: %s', (_n, parts, wires) => { expect(said(design(parts, wires))).not.toContain('error'); });
  it('a pin at about the voltage of its feed is a question and never an error, and passes only where both possibilities are within the limit', () => { const d = (id: string) => design([P('B1', 'batok'), P('X1', 'lswpin'), P('U1', id)], ['B1.V+-X1.IN', 'X1.OUT-U1.VCC', G('B1', 'U1')]); expect(said(d('ld'))).toEqual(['unknown']); expect(said(d('ld55'))).toEqual([]); });
  it.each<[string, object[], string[]]>([
    ['a battery pin of a board on USB', [P('W1', 'wall'), P('X1', 'feather'), P('U1', 'ld')], ['W1.V+-X1.USB', 'X1.BAT-U1.VCC', G('W1', 'U1')]],
    ['a board whose feed has no voltage on record', [own('J1', 'Something', [{ name: 'OUT', role: 'power-out' }]), P('X1', 'feather'), P('U1', 'ld')], ['J1.OUT-X1.USB', 'X1.BAT-U1.VCC']],
    ['a pin called regulated in a record that came with a file', [P('B1', 'nimh4'), P('X1', 'regrep'), P('U1', 'ld')], ['B1.V+-X1.VIN', 'X1.BAT-U1.VCC', G('B1', 'U1')]],
    ['a full voltage that is only reported and lies just under the limit', [P('B1', 'batrep'), P('U1', 'ld')], ['B1.V+-U1.VCC', G('B1', 'U1')]],
  ])('nothing passes on %s', (_n, parts, wires) => { expect(said(design(parts, wires)).length).toBeGreaterThan(0); });
  it('a full voltage that is only reported still shows that a part gets too much', () => { expect(said(design([P('B1', 'batrephi'), P('U1', 'ld')], ['B1.V+-U1.VCC', G('B1', 'U1')]))).toContain('error'); });
  it.each<[string, number, boolean]>([['USB', 3.7, false], ['Power bank 3.7 V', 3.7, false], ['USB', 5, true], ['USB-C', 5.1, true], ['Bench supply', 3.7, true]])('a supply called "%s" with %f V: accepted is %s', (name, volts, ok) => { const s = said(design([P('U1', volts > 4 ? 'ld55' : 'ld', { railId: 'r' })], [], [{ id: 'r', name, volts }])); expect(s.length === 0).toBe(ok); });
  it('the official supply as the maker of a supply answers the question, whatever the supply is called', () => { expect(said(design([P('U1', 'ld55', { railId: 'r' })], [], [{ id: 'r', name: '5.1 V main', volts: 5.1 }]))).toEqual(['unknown']); expect(said(design([P('PS1', 'psu'), P('U1', 'ld55', { railId: 'r' })], [], [{ id: 'r', name: '5.1 V main', volts: 5.1, partRef: 'PS1' }]))).toEqual([]); });
  it('a connector on the wire asks only where the part has little room', () => { const d = (id: string) => design([P('X1', 'esp', { railId: 'u' }), P('J1', 'conn'), P('U1', id)], ['X1.3V3-U1.VCC', 'X1.3V3-J1.1', G('X1', 'U1')], [{ id: 'u', name: 'USB 5 V', volts: 5 }]); expect(said(d('ld55'))).toEqual([]); expect(said(d('ld36'))).toEqual(['unknown']); });
  it('a part with nothing on record about what it stands is said to be unknown on a wired source', () => { const f = runChecks(design([P('B1', 'batok'), P('U1', 'ldnone')], ['B1.V+-U1.VCC', G('B1', 'U1')]), lookup).findings.filter((x) => x.rule === 'supply.range' && x.refs[0] === 'U1'); expect(f.map((x) => x.title)).toEqual(['U1 supply range is unknown']); });
  it('every part is spoken of for itself, also when another finding names it on the way', () => { const d = design([P('X1', 'pi', { railId: 'm' }), P('U1', 'ld55', { railId: 'm' })], ['X1.5V-U1.VCC'], [{ id: 'm', name: '5.1 V main', volts: 5.1 }]); const f = runChecks(d, lookup).findings.filter((x) => x.rule === 'supply.range'); expect(f.some((x) => x.refs[0] === 'X1')).toBe(true); expect(f.some((x) => x.refs[0] === 'U1')).toBe(true); });
});

describe('the last look of the final ascent', () => {
  const holder = (x: object = {}) => P('B1', null, { name: '4xAA battery holder', ...x });
  it('S1: a pin that gives 3.3 V out stands 3.3 V, and not what the board takes in', () => { const d = design([P('B1', 'batok'), P('D1', 'dio'), P('X1', 'pico')], ['B1.V+-D1.A', 'D1.K-X1.3V3', G('B1', 'X1')]); expect(said(d, 'X1')).toContain('error'); expect(new Supply(d, lookup).limit(d.parts[2]!, '3V3')!.v).toBeCloseTo(3.3 * 1.05); });
  it('S2: a source without a voltage of its own is asked about, whatever else reaches the pin', () => { const base = [holder({ pins: [{ name: '+', role: 'passive' }, { name: '-', role: 'passive' }] }), P('U1', 'ld55'), P('W1', 'wall'), P('D1', 'dio'), P('D2', 'dio')]; const d = design(base, ['B1.+-D1.A', 'D1.K-U1.VCC', 'W1.V+-D2.A', 'D2.K-U1.VCC', G('W1', 'U1')]); expect(said(d)).toContain('unknown'); });
  it('S3: a way that goes on behind a part of unknown behaviour is named, also behind a diode and beside another source', () => { const d = design([P('B1', 'nimh4'), P('Q1', 'fet'), P('D1', 'dio'), P('U1', 'ld55'), P('W1', 'wall')], ['B1.V+-Q1.D', 'Q1.S-D1.A', 'D1.K-U1.VCC', 'W1.V+-U1.VCC', G('B1', 'U1'), G('W1', 'U1')]); const f = runChecks(d, lookup).findings.filter((x) => x.rule === 'supply.range' && x.refs.includes('U1')); expect(f.map((x) => x.severity)).toContain('unknown'); expect(JSON.stringify(f)).toMatch(/Q1/); });
  it('S4: what reaches one of two pins with the same name reaches the other', () => { const d = design([P('B1', 'nimh4'), P('X1', 'c3'), P('U1', 'ld', {})], ['B1.V+-X1.5V.1', 'X1.5V.2-U1.VCC', G('B1', 'X1'), G('X1', 'U1')]); expect(said(d)).toContain('error'); });
  it('S5: a battery holder without any pin on record is still a battery', () => { const d = design([holder({ railId: 'b' }), P('U1', 'ld55')], ['B1.+-U1.VCC'], [{ id: 'b', name: 'Battery 6 V', volts: 6 }]); expect(said(d).length).toBeGreaterThan(0); });
  it('S6: the answer does not depend on the order of wires and parts', () => { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const shuffle = <T>(l: T[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
    const parts = [P('B1', 'battyp'), P('W1', 'wall'), P('X1', 'pico'), P('X2', 'feather'), P('S1', 'sw'), P('R1', 'res'), P('D1', 'dio'), P('U1', 'ld'), P('U2', 'ld36'), P('U3', 'ld55'), P('L1', 'ldo33')]; const wires = ['B1.V+-S1.1', 'S1.2-X1.VSYS', 'X1.3V3-U2.VCC', 'X1.3V3-R1.1', 'R1.2-X2.3V', 'W1.V+-X2.USB', 'X2.BAT-U1.VCC', 'X2.BAT-D1.A', 'D1.K-L1.IN', 'L1.OUT-U3.VCC', 'L1.OUT-X1.3V3', G('B1', 'X1'), G('W1', 'X2'), G('X1', 'U1'), G('X2', 'U2'), G('L1', 'U3')];
    const key = (d: ProjectDoc) => runChecks(d, lookup).findings.filter((f) => f.rule === 'supply.range' || f.rule === 'voltage.path').map((f) => `${f.severity} ${f.title}`).sort().join('|'); const first = key(design(parts, wires)); for (let i = 0; i < 25; i++) expect(key(design(shuffle(parts), shuffle(wires)))).toBe(first); });
});

describe('the closing look', () => {
  const USB = [{ id: 'usb', name: 'USB 5 V', volts: 5 }];
  it.each([
    ['a board fed by a wall supply, a 3.6 V part on its 3.3 V pin and a pull-up to a signal pin', design([P('W1', 'wall'), P('M1', 'pico'), P('U1', 'ld36'), P('R1', 'res')], ['W1.V+-M1.VSYS', 'M1.3V3-U1.VCC', 'M1.3V3-R1.1', 'R1.2-M1.GP1', G('W1', 'M1'), G('M1', 'U1')])],
    ['the same with the board only assigned to USB 5 V', design([P('M1', 'esp', { railId: 'usb' }), P('U1', 'ld36'), P('R1', 'res')], ['M1.3V3-U1.VCC', 'M1.3V3-R1.1', 'R1.2-M1.IO21', G('M1', 'U1')], USB)],
    ['a sensor with two pull-ups, as every I2C bus has', design([P('M1', 'esp', { railId: 'usb' }), P('U1', 'ld36'), P('R1', 'res'), P('R2', 'res')], ['M1.3V3-U1.VCC', 'M1.3V3-R1.1', 'R1.2-M1.IO21', 'M1.3V3-R2.1', 'R2.2-M1.IO22', G('M1', 'U1')], USB)],
  ])('%s: a signal pin is no supply, and nothing is said about the voltage', (_n, d) => { expect(said(d)).toEqual([]); for (const r of ['R1', 'R2', 'M1']) expect(said(d, r).filter((x) => x === 'error')).toEqual([]); });
  it('a battery without a voltage beside such a pull-up is still asked', () => { const d = design([P('B1', null, { name: '4xAA battery holder' }), P('M1', 'pico'), P('U1', 'ld55'), P('R1', 'res')], ['B1.+-U1.VCC', 'B1.+-M1.VSYS', 'U1.VCC-R1.1', 'R1.2-M1.GP1']); expect(said(d).length).toBeGreaterThan(0); });
  it.each([['5V (2)', 'ld36'], ['5V (header)', 'ld36'], ['5V (header 2)', 'ld36']])('supply pins of one board that are called 5V and %s are one piece of metal', (pin, part) => { const d = design([P('W1', 'wall'), P('H1', 'hat'), P('U1', part)], ['W1.V+-H1.5V', `H1.${pin}-U1.VCC`, G('W1', 'H1'), G('H1', 'U1')]); expect(said(d)).toContain('error'); const b = design([P('B1', 'nimh4'), P('H1', 'hat'), P('U1', 'ld55')], ['B1.V+-H1.5V', `H1.${pin}-U1.VCC`, G('B1', 'H1'), G('H1', 'U1')]); expect(said(b)).toContain('error'); });
  it.each([
    ['a solar panel on a supply of its own with 6 V and a part for 5.5 V', [P('X1', null, { name: 'Solar panel', railId: 's' }), P('U1', 'ld55')], [{ id: 's', name: 'Solar', volts: 6 }], 'error'],
    ['a boost module that is assigned to USB 5 V and feeds a part for 5.5 V', [P('X1', null, { name: 'MT3608 boost module', railId: 'usb' }), P('U1', 'ld55')], USB, 'unknown'],
    ['the same with the part assigned to USB 5 V as well', [P('X1', null, { name: 'MT3608 boost module', railId: 'usb' }), P('U1', 'ld55', { railId: 'usb' })], USB, 'unknown'],
    ['a power module on a supply called Main beside nothing else', [P('X1', null, { name: 'Power module', railId: 'm' }), P('U1', 'ldpin5')], [{ id: 'm', name: 'Main', volts: 5 }], 'unknown'],
  ])('%s: a part without a record that feeds a wire is named, also when it is assigned to a supply', (_n, parts, rails, sev) => { expect(said(design(parts, ['X1.OUT-U1.VCC'], rails))).toContain(sev); });
});

describe('the supply check gives no pass while its reviews are open', () => {
  it('names every rule it holds back, and each of them exists', async () => { const { UNSETTLED, RULES } = await import('../src/core/checks.ts'); expect(Object.keys(UNSETTLED).sort()).toEqual(['logic.level', 'regulator.headroom', 'supply.range']); for (const k of Object.keys(UNSETTLED)) { expect(RULES[k], k).toBeDefined(); expect(UNSETTLED[k]).toContain('no pass'); } });
});
