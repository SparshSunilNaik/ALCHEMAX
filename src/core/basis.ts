// What a proposal was worked out from. When one of these things changes before the owner decides, the item is out of date and has to be worked out again.
import type { ProjectDoc } from './project.ts';
import type { Op, ProposalItem } from './proposal.ts';

/** The records that an operation relies on, by name. A name without a record means "it was not there". */
export function touches(o: Op, doc: ProjectDoc): Record<string, unknown> {
  const part = (r: string) => { const p = doc.parts.find((x) => x.ref === r); return p ? { c: p.componentId ?? p.name, rail: p.railId, qty: p.qty, out: p.status === 'rejected' } : null; }; const wires = (r: string) => doc.connections.filter((c) => c.from.ref === r || c.to.ref === r).map((c) => `${c.id} ${c.from.ref}.${c.from.pin} ${c.to.ref}.${c.to.pin} ${c.signal}`).sort(); const rail = (id: string) => { const r = doc.rails.find((x) => x.id === id); return r ? { v: r.volts, max: r.maxMa ?? null, by: r.partRef } : null; }; const find = <T extends { id: string }>(l: T[] | undefined, id: string) => l?.find((x) => x.id === id) ?? null;
  // What else is on a pin matters, a shared bus or ground does not.
  const pin = (e: { ref: string; pin: string }) => doc.connections.filter((c) => !['power', 'ground', 'i2c'].includes(c.signal) && [c.from, c.to].some((x) => x.ref === e.ref && x.pin === e.pin)).map((c) => c.id).sort();
  switch (o.op) {
    case 'part.add': return { [`part ${o.ref}`]: part(o.ref), ...(o.railId ? { [`rail ${o.railId}`]: rail(o.railId) } : {}) }; case 'part.set': return { [`part ${o.ref}`]: part(o.ref), ...(o.railId ? { [`rail ${o.railId}`]: rail(o.railId) } : {}) };
    case 'part.reject': case 'part.replace': return { [`part ${o.ref}`]: part(o.ref), [`wires of ${o.ref}`]: wires(o.ref) };
    case 'connection.add': return Object.fromEntries([o.from, o.to].flatMap((e) => [[`part ${e.ref}`, part(e.ref)?.c ?? null], [`pin ${e.pin} of ${e.ref}`, o.signal === 'i2c' ? [] : ['power', 'ground'].includes(o.signal) ? [] : pin(e)]])); case 'connection.remove': return { [`wire ${o.id}`]: find(doc.connections, o.id) };
    case 'rail.set': return { [`rail ${o.id}`]: rail(o.id) }; case 'rail.add': return { [`rail ${o.id}`]: rail(o.id) }; case 'requirement.edit': return { [`requirement ${o.id}`]: find(doc.requirements, o.id)?.text ?? null };
    case 'envelope.part': return o.id === null ? {} : { 'the dimension sheet': find(doc.envelope, o.id) }; case 'envelope.remove': return { 'the dimension sheet': find(doc.envelope, o.id) }; case 'enclosure.set': return { 'the enclosure': doc.enclosure ? { inner: doc.enclosure.inner, boards: doc.enclosure.boards.map((b) => [b.id, b.x, b.y, b.l, b.w]), cutouts: doc.enclosure.cutouts.map((c) => [c.id, c.side, c.x, c.y, c.w, c.h]) } : null }; case 'enclosure.board': case 'enclosure.unmount': return { [`the mount ${o.id}`]: find(doc.enclosure?.boards, o.id) };
    case 'block.set': return { [`block ${o.id}`]: find(doc.blocks, o.id)?.label ?? null }; case 'link.remove': return { [`line ${o.id}`]: find(doc.links, o.id) }; case 'check.reopen': return { [`check ${o.id}`]: find(doc.checks, o.id)?.status ?? null }; case 'firmware.set': return { 'the firmware board': doc.firmware?.board ?? null };
    default: return {};
  }
}
/** A short fingerprint. It only has to notice a change, not to keep a secret. */
const mark = (v: unknown): string => { const s = JSON.stringify(v) ?? ''; let a = 0x811c9dc5; let b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return `${a.toString(36)}${b.toString(36)}`; };
/** For every record, the states in which the proposal still holds. */
export type ProposalBasis = Record<string, string[]>;
export function basisOf(doc: ProjectDoc, items: ProposalItem[], old: ProposalBasis = {}): ProposalBasis { const out: ProposalBasis = structuredClone(old); for (const i of items) for (const [k, v] of Object.entries(touches(i.op, doc))) { const m = mark(v); const l = (out[k] ??= []); if (!l.includes(m)) l.push(m); } return out; }
/** Items that rest on something that has changed since, with what it was. */
export function outdated(doc: ProjectDoc, items: ProposalItem[], basis: ProposalBasis | null): Map<string, string> { const out = new Map<string, string>(); if (!basis) return out; for (const i of items) for (const [k, v] of Object.entries(touches(i.op, doc))) if (basis[k] && !basis[k].includes(mark(v))) { out.set(i.id, k); break; } return out; }
export const outdatedText = (what: string) => `${what.charAt(0).toUpperCase()}${what.slice(1)} changed after this was worked out. Work it out again.`;
