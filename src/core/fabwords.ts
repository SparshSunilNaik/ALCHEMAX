// Sentences about making, buying and putting together. A sentence becomes operations for a proposal, an answer from the records, or a question back. What is not understood here is left to the other readers.
import { bom } from './bom.ts';
import type { CatalogPart } from './catalog.ts';
import type { FabOp, Method } from './fab.ts';
import { assemblyOrder } from './fabassembly.ts';
import type { OwnedRow } from './owned.ts';
import type { ProjectDoc } from './project.ts';
import type { ProposalItem } from './proposal.ts';
import { showMoney } from './units.ts';
import type { Lookup } from './wiring.ts';

export type FabAnswer = { ops: FabOp[]; items?: ProposalItem[]; says: string[] } | { ask: string } | null;
/** Materials that are understood by name. Another word is asked back, so that a slip of the keyboard does not become a plan. */
export const MATERIALS: Record<string, string> = { pla: 'PLA', petg: 'PETG', abs: 'ABS', asa: 'ASA', tpu: 'TPU', nylon: 'Nylon', polycarbonate: 'Polycarbonate', acrylic: 'Acrylic', plywood: 'Plywood', mdf: 'MDF', aluminium: 'Aluminium', aluminum: 'Aluminium', cardboard: 'Cardboard' };
const VERBS: [RegExp, Method][] = [[/\b(?:3d[- ]?)?print/i, 'fdm-print'], [/\blaser[- ]?cut/i, 'laser-cut'], [/\b(?:hand[- ]?cut|cut by hand|saw)/i, 'hand-cut']];
const INSPECT = ['Compare the outside size with the drawing, using a calliper', 'Check that every hole is open and round'];

