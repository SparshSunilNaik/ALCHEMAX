// Structured proposals. An AI client, a local model or a rule describes a change as data; nothing happens until the owner accepts single items.
import { z } from 'zod';
import type { Lookup } from './wiring.ts';
import { pinsOf } from './wiring.ts';
import { everyFinding, runChecks } from './checks.ts';
import { judge, stops, type Stop, type VerdictKind } from './verdict.ts';
import { diffDocs, diffFindings, shortDiff, type Change, type FindingDiff } from './diff.ts';
import { stands, undone } from './trace.ts';
import { applyMech, MechOp, titleMech } from './mech.ts';
import { applyLab, LabOp, titleLab } from './lab.ts';
import { applyFab, FabOp, titleFab } from './fab.ts';
import { boardFor, FRAMEWORK_INFO } from './firmware.ts';
import { Annotation, CheckItem, Connection, Framework, Milestone, PinPoint, ProjectDoc, Rail, Requirement, Risk, SIGNALS, Step } from './project.ts';

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/); const Ref = z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/); const T = (n: number) => z.string().min(1).max(n);
const Mm = z.number().finite().min(0).max(2000);
/** The operations that the tool proposal_create has known since 1.0. Its form never changes, so a new operation goes into the list after this one. */
const FIRST = [
  z.object({ op: z.literal('requirement.add'), text: T(2000), kind: Requirement.shape.kind.default('functional'), priority: Requirement.shape.priority.default('should'), note: z.string().max(2000).optional() }).strict(),
  z.object({ op: z.literal('requirement.edit'), id: Id, text: T(2000) }).strict(),
  z.object({ op: z.literal('part.add'), ref: Ref, componentId: z.string().max(64), role: z.string().max(200).default(''), qty: z.number().int().min(1).max(999).default(1), railId: Id.optional() }).strict(),
  z.object({ op: z.literal('part.set'), ref: Ref, componentId: z.string().max(64).optional(), railId: Id.nullable().optional(), qty: z.number().int().min(1).max(999).optional() }).strict(),
  z.object({ op: z.literal('part.reject'), ref: Ref }).strict(),
  z.object({ op: z.literal('part.replace'), ref: Ref, componentId: z.string().max(64), /** What becomes of each wire of the old part. A wire that is not listed stops the item. */ keep: z.array(z.object({ id: Id, pin: T(40) }).strict()).max(200).default([]), drop: z.array(Id).max(200).default([]) }).strict(),
  z.object({ op: z.literal('rail.set'), id: Id, maxMa: z.number().finite().min(0).max(1e5).nullable(), note: z.string().max(500).optional() }).strict(),
  z.object({ op: z.literal('envelope.part'), id: Id.nullable(), componentId: z.string().max(64), item: T(200) }).strict(),
  z.object({ op: z.literal('envelope.remove'), id: Id }).strict(),
  z.object({ op: z.literal('enclosure.unmount'), id: Id }).strict(),
  z.object({ op: z.literal('enclosure.board'), id: Id, componentId: z.string().max(64) }).strict(),
  z.object({ op: z.literal('block.set'), id: Id, label: T(200) }).strict(),
  z.object({ op: z.literal('link.remove'), id: Id }).strict(),
  z.object({ op: z.literal('check.reopen'), id: Id, note: z.string().max(500).default('') }).strict(),
  z.object({ op: z.literal('step.reopen'), id: Id, note: z.string().max(500).default(''), without: z.array(Ref).max(40).default([]) }).strict(),
  z.object({ op: z.literal('firmware.set'), board: T(80) }).strict(),
  z.object({ op: z.literal('connection.add'), from: PinPoint, to: PinPoint, signal: z.enum(SIGNALS), net: z.string().max(40).optional(), note: z.string().max(500).optional() }).strict(),
  z.object({ op: z.literal('connection.remove'), id: Id }).strict(),
  z.object({ op: z.literal('rail.add'), id: Id, name: T(200), volts: z.number().finite().min(-60).max(60), maxMa: z.number().finite().min(0).max(1e5).optional(), source: Rail.shape.source.default('external'), inputRailId: Id.optional(), partRef: Ref.optional(), conversion: z.enum(['none', 'linear', 'switching']).default('none') }).strict(),
  z.object({ op: z.literal('check.add'), text: T(2000), method: CheckItem.shape.method, expected: z.string().max(500).optional() }).strict(),
  z.object({ op: z.literal('step.add'), step: Step.omit({ done: true, basis: true }) }).strict(),
  z.object({ op: z.literal('stage.add'), stage: Milestone.omit({ status: true, basis: true }) }).strict(),
  z.object({ op: z.literal('risk.add'), title: T(200), area: Risk.shape.area, likelihood: z.number().int().min(1).max(5), impact: z.number().int().min(1).max(5), mitigation: z.string().max(2000).default('') }).strict(),
  z.object({ op: z.literal('question.add'), text: T(2000), note: z.string().max(2000).optional() }).strict(),
  z.object({ op: z.literal('assumption.add'), area: z.enum(['electrical', 'software', 'mechanical']), text: T(2000), note: z.string().max(2000).optional() }).strict(),
  z.object({ op: z.literal('reference.add'), title: T(200), url: z.string().max(600).regex(/^https?:\/\/[^\s]+$/, 'Give a web address') }).strict(),
  z.object({ op: z.literal('note.add'), kind: Annotation.shape.kind.default('note'), text: T(2000), ref: Ref.optional() }).strict(),
  z.object({ op: z.literal('enclosure.set'), l: Mm.optional(), w: Mm.optional(), h: Mm.optional(), wall: z.number().min(0.8).max(20).optional(), floor: z.number().min(0.8).max(20).optional(), lid: z.number().min(0.8).max(20).optional(), fitGap: z.number().min(0).max(3).optional() }).strict(),
  z.object({ op: z.literal('firmware.file'), path: T(240), text: z.string().max(100_000), /** Checksum of the file this replaces. Null means it must not exist yet. */ replaces: z.string().length(64).nullable().default(null) }).strict(),
] as const;
export const Op = z.discriminatedUnion('op', [...FIRST,
  z.object({ op: z.literal('connection.set'), id: Id, signal: z.enum(SIGNALS).optional(), /** Null takes the name or the note away. */ net: z.string().max(40).nullable().optional(), note: z.string().max(500).nullable().optional() }).strict(),
  /* Added in 1.4 to 1.7. Each area describes its own operations. */ z.object({ op: z.literal('mech.do'), do: MechOp }).strict(), z.object({ op: z.literal('lab.do'), do: LabOp }).strict(), z.object({ op: z.literal('fab.do'), do: FabOp }).strict(),
  /* Added in 1.9.0-dev.3. */ /** A part of which nobody knows the exact model yet. It gets a name and nothing else: no pins, no limits and no size, and a question stays open for it. */ z.object({ op: z.literal('part.open'), ref: Ref, name: z.string().trim().min(2).max(120).regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+$/u, 'Write the name in one line, without invisible characters'), role: z.string().max(200).default(''), qty: z.number().int().min(1).max(999).default(1), railId: Id.optional(), /** How the owner can find out which one it is. */ tell: z.string().trim().max(500).optional() }).strict(),
  /** What the build may cost. Null takes the limit away. */ z.object({ op: z.literal('budget.set'), amount: z.number().finite().positive().max(1e9).nullable(), currency: z.string().regex(/^[A-Z]{3}$/, 'Use a code of three letters, such as INR').optional() }).strict(),
  /** Which framework the firmware is built with. Files are items of their own. */ z.object({ op: z.literal('firmware.setup'), framework: Framework }).strict(),
]);
export type Op = z.infer<typeof Op>;
/** Decisions are kept by the name of an item. A name that every object has already, such as "constructor", would look decided from the start. */
const ItemId = Id.refine((x) => !(x in {}), 'This name is reserved. Choose another one.');
const itemOf = <T extends z.ZodType>(op: T) => z.object({ id: ItemId, op, why: z.string().max(1000).default(''), /** Items without which this one would leave a wrong record, such as the wires of a part that leaves. */ needs: z.array(Id).max(120).optional() }).strict();
export const ProposalItem = itemOf(Op);
export type ProposalItem = z.infer<typeof ProposalItem>;
const inputOf = <T extends z.ZodType<{ id: string; needs?: string[] | undefined }>>(item: T) => z.object({ title: T(200), reason: z.string().max(4000).default(''), items: z.array(item).min(1).max(120) }).strict().superRefine((p, c) => { const seen = new Set<string>(); p.items.forEach((x, i) => { if (seen.has(x.id)) c.addIssue({ code: 'custom', message: `"${x.id}" is used twice`, path: ['items', i, 'id'] }); seen.add(x.id); }); p.items.forEach((x, i) => { if (x.needs?.some((n) => n === x.id || !seen.has(n))) c.addIssue({ code: 'custom', message: `"${x.id}" needs an item that is not here`, path: ['items', i, 'needs'] }); }); });
export const ProposalInput = inputOf(ProposalItem);
/** What proposal_create takes, unchanged. */
export const FirstProposalInput = inputOf(itemOf(z.discriminatedUnion('op', FIRST)));
export type ProposalInput = z.infer<typeof ProposalInput>;
export type ProposalSource = 'rules' | 'model' | 'client' | 'owner';
/** What an accepted item is marked with. The owner's own words stay the owner's. */
export type Origin = 'ai' | 'calculated' | 'user';
export const originOf = (source: ProposalSource, /** Who asked for it. What an AI program chose stays its choice, also when the rules worked out the rest. */ actor?: string): Origin => (actor === 'mcp' ? 'ai' : source === 'rules' ? 'calculated' : source === 'owner' ? 'user' : 'ai');
export type ItemState = 'open' | 'accepted' | 'rejected';

