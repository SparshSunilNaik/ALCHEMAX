// What a proposal would do to the circuit: parts, pins, nets, supplies, interfaces, what is still unknown, and which extra parts it asks for.
// Everything is worked out by comparing the design before with the design after. Nothing here is read from the words of the proposal.
import { everyFinding, runChecks, type CheckReport, type Finding } from './checks.ts';
import { diffFindings, notIn } from './diff.ts';
import { effects } from './effects.ts';
import { BUSES, buses, type Bus } from './interfaces.ts';
import type { Connection, ProjectDoc } from './project.ts';
import { decision, applyItems, needsOf, OP_NAMES, type Origin, type ProposalItem } from './proposal.ts';
import { kindOf } from './verdict.ts';
import { buildNets, key, type Lookup, type Net } from './wiring.ts';

export interface PartChange { ref: string; name: string; how: 'new' | 'gone' | 'other part' | 'other supply' | 'wires only'; says: string }
export interface WireChange { id: string; title: string; how: 'new' | 'gone' | 'moved' | 'changed'; signal: string; was: string | null }
export interface PinChange { pin: string; was: string; now: string }
export interface NetChange { name: string; how: 'new' | 'gone' | 'joined' | 'split' | 'grows' | 'shrinks' | 'changed'; says: string; plus: string[]; minus: string[] }
export interface Turn { title: string; was: string; now: string; worse: boolean }
export interface Impact {
  /** False when a proposal has nothing to do with the electronics. Then all lists are empty. */ electrical: boolean;
  parts: PartChange[]; wires: WireChange[]; pins: PinChange[]; nets: NetChange[]; supplies: Turn[]; interfaces: Turn[];
  /** What cannot be judged about the parts that are touched. "fresh" is true when the change brings the question in. */ unknowns: { title: string; fresh: boolean }[];
  /** Parts and wires that the rules ask for after the change. */ asks: { title: string; action: string; fresh: boolean }[];
}
/** A choice of items that would leave a half-finished circuit, although the whole proposal would not. */
export interface Torn { says: string; /** Items that belong to the choice. */ missing: string[]; /** Some of them were rejected, so this proposal cannot be finished any more. */ lost: boolean; findings: string[] }

/** Rules that speak when a part or a wire is missing. */
const ASKS = new Set(['part.support', 'i2c.pullup', 'led.resistor', 'ground.common', 'power.connected', 'interface.complete', 'spi.select']);
const ELECTRICAL = /^(?:part\.(?:add|set|reject|replace)|connection\.|rail\.)/;
export const isElectrical = (i: Pick<ProposalItem, 'op'>) => ELECTRICAL.test(i.op.op);
const title = (c: Connection) => `${c.from.ref} ${c.from.pin} to ${c.to.ref} ${c.to.pin}`; const ends = (c: Connection) => [key(c.from), key(c.to)].sort().join('~');
const say = (k: string) => k.replace('.', ' ');

/** The names of a few things, and how many more there are. */
const few = (l: string[], n = 4) => (l.length <= n ? l.join(', ') : `${l.slice(0, n).join(', ')} and ${l.length - n} more`);
const busText = (b: Bus) => (b.lacks.length ? `lacks ${few(b.lacks.map((l) => `${l.job} at ${l.ref}`))}` : `${b.nets.length} ${b.nets.length === 1 ? 'line' : 'lines'}, none missing by the records`);

