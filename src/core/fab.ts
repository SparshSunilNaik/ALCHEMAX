// How the pieces of an invention are made: which piece, by which method, from what, with which tools, and what to look at afterwards. Nothing here says that a piece can be made. It says what was planned and what is still missing.
import { lowered } from './lowered.ts';
import { z } from 'zod';
import { Basis } from './catalog.ts';
import type { ProjectDoc } from './project.ts';

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/); const Short = z.string().min(1).max(200); const Line = z.string().min(1).max(500);

/** Ways to make a piece. "needs" names the kind of file the method starts from, where there is one. */
export const METHODS = {
  'fdm-print': { name: '3D printing (FDM)', needs: 'mesh', says: 'A printer lays down plastic in layers. Fit depends on your printer, so a small test piece comes first.' },
  'laser-cut': { name: 'Laser-cut panel', needs: 'drawing', says: 'A flat panel is cut from a drawing. The width of the cut depends on the machine and the material.' },
  'hand-cut': { name: 'Hand-cut panel', needs: 'drawing', says: 'A flat panel is marked from a drawing and cut with hand tools.' },
  bought: { name: 'Bought enclosure', needs: null, says: 'A finished box. Its inside size has to be compared with the parts before anything is drilled.' },
  plate: { name: 'Mounting plate', needs: 'drawing', says: 'A flat plate with holes that carries the boards.' },
  modular: { name: 'Modular assembly', needs: null, says: 'Standard pieces such as rails, brackets and spacers that are put together.' },
} as const;
export type Method = keyof typeof METHODS;
export const METHOD_IDS = Object.keys(METHODS) as [Method, ...Method[]];
export const PIECES = { base: 'Enclosure base', lid: 'Lid', panel: 'Panel', plate: 'Mounting plate', bracket: 'Bracket', other: 'Other piece' } as const;
export type Piece = keyof typeof PIECES;
export const HARDWARE = { fastener: 'Fastener', standoff: 'Standoff', cable: 'Cable', consumable: 'Consumable', material: 'Material', other: 'Other hardware' } as const;
export type HardwareKind = keyof typeof HARDWARE;

/** One piece that somebody has to make or buy. */
export const MadePart = z.object({
  id: Id, name: Short, piece: z.enum(Object.keys(PIECES) as [Piece, ...Piece[]]), method: z.enum(METHOD_IDS),
  /** What it is made of, in the owner's words. Absent means that nobody has decided. */ material: z.string().min(1).max(80).optional(),
  qty: z.number().int().min(1).max(999).default(1), tools: z.array(Short).max(20).default([]), consumables: z.array(Short).max(20).default([]),
  /** The exported file it is made from, as the project stores it. */ from: z.string().min(1).max(300).refine((s) => !/^[/\\~]|^[A-Za-z]:|\\|(?:^|\/)\.\.(?:\/|$)|\0/.test(s), 'A file is named by its place inside the project').optional(),
  /** Limits that the owner stated, such as the bed size of a printer. ALCHEMAX adds none. */ constraints: z.array(Line).max(12).default([]),
  /** What to look at on the finished piece. */ inspect: z.array(Line).max(12).default([]),
  note: z.string().max(2000).optional(), basis: Basis.default('unknown'),
}).strict();
export type MadePart = z.infer<typeof MadePart>;
/** Something small that the build needs besides the parts of the circuit. A price is only there when somebody entered one. */
export const Hardware = z.object({
  id: Id, name: Short, kind: z.enum(Object.keys(HARDWARE) as [HardwareKind, ...HardwareKind[]]), qty: z.number().int().min(1).max(9999).default(1),
  unitCost: z.number().finite().min(0).max(1e7).optional(), costBasis: Basis.default('unknown'), supplier: z.string().max(200).optional(), note: z.string().max(2000).optional(), basis: Basis.default('unknown'),
}).strict();
export type Hardware = z.infer<typeof Hardware>;

export const Fab = z.object({ parts: z.array(MadePart).max(40).default([]), hardware: z.array(Hardware).max(120).default([]), notes: z.array(z.string().max(500)).max(50).default([]) }).strict()
  .superRefine((f, ctx) => { for (const k of ['parts', 'hardware'] as const) { const seen = new Set<string>(); f[k].forEach((x, i) => { if (seen.has(x.id)) ctx.addIssue({ code: 'custom', message: `"${x.id}" is used twice`, path: [k, i] }); seen.add(x.id); }); } });
export type Fab = z.infer<typeof Fab>;
export const emptyFab = (): Fab => ({ parts: [], hardware: [], notes: [] });

