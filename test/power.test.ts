import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { powerPlan, whyRail } from '../src/core/power.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { climateDial, plantWatch } from '../starters/samples.ts';
import { design, lookup as base } from './kit.ts';

const real = ['boards', 'modules', 'power-passives'].flatMap((f) => JSON.parse(readFileSync(new URL(`../catalog/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => CatalogPart.parse(x)); const look = (id?: string) => base(id) ?? real.find((p) => p.id === id);
/** 12 V from outside, a switching converter to 5 V and a linear one to 3.3 V. Every sum can be done by hand. */
const chain = (t: Parameters<typeof design>[1] = () => {}) => design({ parts: ['PS1=conn', 'U8=buck', 'U9=ldo', 'U1=mcu5@v5', 'U2=mcu3@v3'], rails: [{ id: 'v3', name: '3.3 V', volts: 3.3, source: 'regulator', inputRailId: 'v5', partRef: 'U9', conversion: 'linear' }, { id: 'v12', name: '12 V', volts: 12, maxMa: 1000 }, { id: 'v5', name: '5 V', volts: 5, source: 'regulator', inputRailId: 'v12', partRef: 'U8', conversion: 'switching', efficiencyPct: 90, maxMa: 400 }] }, t);
const at = (d: ReturnType<typeof chain>, id: string) => powerPlan(d, look).supplies.find((s) => s.id === id)!;

describe('the power plan', () => {
  it('goes from the outside inwards and adds up through both converters', () => {
    const p = powerPlan(chain(), look); expect(p.supplies.map((s) => [s.id, s.depth])).toEqual([['v12', 0], ['v5', 1], ['v3', 2]]);
    // 3.3 V: 50 and 100 mA. 5 V: 40 + 50 and 80 + 100. 12 V: 5 V x 180 mA / 0.9 / 12 V = 83.333 mA.
    expect([at(chain(), 'v3').typMa, at(chain(), 'v3').peakMa]).toEqual([50, 100]); expect([at(chain(), 'v5').typMa, at(chain(), 'v5').peakMa]).toEqual([90, 180]); expect(at(chain(), 'v12').peakMa).toBeCloseTo(5 * 180 / 0.9 / 12, 2); expect(at(chain(), 'v12').loads[0]).toMatchObject({ feeds: 'v5' });
    expect(at(chain(), 'v3').converter).toMatchObject({ inV: 5, outV: 3.3, spare: 1.7, dropout: { v: 1 } }); expect(at(chain(), 'v3').converter!.heatW!.peak).toBeCloseTo(1.7 * 0.1, 3);
  });
  it('an unknown part makes every supply above it a lower bound, and none of them is called enough', () => { const d = chain((x) => { x.parts.push({ ...x.parts[4]!, ref: 'U7', name: 'U7', componentId: 'mystery', railId: 'v3' }); }); for (const id of ['v3', 'v5', 'v12']) { const s = at(d, id); expect(s.unknown).toEqual(['U7']); expect(s.fit).toBe('open'); expect(s.peak).toMatch(/^at least/); expect(s.says).toMatch(/cannot be judged/i); } expect(powerPlan(d, look).says).not.toMatch(/stays within/); });
  it('what a source can give is never taken for what is used', () => { const s = at(chain(), 'v5'); expect(s.capacityMa).toBe(400); expect(s.peakMa).toBe(180); const d = chain((x) => { delete x.rails[1]!.maxMa; }); expect(at(d, 'v12')).toMatchObject({ capacityMa: null, fit: 'open' }); expect(at(d, 'v12').says).toMatch(/not on record/); });
  it('says when more is taken than given', () => { const d = chain((x) => { x.rails[2]!.maxMa = 150; }); expect(at(d, 'v5')).toMatchObject({ fit: 'over' }); expect(powerPlan(d, look).says).toContain('overloaded'); });
  it('a guessed efficiency is named', () => { const d = chain((x) => { delete x.rails[2]!.efficiencyPct; }); expect(at(d, 'v12').guesses.join()).toMatch(/85 % efficiency for 5 V is an assumption/); expect(at(chain(), 'v12').guesses).toEqual([]); });
  it('supplies that feed each other do not hang it up', () => { const d = chain((x) => { x.rails[1]! = { ...x.rails[1]!, source: 'regulator', inputRailId: 'v3' }; }); const p = powerPlan(d, look); expect(p.supplies).toHaveLength(3); expect(p.supplies.some((s) => s.loop)).toBe(true); });
  it('parts without a supply are listed', () => { const d = design({ parts: ['U1=mcu3', 'R1=res', 'U2=i2cdev@r3'] }); expect(powerPlan(d, look).loose.map((l) => l.ref)).toEqual(['U1']); expect(powerPlan(d, look).says).toContain('U1 is on no supply'); });
  it('holds for the examples, without a nonsense word', () => { for (const d of [cyberdeck(real), climateDial(real), plantWatch(real)]) { const t = JSON.stringify([powerPlan(d, look), d.parts.map((p) => whyRail(d, look, p.ref))]); expect(t).not.toMatch(/undefined|NaN/); expect(t).not.toMatch(/\b(?:adequate|sufficient|safe)\b/i); } });
});
describe('why a part is on a supply', () => {
  const of = (d: ReturnType<typeof design>, ref: string, about: string) => whyRail(d, look, ref)!.points.find((p) => p.about === about)!;
  it('compares the record, the wire and the decision', () => { const d = design({ parts: ['U3=ldo', 'U2=i2cdev@r3'], wires: ['U3.OUT-U2.VCC:power', 'U3.GND-U2.GND:ground'], rails: [{ id: 'r3', name: '3.3 V', volts: 3.3, source: 'regulator', partRef: 'U3' }] }); const w = whyRail(d, look, 'U2')!; expect(w.points.find((p) => p.about === 'Voltage')!.kind).toBe('clear'); expect(w.points.find((p) => p.about === 'Current')!.says).toContain('2 mA at most'); expect(w.says).toContain('because it was put there'); });
  it('a wrong voltage speaks against it, and others that fit are listed', () => { const d = design({ parts: ['U1=mcu3@r5'] }); const w = whyRail(d, look, 'U1')!; expect(w.points.find((p) => p.about === 'Voltage')).toMatchObject({ kind: 'incompatible' }); expect(w.says).toContain('something speaks against it'); expect(w.others).toMatchObject([{ railId: 'r3', kind: 'clear' }]); });
  it('without a wire only the decision says it', () => { expect(of(design({ parts: ['U2=i2cdev@r3'] }), 'U2', 'Wires')).toMatchObject({ kind: 'missing' }); });
  it('a wire to another supply is a contradiction', () => { const d = cyberdeck(real); const p = d.parts.find((x) => x.ref === 'DS2')!; p.railId = d.rails.find((r) => r.volts > 4.5)!.id; expect(of(d, 'DS2', 'Wires')).toMatchObject({ kind: 'possible' }); expect(of(d, 'DS2', 'Wires').wires.length).toBeGreaterThan(0); });
  it('what is unknown stays unknown', () => { const d = design({ parts: ['U4=mystery@r3', 'U5='] }); expect(of(d, 'U4', 'Voltage').kind).toBe('missing'); expect(of(d, 'U4', 'Current')).toMatchObject({ kind: 'missing' }); expect(whyRail(d, look, 'U9')).toBeNull(); });
});
