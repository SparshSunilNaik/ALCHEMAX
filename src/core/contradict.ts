// Values that cannot both be true. Only what means the same is compared: one quantity of one part, or two quantities that physics ties together. Two numbers with the same unit are no reason. Nothing here chooses. Both sides stay as they are, and what rests on them is open until a person has decided.
import type { CatalogPart, Rating, RatingKey } from './catalog.ts';
import type { SheetFact, PinTable } from './datasheet.ts';
import { FACT_NAMES, isRating, type Fact, type FactKey } from './extract.ts';

/** "conditions" is no contradiction: both can be true, each where it was measured. Only one of them can stand in the library all the same. */
export type Kind = 'sources' | 'limits' | 'order' | 'related' | 'conditions';
export interface Conflict { key: FactKey; kind: Kind; facts: string[]; says: string; /** What cannot be concluded while this is open. */ hits: string }
const RESTS: Partial<Record<FactKey, string>> = { supplyV: 'which supply this part may be connected to', logicV: 'whether its signals fit the pins of other parts', ioMaxV: 'whether a signal damages its pins', supplyMa: 'the current budget and how long a battery lasts', recommendedSupplyMa: 'which power supply is strong enough', usbTotalMa: 'what may be plugged into it', gpioMaxMa: 'what a pin may drive', outputV: 'what may be connected to its output', outputMaxMa: 'how much it can feed', dropoutV: 'whether the regulator has enough headroom', thetaJaCW: 'how hot it gets', tjMaxC: 'how hot it may get', forwardV: 'the resistor of the LED', forwardMa: 'the resistor of the LED', tempC: 'where it can be used', dims: 'whether it fits' };
export const rests = (k: FactKey): string => RESTS[k] ?? 'everything that is worked out with it';

type Span = { min?: number | undefined; typ?: number | undefined; max?: number | undefined }; const top = (r: Span) => r.max ?? r.typ ?? r.min; const low = (r: Span) => r.min ?? r.typ ?? r.max;
/** The usual value lies outside the range that stands next to it, or the range runs backwards. */
export const upsideDown = (r: Span): boolean => (r.min !== undefined && r.max !== undefined && r.min > r.max) || (r.typ !== undefined && (r.typ < (r.min ?? -Infinity) || r.typ > (r.max ?? Infinity)));
/** Two quantities of one part where the first can never be more than the second. Each pair says why, and there are no others. */
const TIED: { a: RatingKey; b: RatingKey; of: (r: Span) => number | undefined; than: (r: Span) => number | undefined; why: string }[] = [
  { a: 'logicV', b: 'ioMaxV', of: (r) => r.typ ?? r.min, than: (r) => r.max, why: 'Its own signals would be higher than its pins survive' }, { a: 'supplyMa', b: 'recommendedSupplyMa', of: (r) => r.typ ?? r.min, than: top, why: 'It would draw more than the supply that is recommended for it can give' },
  { a: 'usbTotalMa', b: 'recommendedSupplyMa', of: (r) => r.max ?? r.typ, than: top, why: 'Its USB devices alone could draw more than the supply that is recommended for it can give' }, { a: 'tempC', b: 'tjMaxC', of: (r) => r.max, than: (r) => r.max ?? r.typ, why: 'It would be used where the air is hotter than its chip may get' },
];
const round = (n: number) => Number(n.toPrecision(6)); const words = (r: Span & { text?: string | undefined; unit?: string }) => r.text ?? [r.min !== undefined ? `min ${r.min}` : '', r.typ !== undefined ? `${r.typ}` : '', r.max !== undefined ? `max ${r.max}` : ''].filter(Boolean).join(', ') + (r.unit ? ` ${r.unit}` : '');
const pinOf = (f: Fact) => /(?:^|, )(Pin [^,]+)/.exec(f.conditions)?.[1] ?? ''; const under = (f: Fact) => f.conditions.split(', ').filter((x) => x && !x.startsWith('Pin ') && !x.startsWith('Row ')).join(', ').toLowerCase().replace(/\s+/g, '');