const Lists = { tools: z.array(Short).max(20).optional(), consumables: z.array(Short).max(20).optional(), constraints: z.array(Line).max(12).optional(), inspect: z.array(Line).max(12).optional() };
/** One operation on this area. It is carried by a proposal and applied only when the owner accepts it. */
export const FabOp = z.discriminatedUnion('do', [
  z.object({ do: z.literal('note'), text: z.string().min(1).max(500) }).strict(),
  z.object({ do: z.literal('part.add'), part: MadePart.omit({ basis: true }) }).strict(),
  z.object({ do: z.literal('part.set'), id: Id, method: z.enum(METHOD_IDS).optional(), /** Null takes the material or the file away. */ material: z.string().min(1).max(80).nullable().optional(), qty: z.number().int().min(1).max(999).optional(), from: z.string().min(1).max(300).nullable().optional(), ...Lists }).strict(),
  z.object({ do: z.literal('part.remove'), id: Id }).strict(),
  z.object({ do: z.literal('hardware.add'), item: Hardware.omit({ basis: true, costBasis: true }) }).strict(),
  z.object({ do: z.literal('hardware.set'), id: Id, qty: z.number().int().min(1).max(9999).optional(), /** Null says that the price is not known after all. */ unitCost: z.number().finite().min(0).max(1e7).nullable().optional(), supplier: z.string().max(200).nullable().optional() }).strict(),
  z.object({ do: z.literal('hardware.remove'), id: Id }).strict(),
]);
export type FabOp = z.infer<typeof FabOp>;

