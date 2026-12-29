// Independent audit of the electrical rules. Every expected answer here was worked out by hand from the part data below,
// not copied from the output of the rules. Each case is a design a beginner could really draw.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogFile, CatalogPart, type Pin } from '../src/core/catalog.ts';
import { runChecks, type Severity } from '../src/core/checks.ts';
import type { ProjectDoc } from '../src/core/project.ts';
import { design, PARTS } from './kit.ts';

const SRC = 'https://example.com/datasheet.pdf';
const V = (o: object) => ({ ...o, basis: 'verified', src: SRC });
const pin = (name: string, role: Pin['role'], x: Partial<Pin> = {}) => ({ name, role, ...x });
const make = (id: string, family: string, x: Record<string, unknown>): CatalogPart => CatalogPart.parse({ id, family, name: id, manufacturer: 'Test', mpn: id, summary: 'A part made up for the audit', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, ...x });
const EXTRA: CatalogPart[] = [
  make('sbc', 'raspberry-pi', { ratings: { supplyV: V({ typ: 5 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.3 }), supplyMa: V({ typ: 800 }) }, pins: [pin('5V', 'power-out', { volts: 5 }), pin('3V3', 'power-out', { volts: 3.3 }), pin('GND', 'ground'), pin('GP2', 'signal', { dir: 'io', fns: ['gpio', 'i2c-sda'] }), pin('GP3', 'signal', { dir: 'io', fns: ['gpio', 'i2c-scl'] }), pin('GP4', 'signal', { dir: 'io', fns: ['gpio'] })] }),
  make('board', 'esp32-board', { ratings: { supplyV: V({ typ: 5 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }), gpioMaxMa: V({ max: 20 }), outputMaxMa: V({ max: 100 }), supplyMa: V({ typ: 80, max: 380 }) }, pins: [pin('5V', 'power-in', { volts: 5 }), pin('3V3', 'power-out', { volts: 3.3 }), pin('GND', 'ground'), pin('IO1', 'signal', { dir: 'io', fns: ['gpio', 'adc'] }), pin('IO2', 'signal', { dir: 'io', fns: ['gpio', 'spi-sck'] }), pin('IO3', 'signal', { dir: 'io', fns: ['gpio', 'spi-miso'] }), pin('IO4', 'signal', { dir: 'io', fns: ['gpio', 'spi-cs'] }), pin('IO5', 'signal', { dir: 'io', fns: ['gpio', 'spi-cs'] }), pin('IN34', 'signal', { dir: 'in', fns: ['gpio', 'adc'] })] }),
  make('adjustable', 'power', { ratings: { outputV: V({ min: 5, max: 20 }), outputMaxMa: V({ max: 3000 }) }, pins: [pin('V+', 'power-out'), pin('GND', 'ground')] }),
  make('fivevolt', 'sensor', { ratings: { supplyV: V({ min: 4.5, max: 5.5 }), supplyMa: V({ typ: 5, max: 10 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('AOUT', 'signal', { dir: 'out', fns: ['analog-out'] })] }),
  make('shifter', 'level-shifter', { ratings: { supplyV: V({ min: 1.8, max: 10 }), ioMaxV: V({ max: 10 }) }, pins: [pin('LV', 'power-in'), pin('HV', 'power-in'), pin('GND', 'ground'), pin('A1', 'signal', { dir: 'io', fns: ['data'] }), pin('B1', 'signal', { dir: 'io', fns: ['data'] })] }),
  make('buffer5', 'level-shifter', { ratings: { supplyV: V({ min: 4.5, max: 5.5 }), logicV: V({ typ: 5 }), ioMaxV: V({ max: 5.5 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('1A', 'signal', { dir: 'in', fns: ['data'] }), pin('1Y', 'signal', { dir: 'out', fns: ['data'] })] }),
  make('button', 'button', { pins: [pin('1', 'passive'), pin('2', 'passive')] }),
  make('elcap', 'passive', { name: 'Electrolytic capacitor', pins: [pin('+', 'passive'), pin('-', 'passive')] }),
  make('spiout', 'sensor', { interfaces: ['spi'], ratings: { supplyV: V({ min: 3, max: 3.6 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }), supplyMa: V({ typ: 1, max: 60 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground'), pin('SCK', 'signal', { dir: 'in', fns: ['spi-sck'] }), pin('MISO', 'signal', { dir: 'out', fns: ['spi-miso'] }), pin('CS', 'signal', { dir: 'in', fns: ['spi-cs'] })] }),
  make('led2', 'led', { ratings: { forwardV: V({ typ: 2 }), forwardMa: V({ max: 30 }) }, pins: [pin('A', 'passive'), pin('K', 'passive')] }),
  make('guess', 'sensor', { ratings: { supplyV: { min: 3, max: 6, basis: 'assumption' }, supplyMa: V({ typ: 1, max: 2 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground')] }),
  make('maxonly', 'sensor', { ratings: { supplyV: V({ max: 6 }), supplyMa: V({ typ: 1, max: 2 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground')] }),
  make('nocurrent', 'sensor', { ratings: { supplyV: V({ min: 3, max: 3.6 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground')] }),
];
const all = [...PARTS, ...EXTRA];
const lookup = (id: string | undefined) => all.find((p) => p.id === id);
type D = Parameters<typeof design>[0];
const run = (o: D, t?: (d: ProjectDoc) => void) => runChecks(design(o, t), lookup);
const list = (o: D, t?: (d: ProjectDoc) => void) => run(o, t).findings.map((f) => `${f.severity} ${f.rule} ${f.refs.join('+')}`);
const has = (o: D, sev: Severity, rule: string, t?: (d: ProjectDoc) => void) => expect(list(o, t).filter((x) => x.startsWith(`${sev} ${rule}`)), `${sev} ${rule} in\n${list(o, t).join('\n')}`).not.toEqual([]);
const no = (o: D, sev: Severity, rule: string, t?: (d: ProjectDoc) => void) => expect(list(o, t).filter((x) => x.startsWith(`${sev} ${rule}`))).toEqual([]);
const ohms = (ref: string, v: number) => (d: ProjectDoc) => { d.parts.find((p) => p.ref === ref)!.ohms = v; };

describe('audit: supplies', () => {
  it('refuses a 5 V computer on a 3.3 V rail, although it has a 3.3 V output pin', () => has({ parts: ['U1=sbc@r3'] }, 'warning', 'supply.range'));
  it('accepts the same computer on 5 V and on 5.1 V', () => { no({ parts: ['U1=sbc@r5'] }, 'warning', 'supply.range'); no({ parts: ['U1=sbc@a'], rails: [{ id: 'a', name: 'A', volts: 5.1, maxMa: 5000 }] }, 'warning', 'supply.range'); });
  it('does not accept a rail of 0 V because a ground pin says 0 V', () => has({ parts: ['U1=mcu3@z'], rails: [{ id: 'z', name: 'Z', volts: 0, maxMa: 100 }] }, 'error', 'supply.range'));
  it('refuses a negative rail', () => has({ parts: ['U1=mcu3@z'], rails: [{ id: 'z', name: 'Z', volts: -3.3, maxMa: 100 }] }, 'error', 'supply.range'));
  it('says that half a supply range is not enough', () => has({ parts: ['U1=maxonly@r3'] }, 'unknown', 'supply.range'));
  it('warns that an adjustable supply can exceed what a part takes', () => has({ parts: ['PS1=adjustable', 'S1=fivevolt'], wires: ['PS1.V+-S1.VCC:power', 'PS1.GND-S1.GND:ground'] }, 'warning', 'supply.range'));
  it('finds two supplies of the same voltage tied together', () => has({ parts: ['U1=sbc@r5', 'U2=board@r5'], wires: ['U1.3V3-U2.3V3:power', 'U1.GND-U2.GND:ground'] }, 'error', 'power.sources'));
  it('finds a part whose rail and wire disagree', () => has({ parts: ['U1=sbc@r5', 'U2=i2cdev@r5'], wires: ['U1.3V3-U2.VCC:power', 'U1.GND-U2.GND:ground'] }, 'warning', 'power.sources'));
  it('says that a supply net without any source is not known to be powered', () => has({ parts: ['U1=i2cdev', 'U2=i2cdev'], wires: ['U1.VCC-U2.VCC:power', 'U1.GND-U2.GND:ground'] }, 'unknown', 'power.sources'));
  it('needs both supplies of a level converter', () => has({ parts: ['U1=sbc@r5', 'U2=shifter'], wires: ['U1.3V3-U2.LV:power', 'U1.GND-U2.GND:ground', 'U1.GP4-U2.A1:gpio'] }, 'warning', 'power.connected'));
});
describe('audit: current', () => {
  it('says that the peak is unknown when only a typical current is published', () => has({ parts: ['U1=sbc@r5'] }, 'unknown', 'power.budget'));
  it('counts what hangs on the output pin of a board', () => { /* 60 mA + 60 mA from an output rated for 100 mA */ has({ parts: ['U1=board@r5', 'S1=spiout', 'S2=spiout'], wires: ['U1.3V3-S1.VCC:power', 'U1.3V3-S2.VCC:power', 'U1.GND-S1.GND:ground', 'U1.GND-S2.GND:ground'] }, 'error', 'power.budget'); no({ parts: ['U1=board@r5', 'S1=spiout'], wires: ['U1.3V3-S1.VCC:power', 'U1.GND-S1.GND:ground'] }, 'error', 'power.budget'); });
  it('does not call an output fine when a load on it is unknown', () => has({ parts: ['U1=board@r5', 'S1=nocurrent'], wires: ['U1.3V3-S1.VCC:power', 'U1.GND-S1.GND:ground'] }, 'unknown', 'power.budget'));
  it('refuses a sensor that takes its supply from a pin beyond its rating', () => { /* 60 mA peak from a 20 mA pin; the figure is in the catalogue, not in the project */ has({ parts: ['U1=board@r5', 'S1=spiout'], wires: ['U1.IO1-S1.VCC:gpio', 'U1.GND-S1.GND:ground'] }, 'error', 'gpio.load'); has({ parts: ['U1=board@r5', 'S1=nocurrent'], wires: ['U1.IO1-S1.VCC:gpio', 'U1.GND-S1.GND:ground'] }, 'unknown', 'gpio.load'); });
});
describe('audit: regulators', () => {
  const rails = (x: object) => [{ id: 'in', name: 'Input', volts: 12, maxMa: 2000 }, { id: 'out', name: 'Output', volts: 3.3, source: 'regulator', inputRailId: 'in', partRef: 'PS1', conversion: 'linear', ...x }];
  const reg3 = make('reg3', 'regulator', { ratings: { supplyV: V({ min: 4, max: 15 }), outputV: V({ min: 3.2, typ: 3.3, max: 3.4 }), outputMaxMa: V({ max: 1000 }), dropoutV: V({ max: 1.3 }), powerW: V({ max: 1.2 }) }, pins: [pin('IN', 'power-in'), pin('GND', 'ground'), pin('OUT', 'power-out', { volts: 3.3 })] }); all.push(reg3);
  it('finds a 5 V rail made by a 3.3 V regulator', () => { has({ parts: ['PS1=reg3'], rails: rails({ volts: 5 }) }, 'error', 'regulator.output'); no({ parts: ['PS1=reg3'], rails: rails({}) }, 'error', 'regulator.output'); });
  it('respects the power rating of the package', () => { /* (12 - 3.3) x 0.2 = 1.74 W, above 1.2 W */ has({ parts: ['PS1=reg3', 'U1=mcu3@out'], rails: rails({}) }, 'error', 'regulator.heat', (d) => { Object.assign(d.parts[1]!, { typMa: 200, peakMa: 200 }); }); no({ parts: ['PS1=reg3', 'U1=mcu3@out'], rails: rails({}) }, 'error', 'regulator.heat', (d) => { Object.assign(d.parts[1]!, { typMa: 100, peakMa: 100 }); }); });
  it('does not stay silent when the kind of converter is missing', () => has({ parts: ['PS1=reg3'], rails: rails({ conversion: 'none' }) }, 'unknown', 'regulator.headroom'));
  it('does not accept a step-down converter that has to step up', () => has({ parts: ['PS1=reg3'], rails: [{ id: 'in', name: 'Input', volts: 3, maxMa: 500 }, { id: 'out', name: 'Out', volts: 3.3, source: 'regulator', inputRailId: 'in', partRef: 'PS1', conversion: 'switching' }] }, 'error', 'regulator.headroom'));
});
describe('audit: LEDs', () => {
  const led = (r: string[], wires: string[]) => ({ parts: ['U1=board@r5', 'D1=led2', ...r], wires });
  it('does not accept a resistor beside the LED instead of in its path', () => has(led(['R1=res'], ['U1.IO1-D1.A:gpio', 'U1.IO1-R1.1:gpio', 'U1.GND-D1.K:ground', 'U1.GND-R1.2:ground']), 'error', 'led.resistor'));
  it('does not count a rejected resistor', () => { /* Without R1 the LED hangs on one wire. That is no short, but it is no proof of a resistor either. */ const o = led(['R1=res'], ['U1.IO1-R1.1:gpio', 'R1.2-D1.A:gpio', 'U1.GND-D1.K:ground']); const drop = (d: ProjectDoc) => { d.parts.find((p) => p.ref === 'R1')!.status = 'rejected'; }; const st = (r: ReturnType<typeof run>) => r.coverage.find((c) => c.rule === 'led.resistor')!.state; expect(st(run(o))).toBe('passed'); expect(st(run(o, drop))).toBe('not checked'); has(o, 'info', 'part.identity', drop); });
  it('does not count a rejected pull-up', () => has({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3', 'R1=res', 'P1=sbc@r5'], wires: ['U1.IO1-U2.RXD:i2c', 'R1.1-U1.IO1:i2c', 'R1.2-P1.3V3:power'] }, 'warning', 'i2c.pullup', (d) => { d.parts.find((p) => p.ref === 'R1')!.status = 'rejected'; }));
  it('works out the LED current', () => { /* (3.3 - 2) / 330 = 3.9 mA; / 47 = 27.7 mA, above the 20 mA pin; / 33 = 39 mA, above the 30 mA LED */ const w = ['U1.IO1-R1.1:gpio', 'R1.2-D1.A:gpio', 'U1.GND-D1.K:ground']; no(led(['R1=res'], w), 'error', 'led.current'); has(led(['R1=res'], w), 'error', 'led.current', ohms('R1', 47)); has(led(['R1=res'], w), 'error', 'led.current', ohms('R1', 33)); });
  it('finds an LED that is the wrong way round', () => has(led(['R1=res'], ['U1.IO1-R1.1:gpio', 'R1.2-D1.K:gpio', 'U1.GND-D1.A:ground']), 'warning', 'part.polarity'));
  it('knows that an input-only pin cannot light an LED', () => has(led(['R1=res'], ['U1.IN34-R1.1:gpio', 'R1.2-D1.A:gpio', 'U1.GND-D1.K:ground']), 'error', 'pin.direction'));
});
describe('audit: signals', () => {
  it('finds a 5 V analog output on a 3.3 V input', () => has({ parts: ['U1=board@r5', 'S1=fivevolt@r5'], wires: ['S1.AOUT-U1.IO1:analog', 'S1.GND-U1.GND:ground'] }, 'warning', 'logic.level'));
  it('finds a 5 V buffer that drives a 3.3 V input', () => has({ parts: ['U1=board@r5', 'U2=buffer5@r5'], wires: ['U2.1Y-U1.IO1:gpio', 'U1.GND-U2.GND:ground'] }, 'error', 'logic.level'));
  it('accepts 3.3 V into that buffer, whose inputs follow TTL levels', () => { no({ parts: ['U1=board@r5', 'U2=buffer5@r5'], wires: ['U1.IO1-U2.1A:gpio', 'U1.GND-U2.GND:ground'] }, 'warning', 'logic.level'); });
  const sh = (lv: string, hv: string) => ({ parts: ['U1=board@r5', 'U2=mcu5@r5', 'U3=shifter', 'P1=sbc@r5'], wires: [`P1.${lv}-U3.LV:power`, `P1.${hv}-U3.HV:power`, 'P1.GND-U3.GND:ground', 'P1.GND-U1.GND:ground', 'P1.GND-U2.GND:ground', 'U1.IO1-U3.A1:gpio', 'U2.D1-U3.B1:gpio'] });
  it('accepts a level converter that is wired correctly', () => no(sh('3V3', '5V'), 'error', 'logic.level'));
  it('finds a level converter whose two sides are swapped', () => has(sh('5V', '3V3'), 'error', 'logic.level'));
  it('finds a pull-up to a voltage the pin cannot take', () => { const p = ['U1=sbc@r5', 'U2=i2cdev@r3', 'R1=res']; has({ parts: p, wires: ['U1.GP2-U2.SDA:i2c', 'R1.1-U1.GP2:i2c', 'R1.2-U1.5V:power', 'U1.GND-U2.GND:ground'] }, 'error', 'pull.voltage'); no({ parts: p, wires: ['U1.GP2-U2.SDA:i2c', 'R1.1-U1.GP2:i2c', 'R1.2-U1.3V3:power', 'U1.GND-U2.GND:ground'] }, 'error', 'pull.voltage'); });
  it('accepts a divider that brings 5 V down far enough, and refuses one that does not', () => { /* 5 V x 330 / (330 + 330) = 2.5 V; 5 V x 1000 / (1000 + 100) = 4.5 V */ const o = { parts: ['U1=sbc@r5', 'R1=res', 'R2=res'], wires: ['U1.5V-R1.1:power', 'R1.2-U1.GP4:gpio', 'U1.GP4-R2.1:gpio', 'R2.2-U1.GND:ground'] }; no(o, 'error', 'pull.voltage'); has(o, 'error', 'pull.voltage', (d) => { ohms('R1', 100)(d); ohms('R2', 1000)(d); }); });
  it('finds a button that puts 5 V on a 3.3 V pin when pressed', () => { has({ parts: ['U1=sbc@r5', 'SW1=button'], wires: ['U1.5V-SW1.1:power', 'SW1.2-U1.GP4:gpio'] }, 'error', 'switch.path'); no({ parts: ['U1=sbc@r5', 'SW1=button'], wires: ['U1.GND-SW1.1:ground', 'SW1.2-U1.GP4:gpio'] }, 'error', 'switch.path'); });
  it('finds a button that shorts the supply when pressed', () => has({ parts: ['U1=sbc@r5', 'SW1=button'], wires: ['U1.3V3-SW1.1:power', 'SW1.2-U1.GND:ground'] }, 'error', 'switch.path'));
  it('allows two SPI devices to share MISO when each has its own select line', () => { const o = (cs: string) => ({ parts: ['U1=board@r5', 'S1=spiout', 'S2=spiout'], wires: ['U1.IO2-S1.SCK:spi', 'U1.IO2-S2.SCK:spi', 'U1.IO3-S1.MISO:spi', 'U1.IO3-S2.MISO:spi', 'U1.IO4-S1.CS:spi', `U1.${cs}-S2.CS:spi`, 'U1.GND-S1.GND:ground', 'U1.GND-S2.GND:ground', 'U1.3V3-S1.VCC:power', 'U1.3V3-S2.VCC:power'] }); no(o('IO5'), 'error', 'pin.direction'); has(o('IO4'), 'error', 'spi.select'); });
  it('finds an output wired to ground', () => has({ parts: ['U1=board@r5', 'S1=spiout'], wires: ['S1.MISO-U1.GND:other', 'S1.GND-U1.GND:ground'] }, 'error', 'pin.direction'));
  it('warns about a pin wired straight to ground or to a supply', () => { has({ parts: ['U1=board@r5'], wires: ['U1.IO1-U1.GND:gpio'] }, 'warning', 'pin.direction'); has({ parts: ['U1=board@r5'], wires: ['U1.IO1-U1.3V3:gpio'] }, 'warning', 'pin.direction'); });
  it('is not misled by a wire that is labelled as ground', () => has({ parts: ['U1=mcu5@r5', 'U2=mcu3@r3'], wires: ['U1.D1-U2.IO3:ground', 'U1.GND-U2.GND:ground'] }, 'error', 'logic.level'));
  it('finds a capacitor that is the wrong way round', () => { has({ parts: ['U1=sbc@r5', 'C1=elcap'], wires: ['U1.5V-C1.-:power', 'U1.GND-C1.+:ground'] }, 'error', 'part.polarity'); no({ parts: ['U1=sbc@r5', 'C1=elcap'], wires: ['U1.5V-C1.+:power', 'U1.GND-C1.-:ground'] }, 'error', 'part.polarity'); });
  it('finds a resistor that has to turn too much into heat', () => { /* 5 V squared / 10 ohm = 2.5 W in a quarter-watt part */ const r = make('quarter', 'passive', { name: 'Resistor', ratings: { resistanceOhm: V({ typ: 1000 }), powerW: V({ max: 0.25 }) }, pins: [pin('1', 'passive'), pin('2', 'passive')] }); all.push(r); const o = { parts: ['U1=sbc@r5', 'R1=quarter'], wires: ['U1.5V-R1.1:power', 'U1.GND-R1.2:ground'] }; no(o, 'error', 'resistor.power'); has(o, 'error', 'resistor.power', ohms('R1', 10)); });
  it('calls very weak bus pull-ups weak', () => has({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3', 'R1=res', 'P1=sbc@r5'], wires: ['U1.IO1-U2.RXD:i2c', 'R1.1-U1.IO1:i2c', 'R1.2-P1.3V3:power'] }, 'warning', 'i2c.pullup', ohms('R1', 100_000)));
});
describe('audit: what a clean result means', () => {
  const state = (o: D, rule: string) => run(o).coverage.find((c) => c.rule === rule)!.state;
  it('lists every rule once with what became of it', () => { const r = run({ parts: ['U1=mcu3@r3'] }); expect(r.coverage.map((c) => c.rule).sort()).toEqual([...r.rulesRun].sort()); });
  it('does not call a rule passed when there was nothing to look at', () => { expect(state({ parts: [] }, 'supply.range')).toBe('not applicable'); /* Finding nothing is no pass for this rule since its reviews ended with open findings. */ expect(state({ parts: ['U1=mcu3@r3'] }, 'supply.range')).toBe('not checked'); expect(state({ parts: ['U1=mcu3@r5'] }, 'supply.range')).toBe('error'); expect(state({ parts: ['U1=mystery@r3'] }, 'supply.range')).toBe('unknown'); });
  it('says "not checked" for a part that is on no rail and has no wires', () => expect(state({ parts: ['U1=mcu3'] }, 'supply.range')).toBe('not checked'));
  it('says when a pass rests on an assumed rating', () => { const r = run({ parts: ['U1=guess@r3'] }); expect(r.coverage.find((c) => c.rule === 'supply.range')!.assumed).toContain('U1'); });
  it('never reports a missing figure as a pass', () => { for (const p of EXTRA.concat(PARTS)) { const bare = { ...p, id: `${p.id}-bare`, ratings: {} } as CatalogPart; all.push(bare); if (p.pins.some((x) => x.role === 'power-in') && !['passive', 'connector'].includes(p.family)) expect(state({ parts: [`U1=${bare.id}@r3`] }, 'supply.range'), p.id).not.toBe('passed'); } });
  it('names what no rule looks at', () => { const r = run({ parts: [] }); for (const w of ['inrush', 'noise', 'wire', 'battery', 'temperature']) expect(r.notCovered.join(' ').toLowerCase()).toContain(w); });
});

describe('audit: limits that belong to one pin', () => {
  const cat = ['boards', 'modules', 'power-passives'].flatMap((f) => CatalogFile.parse(JSON.parse(readFileSync(join(import.meta.dirname, '..', 'catalog', `${f}.json`), 'utf8')))); const look = (id: string | undefined) => cat.find((p) => p.id === id);
  const real = (o: D) => runChecks(design(o), look).findings.map((f) => `${f.severity} ${f.rule} ${f.refs.join('+')}`);
  const sh = (id: string, lo: string, hi: string, a: string, b: string) => real({ parts: ['U1=raspberry-pi-5-8gb@r5', `U2=${id}`], wires: [`U1.${a}-U2.${lo}:power`, `U1.${b}-U2.${hi}:power`, 'U1.GND.1-U2.GND:ground'] });
  const pins = look('raspberry-pi-5-8gb')!.pins; const p5 = pins.find((p) => p.volts === 5)!.name; const p3 = pins.find((p) => p.volts === 3.3)!.name;
  it('refuses 5 V on the low side of a TXB0104, which takes 3.6 V, although the high side takes 5.5 V', () => { expect(sh('ti-txb0104pwr', 'VCCA', 'VCCB', p5, p5)).toContain('error supply.range U2'); expect(sh('ti-txb0104pwr', 'VCCA', 'VCCB', p3, p5)).not.toContain('error supply.range U2'); });
  it('refuses a converter whose low side is above its high side', () => expect(sh('adafruit-757', 'LV', 'HV', p5, p3)).toContain('error supply.range U2'));
  it('knows that an ADS1115 input must stay below its own supply', () => { const at = (rail: string) => real({ parts: [`U1=adafruit-1085@${rail}`, 'S1=raspberry-pi-pico@r5'], wires: ['U1.A0-S1.VBUS:analog'] }); expect(at('r3')).toContain('error logic.level U1'); expect(at('r5')).not.toContain('error logic.level U1'); });
  it('does not call a typical pin current a limit', () => { const r = runChecks(design({ parts: ['U1=esp32-devkitc-v4@r5', 'R1=yageo-cfr-25jb-52-330r', 'D1=kingbright-wp7113id'], wires: ['U1.IO4-R1.1:gpio', 'R1.2-D1.A:gpio', 'D1.K-U1.GND:ground'] }), look); expect(r.coverage.find((c) => c.rule === 'led.current')!.assumed.length + r.findings.filter((f) => f.rule === 'pin.exists').length).toBeGreaterThan(0); });
  it('warns close to an absolute maximum', () => { const at = (v: number) => real({ parts: ['PS1=ams1117-3v3-sot223@a'], rails: [{ id: 'a', name: 'A', volts: v, maxMa: 100 }] }); expect(at(14)).toContain('warning supply.range PS1'); expect(at(9)).not.toContain('warning supply.range PS1'); expect(at(16)).toContain('error supply.range PS1'); });
});

describe('audit: an independent second opinion', () => {
  // A deliberately simple model written without looking at the rules: join wires into nets, then ask one question per pin.
  const catalogue = ['boards', 'modules', 'power-passives'].flatMap((f) => CatalogFile.parse(JSON.parse(readFileSync(join(import.meta.dirname, '..', 'catalog', `${f}.json`), 'utf8'))));
  const rand = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  it.each([['invented parts', () => all.filter((p) => p.pins.length && !p.id.endsWith('-bare')), 4000], ['the real catalogue', () => catalogue.filter((p) => p.pins.length), 4000]] as const)('agrees on random designs from %s that every pin above its limit is reported', (_name, from, count) => {
    let hits = 0; const real = from(); const lookup = (id: string | undefined) => real.find((p) => p.id === id);
    for (let n = 1; n <= count; n++) {
      const r = rand(n); const pick = <T>(x: T[]) => x[Math.floor(r() * x.length)]!; const parts = Array.from({ length: 2 + Math.floor(r() * 5) }, (_, i) => ({ ref: `U${i + 1}`, spec: pick(real) }));
      const wires = Array.from({ length: 1 + Math.floor(r() * 8) }, () => { const a = pick(parts); const b = pick(parts); return [a, pick(a.spec.pins).name, b, pick(b.spec.pins).name] as const; }).filter(([a, x, b, y]) => a !== b || x !== y);
      const d = design({ parts: parts.map((p) => `${p.ref}=${p.spec.id}`) }, (doc) => { doc.connections = wires.map(([a, x, b, y], i) => ({ id: `w${i}`, from: { ref: a.ref, pin: x }, to: { ref: b.ref, pin: y }, signal: 'other', status: 'provisional', basis: 'user' })); });
      const rep = runChecks(d, lookup); expect(rep).toEqual(runChecks(structuredClone(d), lookup));
      const net = new Map<string, number>(); wires.forEach(([a, x, b, y], i) => { const k = [`${a.ref}.${x}`, `${b.ref}.${y}`]; const old = k.map((q) => net.get(q)).filter((v) => v !== undefined); k.forEach((q) => net.set(q, i)); for (const [q, v] of net) if (old.includes(v)) net.set(q, i); });
      const pins = [...net].map(([k, id]) => { const [ref, name] = [k.slice(0, k.indexOf('.')), k.slice(k.indexOf('.') + 1)]; const spec = parts.find((p) => p.ref === ref)!.spec; return { ref, id, spec, pin: spec.pins.find((q) => q.name === name)! }; });
      for (const q of pins) {
        if (q.pin.role !== 'signal') continue; const mates = pins.filter((m) => m.id === q.id); const limit = q.spec.ratings.ioMaxV?.max;
        if (limit === undefined || mates.some((m) => m.pin.role === 'ground')) continue; const high = Math.max(...mates.filter((m) => m.pin.role === 'power-out' && m.pin.volts !== undefined).map((m) => m.pin.volts!));
        if (high <= limit + 1e-9) continue; hits++; expect(rep.findings.some((f) => f.severity === 'error' && f.refs.includes(q.ref) && f.rule === 'logic.level'), `design ${n}: ${q.ref} ${q.pin.name}`).toBe(true);
      }
      for (const id of new Set(net.values())) { const m = pins.filter((q) => q.id === id); if (m.some((q) => q.pin.role === 'ground') && m.some((q) => q.pin.role.startsWith('power'))) expect(rep.findings.some((f) => f.rule === 'net.short' && f.severity === 'error')).toBe(true); }
      for (const c of rep.coverage) if (c.state === 'passed') { expect(c.checked).toBeGreaterThan(0); expect(rep.findings.some((f) => f.rule === c.rule && f.severity !== 'info')).toBe(false); }
    }
    expect(hits).toBeGreaterThan(40); // the random designs really contain the mistake
  });
});