/** Statements of a review that cannot both hold. */
export function conflicts(facts: Fact[]): Conflict[] {
  const out: Conflict[] = []; const open = facts.filter((f) => f.status !== 'rejected' && (isRating(f.key) ? f.text === undefined : f.key === 'dims')); const put = (key: FactKey, kind: Kind, l: Fact[], says: string) => { out.push({ key, kind, facts: [...new Set(l.map((f) => f.id))], says, hits: rests(key) }); };
  for (const key of new Set(open.map((f) => f.key))) {
    const all = open.filter((f) => f.key === key); const name = FACT_NAMES[key]; if (key === 'dims') { /* 85 x 56 and 56 x 85 are one size. */ const size = all.map((f) => { const [a, b, ...h] = (f.text ?? '').split(' x ').map(Number); return [Math.max(a ?? 0, b ?? 0), Math.min(a ?? 0, b ?? 0), ...h]; }); if (size.some((a) => size.some((b) => [0, 1].some((i) => Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 0.6)))) put(key, 'sources', all, `${name}: ${[...new Set(all.map(words))].join(' against ')}`); continue; }
    for (const f of all) if (upsideDown(f)) put(key, 'order', [f], `${name}: ${words(f)}, which is not possible in this order`);
    for (const abs of [true, false]) {
      const list = all.filter((f) => (f.limit === 'absolute') === abs); if (list.length < 2) continue; /* Two pins of one document can have two supplies. Two documents that name the pin differently, or not at all, speak of the same thing until somebody says otherwise. */ const apart = (a: Fact, b: Fact) => a.docId === b.docId && !!pinOf(a) && !!pinOf(b) && pinOf(a) !== pinOf(b); const differ = (a: Fact, b: Fact) => (['min', 'typ', 'max'] as const).some((k) => a[k] !== undefined && b[k] !== undefined && a[k] !== b[k]) || (a.min ?? -Infinity) > (b.max ?? Infinity) || (a.typ !== undefined && (a.typ > (b.max ?? Infinity) || a.typ < (b.min ?? -Infinity)));
      const clash = (a: Fact, b: Fact) => b !== a && !apart(a, b) && (differ(a, b) || differ(b, a)); const against = list.filter((a) => list.some((b) => clash(a, b))); if (!abs) { const two = list.filter((a) => list.some((b) => b !== a && apart(a, b) && (differ(a, b) || differ(b, a)))); if (two.length) put(key, 'conditions', two, `${name}: ${two.map((f) => `${words(f)} at ${f.conditions}`).join(', and ')}`); } if (!against.length) continue; const real = against.filter((a) => against.some((b) => clash(a, b) && !(under(a) && under(b) && under(a) !== under(b))));
      if (real.length) put(key, 'sources', real, `${name}: ${[...new Set(real.map(words))].join(' against ')}`); else put(key, 'conditions', against, `${name}: ${against.map((f) => `${words(f)} at ${f.conditions}`).join(', and ')}`);
    }
    /* What to work with can never lie beyond the point where damage starts. */ for (const w of all.filter((f) => f.limit !== 'absolute')) for (const d of all.filter((f) => f.limit === 'absolute' && (!pinOf(f) || !pinOf(w) || pinOf(f) === pinOf(w)))) { const [hi, lo] = [top(w)!, low(w)!]; if (d.max !== undefined && hi > d.max || d.min !== undefined && lo < d.min) put(key, 'limits', [w, d], `${name}: ${words(w)} to work with, but damage starts at ${words(d)}`); }
  }
  for (const t of TIED) for (const a of open.filter((f) => f.key === t.a && f.limit !== 'absolute')) for (const b of open.filter((f) => f.key === t.b)) { const [x, y] = [t.of(a), t.than(b)]; if (x !== undefined && y !== undefined && x > y) put(t.a, 'related', [a, b], `${t.why}: ${FACT_NAMES[t.a].toLowerCase()} ${words(a)}, ${FACT_NAMES[t.b].toLowerCase()} ${words(b)}`); }
  return out;
}

/** What a printed unit is in volts, amperes, ohms or degrees. A unit that is not here is compared only with itself. */
const BASE: Record<string, [string, number]> = { mv: ['V', 1e-3], v: ['V', 1], vdc: ['V', 1], ua: ['A', 1e-6], 'µa': ['A', 1e-6], 'μa': ['A', 1e-6], ma: ['A', 1e-3], a: ['A', 1], mw: ['W', 1e-3], w: ['W', 1], 'ω': ['Ω', 1], 'kω': ['Ω', 1e3], ohm: ['Ω', 1], '°c': ['°C', 1], '℃': ['°C', 1] };
export const inBase = (unit: string): [string, number] => (/^M/.test(unit.trim()) ? [unit.trim(), 1] : BASE[unit.trim().toLowerCase().replace(/\s/g, '')] ?? [unit.trim(), 1]);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const value = (f: SheetFact) => `${[f.min !== undefined ? `at least ${f.min}` : '', f.typ !== undefined ? `typically ${f.typ}` : '', f.max !== undefined ? `at most ${f.max}` : ''].filter(Boolean).join(', ')} ${f.unit}`;
/** Lines of tables that say different things about the same quantity, also when one prints 0.25 A and the other 200 mA. Both stay, and the owner decides. */
export function sheetConflicts(l: SheetFact[]): { ids: string[]; says: string }[] {
  const out: { ids: string[]; says: string }[] = []; const live = l.filter((f) => f.status !== 'rejected' && !f.unclear && f.text === undefined).map((f) => { const [u, k] = inBase(f.unit); const n = (x: number | undefined) => (x === undefined ? undefined : round(x * k)); return { f, u, min: n(f.min), typ: n(f.typ), max: n(f.max) }; }); const groups = new Map<string, typeof live>(); const put = (k: string, x: (typeof live)[number]) => { const g = groups.get(k); if (g) g.push(x); else groups.set(k, [x]); };
  for (const x of live) put(JSON.stringify([x.f.kind, x.f.limit ?? '', plain(x.f.name), plain(x.f.conditions), x.u]), x); const told = (a: SheetFact, b: SheetFact, how: string) => { if (out.length < 40) out.push({ ids: [a.id, b.id], says: `${a.name}${a.conditions ? ` (${a.conditions})` : ''}: ${value(a)} on ${a.where}, ${how} ${value(b)} on ${b.where}` }); };
  for (const g of groups.values()) g.forEach((a, i) => { if (out.length < 40) for (const b of g.slice(i + 1)) if ((['min', 'typ', 'max'] as const).some((k) => a[k] !== undefined && b[k] !== undefined && a[k] !== b[k])) told(a.f, b.f, 'and'); });
  /* The range to work in against the point where damage starts, for the same quantity by name. */ const limits = new Map<string, typeof live>(); for (const x of live) if (x.f.limit === 'absolute') { const k = `${plain(x.f.name)}|${x.u}`; const g = limits.get(k); if (g) g.push(x); else limits.set(k, [x]); }
  for (const w of live) { if (w.f.limit !== 'recommended') continue; for (const d of limits.get(`${plain(w.f.name)}|${w.u}`) ?? []) if (d.max !== undefined && top(w)! > d.max || d.min !== undefined && low(w)! < d.min) told(w.f, d.f, 'but damage starts at'); }
  return out;
}

