import { describe, expect, it } from 'vitest';
import type { CatalogPart } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { conflicts, inBase, pinConflicts, settle, sheetConflicts } from '../src/core/contradict.ts';
import type { PinTable, SheetFact } from '../src/core/datasheet.ts';
import type { Fact, FactKey } from '../src/core/extract.ts';
import { railBudgets } from '../src/core/budget.ts';
import { judge } from '../src/core/verdict.ts';
import { design, engine, lookup } from './kit.ts';

const at = '2026-12-28T00:00:00.000Z'; let n = 0;
const fact = (key: FactKey, v: Partial<Fact>): Fact => ({ id: `f${++n}`, key, unit: 'V', original: 'x', conditions: '', where: 'page 1', docId: 'd1', origin: 'maker', method: 'table', status: 'unreviewed', retrieved: at, ...v });
const kinds = (...l: Fact[]) => conflicts(l).map((c) => c.kind); const line = (name: string, unit: string, v: Partial<SheetFact>): SheetFact => ({ id: `s${++n}`, kind: 'current', name, symbol: '', unit, conditions: '', original: 'x', where: 'page 1', docId: 'd1', origin: 'maker', status: 'unreviewed', retrieved: at, ...v });

describe('Values that cannot both be true', () => {
  it('two sources, a range beyond the limit, a range that runs backwards', () => {
    expect(kinds(fact('supplyV', { min: 3, max: 3.6 }), fact('supplyV', { min: 3, max: 5.5, docId: 'd2' }))).toEqual(['sources']); expect(kinds(fact('supplyV', { min: 3, max: 5.5 }), fact('supplyV', { min: -0.3, max: 4, limit: 'absolute' }))).toEqual(['limits']); expect(kinds(fact('tempC', { min: -40, max: 85 }), fact('tempC', { min: -20, max: 125, limit: 'absolute' }))).toEqual(['limits']);
    expect(kinds(fact('supplyV', { min: 3, typ: 5, max: 3.6 }))).toEqual(['order']); expect(kinds(fact('supplyV', { min: 3, max: 3.6 }), fact('supplyV', { min: -0.3, max: 4, limit: 'absolute' }))).toEqual([]);
  });
  it('says what is open because of it, and keeps both', () => { const l = [fact('supplyV', { max: 3.6 }), fact('supplyV', { max: 5.5 })]; const before = structuredClone(l); const [c] = conflicts(l); expect(c).toMatchObject({ facts: [l[0]!.id, l[1]!.id], hits: 'which supply this part may be connected to' }); expect(c!.says).toBe('Supply voltage: max 3.6 V against max 5.5 V'); expect(l).toEqual(before); });
  it('does not compare what means something else, only because the unit is the same', () => {
    expect(kinds(fact('supplyV', { typ: 3.3 }), fact('outputV', { typ: 5 }), fact('logicV', { typ: 1.8 }), fact('dropoutV', { max: 0.3 }))).toEqual([]); expect(kinds(fact('supplyMa', { typ: 80, unit: 'mA' }), fact('gpioMaxMa', { max: 20, unit: 'mA' }), fact('outputMaxMa', { max: 50, unit: 'mA' }))).toEqual([]);
    expect(kinds(fact('supplyV', { min: 3, max: 3.6, conditions: 'Pin VDD' }), fact('supplyV', { min: 1.2, max: 1.9, conditions: 'Pin VDDIO' }))).toEqual(['conditions']); /* Both are right, but the library holds one supply voltage, so somebody has to say which. */ /* A limit of one pin says nothing about another. */ expect(kinds(fact('supplyV', { max: 5.5, conditions: 'Pin VIN' }), fact('supplyV', { max: 4, limit: 'absolute', conditions: 'Pin VDD' }))).toEqual([]);
  });
  it('two readings under different conditions are both right, and still nobody picks one', () => { const c = conflicts([fact('supplyMa', { typ: 4, unit: 'mA', conditions: 'VIN = 3 V' }), fact('supplyMa', { typ: 9, unit: 'mA', conditions: 'VIN = 5 V' })]); expect(c.map((x) => x.kind)).toEqual(['conditions']); expect(c[0]!.says).toContain('VIN = 3 V'); expect(kinds(fact('supplyMa', { typ: 4, conditions: 'VIN = 3 V' }), fact('supplyMa', { typ: 9 }))).toEqual(['sources']); });
  it('quantities that depend on each other', () => { expect(kinds(fact('logicV', { typ: 5 }), fact('ioMaxV', { max: 3.6 }))).toEqual(['related']); expect(kinds(fact('supplyMa', { typ: 900 }), fact('recommendedSupplyMa', { typ: 500 }))).toEqual(['related']); expect(kinds(fact('tempC', { max: 150 }), fact('tjMaxC', { max: 125 }))).toEqual(['related']); expect(kinds(fact('logicV', { typ: 3.3 }), fact('ioMaxV', { max: 3.6 }))).toEqual([]); });
  it('what was rejected says nothing any more', () => { expect(kinds(fact('supplyV', { max: 3.6 }), fact('supplyV', { max: 5.5, status: 'rejected' }))).toEqual([]); });
  it('compares lines of tables in one unit, and a limit with the range below it', () => {
    expect(sheetConflicts([line('Output current', 'A', { max: 0.15 }), line('Output current', 'mA', { max: 250 })])).toHaveLength(1); expect(sheetConflicts([line('Output current', 'A', { max: 0.25 }), line('Output current', 'mA', { max: 250 })])).toEqual([]); expect(sheetConflicts([line('Pull-up', 'MΩ', { typ: 1 }), line('Pull-up', 'mΩ', { typ: 1 })])).toEqual([]); expect(inBase('µA')).toEqual(['A', 1e-6]);
    const l = sheetConflicts([line('Input voltage', 'V', { kind: 'condition', limit: 'recommended', max: 7 }), line('Input voltage', 'mV', { kind: 'maximum', limit: 'absolute', max: 6500 })]); expect(l[0]!.says).toContain('but damage starts at'); expect(sheetConflicts([line('Input voltage', 'V', { kind: 'condition', limit: 'recommended', max: 6 }), line('Input voltage', 'mV', { kind: 'maximum', limit: 'absolute', max: 6500 })])).toEqual([]);
  });
  it('pins of two documents', () => {
    const table = (id: string, docId: string, pack: string, pins: [string, PinTable['rows'][number]['role']][]): PinTable => ({ id, docId, where: `page ${id}`, title: '', package: pack, header: '', notes: [], origin: 'maker', retrieved: at, rows: pins.map(([name, role], i) => ({ pos: String(i + 1), name, type: '', description: '', role, dir: null, fns: [], original: name, open: [] })) }); const a = table('1', 'd1', 'SOT-23', [['GND', 'ground'], ['VOUT', 'power-out'], ['VIN', 'power-in']]);
    const c = pinConflicts([a, table('2', 'd2', 'SOT-23', [['VIN', 'power-in'], ['VOUT', 'power-out'], ['GND', 'ground']])]); expect(c).toHaveLength(1); expect(c[0]!.says).toMatch(/pin 1 is GND, ground, on page 1 and VIN, a supply, on page 2/); expect(pinConflicts([a, table('3', 'd2', 'TO-92', [['VIN', 'power-in'], ['VOUT', 'power-out'], ['GND', 'ground']])])).toEqual([]); expect(pinConflicts([a, table('4', 'd2', 'SOT 23', [['VSS', 'ground'], ['OUT', 'power-out'], ['IN', 'power-in']])])).toEqual([]);
  });
});

