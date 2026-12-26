// What can be measured, in which units, and how a reading is compared with what was expected.
import { z } from 'zod';

export const QUANTITIES = {
  voltage: { name: 'Voltage', units: ['V', 'mV'] }, current: { name: 'Current', units: ['mA', 'A', 'µA'] }, resistance: { name: 'Resistance', units: ['Ω', 'kΩ', 'MΩ'] },
  power: { name: 'Power', units: ['W', 'mW'] }, temperature: { name: 'Temperature', units: ['°C'] }, length: { name: 'Dimension', units: ['mm'] },
  time: { name: 'Time', units: ['s', 'ms', 'µs'] }, frequency: { name: 'Frequency', units: ['Hz', 'kHz'] }, count: { name: 'Count', units: ['count'] },
  serial: { name: 'Serial output', units: ['text'] }, function: { name: 'Function test', units: ['pass/fail'] },
} as const;
export type Quantity = keyof typeof QUANTITIES;
export const QUANTITY_IDS = Object.keys(QUANTITIES) as [Quantity, ...Quantity[]];
export const UNITS = [...new Set(QUANTITY_IDS.flatMap((q) => [...QUANTITIES[q].units]))] as [string, ...string[]];
export const quantityOf = (unit: string): Quantity => QUANTITY_IDS.find((q) => (QUANTITIES[q].units as readonly string[]).includes(unit)) ?? 'count';

/** Factor to the first unit of the same quantity. */
const FACTOR: Record<string, number> = { mV: 1e-3, A: 1e3, 'µA': 1e-3, 'kΩ': 1e3, 'MΩ': 1e6, mW: 1e-3, ms: 1e-3, 'µs': 1e-6, kHz: 1e3 };
export function convert(value: number, from: string, to: string): number | null { if (from === to) return value; if (quantityOf(from) !== quantityOf(to)) return null; return (value * (FACTOR[from] ?? 1)) / (FACTOR[to] ?? 1); }

export const SOURCES = { reported: 'Reported by you', imported: 'Imported from an instrument' } as const;
export const EXPECTED_FROM = { specification: 'Manufacturer specification', calculated: 'Calculated value', simulated: 'Simulated value', requirement: 'Your requirement', other: 'Other' } as const;
export type ExpectedFrom = keyof typeof EXPECTED_FROM;
export const ExpectedFrom = z.enum(Object.keys(EXPECTED_FROM) as [ExpectedFrom, ...ExpectedFrom[]]);

/** A reading that an assembly step asks for. */
export const MeasureGoal = z.object({ id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/), what: z.string().min(1).max(200), unit: z.enum(UNITS), expected: z.number().finite().optional(), tolerance: z.number().finite().min(0).optional(), from: ExpectedFrom.optional() }).strict();
export type MeasureGoal = z.infer<typeof MeasureGoal>;

export type Verdict = 'pass' | 'fail' | 'unclear' | 'recorded';
export const VERDICTS: Record<Verdict, string> = { pass: 'Within tolerance', fail: 'Outside tolerance', unclear: 'Too close to tell', recorded: 'Recorded, nothing to compare' };
/**
 * Compares a reading with an expectation. A tolerance has to be stated: without one there is no verdict.
 * With an uncertainty u, a reading passes only if it would pass anywhere inside ±u, and fails only if it would fail everywhere inside it.
 */
export function judge(value: number, expected?: number | null, tolerance?: number | null, uncertainty?: number | null): Verdict {
  if (expected == null || tolerance == null) return 'recorded';
  const eps = (Math.abs(expected) + Math.abs(tolerance)) * 1e-9; const off = Math.abs(value - expected); const u = uncertainty ?? 0;
  return off + u <= tolerance + eps ? 'pass' : off - u > tolerance + eps ? 'fail' : 'unclear';
}
export function deviation(value: number, expected: number | null | undefined): { by: number; percent: number | null } | null { if (expected == null) return null; const by = value - expected; return { by, percent: expected === 0 ? null : (by / Math.abs(expected)) * 100 }; }

/** Reads "name,value,unit[,uncertainty]" lines exported from an instrument. Anything unclear is refused, never guessed. */
export function parseReadings(text: string): { rows: { name: string; value: number; unit: string; uncertainty?: number }[]; errors: string[] } {
  const rows: { name: string; value: number; unit: string; uncertainty?: number }[] = []; const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || (i === 0 && /value/i.test(line) && /unit/i.test(line))) return;
    if (rows.length >= 500) { if (errors.at(-1) !== 'Only the first 500 readings can be imported at once') errors.push('Only the first 500 readings can be imported at once'); return; }
    const c = line.split(line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',').map((x) => x.trim()); const at = `Line ${i + 1}`;
    if (c.length < 3) { errors.push(`${at} needs a name, a value and a unit`); return; }
    const value = c[1] === '' ? NaN : Number(c[1]); const unit = c[2]!.replace(/^u(?=[AsV]$)/, 'µ').replace(/^(k|M)?ohms?$/i, (_m, k: string | undefined) => `${k ?? ''}Ω`);
    if (!c[0]) errors.push(`${at} has no name`); else if (!Number.isFinite(value)) errors.push(`${at}: "${c[1]!.slice(0, 20)}" is not a number`); else if (!UNITS.includes(unit) || ['text', 'pass/fail'].includes(unit)) errors.push(`${at}: the unit "${c[2]!.slice(0, 12)}" is not known`);
    else { const u = c[3] ? Number(c[3]) : undefined; if (u !== undefined && (!Number.isFinite(u) || u < 0)) { errors.push(`${at}: the uncertainty is not a number`); return; } rows.push({ name: c[0]!.slice(0, 200), value, unit, ...(u !== undefined ? { uncertainty: u } : {}) }); }
  });
  return { rows, errors };
}