const kindOfPin: Record<string, string> = { 'power-in': 'a supply', 'power-out': 'an output of a supply', ground: 'ground', signal: 'a signal', passive: 'a plain contact', nc: 'not connected' };
/** Pin tables of two documents that put different things on the same pin. Tables of different packages are different things and are not compared. */
export function pinConflicts(tables: PinTable[]): { tables: [string, string]; says: string }[] {
  const out: { tables: [string, string]; says: string }[] = []; const packOf = (t: PinTable) => t.package.toLowerCase().replace(/[^a-z0-9]/g, ''); const name = (s: string) => s.toUpperCase().replace(/[^A-Z0-9+/-]/g, '');
  tables.forEach((a, i) => { for (const b of tables.slice(i + 1)) { if (a.docId === b.docId || packOf(a) && packOf(b) && packOf(a) !== packOf(b)) continue; const at = new Map(b.rows.map((r) => [r.pos, r])); /* Without a package on both sides, only tables that describe nearly the same legs are compared. */ const shared = a.rows.filter((r) => at.has(r.pos)).length; if (shared < Math.max(a.rows.length, b.rows.length) * 0.75) continue; const sure = packOf(a) !== '' && packOf(a) === packOf(b); const bad = a.rows.flatMap((r) => { const o = at.get(r.pos); return o && (r.role && o.role ? r.role !== o.role : name(r.name) !== name(o.name)) ? [{ r, o }] : []; }); if (bad.length) out.push({ tables: [a.id, b.id], says: `${bad.slice(0, 4).map(({ r, o }) => `pin ${r.pos} is ${r.name}${r.role ? `, ${kindOfPin[r.role]},` : ''} on ${a.where} and ${o.name}${o.role ? `, ${kindOfPin[o.role]},` : ''} on ${b.where} of the other document`).join('; ')}${bad.length > 4 ? `; and ${bad.length - 4} more` : ''}${sure ? '' : '. One of them does not name its package, so they may be about two packages'}` }); } });
  return out;
}

/** A part whose own record contradicts itself. Until the record is corrected, both values are worth no more than an assumption: they still warn, and nothing can pass because of them. Taking them away altogether would silence a warning. */
export type Settled = CatalogPart & { clash?: { keys: RatingKey[]; says: string; hits: string }[] };
const known = new WeakMap<CatalogPart, Settled>();
export function settle(p: CatalogPart): Settled {
  const had = known.get(p); if (had) return had; if ((p as Settled).clash) return p; const clash: NonNullable<Settled['clash']> = []; const r = p.ratings; const live = (k: RatingKey): Rating | undefined => (r[k] && r[k].basis !== 'unknown' ? r[k] : undefined); const show = (k: RatingKey) => `${FACT_NAMES[k] ?? k} ${words(r[k]!)}`;
  for (const k of Object.keys(r) as RatingKey[]) if (live(k) && upsideDown(r[k]!)) clash.push({ keys: [k], says: `${show(k)}, which is not possible in this order`, hits: rests(k) });
  for (const t of TIED) { const [a, b] = [live(t.a), live(t.b)]; if (!a || !b) continue; const [x, y] = [t.of(a), t.than(b)]; if (x !== undefined && y !== undefined && x > y) clash.push({ keys: [t.a, t.b], says: `${t.why}: ${show(t.a)}, ${show(t.b)}`, hits: `${rests(t.a)}, and ${rests(t.b)}` }); }
  const out: Settled = clash.length ? { ...p, clash, ratings: { ...r, ...Object.fromEntries(clash.flatMap((c) => c.keys).map((k) => [k, { min: r[k]!.min, typ: r[k]!.typ, max: r[k]!.max, ...(r[k]!.limit ? { limit: r[k]!.limit } : {}), basis: 'assumption' as const, note: 'Another value on record excludes this one.' }])) } } : p; known.set(p, out); if (out !== p) known.set(out, out); return out;
}
