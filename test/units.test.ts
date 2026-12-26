import { describe, expect, it } from 'vitest';
import { add, amps, asV, currentFor, milliamps, minor, mulDiv, parseQuantity, power, scale, showMa, showMoney, showV, showW, si, UnitError, volts, watts } from '../src/core/units.ts';

describe('units', () => {
  it('keeps decimals exact where floating point does not', () => { expect(add(volts(0.1), volts(0.2))).toBe(volts(0.3)); expect(asV(add(volts(0.1), volts(0.2)))).toBe(0.3); });
  it('multiplies volts by amps', () => { expect(power(volts(5), amps(3))).toBe(watts(15)); expect(power(volts(3.3), milliamps(500))).toBe(watts(1.65)); expect(power(volts(5.1), amps(5))).toBe(watts(25.5)); });
  it('divides power by voltage', () => { expect(currentFor(watts(10), volts(5))).toBe(amps(2)); expect(() => currentFor(watts(1), volts(0))).toThrow(); });
  it('does not overflow on large products', () => { expect(mulDiv(9_000_000_000, 9_000_000_000, 9_000_000_000)).toBe(9_000_000_000); });
  it.each([NaN, Infinity, -Infinity, 1e12])('refuses %s volts', (x) => expect(() => volts(x)).toThrow(UnitError));
  it('scales by quantity', () => expect(scale(milliamps(12.5), 4)).toBe(milliamps(50)));
  it('reads quantities as people write them', () => { expect(parseQuantity('4.7k', 'Ω')).toBe(4700); expect(parseQuantity('4k7', 'Ω')).toBe(4700); expect(parseQuantity('100 nF', 'F')).toBeCloseTo(1e-7, 12); expect(parseQuantity('3.3 V', 'V')).toBe(3.3); expect(parseQuantity('500 mA', 'A')).toBe(0.5); });
  it.each(['', 'abc', '5', '5m', '5 A', '1e999', '--3', '5 5'])('refuses "%s" as a voltage', (t) => expect(() => parseQuantity(t, 'V')).toThrow());
  it('prints with a sensible unit', () => { expect(showV(volts(3.3))).toBe('3.3 V'); expect(showMa(milliamps(1500))).toBe('1.5 A'); expect(showMa(milliamps(20))).toBe('20 mA'); expect(showW(watts(0.25))).toBe('250 mW'); expect(si(0.00102, 's')).toBe('1.02 ms'); });
  it('counts money in minor units', () => { expect(minor(0.1) + minor(0.2)).toBe(30); expect(showMoney(12345600, 'INR')).toBe('INR 1,23,456.00'); });
});
