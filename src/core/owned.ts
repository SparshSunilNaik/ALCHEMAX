// Parts the owner really has at home. Being part of a design never means that a part is on the shelf, so nothing here is filled in from projects.
import { z } from 'zod';
import type { CatalogPart } from './catalog.ts';
import { ambiguity, names, VARIANT_FAMILIES, type VariantFamily } from './identity.ts';
import type { ProjectDoc } from './project.ts';
import { alternatives, type Alternative } from './replace.ts';
import type { Lookup } from './wiring.ts';

export const CONDITIONS = { new: 'New', works: 'Used, works', untested: 'Not tested', broken: 'Broken', unknown: 'Not known' } as const;
export type Condition = keyof typeof CONDITIONS;
const T = (n: number) => z.string().trim().max(n);
export const OwnedDoc = z.object({
  name: T(200).min(1),
  /** The library part it is. Only set when the exact model is known. */
  componentId: z.string().max(80).optional(),
  /** Set while the owner cannot tell which member of a family it is, for example "raspberry-pi-3". */
  family: z.string().max(60).optional(),
  quantity: z.number().int().min(0).max(100000), condition: z.enum(Object.keys(CONDITIONS) as [Condition, ...Condition[]]),
  /** False when it is lent out, promised or cannot be found. */
  atHand: z.boolean(), place: T(200).optional(),
  bought: z.object({ from: T(200).optional(), on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), price: z.number().finite().min(0).max(1e9).optional(), currency: z.string().regex(/^[A-Z]{3}$/).optional() }).strict().optional(),
  note: T(4000).optional(),
  documents: z.array(z.object({ title: T(200).min(1), url: z.string().max(2000).regex(/^https?:\/\/[^\s]+$/) }).strict()).max(20),
  /** What the owner measured on this very piece. */
  readings: z.array(z.object({ what: T(200).min(1), value: z.number().finite(), unit: T(20), how: T(400).optional(), on: z.string().max(40) }).strict()).max(100),
  uses: z.array(z.object({ projectId: z.string().max(60), ref: z.string().max(12), quantity: z.number().int().min(1).max(100000), since: z.string().max(40) }).strict()).max(200),
}).strict().refine((d) => !(d.componentId && d.family), { message: 'The exact model is either known or not', path: ['family'] });
export type OwnedDoc = z.infer<typeof OwnedDoc>;
export interface OwnedRow { id: string; version: number; created: string; updated: string; doc: OwnedDoc }

export const blankOwned = (name: string): OwnedDoc => ({ name, quantity: 1, condition: 'unknown', atHand: true, documents: [], readings: [], uses: [] });
export const used = (d: OwnedDoc) => d.uses.reduce((n, u) => n + u.quantity, 0);
/** How many can still be used. Broken and absent pieces do not count. */
export const free = (d: OwnedDoc) => (d.atHand && d.condition !== 'broken' ? Math.max(0, d.quantity - used(d)) : 0);
export const familyOf = (d: OwnedDoc): VariantFamily | null => VARIANT_FAMILIES.find((f) => f.id === d.family) ?? null;

export type Match = { kind: 'exact'; part: CatalogPart } | { kind: 'which'; family: VariantFamily } | { kind: 'none' };
/** What a typed name stands for. An exact library part, a family to choose from, or something the library does not know. */
export function identify(raw: string, parts: CatalogPart[]): Match {
  const text = raw.slice(0, 200);
  const f = ambiguity(text); if (f) return { kind: 'which', family: f };
  const t = text.trim().toLowerCase(); const hit = parts.filter((p) => p.mpn.toLowerCase() === t || p.name.toLowerCase() === t); if (hit.length === 1) return { kind: 'exact', part: hit[0]! };
  const by = parts.filter((p) => names(p.name, text) && names(text, p.name)); return by.length === 1 ? { kind: 'exact', part: by[0]! } : { kind: 'none' };
}