export function impact(a0: ProjectDoc, b0: ProjectDoc, lookup: Lookup, reports?: { a: CheckReport; b: CheckReport }): Impact {
  const parts: PartChange[] = []; const wires: WireChange[] = []; const live = (d: ProjectDoc, ref: string) => d.parts.find((p) => p.ref === ref && p.status !== 'rejected');
  /* A part that leaves takes its wires with it, also when nobody lists them. */ const alive = (d: ProjectDoc) => ({ ...d, connections: d.connections.filter((c) => live(d, c.from.ref) && live(d, c.to.ref)) }); const [a, b] = [alive(a0), alive(b0)];
  for (const c of b.connections) { const o = a.connections.find((x) => x.id === c.id); if (!o) wires.push({ id: c.id, title: title(c), how: 'new', signal: c.signal, was: null }); else if (ends(o) !== ends(c)) wires.push({ id: c.id, title: title(c), how: 'moved', signal: c.signal, was: title(o) }); else if (o.signal !== c.signal || (o.net ?? '') !== (c.net ?? '')) wires.push({ id: c.id, title: title(c), how: 'changed', signal: c.signal, was: `${o.signal}${o.net ? `, ${o.net}` : ''}` }); }
  for (const c of a.connections) if (!b.connections.some((x) => x.id === c.id)) wires.push({ id: c.id, title: title(c), how: 'gone', signal: c.signal, was: null });
  const touched = new Set(wires.flatMap((w) => [a, b].flatMap((d) => d.connections.filter((c) => c.id === w.id && (d === b || w.how !== 'changed')).flatMap((c) => [key(c.from), key(c.to)])))); const wiresAt = new Map<string, number>(); for (const w of wires) for (const r of new Set([a, b].flatMap((d) => d.connections.filter((c) => c.id === w.id).flatMap((c) => [c.from.ref, c.to.ref])))) wiresAt.set(r, (wiresAt.get(r) ?? 0) + 1);
  for (const ref of new Set([...a.parts, ...b.parts].map((p) => p.ref))) {
    const [x, y] = [live(a, ref), live(b, ref)]; if (!x && !y) continue; const rail = (d: ProjectDoc, id: string | undefined) => (id ? d.rails.find((r) => r.id === id)?.name ?? id : 'no supply on record'); const n = wiresAt.get(ref) ?? 0; const wired = n ? `${n} ${n === 1 ? 'wire' : 'wires'} change${n === 1 ? 's' : ''}` : '';
    if (!x) parts.push({ ref, name: y!.name, how: 'new', says: `New in the design${y!.railId ? `, on ${rail(b, y!.railId)}` : ''}` }); else if (!y) parts.push({ ref, name: x.name, how: 'gone', says: 'Taken out of the design' });
    else if ((x.componentId ?? x.name) !== (y.componentId ?? y.name)) parts.push({ ref, name: y.name, how: 'other part', says: `Was ${x.name}` }); else if (x.railId !== y.railId) parts.push({ ref, name: y.name, how: 'other supply', says: `From ${rail(a, x.railId)} to ${rail(b, y.railId)}` }); else if (wiresAt.has(ref)) parts.push({ ref, name: y.name, how: 'wires only', says: wired });
  }
  const railsMoved = JSON.stringify(a.rails) !== JSON.stringify(b.rails); if (!parts.length && !wires.length && !railsMoved) return { electrical: false, parts: [], wires: [], pins: [], nets: [], supplies: [], interfaces: [], unknowns: [], asks: [] };

  const [na, nb] = [buildNets(a, lookup), buildNets(b, lookup)]; const held = new Map([...na, ...nb].map((n) => [n, n.pins.map(key)])); const has = (n: Net) => held.get(n)!; /* A pin is on one net at most, so a net is found by its pin at once. */ const owner = (l: Net[]) => new Map(l.flatMap((n) => has(n).map((k) => [k, n] as const))); const own = new Map([[na, owner(na)], [nb, owner(nb)]]); const find = (l: Net[], k: string) => own.get(l)!.get(k); const place = new Map(nb.map((n, i) => [n, i]));
  // A pin is listed when its own wires change. What happens to the rest of its net is said once, at the net.
  const pins = [...touched].sort((x, y) => x.localeCompare(y, 'en', { numeric: true })).flatMap((k): PinChange[] => { const [x, y] = [find(na, k), find(nb, k)]; const t = (n: Net | undefined) => (n ? `on ${n.name}` : 'no wire'); const more = x && y && t(x) === t(y) ? `, ${y.pins.length} pins` : ''; return t(x) === t(y) && x?.pins.length === y?.pins.length ? [] : [{ pin: say(k), was: more ? `on ${x!.name}, ${x!.pins.length} pins` : t(x), now: `${t(y)}${more}` }]; });
  const nets: NetChange[] = []; const near = (n: Net) => has(n).some((k) => touched.has(k));
  // An old net lives on in the new one that holds most of its pins. A single pin that moves over does not join two nets.
  const heirs = new Map(na.map((o) => { const n = new Map<Net, number>(); for (const k of has(o)) { const x = find(nb, k); if (x) n.set(x, (n.get(x) ?? 0) + 1); } return [o, [...n].sort((x, y) => y[1] - x[1] || place.get(x[0])! - place.get(y[0])!)[0]?.[0]] as const; }));
  for (const n of nb.filter(near)) {
    const now = has(n); const from = na.filter((o) => heirs.get(o) === n); const met = new Set(now.map((k) => find(na, k))); const part = na.find((o) => met.has(o)); const old = new Set(from.flatMap(has)); const plus = now.filter((k) => !old.has(k)).map(say); const minus = [...old].filter((k) => !now.includes(k)).map(say); const moves = [plus.length ? `${few(plus)} joined` : '', minus.length ? `${few(minus)} left` : ''].filter(Boolean).join(', ');
    if (!from.length) nets.push(part && now.filter((k) => has(part).includes(k)).length > 1 ? { name: n.name, how: 'split', says: `Was part of ${part.name}, and is a net of its own now`, plus: [], minus } : { name: n.name, how: 'new', says: `New, joins ${few(plus)}`, plus, minus: [] });
    else if (from.length > 1) nets.push({ name: n.name, how: 'joined', says: `${from.map((o) => o.name).join(' and ')} become one net`, plus, minus });
    else if (moves) nets.push({ name: n.name, how: plus.length && minus.length ? 'changed' : plus.length ? 'grows' : 'shrinks', says: moves, plus, minus }); else if (from[0]!.name !== n.name || from[0]!.kind !== n.kind) nets.push({ name: n.name, how: 'changed', says: `Was ${from[0]!.name}${from[0]!.kind !== n.kind ? `, ${from[0]!.kind}` : ''}`, plus, minus });
  }
  for (const o of na.filter(near)) if (!heirs.get(o)) nets.push({ name: o.name, how: 'gone', says: `Joined ${few(has(o).map(say))} before`, plus: [], minus: has(o).map(say) });

  const supplies = effects(a, b, lookup).list.filter((e) => e.area === 'power').map((e): Turn => ({ title: e.title, was: e.was, now: e.now, worse: e.tone === 'worse' }));
  const [ba, bb] = [buses(a, lookup), buses(b, lookup)]; const met = (x: Bus, y: Bus) => x.kind === y.kind && x.nets.some((n) => n.pins.some((p) => y.nets.some((m) => m.pins.includes(p)))); const nameOf = (x: Bus) => `${BUSES[x.kind].name}: ${few(x.members.map((m) => m.ref), 5)}`; const interfaces: Turn[] = [];
  for (const y of bb) { const x = ba.find((o) => met(o, y)); const [was, now] = [x ? busText(x) : 'not wired', busText(y)]; const same = x && JSON.stringify([x.nets.map((n) => [...n.pins].sort()), x.lacks.map((l) => [l.ref, l.job])]) === JSON.stringify([y.nets.map((n) => [...n.pins].sort()), y.lacks.map((l) => [l.ref, l.job])]); if (same) continue; interfaces.push({ title: nameOf(y), was: x && nameOf(x) !== nameOf(y) ? `${nameOf(x)}, ${was}` : was, now, worse: y.lacks.length > (x?.lacks.length ?? 0) }); }
  for (const x of ba) if (!bb.some((y) => met(x, y))) interfaces.push({ title: nameOf(x), was: busText(x), now: 'not wired', worse: false });

  const [ra, rb] = [reports?.a ?? runChecks(a0, lookup), reports?.b ?? runChecks(b0, lookup)]; const added = new Set(diffFindings(everyFinding(ra), everyFinding(rb)).added); const ids = new Set(wires.map((w) => w.id)); const refs = new Set(parts.map((p) => p.ref)); const mine = (f: Finding) => added.has(f) || f.refs.some((r) => refs.has(r)) || f.connections.some((c) => ids.has(c)); const near2 = everyFinding(rb).filter(mine); const once = <T extends { title: string }>(l: T[]) => { const had = new Set<string>(); return l.filter((x) => !had.has(x.title) && had.add(x.title)).slice(0, 300); };
  return { electrical: true, parts, wires, pins, nets, supplies, interfaces, unknowns: once(near2.filter((f) => kindOf(f) === 'missing' && !ASKS.has(f.rule)).map((f) => ({ title: f.title, fresh: added.has(f) }))).sort((x, y) => Number(y.fresh) - Number(x.fresh)), asks: once(near2.filter((f) => ASKS.has(f.rule)).map((f) => ({ title: f.title, action: f.action, fresh: added.has(f) }))).sort((x, y) => Number(y.fresh) - Number(x.fresh)) };
}

