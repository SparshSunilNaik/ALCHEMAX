// Unit-safe arithmetic. Budget quantities are held as integer micro-units (µV, µA, µW), so sums are exact.
declare const unit: unique symbol;
export type Micro<U extends string> = number & { readonly [unit]: U };
export type MicroV = Micro<'V'>;
export type MicroA = Micro<'A'>;
export type MicroW = Micro<'W'>;

export class UnitError extends Error {}

const LIMIT = 1e9; // one billion base units is far outside anything this tool should be asked about

function toMicro(value: number, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new UnitError(`${what} is not a finite number`);
  if (Math.abs(value) > LIMIT) throw new UnitError(`${what} is out of range`);
  const m = Math.round(value * 1e6);
  if (!Number.isSafeInteger(m)) throw new UnitError(`${what} is too large to represent exactly`);
  return m;
}
export const volts = (v: number) => toMicro(v, 'voltage') as MicroV;
export const amps = (a: number) => toMicro(a, 'current') as MicroA;
export const milliamps = (ma: number) => {
  if (typeof ma !== 'number' || !Number.isFinite(ma)) throw new UnitError('current is not a finite number');
  return toMicro(ma / 1000, 'current') as MicroA;
};
export const watts = (w: number) => toMicro(w, 'power') as MicroW;

export function add<U extends string>(...xs: Micro<U>[]): Micro<U> {
  let t = 0;
  for (const x of xs) t += x;
  if (!Number.isSafeInteger(t)) throw new UnitError('sum overflows');
  return t as Micro<U>;
}
export function scale<U extends string>(x: Micro<U>, n: number): Micro<U> {
  if (!Number.isInteger(n) || n < 0) throw new UnitError('quantity must be a whole number');
  const r = x * n;
  if (!Number.isSafeInteger(r)) throw new UnitError('product overflows');
  return r as Micro<U>;
}
/** Rounded integer division of a*b/c without intermediate overflow. */
export function mulDiv(a: number, b: number, c: number): number {
  if (c === 0) throw new UnitError('division by zero');
  const n = BigInt(a) * BigInt(b);
  const d = BigInt(c);
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  const r = Number(neg ? -q : q);
  if (!Number.isSafeInteger(r)) throw new UnitError('result overflows');
  return r;
}
/** P = V × I */
export const power = (v: MicroV, i: MicroA) => mulDiv(v, i, 1_000_000) as MicroW;
/** I = P / V */
export const currentFor = (p: MicroW, v: MicroV) => mulDiv(p, 1_000_000, v) as MicroA;

export const asV = (x: MicroV) => x / 1e6;
export const asMa = (x: MicroA) => x / 1e3;
export const asW = (x: MicroW) => x / 1e6;

const trim = (n: number, d: number) => String(Number(n.toFixed(d)));
export const showV = (x: MicroV) => `${trim(asV(x), 3)} V`;
export const showMa = (x: MicroA) => (Math.abs(x) >= 1e6 ? `${trim(x / 1e6, 3)} A` : `${trim(asMa(x), 2)} mA`);
export const showW = (x: MicroW) => (Math.abs(x) >= 1e6 ? `${trim(asW(x), 3)} W` : `${trim(x / 1e3, 2)} mW`);

/** Money as integer minor units (paise, cents). */
export function minor(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) throw new UnitError('amount is out of range');
  return Math.round(amount * 100);
}
export const showMoney = (m: number, currency: string) => `${currency} ${(m / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PREFIX: Record<string, number> = { p: -12, n: -9, u: -6, µ: -6, μ: -6, m: -3, '': 0, k: 3, K: 3, M: 6, G: 9 };
const SYMBOL = { V: ['V'], A: ['A'], W: ['W'], Ω: ['Ω', 'Ω', 'ohm', 'ohms', 'R', ''], F: ['F'], Hz: ['Hz'], s: ['s'], H: ['H'] } as const;
export type Unit = keyof typeof SYMBOL;

/** Parses "3.3 V", "250mA", "4k7", "100 nF". Rejects a missing or wrong unit. */
export function parseQuantity(text: string, unit: Unit): number {
  const t = text.trim();
  if (unit === 'Ω') {
    const m = /^(\d+)([RkKM])(\d+)$/.exec(t); // 4k7 notation
    if (m) return Number(`${m[1]}.${m[3]}e${m[2] === 'R' ? 0 : PREFIX[m[2]!]}`);
  }
  const m = /^([+-]?\d+(?:\.\d+)?)\s*([a-zA-ZµμΩΩ]*)$/.exec(t);
  if (!m) throw new UnitError(`"${text}" is not a quantity`);
  const suffix = m[2]!;
  for (const sym of SYMBOL[unit]) {
    if (!suffix.endsWith(sym)) continue;
    const prefix = suffix.slice(0, suffix.length - sym.length);
    if (sym === '' && prefix === '' && unit !== 'Ω') continue;
    if (prefix in PREFIX) {
      const v = Number(`${m[1]}e${PREFIX[prefix]}`);
      if (!Number.isFinite(v)) throw new UnitError(`"${text}" is out of range`);
      return v;
    }
  }
  throw new UnitError(`"${text}" is not in ${unit === 'Ω' ? 'ohms' : unit}`);
}

/** Engineering notation for display. */
export function si(value: number, unit: string, digits = 3): string {
  if (value === 0) return `0 ${unit}`;
  if (!Number.isFinite(value)) return 'n/a';
  const exp = Math.max(-12, Math.min(9, Math.floor(Math.log10(Math.abs(value)) / 3) * 3));
  const p = { '-12': 'p', '-9': 'n', '-6': 'µ', '-3': 'm', '0': '', '3': 'k', '6': 'M', '9': 'G' }[String(exp)] ?? '';
  return `${Number((value / 10 ** exp).toPrecision(digits))} ${p}${unit}`;
}