const no = (m: string): never => { throw new Error(m); };
/** A file that a piece is made from has to be one of the project's own, never a path that leads somewhere else. */
const inside = (p: string): void => { if (p.startsWith('/') || /(^|[\\/])\.\.([\\/]|$)/.test(p) || /[\0\\]/.test(p)) no('The file of a piece has to be one that this project exported'); };
/** A price that a program suggests is a guess until the owner says otherwise. */
const priced = (basis: 'ai' | 'calculated' | 'user'): Basis => (basis === 'user' ? 'user' : 'ai');
const cased = (piece: Piece) => piece === 'base' || piece === 'lid' || piece === 'panel';
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
function applyFabAs(d: ProjectDoc, o: FabOp, basis: 'ai' | 'calculated' | 'user', _id: string): void {
  const f = d.fab; const part = (id: string) => f.parts.find((x) => x.id === id) ?? no('That piece is no longer in the fabrication plan'); const hw = (id: string) => f.hardware.find((x) => x.id === id) ?? no('That entry is no longer in the list of hardware');
  switch (o.do) {
    case 'note': if (f.notes.length >= 50) no('The fabrication plan has room for 50 notes'); f.notes.push(o.text); break;
    case 'part.add': { if (f.parts.some((x) => x.id === o.part.id)) no(`The fabrication plan already has a piece "${o.part.id}"`); if (f.parts.length >= 40) no('The fabrication plan has room for 40 pieces'); if (o.part.from) inside(o.part.from); if ((o.part.piece === 'base' || o.part.piece === 'lid') && o.part.method === 'fdm-print' && !d.enclosure) no('This project has no enclosure yet, so there is nothing to print'); f.parts.push({ ...o.part, basis }); break; }
    case 'part.set': { const p = part(o.id); if (o.from) inside(o.from); if (o.method) p.method = o.method; if (o.material === null) delete p.material; else if (o.material) p.material = o.material; if (o.from === null) delete p.from; else if (o.from) p.from = o.from; if (o.qty) p.qty = o.qty; for (const k of ['tools', 'consumables', 'constraints', 'inspect'] as const) if (o[k]) p[k] = o[k]!; p.basis = basis; break; }
    case 'part.remove': part(o.id); f.parts = f.parts.filter((x) => x.id !== o.id); break;
    case 'hardware.add': { if (f.hardware.some((x) => x.id === o.item.id)) no(`The list of hardware already has "${o.item.id}"`); if (f.hardware.length >= 120) no('The list of hardware has room for 120 entries'); f.hardware.push({ ...o.item, costBasis: o.item.unitCost === undefined ? 'unknown' : priced(basis), basis }); break; }
    case 'hardware.set': { const h = hw(o.id); if (o.qty) h.qty = o.qty; if (o.unitCost === null) { delete h.unitCost; h.costBasis = 'unknown'; } else if (o.unitCost !== undefined) { h.unitCost = o.unitCost; h.costBasis = priced(basis); } if (o.supplier === null) delete h.supplier; else if (o.supplier) h.supplier = o.supplier; break; }
    case 'hardware.remove': hw(o.id); f.hardware = f.hardware.filter((x) => x.id !== o.id); break;
  }
}
const nameOf = (doc: ProjectDoc | undefined, id: string) => doc?.fab.parts.find((x) => x.id === id)?.name ?? doc?.fab.hardware.find((x) => x.id === id)?.name ?? id;
const word = (k: string) => (k === 'unitCost' ? 'price' : k === 'qty' ? 'quantity' : k === 'from' ? 'file' : k);
const changed = (o: object) => Object.entries(o).filter(([k, v]) => k !== 'do' && k !== 'id' && v !== undefined).map(([k, v]) => (v === null ? `no ${word(k)}` : k === 'method' ? METHODS[v as Method].name : `${word(k)} ${Array.isArray(v) ? `(${v.length})` : String(v)}`)).join(', ');
/** One line that says what the operation would do. */
export const titleFab = (o: FabOp, doc?: ProjectDoc): string => {
  switch (o.do) {
    case 'note': return o.text;
    case 'part.add': return `Make ${o.part.qty > 1 ? `${o.part.qty} × ` : ''}${o.part.name}: ${METHODS[o.part.method].name}${o.part.material ? `, ${o.part.material}` : ', material not decided'}`;
    case 'part.set': return `${nameOf(doc, o.id)}: ${changed(o) || 'no change'}`;
    case 'part.remove': return `Take ${nameOf(doc, o.id)} out of the fabrication plan`;
    case 'hardware.add': return `${o.item.qty} × ${o.item.name} (${HARDWARE[o.item.kind].toLowerCase()})${o.item.unitCost === undefined ? ', price unknown' : ''}`;
    case 'hardware.set': return `${nameOf(doc, o.id)}: ${changed(o) || 'no change'}`;
    case 'hardware.remove': return `Take ${nameOf(doc, o.id)} out of the list of hardware`;
  }
};
/** What the shape of a printed piece comes from. A plan made for one enclosure says nothing about another. */
const shape = (doc: ProjectDoc) => { const e = doc.enclosure; return e ? { inner: e.inner, walls: [e.wall, e.floor, e.lid, e.fitGap], boards: e.boards.map((b) => [b.id, b.x, b.y, b.l, b.w, b.standoff]), cutouts: e.cutouts.map((c) => [c.id, c.side, c.x, c.y, c.w, c.h]) } : null; };
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesFab = (o: FabOp, doc: ProjectDoc): Record<string, unknown> => {
  const p = (id: string) => doc.fab.parts.find((x) => x.id === id) ?? null; const h = (id: string) => doc.fab.hardware.find((x) => x.id === id) ?? null;
  switch (o.do) {
    case 'note': return {};
    case 'part.add': return { 'the pieces of the fabrication plan': doc.fab.parts.map((x) => x.id).sort(), ...(cased(o.part.piece) ? { 'the enclosure': shape(doc) } : {}) };
    case 'part.set': { const x = p(o.id); return { [`the piece ${o.id}`]: x, ...(x && cased(x.piece) ? { 'the enclosure': shape(doc) } : {}) }; }
    case 'part.remove': return { [`the piece ${o.id}`]: p(o.id) };
    case 'hardware.add': return { 'the list of hardware': doc.fab.hardware.map((x) => x.id).sort() };
    case 'hardware.set': case 'hardware.remove': return { [`the hardware ${o.id}`]: h(o.id) };
  }
};
/** The entries of this area by name, for the record of what an accepted item left behind. A price is listed under its own name, because who stands behind it may change without the item being undone. */
export const entriesFab = (doc: ProjectDoc): [string, object][] => [...doc.fab.parts.map((p): [string, object] => [`parts ${p.id}`, p]), ...doc.fab.hardware.map((h): [string, object] => [`hardware ${h.id}`, { ...h, price: h.unitCost ?? null }]), ['notes', { n: doc.fab.notes.length }]];
/** The entry an operation speaks of, and the fields it sets there. */
export const onFab = (o: FabOp, _doc: ProjectDoc): string | null => (o.do === 'part.set' ? `parts ${o.id}` : o.do === 'hardware.set' ? `hardware ${o.id}` : o.do === 'part.add' ? `parts ${o.part.id}` : o.do === 'hardware.add' ? `hardware ${o.item.id}` : null);
export const setsFab = (o: FabOp): string[] => (o.do === 'part.set' ? Object.entries(o).filter(([k, v]) => k !== 'do' && k !== 'id' && v !== undefined).map(([k]) => k) : o.do === 'hardware.set' ? [...(o.qty ? ['qty'] : []), ...(o.unitCost !== undefined ? ['price'] : []), ...(o.supplier !== undefined ? ['supplier'] : [])] : []);