export type Have = 'reserved' | 'have' | 'some' | 'maybe' | 'other' | 'missing';
export const HAVE: Record<Have, string> = { reserved: 'Set aside for this', have: 'You have it', some: 'Too few', maybe: 'Perhaps', other: 'Set aside, but the design changed', missing: 'Not on your list' };
export interface Need { ref: string; name: string; quantity: number; state: Have; itemId: string | null; why: string; short: number }
/** Goes through the parts of a design and says which of them are on the shelf. "Perhaps" is never counted as a yes. */
export function needs(doc: ProjectDoc, projectId: string, items: OwnedRow[], lookup: Lookup): Need[] {
  const left = new Map(items.map((i) => [i.id, free(i.doc)]));
  return doc.parts.filter((p) => p.status !== 'rejected').map((p): Need => {
    const row = (state: Have, item: OwnedRow | null, why: string, short: number): Need => ({ ref: p.ref, name: p.name, quantity: p.qty, state, itemId: item?.id ?? null, why, short });
    const mine = items.flatMap((i) => i.doc.uses.filter((u) => u.projectId === projectId && u.ref === p.ref).map((u) => ({ i, u }))); const ok = mine.filter(({ i }) => i.doc.componentId && i.doc.componentId === p.componentId); const n = ok.reduce((s, x) => s + x.u.quantity, 0);
    if (mine.length && !ok.length) return row('other', mine[0]!.i, `${mine[0]!.i.doc.name} is set aside for ${p.ref}, but the design asks for ${lookup(p.componentId)?.name ?? p.name}.`, p.qty);
    const bad = ok.find(({ i }) => i.doc.condition === 'broken' || !i.doc.atHand); if (bad) return row('missing', bad.i, `${bad.i.doc.name} is set aside for this, but it is ${bad.i.doc.atHand ? 'broken' : 'not at hand'}.`, p.qty);
    if (n >= p.qty) return row('reserved', ok[0]!.i, `${n} set aside.`, 0);
    if (p.componentId) { const same = items.filter((i) => i.doc.componentId === p.componentId && left.get(i.id)! > 0); const have = n + same.reduce((s, i) => s + left.get(i.id)!, 0); if (same.length) { let want = p.qty - n; for (const i of same) { const take = Math.min(want, left.get(i.id)!); left.set(i.id, left.get(i.id)! - take); want -= take; } return row(have >= p.qty ? 'have' : 'some', same[0]!, have >= p.qty ? `${same[0]!.doc.place ? `Kept in ${same[0]!.doc.place}. ` : ''}${same[0]!.doc.condition === 'untested' || same[0]!.doc.condition === 'unknown' ? 'Nobody has tested it yet.' : ''}`.trim() : `${have} of ${p.qty}.`, Math.max(0, p.qty - have)); } if (n) return row('some', ok[0]!.i, `${n} of ${p.qty}.`, p.qty - n); }
    const label = lookup(p.componentId)?.name ?? p.name; const perhaps = items.find((i) => i.doc.family && left.get(i.id)! > 0 && familyOf(i.doc)?.options.some((o) => names(label, o.name))); if (perhaps) return row('maybe', perhaps, `You have a ${perhaps.doc.name}, but not yet settled which one.`, p.qty);
    return row('missing', null, '', p.qty);
  });
}
export interface StandIn { ref: string; name: string; itemId: string; owned: string; exact: boolean; report: Alternative | null; /** Members of the family it could be. */ options: string[] }
/** Things on the shelf that could take the place of a part. Each still has to pass the full comparison before it goes into the design. */
export function standIns(doc: ProjectDoc, items: OwnedRow[], parts: CatalogPart[], lookup: Lookup): StandIn[] {
  const ready = items.filter((i) => free(i.doc) > 0); const known = parts.filter((p) => ready.some((i) => i.doc.componentId === p.id)); const out: StandIn[] = [];
  for (const p of doc.parts) {
    if (p.status === 'rejected' || !p.componentId) continue; const old = lookup(p.componentId); if (!old) continue;
    for (const a of alternatives(doc, p.ref, known, lookup, 5)) { const i = ready.find((x) => x.doc.componentId === a.id)!; out.push({ ref: p.ref, name: p.name, itemId: i.id, owned: i.doc.name, exact: true, report: a, options: [] }); }
    if (old.family === 'raspberry-pi' && old.interfaces.includes('gpio')) for (const i of ready) { const f = familyOf(i.doc); const board = (id: string | undefined) => !!id && /^raspberry-pi-(\d|zero)/.test(id); if (f && board(f.id)) out.push({ ref: p.ref, name: p.name, itemId: i.id, owned: i.doc.name, exact: false, report: null, options: f.options.map((o) => o.name) });
      // The model is settled, but nobody has read its documents yet, so there is nothing to compare.
      else if (!i.doc.componentId && !names(old.name, i.doc.name)) { const g = VARIANT_FAMILIES.find((x) => board(x.id) && x.options.some((o) => names(i.doc.name, o.name))); if (g) out.push({ ref: p.ref, name: p.name, itemId: i.id, owned: i.doc.name, exact: true, report: null, options: [] }); } }
  }
  return out.slice(0, 60);
}

