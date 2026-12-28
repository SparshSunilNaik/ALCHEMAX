// What can be said about one connection. The rules look for mistakes they know. This asks the other way round: which facts would have to be on record before anybody may call this wire compared?
// A fact that is missing leaves the wire open, whether or not a rule noticed. So a danger that nobody recognised can never look like a pass.
import type { Basis, Pin } from './catalog.ts';
import { everyFinding, listedAs, runChecks, type CheckReport, type Finding, type Severity } from './checks.ts';
import { settle } from './contradict.ts';
import { loadsOf } from './load.ts';
import { mechFindings, type MechFinding } from './mech.ts';
import type { Connection, ProjectDoc } from './project.ts';
import type { Op, ProposalItem } from './proposal.ts';
import { doubtsOf, Flow, mayClear, opens, passes, stated } from './reach.ts';
import { buildNets, key, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

export const VERDICTS = {
  incompatible: { label: 'Confirmed incompatibility', says: 'The values on record exclude each other. Do not connect this.' },
  possible: { label: 'Potential incompatibility', says: 'Something speaks against it. Look at it before you connect anything.' },
  missing: { label: 'Missing evidence', says: 'It could not be compared, because something is not on record. That is no approval.' },
  note: { label: 'Informational', says: 'Worth knowing. It speaks neither for nor against the connection.' },
  clear: { label: 'No detected issue within the implemented checks', says: 'Every comparison ALCHEMAX knows was possible and found nothing. That does not prove that the circuit is safe.' },
} as const;
export type VerdictKind = keyof typeof VERDICTS;
const BY: Record<Severity, Exclude<VerdictKind, 'clear'>> = { error: 'incompatible', warning: 'possible', unknown: 'missing', info: 'note' };
/** A supply that is gone is an error in the design, but no two values exclude each other: something is missing. */
export const kindOf = (f: Pick<Finding, 'severity' | 'absent'>): Exclude<VerdictKind, 'clear'> => (f.absent ? 'missing' : BY[f.severity]);
/** From the one that stops everything to the one that says nothing was found. */
export const VERDICT_ORDER: VerdictKind[] = ['incompatible', 'possible', 'missing', 'note', 'clear'];
export interface Verdict { kind: VerdictKind; /** What the rules found on this wire. */ findings: Finding[]; /** Facts without which it cannot be compared, one short sentence each. */ open: string[] }

/** Rules that speak about a whole part. A part that gets the wrong supply makes every wire at it doubtful. */
const WIDE: Record<string, Connection['signal'][] | 'all'> = { 'part.identity': 'all', 'part.record': 'all', 'pin.exists': 'all', 'ground.common': 'all', 'supply.range': 'all', 'power.connected': 'all', 'power.sources': ['power'], 'power.budget': ['power'], 'regulator.output': ['power'], 'regulator.headroom': ['power'], 'regulator.heat': ['power'] };

/** So many missing facts are named one by one. The rest is counted, so that a wire never looks complete because of it. */
const NAMED = 40; const few = (s: Set<string>): string[] => (s.size <= NAMED ? [...s] : [...[...s].slice(0, NAMED), `${s.size > 400 ? 'Hundreds of' : s.size - NAMED} more facts are missing.`]);
/** What is missing for one wire: on its own net, and on every net that it leads to through a part that conducts. */
function missing(net: Net, c: Connection, own: Map<Net, string[]>, gaps: Map<Net, string[]>, flow: Flow, doc: ProjectDoc, lookup: Lookup): string[] {
  const of = (n: Net) => { let l = own.get(n); if (!l) own.set(n, (l = lacking(n, doc, lookup, flow))); return l; }; const out = new Set(of(net)); if (net.kind === 'ground') return few(out);
  /* The same for every wire that leads there, so it is worked out once. */ const apart = (n: Net) => { let l = gaps.get(n); if (l) return l; const g = new Set<string>(); const eats = new Set(n.pins.filter((p) => p.info?.role === 'signal' || p.info?.role === 'power-in').map((p) => p.ref)); for (const s of new Set(flow.fedBy(n).map((x) => x.ref))) for (const r of eats) if (g.size <= 400 && r !== s && !flow.shareGround(r, s)) g.add(`A ground that ${s} and ${r} share is not on record.`); gaps.set(n, (l = [...g])); return l; };
  const far = net.kind === 'signal' ? flow.spread(net).filter((t) => t.path.length && t.net.kind !== 'ground').map((t) => t.net) : [...new Set([...flow.behind(net, c.from.ref), ...flow.behind(net, c.to.ref)])];
  if (flow.cut(net)) out.add('More places hang on this wire than can be followed.');
  for (const n of far) { if (out.size > 400) break; for (const x of of(n)) out.add(x); for (const x of apart(n)) out.add(x); }
  return few(out);
}
/** Whether this pin, as an output, would have to give more than it can into a supply or into ground. A button in between is judged by a rule of its own. */
const tied = (net: Net, p: NetPin, flow: Flow): boolean => { const most = p.spec?.ratings.gpioMaxMa; const cap = (most && most.basis !== 'unknown' ? most.max ?? most.typ : undefined) ?? 20; const l = p.spec?.ratings.logicV; const v = (l && l.basis !== 'unknown' ? l.typ ?? l.max : undefined) ?? 3.3; return flow.spread(net).some((t) => t.net !== net && (t.net.kind === 'ground' || flow.supplies(t.net).some((s) => s.real)) && !t.path.some((x) => opens(x) || x.spec?.family === 'led' || x.ref === p.ref) && (v / Math.max(1e-3, t.path.reduce((sum, x) => sum + (passes(x) === 'part' ? (x.part.ohms ?? x.spec?.ratings.resistanceOhm?.typ ?? Infinity) / Math.max(1, x.part.qty) : 0), 0))) * 1000 > cap) || net.kind === 'signal' && net.pins.some((x) => x.ref !== p.ref && x.info?.role === 'ground'); };
/** The facts a net needs before anybody may call its wires compared. Every pin on it counts, not only the two ends of one wire. */
function lacking(net: Net, doc: ProjectDoc, lookup: Lookup, flow: Flow): string[] {
  const out = new Set<string>(); const rail = (p: NetPin) => doc.rails.find((r) => r.id === p.part.railId);
  for (const p of net.pins) {
    const { pins, documented, basis } = pinsOf(p.part, lookup); if (p.part.status === 'rejected') out.add(`${p.ref} is left out of the design.`); if (!lookup(p.part.componentId)) out.add(p.part.componentId ? `${p.ref} is a part that is not in the library.` : `${p.ref} is not an exact part yet.`);
    if (!documented) out.add(`The pins of ${p.ref} are not on record.`); else if (!p.info) out.add(`${p.ref} has no pin called ${p.pin} on record.`); else if (!stated(basis as Basis)) out.add(`The pins of ${p.ref} are an assumption.`); if (pins.filter((x) => x.name === p.pin).length > 1) out.add(`${p.ref} has more than one pin called ${p.pin}.`);
  }
  if (net.kind === 'ground') return few(out); const has = (r: string) => net.pins.filter((p) => p.info?.role === r); const [outs, eats, sigs] = [has('power-out'), has('power-in'), has('signal')]; for (const u of flow.unseen(net)) out.add(u); for (const p of net.pins) for (const d of doubtsOf(p)) out.add(`${d.what} of ${d.who} is an assumption.`); const here = flow.fedBy(net);
  if (net.kind === 'power') {
    if (!here.length) out.add(`What feeds ${net.name} is not on record.`); for (const p of outs) if (!flow.supplies(net).some((s) => s.ref === p.ref && s.pin === p.pin)) out.add(`The output voltage of ${p.ref} ${p.pin} is not on record.`); for (const s of here) if (!s.sure) out.add(`The voltage of ${s.what} is not certain.`);
    for (const p of eats) { const r = rail(p); if (r && !stated(r.basis) && !outs.length) out.add(`The voltage of ${r.name} is an assumption.`); const l = flow.limit(p); if (!l) out.add(`The supply range of ${p.ref} is not on record.`); else if (!l.sure) out.add(`The supply range of ${p.ref} is an assumption.`); }
    for (const o of outs) for (const p of eats) if (out.size <= 400 && o.ref !== p.ref && !flow.shareGround(o.ref, p.ref)) out.add(`A ground that ${o.ref} and ${p.ref} share is not on record.`);
  }
  const bus = net.connections.every((x) => x.signal === 'i2c'); const alone = sigs.length < 2 && net.kind !== 'power' && flow.spread(net).length < 2;
  for (const p of sigs) {
    /* Tied to a supply or to ground with next to nothing in between: fine for an input, and a short circuit for an output. */ if (p.info!.dir === 'io' && (tied(net, p, flow) || loadsOf(flow).tied.has(key(p)))) out.add(`What the program does with ${p.ref} ${p.pin} is not on record. As an output it would be shorted here.`);
    if (!p.info!.dir) out.add(`Whether ${p.ref} ${p.pin} is an input or an output is not on record.`); if (p.info!.dir !== 'out' && !alone) { const l = flow.limit(p); if (!l) out.add(`What voltage ${p.ref} ${p.pin} takes is not on record.`); else if (!l.sure || (p.spec?.ratings.ioMaxV && !stated(p.spec.ratings.ioMaxV.basis) && p.spec.ratings.ioMaxV.basis !== 'unknown' && p.info!.maxV === undefined && !p.info!.toSupply)) out.add(`What voltage ${p.ref} ${p.pin} takes is an assumption.`); }
    if (p.info!.dir === 'in' || alone) continue; const l = p.spec?.ratings.logicV; const fed = flow.supplyOf(p.ref) !== undefined; if (l && l.basis !== 'unknown' && !stated(l.basis)) out.add(`What voltage ${p.ref} ${p.pin} puts out is an assumption.`); else if (!(l && l.basis !== 'unknown') && !(fed && (p.spec?.family === 'level-shifter' || (bus && stated(p.spec?.ratings.busPullupOhm?.basis)) || p.info!.fns.includes('analog-out') || net.connections.some((x) => x.signal === 'analog')))) out.add(`What voltage ${p.ref} ${p.pin} puts out is not on record.`); else if (!(l && l.basis !== 'unknown') && flow.shakyFeeds(p.ref).length) out.add(`What voltage ${p.ref} ${p.pin} puts out follows its supply, and the voltage of ${flow.shakyFeeds(p.ref).join(', ')} is an assumption.`);
  }
  const own = [...new Set(sigs.map((p) => p.ref))]; for (const r of own) if (r !== own[0] && !flow.shareGround(r, own[0]!)) out.add(`A ground that ${own[0]} and ${r} share is not on record.`); return few(out);
}

/** One verdict for every wire. "clear" needs both: no rule speaks against it, and nothing was missing to compare it. */
export function judge(doc: ProjectDoc, raw: Lookup, report: CheckReport = runChecks(doc, raw), only?: string): Map<string, Verdict> {
  const lookup: Lookup = (id) => { const p = raw(id); return p && settle(p); };
  const out = new Map<string, Verdict>(); const nets = buildNets(doc, lookup); const flow = new Flow(doc, lookup, nets);
  const own = new Map<Net, string[]>(); const gaps = new Map<Net, string[]>(); const at = new Map<string, Finding[]>(); const wide: Finding[] = []; const all = everyFinding(report); const place = new Map(all.map((f, i) => [f, i])); for (const f of all) if (!f.connections.length) wide.push(f); else for (const w of new Set(f.connections)) { const l = at.get(w); if (l) l.push(f); else at.set(w, [f]); }
  for (const net of nets) {
    for (const c of net.connections) { if (only !== undefined && c.id !== only) continue; const open = missing(net, c, own, gaps, flow, doc, lookup); const mine = [...(at.get(c.id) ?? []), ...wide.filter((f) => /* A board on its USB plug is no open question for its wires. */ !(f.rule === 'power.connected' && f.severity === 'info') && f.refs.some((r) => r === c.from.ref || r === c.to.ref) && (WIDE[f.rule] === 'all' || WIDE[f.rule]?.includes(c.signal) || /* The pins say what a wire carries. What somebody wrote on it does not switch a problem off. */ (net.kind === 'power' && WIDE[f.rule]?.includes('power'))))].sort((x, y) => place.get(x)! - place.get(y)!); const worst = VERDICT_ORDER.find((k) => mine.some((f) => kindOf(f) === k) || (k === 'missing' && !mayClear(open))) ?? 'clear'; out.set(c.id, { kind: worst, findings: [...new Set(mine.map((f) => listedAs(report, f)))], open }); }
  }
  return out;
}
/** The worst of several verdicts. Nothing at all is not a pass. */
export const worstOf = (l: Verdict[]): VerdictKind => (l.length ? VERDICT_ORDER.find((k) => l.some((v) => v.kind === k))! : 'missing');

/** What a wire was compared with: its ends, the parts there and what feeds them. When any of it changes, an earlier comparison speaks of something else. */
const signature = (c: Connection, doc: ProjectDoc): string => JSON.stringify([c.signal, ...[c.from, c.to].map((e) => [e.pin, partSignature(e.ref, doc, e.pin)]).sort()]);
const partSignature = (ref: string, doc: ProjectDoc, pin?: string): string => { const p = doc.parts.find((x) => x.ref === ref); const r = doc.rails.find((x) => x.id === p?.railId); return JSON.stringify([ref, p?.componentId ?? p?.name, p?.status === 'rejected', pin === undefined ? null : p?.pins?.filter((x) => x.name === pin), p?.ohms, p?.i2cAddress, p?.qty, r?.volts]); };
/** A short name for a problem, so that the same one is known again. */
const short = (s: string) => { let a = 0x811c9dc5; let b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return `${a.toString(36)}${b.toString(36)}`; };
/** Gives every long text a number, so that ten thousand problems on the same wires do not repeat it. */
class Numbered { private at = new Map<string, number>(); private texts: string[] = []; of(s: string): number { let n = this.at.get(s); if (n === undefined) { n = this.texts.push(s) - 1; this.at.set(s, n); } return n; } text(n: number): string { return this.texts[n]!; } }
/** A finding taken apart into the wires or parts it speaks of. A headline alone does not tell a second mistake from the first one. */
const pieces = (f: Finding, doc: ProjectDoc, signs: Map<string, number>, num: Numbered): string[] => { const ids = new Set(f.connections); const w = ids.size ? doc.connections.filter((c) => ids.has(c.id)) : []; const load = (r: string) => { const p = doc.parts.find((x) => x.ref === r); return f.rule === 'power.budget' ? JSON.stringify([p?.typMa, p?.peakMa, doc.rails.find((x) => x.id === p?.railId)?.maxMa]) : ''; }; /* Two mistakes of one kind can sit on the same wires, and some have neither wires nor parts. The headline and the parts keep them apart. When either changes, the mistake is another one, and it is shown again. */ /* The number in a name such as N3 or PWR_3 is only the place in a list. */ const who = num.of(`${f.rule}|${[...f.refs].sort().join('+')}|${f.title.replace(/\b(N|PWR_)\d+\b/g, '$1')}`); if (!w.length && !f.refs.length) return [`${who}|`]; return (w.length ? w.map((c) => { let s = signs.get(c.id); if (s === undefined) signs.set(c.id, (s = num.of(signature(c, doc)))); return s; }) : f.refs.map((r) => num.of(`${partSignature(r, doc)}${load(r)}`))).map((x) => `${who}|${x}`); };
const MOST_STOPS = 100;
export interface Stop { key: string; rule: string; title: string; explain: string; action: string; refs: string[]; /** Items of a proposal that this comes from are found through these. */ connections: string[] }
/** Confirmed incompatibilities that a change would bring in. A person has to have seen them before the change is made. */
export function stops(before: ProjectDoc, after: ProjectDoc, lookup: Lookup): Stop[] {
  const [a, b] = [runChecks(before, lookup), runChecks(after, lookup)].map((r) => everyFinding(r).filter((f) => kindOf(f) === 'incompatible')) as [Finding[], Finding[]]; const num = new Numbered(); const [sa, sb] = [new Map<string, number>(), new Map<string, number>()]; const had = new Set<string>(); for (const f of a) for (const x of pieces(f, before, sa, num)) had.add(x); const full = (x: string) => x.split('|').map((n) => (n ? num.text(Number(n)) : '')).join('|');
  const all = b.flatMap((f): Stop[] => { const now = pieces(f, after, sb, num).filter((x) => !had.has(x)); return now.length ? [{ key: short([f.rule, [...f.refs].sort().join('+'), ...now.map(full).sort()].join('\n')), rule: f.rule, title: f.title, explain: f.explain, action: f.action, refs: f.refs, connections: f.connections }] : []; });
  /* A part that would stick out of its housing or sit inside another one is as certain as a wrong voltage. It is put before the owner in the same way, also when the item was worked out for a design that has moved on since. */ const mk = (f: MechFinding) => `${f.rule}\n${f.title}`; const hadM = new Set(mechFindings(before).filter((f) => f.level === 'error').map(mk)); for (const f of mechFindings(after)) if (f.level === 'error' && !hadM.has(mk(f))) all.push({ key: short(`mech\n${mk(f)}`), rule: f.rule, title: f.title, explain: f.detail, action: 'Move or resize it first, or accept it knowing that the parts do not fit like this.', refs: [], connections: [] });
  /* So many cannot be read one by one. The last one stands for the rest, and its key changes with every one of them. */ if (all.length <= MOST_STOPS) return all; const rest = all.slice(MOST_STOPS); return [...all.slice(0, MOST_STOPS), { key: short(rest.map((x) => x.key).join()), rule: 'more', title: `${rest.length} more confirmed incompatibilities`, explain: 'There are too many to list one by one.', action: 'Do not accept this change. Make a smaller one.', refs: [...new Set(rest.flatMap((x) => x.refs))].slice(0, 200), connections: [...new Set(rest.flatMap((x) => x.connections))] }];
}

/** Everything that decides what is on a wire: the pins on its net and on every net behind a part that conducts, with the records of these parts. */
const surroundings = (c: Connection, doc: ProjectDoc, lookup: Lookup, nets: Net[], flow: Flow): string => {
  const n = nets.find((x) => x.connections.some((y) => y.id === c.id)); if (!n) return ''; const ends = new Set([key(c.from), key(c.to)]);
  const l = flow.spread(n).filter((t) => t.net.kind !== 'ground').flatMap((t) => t.net.pins.filter((p) => ends.has(key(p)) || t.net.kind === 'signal' || p.info?.role !== 'power-in')); return JSON.stringify([signature(c, doc), ...new Set(l.map((p) => `${key(p)}${partSignature(p.ref, doc, p.pin)}`))].sort());
};
/** Keeps the mark "reviewed" honest. It goes when the wire, its net or one of its parts changes, or when the documents say no by now. A new mark is refused where they say no or where nothing is on record. Returns the reason for a refusal. Without `before` nothing is refused, and marks that do not hold are taken away. */
export function settleReviews(before: ProjectDoc | null, next: ProjectDoc, lookup: Lookup): string | null {
  if (!next.connections.some((c) => c.status === 'reviewed')) return null; const fresh: Connection[] = []; const nets = buildNets(next, lookup); const old = before && buildNets(before, lookup); const now = new Flow(next, lookup, nets); const then = before && old && new Flow(before, lookup, old);
  if (before && old && then) for (const c of next.connections.filter((x) => x.status === 'reviewed')) { const was = before.connections.find((x) => x.id === c.id); if (was?.status !== 'reviewed') fresh.push(c); else if (surroundings(was, before, lookup, old, then) !== surroundings(c, next, lookup, nets, now)) c.status = 'provisional'; }
  const v = judge(next, lookup); for (const c of next.connections.filter((x) => x.status === 'reviewed')) {
    const x = v.get(c.id)!; const blind = [c.from, c.to].find((e) => { const p = next.parts.find((q) => q.ref === e.ref)!; return !lookup(p.componentId) && !p.pins?.length || !pinsOf(p, lookup).pins.some((q) => q.name === e.pin); }); /* A record that contradicts itself is nothing to review against. */ const torn = x.findings.find((f) => f.rule === 'part.record'); if (x.kind !== 'incompatible' && !blind && !torn) continue; if (!fresh.includes(c)) { c.status = 'provisional'; continue; }
    return `${c.from.ref} ${c.from.pin} to ${c.to.ref} ${c.to.pin} cannot be marked as reviewed. ${blind ? `Nothing is on record about ${blind.ref} ${blind.pin}, so there is nothing to compare` : (x.findings.find((f) => kindOf(f) === 'incompatible') ?? torn)!.title}.`;
  }
  return null;
}

/** After the record of a part changed: marks on every wire that it has a say in go away, because they were set against the old record. */
export function unsettle(doc: ProjectDoc, componentId: string, lookup: Lookup): number {
  const refs = new Set(doc.parts.filter((p) => p.componentId === componentId).map((p) => p.ref)); if (!refs.size || !doc.connections.some((c) => c.status === 'reviewed')) return 0; const nets = buildNets(doc, lookup); const flow = new Flow(doc, lookup, nets); let n = 0;
  for (const net of nets) if (flow.spread(net).some((t) => (t.net === net || t.net.kind !== 'ground') && t.net.pins.some((p) => refs.has(p.ref)))) for (const c of net.connections) if (c.status === 'reviewed') { const w = doc.connections.find((x) => x.id === c.id)!; w.status = 'provisional'; n++; } return n;
}

const ends = (a: { ref: string; pin: string }, b: { ref: string; pin: string }) => [key(a), key(b)].sort().join('~');
/** Instructions of one proposal that exclude each other. Applied one after the other they would leave whatever came last, and nobody would notice. */
export function contradictions(doc: ProjectDoc, items: ProposalItem[]): { ids: string[]; says: string }[] {
  const out: { ids: string[]; says: string }[] = []; const of = <K extends Op['op']>(k: K) => items.flatMap((i) => (i.op.op === k ? [{ id: i.id, op: i.op as Extract<Op, { op: K }> }] : [])); const adds = of('connection.add');
  for (const r of of('connection.remove')) { const c = doc.connections.find((x) => x.id === r.op.id); const a = c && adds.find((x) => ends(x.op.from, x.op.to) === ends(c.from, c.to) && x.op.signal === c.signal && (x.op.net ?? '') === (c.net ?? '')); if (a) out.push({ ids: [r.id, a.id], says: `One item removes the wire from ${key(c!.from)} to ${key(c!.to)}, and another adds the same wire.` }); }
  for (const c of of('connection.set')) { const r = items.find((x) => x.op.op === 'connection.remove' && x.op.id === c.op.id); if (r) out.push({ ids: [r.id, c.id], says: 'One item removes a wire, and another changes it.' }); }
  adds.forEach((a, i) => { const b = adds.slice(i + 1).find((x) => ends(a.op.from, a.op.to) === ends(x.op.from, x.op.to)); if (b) out.push({ ids: [a.id, b.id], says: `Two items wire ${key(a.op.from)} to ${key(a.op.to)}.` }); });
  for (const r of of('part.reject')) { const a = adds.find((x) => x.op.from.ref === r.op.ref || x.op.to.ref === r.op.ref); if (a) out.push({ ids: [r.id, a.id], says: `One item leaves out ${r.op.ref}, and another wires it.` }); const s = items.find((x) => (x.op.op === 'part.set' || x.op.op === 'part.replace') && x.op.ref === r.op.ref); if (s) out.push({ ids: [r.id, s.id], says: `One item leaves out ${r.op.ref}, and another changes it.` }); }
  const twice = <T>(l: { id: string; at: string; v: T }[], what: (at: string) => string) => { l.forEach((a, i) => { const b = l.slice(i + 1).find((x) => x.at === a.at && JSON.stringify(x.v) !== JSON.stringify(a.v)); if (b) out.push({ ids: [a.id, b.id], says: what(a.at) }); }); };
  /* The same field of the same thing, twice. */ const fields = (o: object, skip: string[]) => Object.entries(o).filter(([k, v]) => v !== undefined && !['op', 'componentId', 'railId', ...skip].includes(k)); twice(of('firmware.file').map((x) => ({ id: x.id, at: x.op.path.toLowerCase().replace(/^(?:\.\/)+/, ''), v: x.op })), (f) => `Two items write the file ${f}.`); twice(of('connection.set').flatMap((x) => fields(x.op, ['id']).map(([k, v]) => ({ id: x.id, at: `${k} of the wire ${x.op.id}`, v }))), (f) => `Two items change the ${f}.`); twice(of('enclosure.set').flatMap((x) => fields(x.op, []).map(([k, v]) => ({ id: x.id, at: `${k} of the enclosure`, v }))), (f) => `Two items change the ${f}.`); twice(of('firmware.set').map((x) => ({ id: x.id, at: 'board of the firmware', v: x.op.board })), (f) => `Two items change the ${f}.`); twice(of('block.set').map((x) => ({ id: x.id, at: x.op.id, v: x.op.label })), (f) => `Two items name the block ${f}.`); twice(of('rail.set').flatMap((x) => (x.op.note === undefined ? [] : [{ id: x.id, at: x.op.id, v: x.op.note }])), (r) => `Two items write a different note on the supply ${doc.rails.find((q) => q.id === r)?.name ?? r}.`); twice(of('requirement.edit').flatMap((x) => fields(x.op, ['id']).map(([k, v]) => ({ id: x.id, at: `${k} of the requirement ${x.op.id}`, v }))), (f) => `Two items change the ${f}.`); twice(of('part.set').flatMap((x) => fields(x.op, ['ref']).map(([k, v]) => ({ id: x.id, at: `${k} of ${x.op.ref}`, v }))), (f) => `Two items change the ${f}.`);
  twice([...of('part.set').flatMap((x) => (x.op.componentId ? [{ id: x.id, at: x.op.ref, v: x.op.componentId }] : [])), ...of('part.replace').map((x) => ({ id: x.id, at: x.op.ref, v: x.op.componentId }))], (r) => `Two items make a different part of ${r}.`);
  twice([...of('part.add'), ...of('part.set')].flatMap((x) => (x.op.railId !== undefined ? [{ id: x.id, at: x.op.ref, v: x.op.railId }] : [])), (r) => `Two items put ${r} on different supplies.`); twice([...of('rail.set')].map((x) => ({ id: x.id, at: x.op.id, v: x.op.maxMa })), (r) => `Two items give the supply ${doc.rails.find((q) => q.id === r)?.name ?? r} different limits.`);
  twice(of('envelope.part').flatMap((x) => (x.op.id === null ? [] : [{ id: x.id, at: x.op.id, v: x.op.componentId }])), (r) => `Two items give the entry ${doc.envelope.find((e) => e.id === r)?.item ?? r} different sizes.`); twice(of('enclosure.board').map((x) => ({ id: x.id, at: x.op.id, v: x.op.componentId })), (r) => `Two items make the board mount ${doc.enclosure?.boards.find((b) => b.id === r)?.name ?? r} for different boards.`);
  for (const u of of('enclosure.unmount')) { const a = of('enclosure.board').find((x) => x.op.id === u.op.id); if (a) out.push({ ids: [u.id, a.id], says: 'One item takes a board mount away, and another changes it.' }); } for (const r of of('envelope.remove')) { const a = of('envelope.part').find((x) => x.op.id === r.op.id); if (a) out.push({ ids: [r.id, a.id], says: 'One item removes an entry of the dimension sheet, and another changes it.' }); } for (const r of of('part.reject')) { const a = of('part.add').find((x) => x.op.ref === r.op.ref); if (a) out.push({ ids: [r.id, a.id], says: `One item adds ${r.op.ref}, and another leaves it out.` }); }
  const files = of('firmware.file').map((x) => ({ id: x.id, at: x.op.path.toLowerCase().replace(/^(?:\.\/)+/, '') })); for (const a of files) { const b = files.find((x) => x.at.startsWith(`${a.at}/`)); if (b) out.push({ ids: [a.id, b.id], says: `One item writes ${a.at} as a file, and another uses it as a folder.` }); }
  return out;
}

/** What a voltage would meet at the supply pins and at the signal pins of a part, from its record alone. No sentence is read for it. */
export interface Meets { ref: string; name: string; supply: { kind: VerdictKind; says: string }; signal: { kind: VerdictKind; says: string } }
const volt = (v: number) => `${Math.round(v * 1000) / 1000} V`;
export function meets(v: number, ref: string, doc: ProjectDoc, lookup: Lookup): Meets | null {
  const p = doc.parts.find((x) => x.ref === ref && x.status !== 'rejected'); if (!p) return null; const s = lookup(p.componentId); const name = p.name; const none = (says: string) => ({ kind: 'missing' as const, says }); if (!s) return { ref, name, supply: none('Not an exact part, so nothing is on record.'), signal: none('Not an exact part, so nothing is on record.') };
  if (v < 0) { const says = { kind: 'incompatible' as const, says: 'A voltage below ground. Nothing on record allows it.' }; return { ref, name, supply: says, signal: says }; }
  const nets = pinsOf(p, lookup).pins.map((info): Net => ({ id: info.name, name: info.name, kind: 'signal', connections: [], pins: [{ ref, pin: info.name, part: p, spec: s, info }] })); const flow = new Flow(doc, lookup, nets); const limits = (role: Pin['role']) => nets.filter((n) => n.pins[0]!.info!.role === role && !n.pins[0]!.info!.reserved && n.pins[0]!.info!.dir !== 'out').map((n) => ({ pin: n.name, l: flow.limit(n.pins[0]!) }));
  const say = (l: { pin: string; l: ReturnType<Flow['limit']> }[], what: string, nothing: string): Meets['supply'] => {
    const sure = l.filter((x) => x.l?.sure); if (!sure.length) return none(nothing); const low = [...sure].sort((a, b) => a.l!.v - b.l!.v)[0]!; const x = low.l!; const all = sure.every((q) => q.l!.v === x.v); const at = all ? what : low.pin; const text = x.nominal ? `made for ${volt(x.v)}` : `up to ${volt(x.v)}`;
    const high = (q: NonNullable<typeof x>) => (q.nominal ? v > q.v * 1.25 : v > q.v * 1.0001); const fits = sure.find((q) => !high(q.l!) && q.l!.v > x.v * 1.1 && v >= (q.l!.low ?? (q.l!.nominal ? q.l!.v * 0.9 : 0))); if (high(x) && fits) return { kind: 'possible', says: `It depends on the pin. ${low.pin}: ${text}. ${fits.pin}: ${fits.l!.nominal ? `made for ${volt(fits.l!.v)}` : `up to ${volt(fits.l!.v)}`}.` };
    if (x.nominal ? v > x.v * 1.25 : v > x.v * 1.0001) return { kind: 'incompatible', says: `Too high for ${at}: ${text}.` }; if (x.nominal && v > x.v * 1.1) return { kind: 'possible', says: `More than usual for ${at}: ${text}, and no limit is on record.` }; if (what === 'its supply' && x.low === undefined && x.nominal && v < x.v * 0.9) return { kind: 'possible', says: `Less than usual for ${at}: ${text}, and no lowest value is on record.` }; if (x.low !== undefined && v < x.low * 0.999) return { kind: 'possible', says: `Too low for ${at}: at least ${volt(x.low)}.` }; if (sure.length < l.length) return none(`${low.pin}: ${text}. Nothing is on record for ${l.find((q) => !q.l?.sure)!.pin}.`); return { kind: 'clear', says: `By voltage alone it fits ${at}: ${text}. Pin, plug, polarity and current are not compared here.` };
  };
  const feeds = limits('power-in'); const r = s.ratings.supplyV; if (!feeds.length && r && r.basis !== 'unknown' && (r.max ?? r.typ) !== undefined) feeds.push({ pin: 'its supply', l: { v: (r.max ?? r.typ)!, sure: stated(r.basis), nominal: r.max === undefined, ...(r.min !== undefined ? { low: r.min } : {}) } }); return { ref, name, supply: say(feeds, 'its supply', feeds.length ? 'Its supply range is not on record.' : 'It has no supply pin on record.'), signal: say(limits('signal'), 'its signal pins', limits('signal').length ? 'The highest voltage of its signal pins is not on record.' : 'It has no signal pin on record.') };
}
