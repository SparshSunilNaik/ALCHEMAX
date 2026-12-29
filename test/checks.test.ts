import { describe, expect, it } from 'vitest';
import { check, design, found, lookup } from './kit.ts';
import { RULES, runChecks } from '../src/core/checks.ts';

const good = { parts: ['U1=mcu3@r3', 'U2=i2cdev@r3'], wires: ['U1.3V3-U2.VCC:power', 'U1.GND-U2.GND:ground', 'U1.IO1-U2.SDA:i2c', 'U1.IO2-U2.SCL:i2c'] };
const sev = (o: Parameters<typeof check>[0], rule: string, t?: Parameters<typeof check>[1]) => found(check(o, t), rule).map((f) => f.severity);

describe('electrical rules', () => {
  it('accepts a correct I2C circuit', () => { const r = check(good); expect(r.findings.filter((f) => f.severity === 'error' || f.severity === 'warning')).toEqual([]); expect(r.rulesRun.sort()).toEqual(Object.keys(RULES).sort()); });
  it('is deterministic', () => { const d = design(good); expect(runChecks(d, lookup)).toEqual(runChecks(structuredClone(d), lookup)); });
  it('reports over-voltage with its numbers', () => { const [f] = found(check({ parts: ['U1=mcu3@r5'] }), 'supply.range'); expect(f!.severity).toBe('error'); expect(f!.calc).toBe('5 V > 3.6 V'); expect(f!.assumptions.length).toBeGreaterThan(0); expect(f!.inputs[1]!.basis).toBe('verified'); });
  it('reports under-voltage', () => expect(sev({ parts: ['U1=mcu5@r3'] }, 'supply.range')).toEqual(['error']));
  it.each([[3.6, []], [3.601, ['error']], [3, []], [2.999, ['error']]])('treats limits as inclusive at %s V', (v, want) => expect(sev({ parts: ['U1=mcu3@a'], rails: [{ id: 'a', name: 'A bench supply', volts: v, maxMa: 1000 }] }, 'supply.range')).toEqual(want));
  it('says unknown when a rating is not documented', () => expect(sev({ parts: ['U1=mystery@r3'] }, 'supply.range')).toEqual(['unknown']));
  it('says unknown for a part without an exact variant', () => { expect(sev({ parts: ['U1='] }, 'part.identity')).toEqual(['unknown']); expect(sev({ parts: ['U1=nope'] }, 'part.identity')).toEqual(['unknown']); });
  it('finds a supply shorted to ground', () => expect(sev({ parts: ['U1=mcu3', 'U2=i2cdev'], wires: ['U1.3V3-U2.GND:power'] }, 'net.short')).toEqual(['error']));
  it('finds a short that runs through several wires', () => expect(sev({ parts: ['U1=mcu3', 'U2=i2cdev', 'U3=i2cdev'], wires: ['U1.3V3-U2.VCC:power', 'U2.VCC-U3.VCC:power', 'U3.VCC-U1.GND:ground'] }, 'net.short')).toEqual(['error']));
  it('finds a pin that does not exist', () => expect(sev({ parts: ['U1=mcu3', 'U2=i2cdev'], wires: ['U1.IO99-U2.SDA:i2c'] }, 'pin.exists')).toContain('error'));
  it('finds a pin used for two things', () => expect(sev({ ...good, parts: [...good.parts, 'D1=led'], wires: [...good.wires, 'U1.IO1-D1.A:gpio'] }, 'pin.conflict')).toContain('error'));
  it('warns about boot pins and refuses reserved ones', () => { expect(sev({ parts: ['U1=mcu3', 'R1=res'], wires: ['U1.BOOT-R1.1:gpio'] }, 'pin.restricted')).toEqual(['warning']); expect(sev({ parts: ['U1=mcu3', 'R1=res'], wires: ['U1.FLASH-R1.1:gpio'] }, 'pin.restricted')).toEqual(['error']); });
  it('finds 5 V logic on a 3.3 V input', () => { const f = found(check({ parts: ['U1=mcu5@r5', 'U2=mcu3@r3'], wires: ['U1.D1-U2.IO3:gpio', 'U1.GND-U2.GND:ground'] }), 'logic.level'); expect(f[0]!.severity).toBe('error'); expect(f[0]!.title).toMatch(/U1 drives U2/); });
  it('finds a supply wired straight to a signal pin', () => {
    const f = found(check({ parts: ['U1=mcu5@r5', 'U2=mcu3@r3'], wires: ['U1.5V-U2.IO3:gpio', 'U1.GND-U2.GND:ground'] }), 'logic.level'); expect(f).toHaveLength(1); expect(f[0]).toMatchObject({ severity: 'error', title: 'U2 IO3 is wired to 5 V', calc: '5 V > 3.6 V' });
    expect(found(check({ parts: ['U2=mcu3@r3', 'D1=spidev@r3'], wires: ['U2.3V3-D1.CS:gpio', 'U2.GND-D1.GND:ground'] }), 'logic.level')).toEqual([]); // tying an input high at its own supply is fine
  });
  it('accepts equal logic levels', () => expect(sev(good, 'logic.level')).toEqual([]));
  it('needs an ADC pin for analog signals', () => { expect(sev({ parts: ['U1=mcu5', 'S1=mystery'], wires: ['S1.OUT-U1.D1:analog'] }, 'analog.interface')).toEqual(['error']); expect(sev({ parts: ['U1=mcu5', 'S1=mystery'], wires: ['S1.OUT-U1.A0:analog'] }, 'analog.interface')).toEqual([]); });
  it('finds two I2C devices on one address and offers another', () => { const f = found(check({ parts: [...good.parts, 'U3=i2cdev@r3'], wires: [...good.wires, 'U1.IO1-U3.SDA:i2c', 'U1.IO2-U3.SCL:i2c', 'U1.GND-U3.GND:ground', 'U1.3V3-U3.VCC:power'] }), 'i2c.address').filter((x) => x.severity === 'error'); expect(f).toHaveLength(1); expect(f[0]!.title).toContain('0x40'); expect(JSON.stringify(f[0])).toContain('0x41'); });
  it('accepts the second device once it is moved', () => expect(found(check({ parts: [...good.parts, 'U3=i2cdev@r3'], wires: [...good.wires, 'U1.IO1-U3.SDA:i2c', 'U1.IO2-U3.SCL:i2c', 'U1.GND-U3.GND:ground', 'U1.3V3-U3.VCC:power'] }, (d) => { d.parts[2]!.i2cAddress = 0x41; }), 'i2c.address').filter((f) => f.severity === 'error')).toEqual([]));
  it('points out a second board that can run the same bus, once', () => { const f = found(check({ parts: [...good.parts, 'U9=mcu3@r3'], wires: [...good.wires, 'U9.IO1-U2.SDA:i2c', 'U9.IO2-U2.SCL:i2c', 'U9.GND-U1.GND:ground'] }), 'i2c.control'); expect(f).toHaveLength(1); expect(f[0]).toMatchObject({ severity: 'warning', refs: ['U1', 'U9'], title: 'U1 and U9 can both run this I2C bus' }); expect(f[0]!.connections.length).toBe(4); expect(found(check(good), 'i2c.control')).toEqual([]); });
  it('takes two boards that only talk to each other as a decision to make', () => { const f = found(check({ parts: ['U1=mcu3@r3', 'U9=mcu3@r3'], wires: ['U9.IO1-U1.IO1:i2c', 'U9.IO2-U1.IO2:i2c', 'U9.GND-U1.GND:ground'] }), 'i2c.control'); expect(f.map((x) => x.severity)).toEqual(['info']); });
  it('refuses an address the part cannot take', () => expect(sev(good, 'i2c.address', (d) => { d.parts[1]!.i2cAddress = 0x50; })).toContain('error'));
  it('finds SDA joined to SCL', () => expect(sev({ parts: ['U1=i2cdev', 'U2=i2cdev'], wires: ['U1.SDA-U2.SCL:i2c'] }, 'i2c.lines')).toEqual(['error']));
  it('misses no pull-up', () => { expect(sev({ parts: ['U1=mcu3', 'U2=mcu3'], wires: ['U1.IO1-U2.IO1:i2c'] }, 'i2c.pullup')).toEqual(['warning']); expect(sev(good, 'i2c.pullup')).toEqual([]); });
  it('needs a chip select for each SPI device', () => {
    const p = ['U1=mcu3', 'DS1=spidev', 'DS2=spidev']; const sck = ['U1.IO1-DS1.SCK:spi', 'U1.IO1-DS2.SCK:spi'];
    expect(sev({ parts: p, wires: [...sck, 'U1.IO2-DS1.CS:spi', 'U1.IO2-DS2.CS:spi'] }, 'spi.select')).toEqual(['error']);
    expect(sev({ parts: p, wires: [...sck, 'U1.IO2-DS1.CS:spi'] }, 'spi.select')).toEqual(['error']);
    expect(sev({ parts: p, wires: [...sck, 'U1.IO2-DS1.CS:spi', 'U1.IO3-DS2.CS:spi'] }, 'spi.select')).toEqual([]);
  });
  it('finds TX wired to TX', () => { expect(sev({ parts: ['U1=mcu3', 'U2=uartdev'], wires: ['U1.TX-U2.TXD:uart'] }, 'uart.cross')).toEqual(['error']); expect(sev({ parts: ['U1=uartdev', 'U2=uartdev'], wires: ['U1.TXD-U2.TXD:uart'] }, 'uart.cross')).toEqual(['error']); expect(sev({ parts: ['U1=mcu3', 'U2=uartdev'], wires: ['U1.TX-U2.RXD:uart'] }, 'uart.cross')).toEqual([]); });
  it('needs a resistor for an LED', () => { const w = ['U1.GND-D1.K:ground']; expect(sev({ parts: ['U1=mcu3', 'D1=led'], wires: ['U1.IO3-D1.A:gpio', ...w] }, 'led.resistor')).toEqual(['error']); expect(sev({ parts: ['U1=mcu3', 'D1=led', 'R1=res'], wires: ['U1.IO3-R1.1:gpio', 'R1.2-D1.A:gpio', ...w] }, 'led.resistor')).toEqual([]); });
  it('refuses a motor on a GPIO pin', () => expect(sev({ parts: ['U1=mcu3', 'M1=motor'], wires: ['U1.IO3-M1.M+:gpio'] }, 'gpio.load')).toContain('error'));
  it('finds a missing common ground', () => expect(sev({ parts: ['U1=mcu3', 'U2=uartdev'], wires: ['U1.TX-U2.RXD:uart'] }, 'ground.common')).toContain('error'));
  it('finds crossed connector pins', () => expect(sev({ parts: ['J1=conn', 'J2=conn'], wires: ['J1.1-J2.2:other'] }, 'connector.pins')).toEqual(['warning']));
  it('ignores rejected parts', () => expect(sev({ parts: ['U1=mcu3@r5'] }, 'supply.range', (d) => { d.parts[0]!.status = 'rejected'; })).toEqual([]));
  it('gives every finding an explanation and a unique id', () => { const r = check({ parts: ['U1=mcu3@r5', 'U2=', 'M1=motor', 'D1=led'], wires: ['U1.IO3-M1.M+:gpio', 'U1.BOOT-D1.A:gpio', 'U1.GND-D1.K:ground'] }); expect(new Set(r.findings.map((f) => f.id)).size).toBe(r.findings.length); for (const f of r.findings) { expect(f.explain.length).toBeGreaterThan(10); expect(f.rule in RULES).toBe(true); } });
  it('handles an empty project', () => expect(check({ parts: [] }).findings).toEqual([]));
});