describe('A part whose record contradicts itself', () => {
  const wrong = (p: CatalogPart): CatalogPart => ({ ...structuredClone(p), ratings: { ...structuredClone(p.ratings), logicV: { typ: 5, basis: 'user' }, ioMaxV: { max: 3.6, basis: 'user' }, supplyMa: { typ: 900, basis: 'user' }, recommendedSupplyMa: { typ: 500, basis: 'user' } } }); const mcu = wrong(lookup('mcu3')!); const look = (id: string | undefined) => (id === 'mcu3' ? mcu : lookup(id));
  const d = design({ parts: ['U1=mcu3@r3', 'S1=i2cdev@r3'], wires: ['U1.IO1-S1.SDA:i2c', 'U1.IO2-S1.SCL:i2c', 'U1.GND-S1.GND:ground'] });
  it('no built-in part does', () => { const l = engine().store.parts(); expect(l.length).toBeGreaterThan(50); for (const p of l) expect(settle(p).clash, p.id).toBeUndefined(); });
  it('is worth an assumption on both sides, and no wire at it is ever called compared', () => {
    const r = runChecks(d, look); const f = r.findings.filter((x) => x.rule === 'part.record'); expect(f.map((x) => x.severity)).toEqual(['unknown', 'unknown']); expect(f[0]!.explain).toMatch(/higher than its pins survive/); expect(r.coverage.find((c) => c.rule === 'part.record')!.state).toBe('unknown'); const s = settle(mcu); for (const k of ['logicV', 'ioMaxV', 'supplyMa', 'recommendedSupplyMa'] as const) { expect(s.ratings[k]).toMatchObject({ basis: 'assumption', ...(mcu.ratings[k]!.typ !== undefined ? { typ: mcu.ratings[k]!.typ } : { max: mcu.ratings[k]!.max }) }); }
    /* The record itself is untouched, and doing it twice changes nothing. */ expect(mcu.ratings.logicV!.typ).toBe(5); expect(settle(s)).toBe(s); expect(settle(mcu)).toBe(s); expect([...judge(d, look).values()].every((v) => v.kind !== 'clear' && v.findings.some((x) => x.rule === 'part.record'))).toBe(true); expect([...judge(d, lookup).values()].flatMap((v) => v.open).length).toBeLessThan([...judge(d, look).values()].flatMap((v) => v.open).length);
  });
  it('still warns: 5 V on a pin that survives 3.6 V is reported, whichever of its other values is wrong', () => { const bad = design({ parts: ['U1=mcu5@r5', 'U2=mcu3@r3'], wires: ['U1.GND-U2.GND:ground', 'U1.D1-U2.IO1:gpio'] }); const f = (l: typeof lookup) => runChecks(bad, l).findings.filter((x) => ['error', 'warning'].includes(x.severity) && x.connections.length && x.refs.includes('U2')).map((x) => x.rule); expect(f(lookup).length).toBeGreaterThan(0); expect(f(look)).toEqual(expect.arrayContaining(f(lookup))); });
  it('in the program: the library shows the record, the design and the budget take it for an assumption', () => {
    const e = engine(); const p = e.store.saveUserPart({ ...wrong(lookup('mcu3')!), id: 'my-board' }); expect(e.store.parts().find((x) => x.id === 'my-board')!.ratings.supplyMa).toMatchObject({ typ: 900 }); expect(e.store.lookup('my-board')!.ratings.supplyMa!.basis).toBe('assumption'); const b = railBudgets(design({ parts: ['U1=my-board@r3'] }), e.store.lookup); expect(b.find((x) => x.rail.id === 'r3')!.loads.find((l) => l.ref === 'U1')!.basis).toBe('assumption');
    /* Corrected, it counts again. */ e.store.saveUserPart({ ...p, ratings: { ...p.ratings, supplyMa: { typ: 90, basis: 'user' } } }); expect(e.store.lookup('my-board')!.ratings.supplyMa!.typ).toBe(90); expect(e.store.lookup('my-board')!.ratings.logicV!.basis).toBe('assumption');
  });
});
