// The bill of materials: everything a build needs, what of it is on the shelf, and what it costs as far as anybody has said. No price, stock or availability is ever filled in by ALCHEMAX.
import type { Basis, CatalogPart } from './catalog.ts';
import { HARDWARE, METHODS, type HardwareKind } from './fab.ts';
import { HAVE, needs, type Have, type OwnedRow } from './owned.ts';
import type { ProjectDoc } from './project.ts';
import { alternatives } from './replace.ts';
import { showMoney } from './units.ts';
import type { Lookup } from './wiring.ts';

export type BomGroup = 'component' | HardwareKind;
export const BOM_GROUPS: Record<BomGroup, string> = { component: 'Component', ...HARDWARE };
export interface BomLine {
  key: string; group: BomGroup; ref: string | null; name: string;
  /** The exact part number, or null while nobody has chosen the exact part. */ variant: string | null; maker: string | null; qty: number;
  /** Whether it is on the shelf. Null for things the list of owned parts does not cover. */ have: Have | null; /** How many still have to be found. */ short: number; haveWhy: string;
  /** Price of one, in the currency of the design. Null means that nobody has said one. */ unit: number | null; costBasis: Basis; /** Who stands behind the price, in words. */ priceFrom: string; total: number | null;
  /** Where the facts about the part come from. */ evidence: string | null; /** Library parts that could stand in. Whether they are cheaper or to be had is not known. */ alternatives: string[]; note: string;
}
export interface Bom { currency: string; lines: BomLine[]; total: { /** Sum of the known prices, in hundredths. */ knownMinor: number; /** Lines without any price. */ unknown: number; /** Lines whose price is a guess. */ guessed: number; says: string }; budget: { amount: number | null; state: 'none' | 'over' | 'open' | 'within'; says: string }; missing: number; says: string[] }

const PRICE_WORDS: Record<Basis, string> = { verified: 'From a linked document', reported: 'Stated by a shop', user: 'Entered by you', calculated: 'Calculated', assumption: 'An assumption', ai: 'Suggested by an AI program, not checked', unknown: 'Nobody knows where it is from' };
const guess = (b: Basis) => b === 'assumption' || b === 'ai' || b === 'unknown';
const round = (n: number) => Math.round(n * 100);