/** A part of a proposal may only be accepted when the circuit is not worse off than with all of it. Problems that the whole proposal has as well are shown elsewhere and are no reason here. */
export function torn(doc: ProjectDoc, p: { source: string; items: ProposalItem[]; decisions: Record<string, unknown> }, chosen: string[], lookup: Lookup, basis: Origin, at: string): Torn | null {
  const pick = new Set(chosen); const rest = p.items.filter((i) => !pick.has(i.id) && decision(p, i.id) !== 'accepted' && isElectrical(i)); if (!rest.length || !p.items.some((i) => pick.has(i.id) && isElectrical(i))) return null;
  const make = (ids: Set<string>) => applyItems(doc, p.items.filter((i) => ids.has(i.id)), lookup, basis, at).doc; const bad = (d: ProjectDoc) => everyFinding(runChecks(d, lookup)).filter((f) => f.severity === 'error' || f.severity === 'warning');
  const half = bad(make(pick)); const fresh = diffFindings(bad(doc), half).added; if (!fresh.length) return null; const all = bad(make(new Set([...pick, ...rest.map((i) => i.id)]))); const only = notIn(all, fresh); if (!only.length) return null;
  const need = new Set<string>(); const names = (l: Finding[]) => new Set(l.map((f) => `${f.rule} ${f.title}`)); const open = names(only); let left = open.size;
  // One missing item after the other is tried, and kept when it takes a problem away.
  const until = performance.now() + 1500; /* On a large design there is no time to try them all. Then the whole rest is named. */ for (const i of rest.length <= 40 ? rest : []) { if (!left || performance.now() > until) break; const more = [i.id, ...needsOf(p, i.id).filter((x) => rest.some((r) => r.id === x))]; const now = names(bad(make(new Set([...pick, ...need, ...more])))); const n = [...open].filter((k) => now.has(k)).length; if (n < left) { left = n; for (const x of more) need.add(x); } }
  const missing = left ? rest.map((i) => i.id) : [...need]; const lost = missing.some((x) => decision(p, x) === 'rejected'); const what = few([...new Set(missing.map((x) => OP_NAMES[p.items.find((i) => i.id === x)!.op.op].toLowerCase()))]);
  return { missing, lost, findings: only.slice(0, 200).map((f) => f.title), says: `This choice would leave the circuit half finished: ${few(only.map((f) => f.title.replace(/\.$/, '')), 3)}. The whole proposal does not have this problem. ${lost ? 'What belongs to it was rejected. Reject the rest and ask for the change again.' : `${missing.length === 1 ? 'One more change belongs' : `${missing.length} more changes belong`} to it: ${what}.`}` };
}