const COLS = ['name', 'part number', 'quantity', 'condition', 'at hand', 'place', 'bought from', 'bought on', 'price', 'currency', 'note'] as const;
// A cell that starts like a formula would run in a spreadsheet, so it is written as text.
const cell = (v: unknown) => { const s = String(v ?? ''); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function toCsv(items: OwnedRow[], lookup: Lookup): string { return [COLS.join(','), ...items.map(({ doc: d }) => [d.name, lookup(d.componentId)?.mpn, d.quantity, CONDITIONS[d.condition], d.atHand ? 'yes' : 'no', d.place, d.bought?.from, d.bought?.on, d.bought?.price, d.bought?.currency, d.note].map(cell).join(','))].join('\r\n') + '\r\n'; }
export function csvRows(text: string): string[][] {
  const out: string[][] = []; let row: string[] = []; let cur = ''; let q = false; const head = text.slice(0, text.search(/[\r\n]|$/)); const sep = head.split(';').length > head.split(',').length ? ';' : head.split('\t').length > head.split(',').length ? '\t' : ',';
  for (let i = 0; i < text.length; i++) { const c = text[i]!; if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"' && !cur) q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); if (row.some((x) => x.trim())) out.push(row); row = []; cur = ''; if (out.length > 1001) break; } else cur += c; }
  row.push(cur); if (row.some((x) => x.trim())) out.push(row); return out;
}
export interface Incoming { doc: OwnedDoc; note: string }
/** Reads a list from a spreadsheet or an earlier export. Only an exact name or part number is linked to the library. Nothing is stored here. */
export function readList(text: string, parts: CatalogPart[]): { items: Incoming[]; problems: string[] } {
  const items: Incoming[] = []; const problems: string[] = []; const t = text.replace(/^\uFEFF/, '');
  const settle = (d: OwnedDoc, code = ''): Incoming => { const { componentId: _c, family: _f, ...rest } = d; const m = code ? identify(code, parts) : { kind: 'none' as const }; const r = m.kind === 'exact' ? m : identify(d.name, parts); return r.kind === 'exact' ? { doc: { ...rest, componentId: r.part.id }, note: `Known as ${r.part.name}` } : r.kind === 'which' ? { doc: { ...rest, family: r.family.id }, note: `Which ${r.family.title} it is stays open` } : { doc: rest, note: 'Not in the library' }; };
  if (/^\s*[{[]/.test(t)) {
    let j: unknown; try { j = JSON.parse(t); } catch { return { items, problems: ['This is not a complete JSON file.'] }; } const list = Array.isArray(j) ? j : (j as { items?: unknown }).items; if (!Array.isArray(list)) return { items, problems: ['No list of parts was found in this file.'] };
    // Uses belong to projects on the computer that wrote the file.
    for (const [i, x] of list.slice(0, 1000).entries()) { const r = OwnedDoc.safeParse({ ...(x as object), uses: [] }); if (r.success) items.push(r.data.componentId && parts.some((p) => p.id === r.data.componentId) ? { doc: r.data, note: 'Known in the library' } : settle(r.data)); else problems.push(`Entry ${i + 1}: ${r.error.issues[0]?.message ?? 'not readable'}`); } return { items, problems };
  }
  const rows = csvRows(t); const head = (rows[0] ?? []).map((x) => x.trim().toLowerCase()); const col = (...n: string[]) => head.findIndex((h) => n.includes(h)); const at = { name: col('name', 'part', 'item', 'component', 'description'), mpn: col('part number', 'mpn', 'manufacturer part number'), qty: col('quantity', 'qty', 'count', 'amount'), cond: col('condition', 'state'), hand: col('at hand', 'available'), place: col('place', 'location', 'storage', 'where'), from: col('bought from', 'shop', 'supplier', 'vendor'), on: col('bought on', 'date'), price: col('price', 'unit price'), cur: col('currency'), note: col('note', 'notes', 'comment') };
  if (at.name < 0 && at.mpn < 0) return { items, problems: ['The first line has to name the columns, and one of them has to be "name" or "part number".'] };
  for (const [i, r] of rows.slice(1, 1001).entries()) {
    const g = (k: number) => { const v = (k < 0 ? '' : r[k] ?? '').slice(0, 2000).trim(); return /^'[=+\-@]/.test(v) ? v.slice(1) : v; }; const line = `Line ${i + 2}`; const name = g(at.name) || g(at.mpn); if (!name) { problems.push(`${line}: no name`); continue; }
    const n = g(at.qty) === '' ? 1 : Number(g(at.qty)); if (!Number.isInteger(n) || n < 0) { problems.push(`${line}: "${g(at.qty).slice(0, 20)}" is not a whole number`); continue; }
    const c = g(at.cond).toLowerCase(); const cond = (Object.keys(CONDITIONS) as Condition[]).find((k) => k === c || CONDITIONS[k].toLowerCase() === c) ?? 'unknown'; const price = g(at.price) === '' ? NaN : Number(g(at.price)); const cur = g(at.cur).toUpperCase(); const on = g(at.on); const day = /^\d{4}-\d{2}-\d{2}$/.test(on);
    const bought = { ...(g(at.from) ? { from: g(at.from) } : {}), ...(day ? { on } : {}), ...(Number.isFinite(price) && price >= 0 ? { price } : {}), ...(/^[A-Z]{3}$/.test(cur) ? { currency: cur } : {}) }; if (on && !day) problems.push(`${line}: the date "${on.slice(0, 20)}" was left out. Write it as 2026-12-31.`);
    const d = OwnedDoc.safeParse({ ...blankOwned(name), quantity: n, condition: cond, atHand: !/^(no|false|0|lent)$/i.test(g(at.hand)), ...(g(at.place) ? { place: g(at.place) } : {}), ...(Object.keys(bought).length ? { bought } : {}), ...(g(at.note) ? { note: g(at.note) } : {}) }); if (d.success) items.push(settle(d.data, g(at.mpn))); else problems.push(`${line}: ${d.error.issues[0]?.message ?? 'not readable'}`);
  }
  if (rows.length > 1001) problems.push('Only the first 1000 lines are read.'); return { items, problems };
}
