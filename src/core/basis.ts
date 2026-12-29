// What a proposal was worked out from. When one of these things changes before the owner decides, the item is out of date and has to be worked out again.
import type { CatalogPart } from './catalog.ts';
import type { Connection, ProjectDoc } from './project.ts';
import type { Op, ProposalItem } from './proposal.ts';
import { touchesMech } from './mech.ts';
import { touchesLab } from './lab.ts';
import { touchesFab } from './fab.ts';
import { boardFor } from './firmware.ts';

type Find = (id: string | undefined) => CatalogPart | undefined;
/** Marks a record that is written down since 1.9.0-dev.3. A proposal from before has no such mark, and that alone does not make it out of date. */
const LATER = '+';
/** The records that an operation relies on, by name. A name without a record means "it was not there". Every operation is listed, so a new one cannot be forgotten: it would not compile. */
export function touches(o: Op, doc: ProjectDoc, lookup: Find): Record<string, unknown> {
  const find = <T extends { id: string }>(l: T[] | undefined, id: string) => l?.find((x) => x.id === id) ?? null; const at = (r: string) => doc.parts.find((x) => x.ref === r);
  const part = (r: string) => { const p = at(r); return p ? { c: p.componentId ?? p.name, rail: p.railId, qty: p.qty, out: p.status === 'rejected', ma: [p.typMa, p.peakMa], pins: p.pins, addr: p.i2cAddress, ohms: p.ohms, ...(p.farads !== undefined ? { farads: p.farads } : {}) } : null; };
  const live = (c: Connection) => `${c.id} ${c.from.ref}.${c.from.pin} ${c.to.ref}.${c.to.pin} ${c.signal}`; const wires = (r: string) => doc.connections.filter((c) => c.from.ref === r || c.to.ref === r).map(live).sort();
  const rail = (id: string) => { const r = doc.rails.find((x) => x.id === id); return r ? { v: r.volts, max: r.maxMa ?? null, by: r.partRef, from: [r.source, r.inputRailId, r.conversion] } : null; }; const railOf = (r: string): Record<string, unknown> => { const id = at(r)?.railId; return id ? { [`rail ${id}`]: rail(id) } : {}; };
  // What the library says about a part: a rating or a pin that was corrected since changes the answer.
  const known = (id: string | undefined): Record<string, unknown> => { const c = lookup(id); return id ? { [`the library record of ${id}`]: c ? { r: c.ratings, p: c.pins, b: c.pinsBasis, d: c.dims, f: c.family, i: c.interfaces } : null } : {}; };
  // What else is on a pin matters, a shared bus or ground does not.
  const pin = (e: { ref: string; pin: string }) => doc.connections.filter((c) => !['power', 'ground', 'i2c'].includes(c.signal) && [c.from, c.to].some((x) => x.ref === e.ref && x.pin === e.pin)).map((c) => c.id).sort();
  // Words that name parts, pins and rails of the design rest on them. A wire counts when one of its pins is named.
  const named = (t: string): Record<string, unknown> => {
    const word = (w: string) => new RegExp(`(?<![\\w.])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`).test(t); const l = t.toLowerCase(); const refs = [...new Set(t.match(/\b[A-Z]{1,4}\d{1,3}\b/g) ?? [])].filter((r) => at(r)).slice(0, 40);
    return Object.assign({}, ...refs.map((r) => ({ [`part ${r}`]: part(r), [`the wires of ${r} that are named`]: doc.connections.filter((c) => [c.from, c.to].some((e) => e.ref === r && word(e.pin))).map(live).sort(), ...railOf(r), ...known(at(r)?.componentId) })), ...doc.rails.filter((r) => l.includes(r.name.toLowerCase())).map((r) => ({ [`rail ${r.id}`]: rail(r.id) }))) as Record<string, unknown>;
  };
  const volts = (r: string): Record<string, unknown> => { const x = doc.rails.find((y) => y.id === at(r)?.railId); return { [`the supply voltage of ${r}`]: x?.volts ?? null }; };
  switch (o.op) {
    case 'part.add': case 'part.set': return { [`part ${o.ref}`]: part(o.ref), ...known(o.componentId ?? at(o.ref)?.componentId), ...(o.railId ? { [`rail ${o.railId}`]: rail(o.railId) } : {}) };
    case 'part.open': return { [`part ${o.ref}`]: part(o.ref), ...(o.railId ? { [`rail ${o.railId}`]: rail(o.railId) } : {}) }; case 'budget.set': return { 'the budget': doc.budget }; case 'firmware.setup': return { 'the firmware settings': doc.firmware ? [doc.firmware.board, doc.firmware.framework] : null, 'the board for the firmware': boardFor(doc, lookup) };
    case 'part.reject': return { [`part ${o.ref}`]: part(o.ref), [`wires of ${o.ref}`]: wires(o.ref) };
    case 'part.replace': return { [`part ${o.ref}`]: part(o.ref), [`wires of ${o.ref}`]: wires(o.ref), ...railOf(o.ref), ...known(at(o.ref)?.componentId), ...known(o.componentId) };
    case 'connection.add': return Object.fromEntries([o.from, o.to].flatMap((e) => [[`part ${e.ref}`, part(e.ref)?.c ?? null], [`pin ${e.pin} of ${e.ref}`, ['i2c', 'power', 'ground'].includes(o.signal) ? [] : pin(e)], ...Object.entries({ ...known(at(e.ref)?.componentId), ...volts(e.ref) })]));
    case 'connection.remove': case 'connection.set': return { [`wire ${o.id}`]: find(doc.connections, o.id) }; case 'rail.set': case 'rail.add': return { [`rail ${o.id}`]: rail(o.id) }; case 'requirement.edit': return { [`requirement ${o.id}`]: find(doc.requirements, o.id)?.text ?? null };
    case 'envelope.part': return { ...known(o.componentId), ...(o.id === null ? {} : { 'the dimension sheet': find(doc.envelope, o.id) }) }; case 'envelope.remove': return { 'the dimension sheet': find(doc.envelope, o.id) };
    case 'enclosure.set': { const e = doc.enclosure; return { 'the enclosure': e ? { inner: e.inner, walls: [e.wall, e.floor, e.lid, e.fitGap], boards: e.boards.map((b) => [b.id, b.x, b.y, b.l, b.w, b.standoff]), cutouts: e.cutouts.map((c) => [c.id, c.side, c.x, c.y, c.w, c.h]) } : null }; }
    case 'enclosure.board': return { [`the mount ${o.id}`]: find(doc.enclosure?.boards, o.id), ...known(o.componentId) }; case 'enclosure.unmount': return { [`the mount ${o.id}`]: find(doc.enclosure?.boards, o.id) };
    case 'block.set': return { [`block ${o.id}`]: find(doc.blocks, o.id)?.label ?? null }; case 'link.remove': return { [`line ${o.id}`]: find(doc.links, o.id) }; case 'check.reopen': return { [`check ${o.id}`]: find(doc.checks, o.id)?.status ?? null }; case 'step.reopen': { /* Whether it was done meanwhile makes no difference: then it has to be opened all the more. */ const x = find(doc.steps, o.id); return { [`step ${o.id}`]: x ? [x.title, x.detail, x.parts] : null }; } case 'firmware.set': return { 'the firmware board': doc.firmware?.board ?? null };
    // A pin file is written from the whole wiring, so any other wire makes it wrong. A part without a wire does not appear in it.
    case 'firmware.file': { const on = new Set(doc.connections.flatMap((c) => [c.from.ref, c.to.ref])); return { 'the wiring': [...doc.connections.map((c) => `${live(c)} ${c.net ?? ''}`).sort(), ...doc.parts.filter((p) => on.has(p.ref)).map((p) => `${p.ref} ${p.componentId ?? p.name}`)], 'the firmware settings': doc.firmware ? [doc.firmware.board, doc.firmware.framework] : null, /* Such a file names the board itself, wired or not. */ ...(/(?:^|\/)(?:platformio\.ini|CMakeLists\.txt)$/i.test(o.path) ? { [`${LATER}the board for the firmware`]: boardFor(doc, lookup) } : {}) }; }
    // Steps and checks say which pins to join and which voltage to expect.
    case 'step.add': { const x = o.step; const which = (r: string) => { const p = at(r); return p ? [p.componentId ?? p.name, p.status === 'rejected'] : null; }; return { /* Readings on every rail are only complete while no rail is added. */ ...(x.measure?.length ? { 'the list of rails': doc.rails.map((r) => r.id).sort() } : {}), ...named([x.title, x.detail, x.verify, x.warning, x.purpose, x.note, ...(x.criteria ?? []), ...(x.measure ?? []).map((m) => m.what)].filter(Boolean).join(' ')), ...Object.fromEntries((x.parts ?? []).map((r) => [`which part ${r} is`, which(r)])), ...Object.fromEntries((x.connections ?? []).map((c) => { const w = find(doc.connections, c); return [`wire ${c}`, w ? live(w) : null]; })) }; }
    case 'check.add': return named(`${o.text} ${o.expected ?? ''}`); case 'assumption.add': return named(`${o.text} ${o.note ?? ''}`); case 'risk.add': return named(`${o.title} ${o.mitigation}`);
    // These are words to think about or a link. They stay true, or are decided on as they stand.
    case 'requirement.add': case 'stage.add': case 'question.add': case 'reference.add': case 'note.add': return {};
    case 'mech.do': return touchesMech(o.do, doc); case 'lab.do': return touchesLab(o.do, doc); case 'fab.do': return { ...touchesFab(o.do, doc), /* A price is a bare number in the currency of the design. */ ...((o.do.do === 'hardware.add' && o.do.item.unitCost !== undefined) || (o.do.do === 'hardware.set' && typeof o.do.unitCost === 'number') ? { [`${LATER}the currency`]: doc.budget.currency } : {}) };
  }
}
/** A short fingerprint. It only has to notice a change, not to keep a secret. */
export const mark = (v: unknown): string => { const s = JSON.stringify(v) ?? ''; let a = 0x811c9dc5; let b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return `${a.toString(36)}${b.toString(36)}`; };
/** For every record, the states in which the proposal still holds. */
export type ProposalBasis = Record<string, string[]>;
/** The list of records an item rests on is part of it too. Otherwise a rail or a part with a new name would no longer be compared. */
const rests = (i: ProposalItem, doc: ProjectDoc, lookup: Find): [string, unknown][] => { const t = Object.entries(touches(i.op, doc, lookup)); return [...t, [`@${i.id}`, t.map(([k]) => k).filter((k) => !k.startsWith(LATER)).sort()]]; };
export function basisOf(doc: ProjectDoc, items: ProposalItem[], lookup: Find, old: ProposalBasis = {}): ProposalBasis { const out: ProposalBasis = structuredClone(old); for (const i of items) for (const [k, v] of rests(i, doc, lookup)) { const m = mark(v); const l = (out[k] ??= []); if (!l.includes(m)) l.push(m); } return out; }
/** Items that rest on something that has changed since, with what it was. Without any fingerprint, as in proposals from before version 1.2, there is nothing to compare. */
export function outdated(doc: ProjectDoc, items: ProposalItem[], basis: ProposalBasis | null, lookup: Find): Map<string, string> { const out = new Map<string, string>(); if (!basis) return out; for (const i of items) for (const [k, v] of rests(i, doc, lookup)) if (!basis[k]?.includes(mark(v)) && !(k.startsWith(LATER) && !basis[k])) { out.set(i.id, k.startsWith('@') ? 'what it names' : k.startsWith(LATER) ? k.slice(LATER.length) : k); break; } return out; }
export const outdatedText = (what: string) => `${what.charAt(0).toUpperCase()}${what.slice(1)} changed after this was worked out. Work it out again.`;