/** What is known about a design besides its text: its number, what was exported and computed, and what the rules found. */
export interface FabFacts { version: number; evidence: { kind: string; docVersion: number | null; outcome: string }[]; artifacts: { path: string; kind: string }[]; findings: { severity: string; title: string }[] }
export interface PieceState { id: string; name: string; /** "prepared" means that nothing known is missing for a first try. It never means that the piece will come out right. */ state: 'prepared' | 'not yet'; done: string[]; missing: string[]; unverified: string[] }
const guessed = (b: Basis) => b === 'assumption' || b === 'ai' || b === 'unknown';
/** For every piece: what exists, what is missing and what nobody has confirmed. Computed from records only. */
export function fabReadiness(doc: ProjectDoc, facts: FabFacts): { pieces: PieceState[]; says: string[] } {
  const e = doc.enclosure; const geo = facts.evidence.filter((x) => x.kind === 'enclosure'); const fresh = geo.some((x) => x.docVersion === facts.version && x.outcome !== 'fail'); const errors = facts.findings.filter((f) => f.severity === 'error').length;
  const pieces = doc.fab.parts.map((p): PieceState => {
    const done: string[] = []; const missing: string[] = []; const unverified: string[] = []; const m = METHODS[p.method];
    if (p.material) done.push(`Material: ${p.material}`); else missing.push('No material is chosen');
    if ((p.piece === 'base' || p.piece === 'lid') && p.method !== 'bought') {
      if (!e) missing.push('The design has no enclosure');
      else {
        if (fresh) done.push('The solid was computed for the design as it is now'); else missing.push(geo.length ? 'The solid was computed for an older state of the design. Build the enclosure again' : 'No solid was computed yet. Build the enclosure on the Enclosure tab');
        const n = [e.basis, ...e.boards.map((b) => b.basis), ...e.cutouts.map((c) => c.basis)].filter(guessed).length; if (n) unverified.push(`${n} dimension${n === 1 ? ' is a guess' : 's are guesses'}. Measure the real boards`); if (guessed(e.fitGapBasis)) unverified.push('The gap between lid and base is an assumption. It depends on your printer'); if (e.boards.some((b) => b.l === 0 || b.w === 0)) missing.push('A board in the enclosure has no size');
      }
    }
    if (p.method === 'bought') unverified.push('Nobody compared the inside of the bought box with the parts');
    if (m.needs) { if (!p.from) missing.push(`No ${m.needs === 'mesh' ? 'exported solid' : 'drawing'} is named for this piece`); else if (!facts.artifacts.some((a) => a.path === p.from)) missing.push(`The file ${p.from.split('/').pop()} is no longer among the exported files`); else done.push(`Made from ${p.from.split('/').pop()}`); }
    if (!p.inspect.length) missing.push('No inspection step is written down'); else done.push(`${p.inspect.length} inspection step${p.inspect.length === 1 ? '' : 's'}`);
    if (p.method === 'fdm-print' || p.method === 'laser-cut') unverified.push('Whether your machine can make it. ALCHEMAX knows no machine and no tolerance');
    return { id: p.id, name: p.name, state: missing.length ? 'not yet' : 'prepared', done, missing, unverified };
  });
  const says: string[] = []; if (!doc.fab.parts.length) says.push('No piece is planned yet.'); else { const n = pieces.filter((p) => p.state === 'prepared').length; says.push(`${n} of ${pieces.length} piece${pieces.length === 1 ? ' is' : 's are'} prepared for a first try. That is about records, not about whether a piece fits.`); }
  if (errors) says.push(`The rules still find ${errors} error${errors === 1 ? '' : 's'} in the design. Making pieces for a design that changes wastes material.`);
  return { pieces, says };
}
/** Applies it to a copy of the design. Whatever a program changed with it ends as its suggestion, in every mark the changed entries have: that is decided here by comparing before and after, and by no single operation. */
export function applyFab(d: ProjectDoc, o: FabOp, basis: 'ai' | 'calculated' | 'user', id: string): void { const was = basis === 'ai' ? structuredClone({ m: d.fab, e: null }) : null; applyFabAs(d, o, basis, id); if (was) { lowered(was.m, d.fab);  } }
