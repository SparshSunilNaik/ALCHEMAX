// What limits the current of a light, and what a change does to the circuit. The answers come from records and from the circuit itself, never from the wording.
import { afterAll, describe, expect, it } from 'vitest';
import { bridged, consequence, holds, isWire, wireInstead } from '../src/core/consequence.ts';
import { impact } from '../src/core/change.ts';
import { CatalogPart } from '../src/core/catalog.ts';
import { budgetSays, railBudgets, supplyErrors } from '../src/core/budget.ts';
import { RULES, runChecks } from '../src/core/checks.ts';
import { readRules } from '../src/core/intent.ts';
import { design, lookup, PARTS } from './kit.ts';

const V = (o: object, basis = 'verified') => ({ ...o, basis, src: 'https://example.com/datasheet.pdf' }); const pin = (name: string, role: string, x = {}) => ({ name, role, ...x });
const put = (id: string, family: string, x: object = {}) => { if (!lookup(id)) PARTS.push(CatalogPart.parse({ id, family, name: id, manufacturer: 'Test', mpn: id, summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'verified', pinsSrc: 'https://example.com/datasheet.pdf', ...x })); };
const before = PARTS.length; afterAll(() => { PARTS.length = before; });
const drv = (x: object, more: object = {}) => ({ ratings: { supplyV: V({ min: 3, max: 5.5 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('IN', 'signal', { dir: 'in' }), pin('OUT', 'signal', { dir: 'out', ...x })], ...more });
put('red20', 'led', { ratings: { forwardV: V({ typ: 2 }), forwardMa: V({ max: 20 }) }, pins: [pin('A', 'passive'), pin('K', 'passive')] });
put('red-own', 'led', { ratings: { forwardV: V({ typ: 2 }), forwardMa: V({ max: 20 }), resistanceOhm: V({ typ: 330 }) }, pins: [pin('A', 'passive'), pin('K', 'passive')] }); put('red-weak', 'led', { ratings: { forwardV: V({ typ: 2 }), forwardMa: V({ max: 20 }), resistanceOhm: V({ typ: 47 }) }, pins: [pin('A', 'passive'), pin('K', 'passive')] });
put('red-blank', 'led', { pins: [pin('A', 'passive'), pin('K', 'passive')] });
put('cc15', 'ic', drv({ limitMa: 15 })); put('cc350', 'ic', drv({ limitMa: 350 })); put('cc-guess', 'ic', drv({ limitMa: 15 }, { pinsBasis: 'assumption', pinsSrc: undefined })); put('silent', 'ic', drv({})); put('supply5', 'power', { ratings: { outputV: V({ typ: 5 }), outputMaxMa: V({ max: 2000 }) }, pins: [pin('OUT', 'power-out', { volts: 5 }), pin('GND', 'ground')] });
const about = (r: ReturnType<typeof runChecks>) => r.findings.filter((f) => ['led.resistor', 'led.current'].includes(f.rule)).map((f) => `${f.severity} ${f.rule}`).sort(); const run = (parts: string[], wires: string[], tweak?: Parameters<typeof design>[1]) => runChecks(design({ parts, wires }, tweak), lookup);
const driven = (d: string, led = 'red20') => run(['P1=supply5', `U1=${d}`, `D1=${led}`], ['P1.OUT-U1.VCC:power', 'P1.GND-U1.GND:ground', 'U1.OUT-D1.A:other', 'D1.K-P1.GND:ground']);
const straight = (led: string) => run(['P1=supply5', `D1=${led}`], ['P1.OUT-D1.A:power', 'D1.K-P1.GND:ground']);

describe('What limits the current of a light', () => {
  it('an output that is documented to set the current needs no resistor', () => { const r = driven('cc15'); expect(about(r)).toEqual(['info led.resistor']); expect(r.findings.find((f) => f.rule === 'led.resistor')!.explain).toContain('15 mA'); });
  it('and is still compared with what the light can take', () => { expect(about(driven('cc350'))).toContain('error led.current'); expect(about(driven('cc15', 'red-blank'))).toContain('unknown led.current'); });
  it('an output whose record says nothing is no permission', () => { const r = driven('silent'); expect(about(r)).toContain('warning led.resistor'); expect(r.findings.find((f) => f.rule === 'led.resistor')!.title).toContain('Nothing on record'); });
  it('an assumed record does not count, and neither does one that a project writes itself', () => {
    expect(about(driven('cc-guess'))).not.toContain('info led.resistor'); const own = run(['P1=supply5', 'U1=', 'D1=red20'], ['P1.OUT-U1.VCC:power', 'P1.GND-U1.GND:ground', 'U1.OUT-D1.A:other', 'D1.K-P1.GND:ground'], (d) => { d.parts[1]!.pins = [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('OUT', 'signal', { dir: 'out', limitMa: 5 })] as never; }); expect(about(own)).toContain('warning led.resistor');
    /* The same on a controller stays an error. */ const u = run(['U1=mcu3@r3', 'D1=red20'], ['U1.IO1-D1.A:gpio', 'D1.K-U1.GND:ground'], (d) => { d.parts[0]!.pins = lookup('mcu3')!.pins.map((p) => (p.name === 'IO1' ? { ...p, limitMa: 5 } : p)); }); expect(about(u).some((x) => x.startsWith('error led.'))).toBe(true);
  });
  it('a supply beside the driver takes its protection away', () => { const r = run(['P1=supply5', 'U1=cc15', 'D1=red20'], ['P1.OUT-U1.VCC:power', 'P1.GND-U1.GND:ground', 'U1.OUT-D1.A:other', 'P1.OUT-D1.A:power', 'D1.K-P1.GND:ground']); expect(about(r)).toContain('error led.resistor'); });
  it('a resistor inside the light counts with its value', () => { expect(about(straight('red-own'))).not.toContain('error led.resistor'); expect(about(straight('red-own')).filter((x) => x.startsWith('error'))).toEqual([]); expect(about(straight('red-weak'))).toContain('error led.current'); });
  it('a plain light on a supply, a placeholder supply or a pin stays an error', () => {
    expect(about(straight('red20'))).toContain('error led.resistor'); expect(about(straight('red-blank'))).toContain('error led.resistor'); expect(about(run(['U1=mcu3@r3', 'D1=red20'], ['U1.IO1-D1.A:gpio', 'D1.K-U1.GND:ground']))).toContain('error led.resistor');
    expect(about(run(['J1=', 'D1=red20'], ['J1.PLUS-D1.A:power', 'D1.K-J1.MINUS:ground'], (d) => { d.parts[0]!.pins = [pin('PLUS', 'power-out', { volts: 5 }), pin('MINUS', 'ground')] as never; }))).toContain('error led.resistor');
  });
});

describe('What leaving a part out does', () => {
  const lamp = design({ parts: ['P1=supply5', 'R1=res', 'D1=red20'], wires: ['P1.OUT-R1.1:power', 'R1.2-D1.A:other', 'D1.K-P1.GND:ground'] });
  it('a wire in place of the resistor is worked out in the circuit', () => { const c = consequence(lamp, 'R1', lookup); expect(c.joined!.some((f) => f.rule === 'led.resistor' && f.severity === 'error')).toBe(true); const b = wireInstead(lamp, ['R1'], lookup); expect(JSON.stringify(b)).toContain('No. With a wire'); expect(lamp.parts.every((p) => p.status !== 'rejected')).toBe(true); });
  it('a resistor before a light with its own driver is no such protection', () => { const d = design({ parts: ['P1=supply5', 'U1=cc15', 'R1=res', 'D1=red20'], wires: ['P1.OUT-U1.VCC:power', 'P1.GND-U1.GND:ground', 'U1.OUT-R1.1:other', 'R1.2-D1.A:other', 'D1.K-P1.GND:ground'] }); expect(consequence(d, 'R1', lookup).joined!.filter((f) => f.rule === 'led.resistor')).toEqual([]); expect(JSON.stringify(wireInstead(d, ['R1'], lookup))).toContain('does not prove that it is safe'); });
  it('two resistors in a row: one may go, and both together may not', () => { const d = design({ parts: ['P1=supply5', 'R1=res', 'R2=res', 'D1=red20'], wires: ['P1.OUT-R1.1:power', 'R1.2-R2.1:other', 'R2.2-D1.A:other', 'D1.K-P1.GND:ground'] }); expect(holds(d, ['R1'], lookup)).toEqual([]); expect(holds(d, ['R2'], lookup)).toEqual([]); expect(holds(d, ['R1', 'R2'], lookup).join()).toContain('burn out'); });
  it('a proposal that takes the resistor out says so, whatever it is called', () => { const d = { ...lamp, parts: lamp.parts.map((p) => (p.ref === 'R1' ? { ...p, name: 'Small striped thing' } : p)) }; const x = impact(d, [{ id: 'i1', op: { op: 'part.set', ref: 'R1', status: 'rejected' } }] as never, lookup); if (x.rows.length) expect(x.open.join()).toContain('can burn out'); expect(holds(d, ['R1'], lookup).join()).toContain('R1 limits the current through D1'); });
  it('a pull-up between two nets with a supply is a short when it is bridged', () => { const d = design({ parts: ['P1=supply5', 'R1=res'], wires: ['P1.OUT-R1.1:power', 'R1.2-P1.GND:ground'] }); const c = consequence(d, 'R1', lookup); expect(c.joined!.some((f) => f.severity === 'error')).toBe(true); expect(holds(d, ['R1'], lookup).join()).toContain('Never join the wires of R1'); });
  it('a part with more than two places cannot be bridged, and that is said', () => { const d = design({ parts: ['P1=supply5', 'U1=cc15', 'D1=red20'], wires: ['P1.OUT-U1.VCC:power', 'P1.GND-U1.GND:ground', 'U1.OUT-D1.A:other', 'D1.K-P1.GND:ground'] }); expect(bridged(d, 'U1', lookup)).toBeNull(); expect(JSON.stringify(wireInstead(d, ['U1'], lookup))).toContain('no permission'); });
  it.each([['a wire', true], ['a piece of wire', true], ['a jumper', true], ['nothing', true], ['a short circuit', true], ['a 1-wire sensor', false], ['wire strippers', false], ['a JST cable header', false], ['another resistor', false]])('"%s" as a replacement: %s', (s, is) => expect(isWire(s)).toBe(is));
});

describe('Other words for a wire', () => {
  it.each(['Bridge R1', 'Short R1', 'Can I short out the resistor?', 'What if I bypass the resistor?', 'Can I replace R1 with a wire?', 'Can I put a wire in place of R1?', 'Use a jumper wire instead of the resistor', 'What happens if I put a wire across R1?', 'Is it safe to put a wire between the legs of R1?'])('"%s" asks what a wire would do', (s) => { const i = readRules(s).intents[0]!; expect([i.kind, isWire(i.to ?? '')]).toEqual(['replace', true]); });
  it.each(['Short answer please', 'Give me the short version'])('"%s" does not', (s) => expect(readRules(s).intents.some((i) => i.kind === 'replace')).toBe(false));
});

describe('A sum that fits', () => {
  it('is never told without an error of the supply that stands beside it', () => { const d = design({ parts: ['P1=supply5', 'R1=res', 'U1=mcu5@r5'], wires: ['P1.OUT-U1.5V:power', 'P1.GND-U1.GND:ground', 'P1.OUT-P1.GND:power'], rails: [{ id: 'r5', name: '5 V', volts: 5, maxMa: 1000 }] }); const wrong = supplyErrors(runChecks(d, lookup).findings); expect(wrong.length).toBeGreaterThan(0); const says = budgetSays(railBudgets(d, lookup), wrong); expect(says).not.toContain('stays within its limit'); expect(says).toContain(wrong[0]); });
});