/** A size belongs to one part of the library. An entry with another name says whose size it is. */
const called = (item: string, name: string): string => { /* Whole words, so that "P7" is not found in "P70". */ const f = (s: string) => ` ${s.toLowerCase().replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, ' ').trim()} `; const cut = name.slice(0, 90); return f(item).includes(f(name)) || f(name).startsWith(f(item).replace(/board $/, '')) && f(item).length > 7 ? item : `${item.slice(0, 200 - cut.length - 13)} (size of ${cut})`; };
export const OP_NAMES: Record<Op['op'], string> = { 'mech.do': 'Mechanical change', 'lab.do': 'Plan for the bench', 'fab.do': 'Fabrication plan', 'requirement.add': 'New requirement', 'requirement.edit': 'Changed requirement', 'part.add': 'New part', 'part.set': 'Changed part', 'part.reject': 'Part to leave out', 'part.replace': 'Replacement', 'rail.set': 'Changed supply rail', 'envelope.part': 'Dimensions', 'enclosure.board': 'Board mount', 'envelope.remove': 'Dimensions to remove', 'enclosure.unmount': 'Mount to remove', 'block.set': 'Name in the architecture', 'link.remove': 'Line to remove', 'check.reopen': 'Check to repeat', 'step.reopen': 'Step to read again', 'firmware.set': 'Firmware board', 'connection.add': 'New connection', 'connection.remove': 'Connection to remove', 'connection.set': 'Changed connection', 'rail.add': 'New supply rail', 'check.add': 'New check', 'step.add': 'New assembly step', 'stage.add': 'New stage', 'risk.add': 'New risk', 'question.add': 'Open question', 'assumption.add': 'Assumption', 'reference.add': 'Reference', 'note.add': 'Note', 'enclosure.set': 'Enclosure dimensions', 'firmware.file': 'Firmware file', 'part.open': 'New part, model open', 'budget.set': 'Budget', 'firmware.setup': 'Firmware setup' };
/** With the design at hand, an item is named after what it changes and not after its number. */
/** Kinds of items that come in long rows. In the conversation they are folded to one line. */
export const OP_MANY: Partial<Record<Op['op'], [string, string]>> = { 'connection.remove': ['wire goes away', 'wires go away'], 'connection.add': ['new wire', 'new wires'], 'connection.set': ['changed wire', 'changed wires'], 'link.remove': ['line in the drawing goes away', 'lines in the drawing go away'], 'block.set': ['block in the drawing changes', 'blocks in the drawing change'], 'check.reopen': ['check is open again', 'checks are open again'], 'question.add': ['new question', 'new questions'], 'step.add': ['step', 'steps'], 'step.reopen': ['step to read again', 'steps to read again'] };
/** Rows of three and more items of one such kind, in the order of the proposal. */
export function folded(items: ProposalItem[]): ProposalItem[][] { const out: ProposalItem[][] = []; const n = (i: ProposalItem) => items.filter((x) => x.op.op === i.op.op).length; for (const i of items) { const g = OP_MANY[i.op.op] && n(i) > 2 ? out.find((l) => l[0]!.op.op === i.op.op) : undefined; if (g) g.push(i); else out.push([i]); } return out; }
export function opTitle(o: Op, nameOf: (componentId: string) => string = (x) => x, doc?: ProjectDoc): string {
  const rail = (id: string) => doc?.rails.find((r) => r.id === id)?.name ?? id; const block = (id: string) => doc?.blocks.find((b) => b.id === id)?.label ?? id; const line = doc && o.op === 'link.remove' ? doc.links.find((l) => l.id === o.id) : undefined; const wire = doc && (o.op === 'connection.remove' || o.op === 'connection.set') ? doc.connections.find((c) => c.id === o.id) : undefined;
  switch (o.op) {
    case 'part.add': return `${o.ref}: ${nameOf(o.componentId)}${o.qty > 1 ? ` × ${o.qty}` : ''}`; case 'part.set': return `${o.ref}: ${[o.componentId && nameOf(o.componentId), o.railId === null ? 'no rail' : o.railId ? `on ${rail(o.railId)}` : '', o.qty ? `quantity ${o.qty}` : ''].filter(Boolean).join(', ')}`; case 'part.reject': { const p = doc?.parts.find((x) => x.ref === o.ref); return p ? `${o.ref}, ${p.name}` : o.ref; } case 'part.replace': return `${o.ref} becomes ${nameOf(o.componentId)}${o.keep.length ? `, ${o.keep.length} ${o.keep.length === 1 ? 'wire comes' : 'wires come'} along` : ''}${o.drop.length ? `, ${o.drop.length} ${o.drop.length === 1 ? 'wire is' : 'wires are'} removed` : ''}`; case 'rail.set': return `${rail(o.id)}: ${o.maxMa === null ? 'limit unknown' : `limit ${o.maxMa} mA`}`; case 'envelope.part': return called(o.item, nameOf(o.componentId)); case 'envelope.remove': return doc?.envelope.find((x) => x.id === o.id)?.item ?? o.id; case 'enclosure.unmount': return doc?.enclosure?.boards.find((x) => x.id === o.id)?.name ?? o.id; case 'enclosure.board': return `${doc?.enclosure?.boards.find((b) => b.id === o.id)?.name ?? o.id} takes the outline of ${nameOf(o.componentId)}`; case 'block.set': return o.label; case 'link.remove': return line ? `${block(line.from)} to ${block(line.to)}${line.label ? `, ${line.label}` : ''}` : o.id; case 'check.reopen': return doc?.checks.find((c) => c.id === o.id)?.text ?? o.id; case 'step.reopen': return doc?.steps.find((x) => x.id === o.id)?.title ?? o.id; case 'firmware.set': return o.board;
    case 'connection.add': return `${o.from.ref} ${o.from.pin} to ${o.to.ref} ${o.to.pin}, ${o.signal}${o.net ? `, net ${netName(o.net)}` : ''}`; case 'connection.remove': return wire ? `${wire.from.ref} ${wire.from.pin} to ${wire.to.ref} ${wire.to.pin}` : `Connection ${o.id}`; case 'connection.set': return `${wire ? `${wire.from.ref} ${wire.from.pin} to ${wire.to.ref} ${wire.to.pin}` : `Connection ${o.id}`}: ${[o.signal ? `signal ${o.signal}` : '', o.net === null ? 'no net name' : o.net ? `net ${netName(o.net)}` : '', o.note === null ? 'no note' : o.note ? 'new note' : ''].filter(Boolean).join(', ') || 'no change'}`; case 'rail.add': return `${o.name}, ${o.volts} V`; case 'step.add': return o.step.title; case 'stage.add': return o.stage.title; case 'risk.add': case 'reference.add': return o.title; case 'firmware.file': return o.path;
    case 'part.open': return `${o.ref}: ${o.name}${o.qty > 1 ? ` × ${o.qty}` : ''}, exact model not known`; case 'budget.set': { const old = doc?.budget.currency; const other = o.currency && old && o.currency !== old ? `, and prices in ${o.currency} instead of ${old}` : ''; return `${o.amount === null ? 'No limit' : `At most ${o.amount} ${o.currency ?? old ?? ''}`.trim()}${other || (o.amount === null && o.currency && !old ? `, prices in ${o.currency}` : '')}`; } case 'firmware.setup': return `${FRAMEWORK_INFO[o.framework].name}${doc?.firmware && doc.firmware.framework !== o.framework ? ` instead of ${FRAMEWORK_INFO[doc.firmware.framework].name}` : ''}`;
    case 'mech.do': return titleMech(o.do, doc); case 'lab.do': return titleLab(o.do, doc); case 'fab.do': return titleFab(o.do, doc);
    case 'enclosure.set': return Object.entries(o).filter(([k, v]) => k !== 'op' && v !== undefined).map(([k, v]) => `${k} ${String(v)} mm`).join(', '); default: return o.text;
  }
}
/** A net name is one short line of plain characters. It is copied into programs and drawings. */
export const netName = (s: string): string => s.replace(/[^\p{L}\p{N} _.,:;()+\-/#~*=<>&|!%@[\]']/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
export class ProposalError extends Error {}
const no = (m: string): never => { throw new ProposalError(m); };

/** Applies one operation to a copy. Whatever a proposal claims, its content arrives marked as a suggestion. */
/** Naming the exact part answers the question which one it is. The question stays in the record with its answer. */
function settle(d: ProjectDoc, ref: string, was: string, says: string, basis: Origin) { /* The question of an open part names its place, so another name changes nothing. A draft of an idea asks by the name alone, and there another part of the same name may still be open. */ const alone = !d.parts.some((p) => p.ref !== ref && !p.componentId && p.status !== 'rejected' && p.name === was); for (const u of d.unknowns) if (u.basis === 'unknown' && ((u.text.startsWith('Which ') && u.text.endsWith(` ${ref} is: until then its pins, power needs and size are unknown.`)) || (alone && (u.text.startsWith(`Which ${was} it is:`) || u.text.startsWith(`Pins, power needs and size of the ${was}.`))))) { u.basis = basis; /* What was written there before stays readable. */ u.note = `${says}${u.note ? `\nBefore that: ${u.note}` : ''}`.slice(0, 2000); } }
function applyOne(d: ProjectDoc, o: Op, id: string, lookup: Lookup, basis: Origin, at: string): void {
  const part = (ref: string) => d.parts.find((p) => p.ref === ref) ?? no(`${ref} is not in the project. Accept the item that adds it as well.`); const spec = (c: string) => lookup(c) ?? no(`The catalogue has no part "${c}"`);
  const free = (list: { id: string }[]) => { let x = id; for (let i = 2; list.some((q) => q.id === x); i++) x = `${id.slice(0, 44)}-${i}`; return x; };
  switch (o.op) {
    case 'requirement.add': if (d.requirements.some((r) => r.text.toLowerCase() === o.text.toLowerCase())) no('This requirement is already there'); d.requirements.push({ id: free(d.requirements), text: o.text, kind: o.kind, priority: o.priority, basis, status: 'accepted', ...(o.note ? { note: o.note } : {}) }); break;
    case 'requirement.edit': { const r = d.requirements.find((x) => x.id === o.id) ?? no('That requirement no longer exists'); Object.assign(r, { text: o.text, basis, status: 'accepted' }); delete (r as { source?: string }).source; break; }
    case 'part.add': { if (d.parts.some((p) => p.ref === o.ref)) no(`${o.ref} is already used`); const s = spec(o.componentId); if (o.railId && !d.rails.some((r) => r.id === o.railId)) no(`There is no rail "${o.railId}"`); d.parts.push({ ref: o.ref, name: s.name, role: o.role, componentId: s.id, qty: o.qty, currentBasis: 'unknown', costBasis: 'unknown', basis, status: 'accepted', x: 0, y: 40 + d.parts.length * 60, ...(o.railId ? { railId: o.railId } : {}) }); break; }
    case 'part.set': { const p = part(o.ref); if (o.componentId) { const s = spec(o.componentId); settle(d, p.ref, p.name, `Settled. It is ${s.name}.`, basis); /* What was typed in for the old part says nothing about the new one. */ if (p.componentId !== s.id) for (const k of ['ohms', 'farads', 'i2cAddress'] as const) delete p[k]; p.componentId = s.id; p.name = s.name; delete p.pins; delete p.typMa; delete p.peakMa; p.currentBasis = 'unknown'; delete p.unitCost; delete p.quotes; p.costBasis = 'unknown'; } if (o.railId === null) delete p.railId; else if (o.railId) { if (!d.rails.some((r) => r.id === o.railId)) no(`There is no rail "${o.railId}"`); p.railId = o.railId; } if (o.qty) p.qty = o.qty; /* Another supply or number says nothing about where its pins came from. */ if (o.componentId || !p.pins?.length || !['ai', 'assumption', 'reported', 'unknown'].includes(p.basis)) p.basis = basis; break; }
    case 'part.open': {
      if (d.parts.some((p) => p.ref === o.ref)) no(`${o.ref} is already used`); if (o.railId && !d.rails.some((r) => r.id === o.railId)) no(`There is no rail "${o.railId}"`);
      d.parts.push({ ref: o.ref, name: o.name, role: o.role, qty: o.qty, currentBasis: 'unknown', costBasis: 'unknown', basis, status: 'accepted', x: 0, y: 40 + d.parts.length * 60, ...(o.railId ? { railId: o.railId } : {}) });
      const ask = `Which ${o.name} ${o.ref} is: until then its pins, power needs and size are unknown.`; d.unknowns.push({ id: free(d.unknowns), text: ask, basis: 'unknown', status: 'accepted', ...(o.tell ? { note: `${basis === 'ai' ? 'How to find out, as an AI program says' : 'How to find out'}: ${o.tell}` } : {}) }); break;
    }
    case 'budget.set': {
      const c = o.currency ?? d.budget.currency; /* A price is a bare number in the currency of the project. Another currency would turn 500 rupees into 500 euros. */ if (c !== d.budget.currency && (d.parts.some((p) => p.unitCost !== undefined) || d.fab.hardware.some((h) => h.unitCost !== undefined))) no(`Prices are entered in ${d.budget.currency}, and no exchange rate is used here. Give the budget in ${d.budget.currency}`);
      if (o.amount === null && d.budget.amount === undefined && c === d.budget.currency) no('There is no budget to take away'); if (o.amount !== null && d.budget.amount === o.amount && c === d.budget.currency) no('That is the budget already'); d.budget = { currency: c, ...(o.amount === null ? {} : { amount: o.amount }) }; break;
    }
    case 'firmware.setup': if (d.firmware?.framework === o.framework) no(`The firmware is set up with ${FRAMEWORK_INFO[o.framework].name} already`); d.firmware = { framework: o.framework, board: boardFor(d, lookup) }; break;
    case 'part.reject': { const p = part(o.ref); p.status = 'rejected'; if (!p.componentId) settle(d, p.ref, p.name, `${p.ref} was left out of the design.`, basis); break; }
    case 'part.replace': {
      const p = part(o.ref); const s = spec(o.componentId); if (p.componentId === s.id) no(`${o.ref} already is ${s.name}`); const pinned = s.pins.map((x) => x.name);
      const ends = d.connections.flatMap((c) => [c.from, c.to].filter((e) => e.ref === o.ref).map((e) => ({ c, e }))); const listed = new Set([...o.keep.map((k) => k.id), ...o.drop]); if (ends.some(({ c }) => !listed.has(c.id)) || [...listed].some((x) => !ends.some(({ c }) => c.id === x)) || o.keep.some((k) => o.drop.includes(k.id))) no(`The wires of ${o.ref} changed since this was worked out. Work it out again.`);
      const text = (c: Connection) => `${c.from.ref} ${c.from.pin} to ${c.to.ref} ${c.to.pin}, ${c.signal}`.slice(0, 200); const dropped = d.connections.filter((c) => o.drop.includes(c.id)).map(text); const moved: { id: string; was: string; now: string }[] = []; const twice = new Map<string, number>();
      for (const { c, e } of ends) { if (o.drop.includes(c.id)) continue; const nth = twice.get(c.id) ?? 0; twice.set(c.id, nth + 1); const k = o.keep.filter((x) => x.id === c.id)[nth] ?? no(`The wires of ${o.ref} changed since this was worked out. Work it out again.`); if (!pinned.includes(k.pin)) no(`${s.name} has no documented pin "${k.pin}"`); if (e.pin !== k.pin) moved.push({ id: c.id, was: e.pin, now: k.pin }); e.pin = k.pin; c.status = 'provisional'; }
      d.connections = d.connections.filter((c) => !o.drop.includes(c.id)); for (const x of d.steps) if (x.connections) x.connections = x.connections.filter((c) => !o.drop.includes(c));
      const { componentId, name, typMa, peakMa, unitCost, note } = p; d.replacements.push({ id: free(d.replacements), ref: o.ref, at, from: Object.fromEntries(Object.entries({ componentId, name, typMa, peakMa, unitCost, note }).filter(([, v]) => v !== undefined)) as { name: string }, to: { componentId: s.id, name: s.name }, moved, dropped });
      // Nothing that was entered for the old part may describe the new one.
      settle(d, p.ref, name, `Settled. It is ${s.name}.`, basis); for (const k of ['pins', 'typMa', 'peakMa', 'unitCost', 'quotes', 'note', 'ohms', 'farads', 'i2cAddress'] as const) delete p[k]; Object.assign(p, { componentId: s.id, name: s.name, currentBasis: 'unknown', costBasis: 'unknown', basis }); break;
    }
    case 'rail.set': { const r = d.rails.find((x) => x.id === o.id) ?? no(`There is no rail "${o.id}"`); /* This speaks of the current only. Whoever said what voltage it has still says so. */ if (o.maxMa === null) { delete r.maxMa; delete r.limitBasis; } else { r.maxMa = o.maxMa; if (basis === r.basis) delete r.limitBasis; else r.limitBasis = basis; } if (o.note) r.note = o.note; break; }
    case 'envelope.part': {
      const s = spec(o.componentId).dims; const dims = s ? { l: s.l, w: s.w, ...(s.h === undefined ? {} : { h: s.h }) } : {}; const said = s ? { basis: s.basis, ...(s.src ? { source: s.src } : {}) } : { basis: 'unknown' as const }; if (o.id === null) { d.envelope.push({ id: free(d.envelope), item: called(o.item, spec(o.componentId).name), dims, ...said }); break; }
      const e = d.envelope.find((x) => x.id === o.id) ?? no('That entry of the dimension sheet no longer exists'); if (e.measured && Object.keys(e.measured).length) no('That entry holds your own measurement. It is never replaced.'); delete e.source; delete e.note; Object.assign(e, { item: called(o.item, spec(o.componentId).name), dims, ...said }); break;
    }
    case 'envelope.remove': { const e = d.envelope.find((x) => x.id === o.id) ?? no('That entry of the dimension sheet no longer exists'); if (e.measured && Object.keys(e.measured).length) no('That entry holds your own measurement. It is never removed.'); d.envelope = d.envelope.filter((x) => x.id !== o.id); break; }
    case 'enclosure.unmount': { const e = d.enclosure ?? no('This project has no enclosure yet'); if (!e.boards.some((x) => x.id === o.id)) no('That board mount no longer exists'); e.boards = e.boards.filter((x) => x.id !== o.id); break; }
    case 'enclosure.board': { const s = spec(o.componentId); const b = d.enclosure?.boards.find((x) => x.id === o.id) ?? no('That board mount no longer exists'); if (!s.dims) no(`The size of ${s.name} is unknown`); delete b.source; Object.assign(b, { name: s.name.slice(0, 200), l: s.dims!.l, w: s.dims!.w, holes: [], basis: s.dims!.basis === 'verified' ? 'assumption' : s.dims!.basis, ...(s.dims!.src ? { source: s.dims!.src } : {}) }); break; }
    case 'block.set': (d.blocks.find((x) => x.id === o.id) ?? no('That block no longer exists')).label = o.label; break;
    case 'link.remove': if (!d.links.some((x) => x.id === o.id)) no('That line no longer exists'); d.links = d.links.filter((x) => x.id !== o.id); break;
    case 'check.reopen': { const c = d.checks.find((x) => x.id === o.id) ?? no('That check no longer exists'); c.status = 'pending'; delete c.evidenceId; if (o.note) c.note = o.note; break; }
    case 'step.reopen': { const x = d.steps.find((y) => y.id === o.id) ?? no('That step no longer exists'); x.done = false; if (o.without.length && x.parts) x.parts = x.parts.filter((r) => !o.without.includes(r)); if (o.note) x.note = `${x.note ? `${x.note}\n` : ''}${o.note}`.slice(0, 2000); break; }
    case 'firmware.set': (d.firmware ?? no('This project has no firmware yet')).board = o.board; break;
    case 'connection.add': {
      for (const e of [o.from, o.to]) { const p = part(e.ref); if (p.status === 'rejected') no(`${e.ref} is left out of the design, so nothing can be wired to it`); const { pins, documented } = pinsOf(p, lookup); if (documented && !pins.some((x) => x.name === e.pin)) no(`${e.ref} has no pin "${e.pin}"`); }
      const k = (a: PinPoint, b: PinPoint) => [`${a.ref}.${a.pin}`, `${b.ref}.${b.pin}`].sort().join('~'); if (d.connections.some((c) => k(c.from, c.to) === k(o.from, o.to))) no('These two pins are already connected');
      d.connections.push(Connection.parse({ id: free(d.connections), from: o.from, to: o.to, signal: o.signal, status: 'provisional', basis, ...(o.net && netName(o.net) ? { net: netName(o.net) } : {}), ...(o.note ? { note: o.note } : {}) })); break;
    }
    case 'connection.remove': if (!d.connections.some((c) => c.id === o.id)) no('That connection no longer exists'); d.connections = d.connections.filter((c) => c.id !== o.id); for (const s of d.steps) if (s.connections) s.connections = s.connections.filter((x) => x !== o.id); break;
    case 'connection.set': { const c = d.connections.find((x) => x.id === o.id) ?? no('That connection no longer exists'); if (o.signal) c.signal = o.signal; if (o.net === null || o.net === '') delete c.net; else if (o.net && netName(o.net)) c.net = netName(o.net); if (o.note === null || o.note === '') delete c.note; else if (o.note) c.note = o.note; c.status = 'provisional'; c.basis = basis; break; }
    case 'rail.add': { if (d.rails.some((r) => r.id === o.id)) no(`A rail "${o.id}" already exists`); const { op: _op, ...r } = o; d.rails.push(Rail.parse({ ...r, basis })); break; }
    case 'check.add': d.checks.push({ id: free(d.checks), text: o.text, method: o.method, status: 'pending', ...(basis === 'ai' ? { by: 'ai' as const } : {}), ...(o.expected ? { expected: o.expected } : {}) }); break;
    case 'step.add': { if (d.steps.some((s) => s.id === o.step.id)) no('A step with this id already exists'); for (const c of o.step.connections ?? []) if (!d.connections.some((x) => x.id === c)) no(`The step names connection ${c}, which does not exist`); for (const r of o.step.parts ?? []) part(r); d.steps.push({ ...o.step, done: false, basis }); break; }
    case 'stage.add': if (d.milestones.some((m) => m.id === o.stage.id)) no('A stage with this id already exists'); d.milestones.push({ ...o.stage, status: 'open', basis }); break;
    case 'risk.add': d.risks.push({ id: free(d.risks), title: o.title, area: o.area, likelihood: o.likelihood, impact: o.impact, mitigation: o.mitigation, status: 'open', basis }); break;
    case 'question.add': d.unknowns.push({ id: free(d.unknowns), text: o.text, basis, status: 'accepted', ...(o.note ? { note: o.note } : {}) }); break;
    case 'assumption.add': d.architecture[o.area].push({ id: free(d.architecture[o.area]), text: o.text, basis: basis === 'ai' ? 'ai' : 'assumption', status: 'accepted', ...(o.note ? { note: o.note } : {}) }); break;
    case 'reference.add': if (d.references.some((r) => r.url === o.url)) no('This reference is already there'); d.references.push({ id: free(d.references), title: o.title, url: o.url, note: 'Added from a proposal. Nobody has opened or checked it yet.' }); break;
    case 'note.add': if (o.ref) part(o.ref); d.annotations.push({ id: free(d.annotations), kind: o.kind, text: o.text, on: o.ref ? 'part' : 'project', ...(o.ref ? { target: o.ref } : {}), status: 'open', created: at, basis }); break;
    case 'enclosure.set': { const e = d.enclosure ?? no('This project has no enclosure yet'); const { op: _op, l, w, h, ...rest } = o; Object.assign(e.inner, Object.fromEntries(Object.entries({ l, w, h }).filter(([, v]) => v !== undefined))); Object.assign(e, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))); e.basis = basis; if (o.fitGap !== undefined) e.fitGapBasis = basis; break; }
    case 'firmware.file': break; // files are checked and written by the engine
    case 'mech.do': case 'lab.do': case 'fab.do': { try { if (o.op === 'mech.do') applyMech(d, o.do, basis, id); else if (o.op === 'lab.do') applyLab(d, o.do, basis, id); else applyFab(d, o.do, basis, id); } catch (e) { if (e instanceof ProposalError) throw e; no(e instanceof Error ? e.message : 'This cannot be done'); } break; }
  }
}
/** Items of a proposal that carries out several wishes at once say which wish they belong to: "w1-", "w2-". */
export const bundle = (id: string): string => /^w\d-/.exec(id)?.[0] ?? '';
/** In a worked-out replacement every other item describes the new part, so none of them makes sense without the replacement itself. This names it, in a proposal with one wish or with several. */
export const leadFor = (p: { source: string; items: ProposalItem[] }, id: string): string | null => { if (p.source !== 'rules') return null; const l = p.items.find((i) => i.op.op === 'part.replace' && bundle(i.id) === bundle(id))?.id ?? null; return l === id ? null : l; };
/** Writes into the items themselves what the source says about a worked-out replacement. It has to stay true when the items go into a proposal of somebody else. */
export const led = (p: { source: string; items: ProposalItem[] }): ProposalItem[] => p.items.map((i) => { const l = leadFor(p, i.id); return l && !i.needs?.includes(l) ? { ...i, needs: [...(i.needs ?? []), l] } : i; });
/** The items that still wait for a decision. One that a program took back waits for nothing, although nobody decided about it. */
export const waitingItems = (p: { items: ProposalItem[]; decisions: Record<string, unknown>; closed?: string | null }): ProposalItem[] => (p.closed ? [] : p.items.filter((i) => !Object.hasOwn(p.decisions, i.id)));
/** Ties the items into a ring, so that each needs all the others. Whoever accepts one accepts all of them, by the same rule that keeps a wire with its part. */
export const tie = (items: ProposalItem[]): ProposalItem[] => (items.length < 2 ? items : items.map((i, k) => ({ ...i, needs: [...new Set([...(i.needs ?? []), items[(k + 1) % items.length]!.id])] })));
/** Whether a proposal can only be accepted as a whole. */
export const asWhole = (p: { source: string; items: ProposalItem[] }): boolean => p.items.length > 1 && needsOf(p, p.items[0]!.id).length === p.items.length - 1 && p.items.every((i) => needsOf(p, i.id).includes(p.items[0]!.id) || i === p.items[0]);
/** Everything that has to be accepted together with this item. */
export function needsOf(p: { source: string; items: ProposalItem[] }, id: string): string[] { const out = new Set<string>(); const go = (x: string) => { for (const n of [leadFor(p, x), ...(p.items.find((i) => i.id === x)?.needs ?? [])]) if (n && n !== id && !out.has(n)) { out.add(n); go(n); } }; go(id); return [...out]; }
/** What an item did is still there, is not, or nobody can say. Only a yes carries anything that builds on it. */
export type Held = 'yes' | 'no' | 'unknown';
/** What is known besides the design. `file` says whether a file still has this text, and null when nobody looked. `made` is what the item left in the design when it was accepted. */
export interface Beside { file?: (path: string, text: string) => boolean | null; made?: string[] | undefined }
/** Whether what an accepted item did is still in the design as it left it. Going back to an older revision takes it out again, and so does another value. */
export function holds(doc: ProjectDoc, op: Op, beside: Beside = {}): Held { const r = op.op === 'firmware.file' ? beside.file?.(op.path, op.text) ?? null : beside.made ? stands(doc, beside.made) : null; return r === null ? 'unknown' : r ? 'yes' : 'no'; }
/** The ticked items after one is ticked or taken away. What it needs comes along, and what needs it goes. */
export function tick(p: { source: string; items: ProposalItem[]; decisions: Record<string, unknown> }, on: Set<string>, ids: string[], yes: boolean): Set<string> { const n = new Set(on); if (yes) for (const id of ids) for (const x of [id, ...needsOf(p, id)]) { if (!p.decisions[x]) n.add(x); } else { for (const id of ids) n.delete(id); for (const x of p.items) if (needsOf(p, x.id).some((q) => ids.includes(q))) n.delete(x.id); } return n; }
/** One click, with a memory: what only went because of another item comes back with it, and what the owner took away stays away. */
export function click(p: Parameters<typeof tick>[0], on: Set<string>, fell: Set<string>, ids: string[], yes: boolean): { on: Set<string>; fell: Set<string> } {
  const n = tick(p, on, ids, yes); const f = new Set(fell); for (const id of ids) f.delete(id); if (!yes) { /* When a part stays after all, the wires that only went with it stay too. */ for (const id of ids) { const i = p.items.find((x) => x.id === id); if (i?.op.op === 'part.reject' && p.source === 'rules') for (const q of i.needs ?? []) if (![...n].some((o) => o !== q && needsOf(p, o).includes(q))) n.delete(q); } for (const id of on) if (!n.has(id) && !ids.includes(id) && needsOf(p, id).some((q) => !n.has(q))) f.add(id); return { on: n, fell: f }; }
  for (let more = true; more; ) { more = false; for (const id of f) if (n.has(id) || needsOf(p, id).every((q) => n.has(q) || p.decisions[q] === 'accepted')) { n.add(id); f.delete(id); more = true; } }
  return { on: n, fell: f };
}
export interface ItemResult { id: string; ok: boolean; error: string | null }
/** Applies the chosen items in their order. An item that does not fit is reported and leaves no trace. */
export function applyItems(doc: ProjectDoc, items: ProposalItem[], lookup: Lookup, basis: Origin, at: string, /** Hears of every item that was applied, with the design before and after it. */ each?: (item: ProposalItem, before: ProjectDoc, after: ProjectDoc) => void): { doc: ProjectDoc; results: ItemResult[] } {
  let cur = structuredClone(doc); const results: ItemResult[] = []; const after = new Map<string, [ProjectDoc, ProjectDoc]>();
  for (const it of items) {
    const next = structuredClone(cur);
    try { applyOne(next, Op.parse(it.op), it.id, lookup, basis, at); const v = ProjectDoc.safeParse(next); if (!v.success) no(v.error.issues[0]!.message); each?.(it, cur, v.data!); after.set(it.id, [cur, v.data!]); cur = v.data!; results.push({ id: it.id, ok: true, error: null }); }
    catch (e) { results.push({ id: it.id, ok: false, error: e instanceof ProposalError ? e.message : e instanceof z.ZodError ? e.issues[0]!.message : 'This item cannot be applied' }); }
  }
  /* Two items may fit one after the other, and still the second takes back what the first was accepted for. */ for (const [id, [met, own]] of after) { const it = items.find((i) => i.id === id)!; if (own !== cur && undone(met, own, cur, it.op)) Object.assign(results.find((r) => r.id === id)!, { ok: false, error: 'Another change of this proposal takes back what this one does. Decide for one of them.' }); }
  return { doc: cur, results };
}
/** What is known about a wire that would be added. */
export interface WireVerdict { id: string; title: string; kind: VerdictKind; open: string[]; findings: string[] }
export interface Preview { results: ItemResult[]; changes: Change[]; findings: FindingDiff; /** Confirmed incompatibilities that would come in. They have to be read before anything is accepted. */ stops: Stop[]; wires: WireVerdict[] }
/** What would happen. Nothing is stored. */
export function previewItems(doc: ProjectDoc, items: ProposalItem[], lookup: Lookup, basis: Origin, at: string): Preview {
  const r = applyItems(doc, items, lookup, basis, at); const after = runChecks(r.doc, lookup); const v = judge(r.doc, lookup, after); const had = new Set(doc.connections.map((c) => c.id)); const same = (a: PinPoint, b: PinPoint) => a.ref === b.ref && a.pin === b.pin;
  const wires = items.flatMap((i): WireVerdict[] => { const o = i.op; if (o.op !== 'connection.add') return []; const c = r.doc.connections.find((x) => !had.has(x.id) && same(x.from, o.from) && same(x.to, o.to)); const x = c && v.get(c.id); return x ? [{ id: i.id, title: `${o.from.ref} ${o.from.pin} to ${o.to.ref} ${o.to.pin}`, kind: x.kind, open: x.open, findings: x.findings.map((f) => f.title) }] : []; });
  return { results: r.results, changes: diffDocs(doc, r.doc), findings: shortDiff(diffFindings(everyFinding(runChecks(doc, lookup)), everyFinding(after))), stops: stops(doc, r.doc, lookup), wires };
}
/** What was decided about one item. A name such as "constructor" is on every object, and is no decision. */
export const decision = <T,>(p: { decisions: Record<string, T> }, id: string): T | undefined => (Object.hasOwn(p.decisions, id) ? p.decisions[id] : undefined);