describe('regulators', () => {
  const reg = (vin: number, load: number, x: object = {}) => ({ parts: ['PS1=ldo', 'U1=mcu3@out'], rails: [{ id: 'in', name: 'Input', volts: vin, maxMa: 2000 }, { id: 'out', name: 'Output', volts: 3.3, source: 'regulator', inputRailId: 'in', partRef: 'PS1', conversion: 'linear', ...x }], load });
  const run = (vin: number, load: number) => check(reg(vin, load), (d) => { d.parts[1]!.typMa = load; d.parts[1]!.peakMa = load; d.parts[1]!.currentBasis = 'user'; });
  it('works out junction temperature', () => { const f = found(run(5, 400), 'regulator.heat'); /* 1.7 V x 0.4 A = 0.68 W, 40 + 68 = 108 C */ expect(f[0]!.severity).toBe('warning'); expect(f[0]!.explain).toContain('108'); });
  it('calls it an error past the junction limit', () => expect(found(run(9, 400), 'regulator.heat')[0]!.severity).toBe('error'));
  it('is quiet for a small load', () => expect(found(run(5, 20), 'regulator.heat')).toEqual([]));
  it('finds too little headroom', () => { expect(found(run(4.1, 20), 'regulator.headroom')[0]!.severity).toBe('error'); expect(found(run(4.3, 20), 'regulator.headroom')).toEqual([]); expect(found(run(3, 20), 'regulator.headroom')[0]!.title).toMatch(/cannot be made/); });
  it('finds a rail that is overloaded or close to it', () => { expect(found(run(5, 501), 'power.budget').some((f) => f.severity === 'error')).toBe(true); expect(found(run(5, 401), 'power.budget').map((f) => f.severity)).toContain('warning'); expect(found(run(5, 400), 'power.budget')).toEqual([]); });
});