/** Reads one message. `owned` is the shelf, `all` the library for stand-ins. */
export function fabWords(text: string, doc: ProjectDoc, lookup: Lookup, owned: OwnedRow[], o: { projectId?: string; all?: CatalogPart[] } = {}): FabAnswer {
  const t = text.slice(0, 600).trim(); const l = t.toLowerCase();
  // "Print the enclosure in PETG."
  const make = /\b(?:3d[- ]?print|print|laser[- ]?cut|hand[- ]?cut|cut|make)\s+(?:the\s+|my\s+|an?\s+)?(enclosure|case|housing|box|lid|base|panels?)\s+(?:in|from|out of|with|using)\s+([a-z][a-z-]{1,20})\b/i.exec(t);
  if (make) {
    const what = make[1]!.toLowerCase(); const word = make[2]!.toLowerCase(); const material = MATERIALS[word]; const method = VERBS.find(([r]) => r.test(make[0]!))?.[1] ?? (/acrylic|plywood|mdf|cardboard|alumin/.test(word) ? 'laser-cut' : 'fdm-print');
    if (!material) return { ask: `I do not know "${make[2]}" as a material. I know ${[...new Set(Object.values(MATERIALS))].join(', ')}. Which one do you mean?` };
    if (!doc.enclosure) return { ask: 'This design has no enclosure yet, so there is nothing to make. Shall I start with an enclosure?' };
    const pieces = /panel/.test(what) ? (['panel'] as const) : what === 'lid' ? (['lid'] as const) : what === 'base' ? (['base'] as const) : (['base', 'lid'] as const); const ops: FabOp[] = [];
    for (const piece of pieces) { const old = doc.fab.parts.find((p) => p.piece === piece); if (old) ops.push({ do: 'part.set', id: old.id, method, material }); else ops.push({ do: 'part.add', part: { id: `made-${piece}`, name: piece === 'base' ? 'Enclosure base' : piece === 'lid' ? 'Enclosure lid' : 'Panel', piece, method, material, qty: 1, tools: [], consumables: [], constraints: [], inspect: INSPECT } }); }
    return { ops, says: [`${pieces.length === 1 ? 'One piece' : 'Base and lid'} in ${material}, by ${method === 'fdm-print' ? '3D printing' : method === 'laser-cut' ? 'laser cutting' : 'cutting by hand'}. This is a plan. Whether your machine can make it, and whether the parts fit, is not known until you try.`] };
  }
  // "Make this cheaper without sacrificing the display."
  if (/\b(?:cheaper|less expensive|reduce (?:the )?costs?|lower (?:the )?(?:cost|price)|save money|cut (?:the )?costs?)\b/.test(l)) {
    const b = bom(doc, owned, lookup, o); const says: string[] = []; const kept = /\b(?:without (?:sacrificing|losing|changing|giving up|touching)|but keep(?:ing)?|keep(?:ing)?)\s+(?:the\s+|my\s+)?([a-z0-9][a-z0-9 -]{1,40}?)(?=[.,;!?]|$|\s+(?:and|or|but)\b)/i.exec(t)?.[1]?.trim().toLowerCase();
    const words = kept?.split(/\s+/).filter((w) => w.length > 2) ?? []; const guarded = kept ? doc.parts.filter((p) => p.status !== 'rejected' && words.some((w) => `${p.name} ${p.role} ${lookup(p.componentId)?.family ?? ''}`.toLowerCase().includes(w))) : [];
    const known = b.lines.filter((x) => x.total !== null && x.total > 0).sort((x, y) => y.total! - x.total!); const open = b.lines.filter((x) => x.total === null);
    says.push(b.total.says);
    if (known.length) says.push(`By the prices entered, the most money goes into: ${known.slice(0, 3).map((x) => `${x.ref ? `${x.ref} ` : ''}${x.name} (${showMoney(Math.round(x.total! * 100), b.currency)})`).join(', ')}.`); else says.push('No price is entered, so nobody can say which part costs the most.');
    if (open.length) says.push(`${open.length} line${open.length === 1 ? ' has' : 's have'} no price: ${open.slice(0, 6).map((x) => x.ref ?? x.name).join(', ')}${open.length > 6 ? ' and more' : ''}. One of them may cost more than everything that is known.`);
    if (kept) says.push(guarded.length ? `Kept as you said: ${guarded.map((p) => `${p.ref} ${p.name}`).join(', ')}. Nothing below touches ${guarded.length === 1 ? 'it' : 'them'}.` : `I could not tie "${kept}" to a part of this design, so that condition is not proven. Say which part you mean.`);
    const free = known.filter((x) => x.ref && !guarded.some((p) => p.ref === x.ref) && x.alternatives.length).slice(0, 3);
    if (free.length) says.push(`Parts that could be exchanged, with what the library offers in their place: ${free.map((x) => `${x.ref} (${x.alternatives.join(', ')})`).join('; ')}. The library has no prices, so whether one of them is cheaper is for you to find out.`); else says.push('I propose no change: the library has no prices, so I cannot show that another part would be cheaper.');
    const shelf = b.lines.filter((x) => x.group === 'component' && (x.have === 'have' || x.have === 'reserved')); if (shelf.length) says.push(`${shelf.length} component${shelf.length === 1 ? ' is' : 's are'} on your shelf already and cost nothing more.`);
    return { ops: [], says };
  }
  const wantsBom = /\b(?:bill of materials?|bom|parts list|shopping list|procurement)\b/.test(l); const wantsGuide = /\bassembly (?:guide|plan|order|sequence|instructions?|steps?)\b|\bhow (?:do|would|should) i (?:assemble|put (?:it|this) together|build (?:it|this))\b|\border of assembly\b/.test(l);
  const wantsBuy = /\bwhat (?:else )?(?:do|would|will) i (?:still )?(?:need|have) to (?:buy|order|get)\b|\bwhat (?:is|are) (?:still )?missing\b|\bwhat do i still need\b|\bstill (?:need|have) to buy\b/.test(l);
  if (wantsBom || wantsGuide || wantsBuy) {
    const says: string[] = []; let items: ProposalItem[] | undefined;
    if (wantsBom || wantsBuy) { const b = bom(doc, owned, lookup, o); if (!b.lines.length) says.push('The design has no parts yet, so the list is empty.'); else { if (wantsBom) says.push(`The bill of materials has ${b.lines.length} line${b.lines.length === 1 ? '' : 's'}. ${b.total.says} ${b.budget.says}`); const need = b.lines.filter((x) => x.short > 0); says.push(need.length ? `Still to find: ${need.slice(0, 8).map((x) => `${x.short} × ${x.name}${x.have === 'maybe' ? ' (you may have it)' : ''}`).join(', ')}${need.length > 8 ? `, and ${need.length - 8} more` : ''}.` : 'Everything on the list is on your shelf.'); if (!owned.length) says.push('Your list of owned parts is empty, so everything counts as missing.'); says.push('Prices and stock are never looked up. The Fabrication page has the list and a worksheet to fill in while you ask shops.'); } }
    if (wantsGuide) { const a = assemblyOrder(doc, lookup); says.push(...a.says); if (a.items.length) items = a.items; }
    return { ops: [], ...(items ? { items } : {}), says };
  }
  return null;
}
