import { useEffect, useMemo, useState } from 'react';
import type { Impact as Data, Torn } from '../../core/impact.ts';
import type { Connection, ProjectPart } from '../../core/project.ts';
import { key, pinsOf, type Lookup } from '../../core/wiring.ts';
import { catalog, post, useBox, type ProjectView } from '../api.ts';
import { when } from './kit.tsx';
import { Wiring, type Bench } from './Wiring.tsx';

export interface Lapse { id: string; title: string; created: string; why: string }
export interface Then { parts: ProjectPart[]; connections: Connection[] }
const NET = { new: 'New', gone: 'Gone', joined: 'Joined', split: 'Split', grows: 'Larger', shrinks: 'Smaller', changed: 'Changed' } as const; const TONE = { new: 'd-added', gone: 'd-removed', joined: 'd-changed', split: 'd-changed', grows: 'd-changed', shrinks: 'd-changed', changed: 'd-changed' } as const;
const nothing = () => {};

/** The touched parts and their direct neighbours, before and after, on the same drawing. */
function Drawing({ v, then, impact }: { v: ProjectView; then: Then; impact: Data }) {
  const cat = useBox(catalog); const [side, setSide] = useState<'after' | 'before'>('after'); const own = v.parts; const doc = v.project.doc;
  const { was, now, bench } = useMemo(() => {
    const byId = new Map([...(cat?.parts ?? []), ...(own ?? [])].map((p) => [p.id, p])); const lookup: Lookup = (c) => (c ? byId.get(c) : undefined); const ids = new Set(impact.wires.map((w) => w.id)); const refs = new Set(impact.parts.map((p) => p.ref)); const live = doc.parts.filter((p) => p.status !== 'rejected');
    // Wires between the shown parts are drawn as well, so that nothing looks loose that is not.
    const cut = (parts: ProjectPart[], wires: Connection[]) => { const l = parts.filter((p) => refs.has(p.ref)); const r = new Set(l.map((p) => p.ref)); return { ...doc, parts: l, connections: wires.filter((c) => r.has(c.from.ref) && r.has(c.to.ref)) }; }; const [a, b] = [cut(live, doc.connections), cut(then.parts, then.connections)]; const more = (d: { connections: Connection[] }) => (ref: string) => (d.connections.some((c) => c.from.ref === ref || c.to.ref === ref) ? 'Other wires, not shown' : 'Nothing connected');
    // Only a few parts are shown, so they stand close together, in the same place on both sides. The one with the most wires stands above the others, so that no wire between two others runs through it.
    const all = [...a.connections, ...b.connections]; const at = (ref: string) => new Set(all.flatMap((c) => [c.from, c.to]).filter((e) => e.ref === ref).map((e) => e.pin)).size; const tall = (ref: string) => 58 + Math.max(1, at(ref)) * 24; const order = [...new Set([...b.parts, ...a.parts].map((p) => p.ref))].sort((x, y) => at(y) - at(x)); const spots = new Map<string, { x: number; y: number }>(); const top = order[0] ? tall(order[0]) + 28 : 0; const low = [top, top];
    order.forEach((r, i) => { if (!i) { spots.set(r, { x: 330, y: 0 }); return; } const k = low[0]! <= low[1]! ? 0 : 1; spots.set(r, { x: k ? 660 : 0, y: low[k]! }); low[k]! += tall(r) + 28; });
    for (const s of [a, b]) s.parts = s.parts.map((p) => ({ ...p, ...spots.get(p.ref) }));
    const pins = new Map([...a.parts, ...b.parts].map((p) => [p.ref, pinsOf(p, lookup).pins])); const base = { all: new Map(), pin: (p: { ref: string; pin: string }) => pins.get(p.ref)?.find((x) => x.name === p.pin), volts: new Map(), verdicts: new Map(), names: new Map(), only: null } as const; const spot = (c: Connection) => `${key(c.from)} ${key(c.to)}`; const old = new Map(a.connections.map((c) => [c.id, spot(c)])); const next = new Map(b.connections.map((c) => [c.id, spot(c)]));
    const lost = new Set(a.connections.filter((c) => next.get(c.id) !== spot(c)).map((c) => c.id)); return { was: a, now: b, bench: { after: { ...base, net: new Set<string>(), fresh: new Set(b.connections.filter((c) => old.get(c.id) !== spot(c)).map((c) => c.id)), gone: a.connections.filter((c) => lost.has(c.id)), idle: more(then) } as Bench, before: { ...base, net: new Set([...lost].filter((x) => ids.has(x))), fresh: new Set<string>(), gone: [], idle: more(doc) } as Bench } };
  }, [cat, own, doc, then, impact]);
  const shown = side === 'after' ? now : was; if (!was.parts.length && !now.parts.length) return null;
  return <div className="stack tight"><div className="row" role="group" aria-label="State of the circuit"><button className="btn sm" aria-pressed={side === 'before'} onClick={() => setSide('before')}>Before</button><button className="btn sm" aria-pressed={side === 'after'} onClick={() => setSide('after')}>After</button><span className="small dim">{side === 'after' ? 'New wires are marked. Dotted wires are gone.' : 'The design as it is now.'}</span></div>
    {shown.parts.length ? <div className="panel flush" data-side={side}><Wiring key={side} doc={shown} bench={bench[side]} picked={null} wire={null} start={null} marks={{ refs: [], wires: [] }} onPart={nothing} onWire={nothing} onPin={nothing} onMove={nothing} /></div> : <p className="small soft">None of these parts is in the design {side === 'after' ? 'any more' : 'yet'}.</p>}</div>;
}