/** Builds the list from the design, the fabrication plan and the shelf. `all` is the library, for stand-ins; without it none are named. */
export function bom(doc: ProjectDoc, owned: OwnedRow[], lookup: Lookup, o: { projectId?: string; all?: CatalogPart[] } = {}): Bom {
  const c = doc.budget.currency; const lines: BomLine[] = []; const parts = doc.parts.filter((p) => p.status !== 'rejected'); const shelf = new Map(needs(doc, o.projectId ?? '', owned, lookup).map((n) => [n.ref, n]));
  for (const p of parts) {
    const spec = lookup(p.componentId); const n = shelf.get(p.ref); const quote = p.unitCost === undefined ? undefined : (p.quotes ?? []).find((q) => q.currency === c && q.unitCost === p.unitCost);
    lines.push({ key: p.ref, group: 'component', ref: p.ref, name: spec?.name ?? p.name, variant: spec ? spec.mpn : null, maker: spec?.manufacturer ?? null, qty: p.qty, have: n?.state ?? null, short: n?.short ?? p.qty, haveWhy: n?.why ?? '',
      unit: p.unitCost ?? null, costBasis: p.unitCost === undefined ? 'unknown' : p.costBasis, priceFrom: p.unitCost === undefined ? 'Unknown' : quote ? `Quoted by ${quote.supplier}${quote.date ? ` on ${quote.date}` : ''}` : PRICE_WORDS[p.costBasis], total: p.unitCost === undefined ? null : p.unitCost * p.qty,
      evidence: spec?.datasheetUrl ?? spec?.sourceUrl ?? null, alternatives: spec && o.all ? alternatives(doc, p.ref, o.all, lookup, 3).map((a) => a.name) : [], note: spec ? '' : 'The exact part is not chosen, so its number, pins and price are open.' });
  }
  // One wire for each connection between two parts. How long, how thick and with which plugs is not in the design.
  const live = new Set(parts.map((p) => p.ref)); const wires = doc.connections.filter((x) => live.has(x.from.ref) && live.has(x.to.ref) && x.from.ref !== x.to.ref).length;
  const extra = (key: string, group: HardwareKind, name: string, qty: number, note: string, unit: number | null = null, basis: Basis = 'unknown', from = 'Unknown') => lines.push({ key, group, ref: null, name, variant: null, maker: null, qty, have: null, short: qty, haveWhy: '', unit, costBasis: basis, priceFrom: from, total: unit === null ? null : unit * qty, evidence: null, alternatives: [], note });
  if (wires && !doc.fab.hardware.some((h) => h.kind === 'cable')) extra('wires', 'cable', 'Wires between the parts', wires, 'Counted from the connections of the design. Length, thickness and plugs are not in the design.');
  const holes = doc.enclosure?.boards.reduce((s, b) => s + b.holes.length, 0) ?? 0; const sizes = [...new Set(doc.enclosure?.boards.filter((b) => b.holes.length && b.holeD > 0).map((b) => b.holeD) ?? [])];
  if (holes && !doc.fab.hardware.some((h) => h.kind === 'fastener')) extra('mount-screws', 'fastener', `Screws for the board mounts${sizes.length ? `, for ${sizes.join(' and ')} mm holes` : ''}`, holes, 'One for each mounting hole of the enclosure. Thread and length are not in the design, so choose them against the real standoff.');
  for (const m of doc.fab.parts) extra(`made-${m.id}`, 'material', `${m.material ?? 'Material not chosen'} for ${m.name}`, m.qty, `${METHODS[m.method].name}. How much material one piece takes is not known here.`);
  for (const h of doc.fab.hardware) extra(`hw-${h.id}`, h.kind, h.name, h.qty, h.note ?? '', h.unitCost ?? null, h.unitCost === undefined ? 'unknown' : h.costBasis, /* Only a price that a person or a shop stands behind is called a quote. */ h.unitCost === undefined ? 'Unknown' : h.supplier && (h.costBasis === 'user' || h.costBasis === 'reported' || h.costBasis === 'verified') ? `Quoted by ${h.supplier}` : PRICE_WORDS[h.costBasis]);
  const known = lines.filter((l) => l.total !== null); const knownMinor = known.reduce((s, l) => s + round(l.unit!) * l.qty, 0); const unknown = lines.length - known.length; const guessed = known.filter((l) => guess(l.costBasis)).length;
  const sum = showMoney(knownMinor, c); const open = `${unknown} price${unknown === 1 ? '' : 's'} unknown`; const amount = doc.budget.amount ?? null;
  const total = { knownMinor, unknown, guessed, says: !lines.length ? 'Nothing is on the list yet.' : unknown ? `At least ${sum}, with ${open}${guessed ? `, and ${guessed} of the known ones a guess` : ''}.` : `${sum} by the prices entered${guessed ? `, ${guessed} of them a guess` : ''}.` };
  const state = amount === null ? 'none' : knownMinor > round(amount) ? 'over' : unknown ? 'open' : 'within';
  const budget = { amount, state, says: state === 'none' ? 'No budget is set for this design.' : state === 'over' ? `Over the budget of ${showMoney(round(amount!), c)} by at least ${showMoney(knownMinor - round(amount!), c)}${unknown ? `, with ${open}` : ''}.` : state === 'open' ? `At least ${sum} of ${showMoney(round(amount!), c)}, with ${open}. Nobody can say yet whether it fits.` : `${sum} of ${showMoney(round(amount!), c)}. Within the budget by the prices entered${guessed ? `, of which ${guessed} ${guessed === 1 ? 'is a guess' : 'are guesses'}` : ''}.` } as const;
  const missing = lines.filter((l) => l.group === 'component' && l.short > 0).length; const says = [total.says, budget.says, ...(owned.length ? [missing ? `${missing} component${missing === 1 ? ' is' : 's are'} not on your shelf, or not for certain.` : parts.length ? 'Every component is on your shelf.' : ''] : parts.length ? ['Your list of owned parts is empty, so every component counts as missing.'] : [])].filter(Boolean);
  return { currency: c, lines, total, budget, missing, says };
}

/** A cell that starts with one of these is a formula to a spreadsheet, so it gets a leading apostrophe. Numbers that ALCHEMAX computed are passed as numbers and stay as they are. */
export const cell = (x: string | number | null | undefined): string => { const s = String(x ?? ''); const safe = typeof x === 'string' && /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
const csv = (rows: (string | number | null | undefined)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n');
const shelfWord = (l: BomLine) => (l.have ? HAVE[l.have] : '');
/** The whole list as a table. Unknown prices are empty cells, never a zero. */
export function bomCsv(b: Bom): string {
  return csv([['Group', 'Ref', 'Item', 'Part number', 'Maker', 'Quantity', 'On your shelf', 'Still to find', 'Unit price', 'Currency', 'Line total', 'Price from', 'Source of the facts', 'Could stand in', 'Note'],
    ...b.lines.map((l) => [BOM_GROUPS[l.group], l.ref, l.name, l.variant ?? 'not chosen', l.maker, l.qty, shelfWord(l), l.short, l.unit, l.unit === null ? '' : b.currency, l.total === null ? null : Math.round(l.total * 100) / 100, l.priceFrom, l.evidence, l.alternatives.join('; '), l.note]),
    ['', '', b.total.says], ['', '', b.budget.says]]);
}
/** What still has to be found, with empty columns for the owner to fill in while asking shops. Nothing here was looked up. */
export function worksheetCsv(b: Bom): string {
  return csv([['Group', 'Ref', 'Item', 'Part number', 'To find', 'Supplier', 'Quoted unit price', 'Currency', 'Quote date', 'Link', 'In stock (you checked)', 'Ordered', 'Received', 'Note'],
    ...b.lines.filter((l) => l.short > 0).map((l) => [BOM_GROUPS[l.group], l.ref, l.name, l.variant ?? 'not chosen', l.short, '', '', '', '', '', '', '', '', l.note])]);
}