/** What the change does to the circuit. It is worked out from the records of both states, not from the words of the proposal. */
export function Impact({ v, impact: d, then, lapses }: { v: ProjectView; impact: Data | null; then: Then | null; lapses: Lapse[] }) {
  const [draw, setDraw] = useState(false); const turn = (l: Data['supplies']) => <ul className="small stack tight">{l.map((s) => <li key={s.title}><strong>{s.title}</strong><div>Before: <span className="soft">{s.was}</span></div><div>After: <span className={s.worse ? 't-warning' : ''}>{s.now}</span></div></li>)}</ul>;
  return <>{d?.electrical && <section className="stack tight impact" aria-label="Effect on the circuit"><h4>Effect on the circuit</h4>
    <p className="small">{[[d.parts.length, 'part'], [d.wires.length, 'wire'], [d.pins.length, 'pin'], [d.nets.length, 'net']].map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ')} {d.parts.length + d.wires.length + d.pins.length + d.nets.length === 1 ? 'is' : 'are'} touched.</p>
    {then && <details className="small" open={draw} onToggle={(e) => setDraw(e.currentTarget.open)}><summary>See the drawing before and after</summary>{draw && <Drawing v={v} then={then} impact={d} />}</details>}
    <details className="small"><summary>Parts and pins</summary><ul className="stack tight">{d.parts.map((p) => <li key={p.ref}><strong>{p.ref}</strong>, {p.name}. <span className="soft">{p.says}.</span></li>)}</ul>{d.pins.length > 0 && <ul className="stack tight">{d.pins.map((p) => <li key={p.pin}><strong>{p.pin}</strong>: <span className="soft">{p.was}</span>, then {p.now}</li>)}</ul>}</details>
    {d.nets.length > 0 && <details className="small"><summary>Nets, {d.nets.length}</summary><ul className="stack tight">{d.nets.map((n) => <li key={`${n.how}${n.name}${n.says}`}><strong className={TONE[n.how]}>{NET[n.how]}</strong> {n.name}. <span className="soft">{n.says}.</span></li>)}</ul></details>}
    {d.supplies.length > 0 && <details className="small" open={d.supplies.some((s) => s.worse)}><summary>Power, {d.supplies.length}</summary>{turn(d.supplies)}</details>}
    {d.interfaces.length > 0 && <details className="small" open={d.interfaces.some((s) => s.worse)}><summary>Interfaces, {d.interfaces.length}</summary>{turn(d.interfaces)}</details>}
    {d.asks.length > 0 && <div className="note warn small stack tight"><strong>The rules ask for more</strong><ul className="stack tight">{d.asks.slice(0, 6).map((a) => <li key={a.title}>{a.title}. <span className="soft">{a.action}{a.fresh ? '' : ' This was open before.'}</span></li>)}</ul>{d.asks.length > 6 && <p className="dim">And {d.asks.length - 6} more, in the findings.</p>}</div>}
    {d.unknowns.length > 0 && <details className="small"><summary>Still unknown, {d.unknowns.length}{d.unknowns.some((u) => u.fresh) ? `, ${d.unknowns.filter((u) => u.fresh).length} of them new` : ''}</summary><ul className="stack tight">{d.unknowns.map((u) => <li key={u.title}>{u.title}{u.fresh && <span className="dim">, new with this change</span>}</li>)}</ul></details>}</section>}
    {lapses.length > 0 && <section className="small stack tight" aria-label="Results that would be out of date"><h4>Results that would be out of date</h4><ul className="stack tight">{lapses.map((l) => <li key={l.id}>{l.title}{l.created && `, ${when(l.created)}`}. <span className="soft">{l.why}</span></li>)}</ul><p className="dim">They stay on record and are marked. Work them out again afterwards.</p></section>}</>;
}
/** A choice that cannot be accepted, with the way out. */
export function TornNote({ t, add }: { t: Torn; add: () => void }) { return <div className="note warn stack tight" role="alert"><p>{t.says}</p>{!t.lost && <div className="row"><button className="btn sm" onClick={add}>Tick what belongs to it</button></div>}</div>; }

interface AcrossData { groups: { bench: string; title: string; entries: { state: 'stale' | 'look'; what: string; why: string }[] }[]; skipped: number; says: string }
/** What the ticked items of a proposal would touch on the other workbenches: housing, firmware, bill of materials, steps, test plans, stored results. Worked out on a copy, before anything is accepted. */
export function Across({ id, proposal, only, onSettled }: { id: string; proposal: string; only: string[]; /** Told once this section has its final height for these items. Until then the buttons below it would move away from under a click. */ onSettled?: (only: string) => void }) {
  const [d, setD] = useState<AcrossData | null>(null); const [bad, setBad] = useState(false); const pick = only.join('|');
  useEffect(() => { let live = true; setD(null); setBad(false); if (!only.length) return; post<AcrossData>(`/projects/${id}/unified/across`, { proposal, only }).then((x) => { if (live) { setD(x); onSettled?.(pick); } }).catch(() => { if (live) { setBad(true); onSettled?.(pick); } }); return () => { live = false; }; }, [id, proposal, pick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (bad) return <p className="small soft">What this touches on the other workbenches could not be worked out. The decision is not affected by that.</p>; if (!d) return null;
  return <section className="stack tight" aria-label="Across the workbenches"><h4>Across the workbenches</h4><p className="small soft">{d.says}{d.skipped ? ` ${d.skipped} of the ticked items cannot be applied and are not counted.` : ''}</p>{d.groups.map((g) => <details key={g.bench} className="small"><summary>{g.title}, {g.entries.length}</summary><ul className="small stack tight">{g.entries.map((x, i) => <li key={i}><strong className={x.state === 'stale' ? 't-warning' : 'dim'}>{x.state === 'stale' ? 'Out of date then' : 'Look at it again'}:</strong> {x.what} <span className="dim">{x.why}</span></li>)}</ul></details>)}</section>;
}

