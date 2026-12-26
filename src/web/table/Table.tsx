import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { TRAY, type PartState, type Scene, type ScenePart } from '../../core/scene.ts';
import type { Enclosure } from '../../core/project.ts';
import { PartArt, Plate, Tray } from './Art.tsx';
import { CaseArt } from './CaseArt.tsx';
import { anchor, callouts, edge, look, place } from './fit.ts';
import { bounds, camera, corners, cornersOf, frame, hull, local, mix, onTable, paintOrder, pathOf, pose, project, type P2, type Solid } from './iso.ts';
import type { Layers } from './layout.ts';

export const STATE_INK: Record<PartState, string> = { error: '#e47882', warning: '#e8b96f', unknown: '#a899ef', clear: '#5b6785' };
const STATE_SAYS: Record<PartState, string> = { error: 'error', warning: 'warning', unknown: 'open question', clear: 'nothing found' };
export interface TableProps {
  scene: Scene; t: number; yaw: number; zoom: number; w: number; h: number; picked: string | null; onPick: (id: string | null) => void; onTurn: (yaw: number) => void; states?: Map<string, PartState>; layers: Layers; enclosure?: Enclosure;
  /** Notes pinned to each part, by reference, and to each connection. */
  pins?: Map<string, number>;
  /** Set while the owner arranges the drawing. Moves are in millimetres on the table top. */
  arrange?: { move: (id: string, dx: number, dy: number) => void; turn: (id: string) => void } | null;
}
const LINK_INK = { power: '#e8b96f', data: '#72d6e8', mechanical: '#e39a6c', thermal: '#d59ac6' } as const;
const LAYER_OF = { power: 'power', data: 'data', mechanical: 'mech', thermal: 'mech' } as const;
const DASH = { power: undefined, data: '1.5 4', mechanical: '7 4', thermal: '2 5' } as const;
const Flag = ({ n }: { n: number }) => <><svg viewBox="0 0 11 11" width="16" height="16" shapeRendering="crispEdges" aria-hidden="true"><path fill="#0b0d14" d="M1 0h9v8H4v3H1z" /><path fill="#e8b96f" d="M2 1h7v1H8v4h1v1H4V6H3v4H2z" /></svg>{n > 1 && <b>{n}</b>}</>;

/** The invention itself. Knows nothing about any particular project; everything comes from the scene. */
export function Table({ scene, t, yaw, zoom, w, h, picked, onPick, onTurn, states, layers, enclosure, pins, arrange }: TableProps) {
  const only = !!enclosure; const seen = look(scene, yaw, t, { w, h }, zoom, picked); const { view: v } = seen; const wide = seen.wide && layers.labels; const cam = useMemo(() => camera(yaw), [yaw]); const drag = useRef<{ x: number; yaw: number; moved: boolean } | null>(null); const marks = layers.marks;
  const [lift, setLift] = useState<{ id: string; x: number; y: number } | null>(null); const grab = useRef<{ id: string; x: number; y: number; on: boolean } | null>(null); const dropped = useRef(false);
  const move = (p: ScenePart): P2 => { const m = project(cam, { x: p.apart.x * t, y: p.apart.y * t, z: p.apart.z * t }); return lift?.id === p.id ? { x: m.x + lift.x, y: m.y + lift.y } : m; };
  // The tray holds its contents between its far and its near walls, so it is painted as one thing. Everything else finds its own turn.
  const order = useMemo(() => {
    const solidOf = (p: ScenePart): Solid => bounds(p.id, cornersOf(p).map((c) => mix(c, p.apart, t))); const deck = scene.tray?.size.h ?? 0; const held = scene.tray ? scene.parts.filter((p) => p.zone === 'inside' && p.at.z + p.apart.z * t < deck - 0.5) : []; const free = scene.parts.filter((p) => !held.includes(p)).map(solidOf); const inner = held.map(solidOf);
    if (scene.tray) { const s = bounds('#tray', corners(scene.tray.size, frame())); s.hi.z = Math.max(s.hi.z, ...inner.map((i) => i.hi.z)); free.push(s); } if (scene.plate) free.push(bounds('#plate', corners(scene.plate.size, frame()).map((c) => mix(mix(scene.plate!.at, scene.plate!.apart, t), c, 1))));
    return paintOrder(free, cam.eye).flatMap((id) => (id === '#tray' ? ['#far', ...paintOrder(inner, cam.eye), '#near'] : [id]));
  }, [scene, cam, t]);
  const by = useMemo(() => new Map(scene.parts.map((p) => [p.id, p])), [scene]); const near = new Set(picked === TRAY ? scene.parts.map((p) => p.id) : picked ? [picked, ...scene.links.filter((l) => l.a === picked || l.b === picked).flatMap((l) => [l.a, l.b])] : []); const ink = 1 / v.scale;
  const trayAt = scene.tray && place(v, cam, { x: scene.tray.size.l * 0.16, y: 0, z: scene.tray.size.h * 0.5 });
  const labels = wide && !only ? callouts([...scene.parts.map((p) => ({ id: p.id, at: anchor(v, cam, p, t) })), ...(trayAt ? [{ id: TRAY, at: trayAt }] : [])], { w, h, top: w >= 860 ? 62 : 92, bottom: 104 }).map((c) => (c.id === TRAY ? c : { ...c, to: edge(v, cam, by.get(c.id)!, t, c.side) })) : [];
  const flat = { scale: 1, x: 0, y: 0 }; const shift = (p: ScenePart, q: P2): P2 => (lift?.id === p.id ? { x: q.x + lift.x, y: q.y + lift.y } : q); const outline = (p: ScenePart) => pathOf(hull(cornersOf(p).map((c) => project(cam, c)))); const foot = (p: ScenePart) => pathOf(hull(cornersOf(p).map((c) => project(cam, { ...mix(c, p.apart, t), z: 0 }))));
  const grid = `matrix(${cam.ex.x} ${cam.ex.y} ${cam.ey.x} ${cam.ey.y} 0 0)`;
  const wires = only ? [] : scene.links.filter((l) => layers[LAYER_OF[l.kind]] || l.a === picked || l.b === picked).map((l) => { const [p, q] = [by.get(l.a)!, by.get(l.b)!]; const [a, b] = [shift(p, anchor(flat, cam, p, t)), shift(q, anchor(flat, cam, q, t))]; const up = Math.hypot(a.x - b.x, a.y - b.y) * 0.22; return { l, a, b, d: `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - up} ${b.x} ${b.y}`, on: l.a === picked || l.b === picked }; });
  const one = picked && picked !== TRAY && layers.size && !only ? by.get(picked) : undefined; const rule = one && ruler(one);

  function ruler(p: ScenePart) {
    const { f, o } = pose(p); const at = (a: number, b: number) => { const q = place(v, cam, mix(mix(o, p.apart, t), local(f, a, b, 0), 1)); return lift?.id === p.id ? { x: q.x + lift.x * v.scale, y: q.y + lift.y * v.scale } : q; }; const g = 7; const [l, wd] = [p.size.l, p.size.w]; const say = (n: number) => (p.real ? `${+(n / p.grow).toFixed(1)} mm` : 'size unknown');
    return [{ a: at(0, -g), b: at(l, -g), text: say(l) }, { a: at(l + g, 0), b: at(l + g, wd), text: say(wd) }].map((r) => ({ ...r, m: { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 } }));
  }
  const hold = (id: string) => (!arrange ? {} : {
    onPointerDown: (e: PointerEvent<SVGGElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { id, x: e.clientX, y: e.clientY, on: false }; dropped.current = false; },
    onPointerMove: (e: PointerEvent<SVGGElement>) => { const g = grab.current; if (!g) return; const [x, y] = [e.clientX - g.x, e.clientY - g.y]; if (Math.hypot(x, y) > 4) g.on = true; if (g.on) setLift({ id, x: x / v.scale, y: y / v.scale }); },
    onPointerUp: (e: PointerEvent<SVGGElement>) => { const g = grab.current; grab.current = null; if (!g?.on) return; dropped.current = true; setLift(null); const d = onTable(cam, (e.clientX - g.x) / v.scale, (e.clientY - g.y) / v.scale); arrange.move(id, d.dx, d.dy); },
    onPointerCancel: () => { grab.current = null; setLift(null); },
  });
  const keys = (id: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); return; } if (!arrange) return;
    const s = e.shiftKey ? 1 : 5; const d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] } as Record<string, [number, number]>)[e.key]; if (d) { e.preventDefault(); arrange.move(id, ...d); } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); arrange.turn(id); }
  };
  return <div className="table" data-arrange={arrange ? '' : undefined} onPointerDown={(e) => { if ((e.target as Element).closest('button,.tpart')) return; drag.current = { x: e.clientX, yaw, moved: false }; }} onPointerMove={(e) => { const d = drag.current; if (!d) return; if (!(e.buttons & 1)) { drag.current = null; return; } if (Math.abs(e.clientX - d.x) > 3) d.moved = true; if (d.moved) onTurn(d.yaw - (e.clientX - d.x) * 0.16); }} onPointerUp={() => { if (drag.current && !drag.current.moved) onPick(null); drag.current = null; }}>
    <svg width={w} height={h} role="group" aria-label="Invention table">
      <defs><pattern id="tg" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#2a3349" strokeWidth="0.5" /></pattern><pattern id="tG" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#37435f" strokeWidth="0.7" /></pattern><radialGradient id="tf" cx="50%" cy="54%" r="56%"><stop offset="0.35" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient><mask id="tm"><rect width={w} height={h} fill="url(#tf)" /></mask></defs>
      <g mask="url(#tm)"><g transform={`translate(${v.x} ${v.y}) scale(${v.scale})`}><g transform={grid}><rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#tg)" /><rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#tG)" /></g></g></g>
      <g transform={`translate(${v.x} ${v.y}) scale(${v.scale})`}>
        {!only && scene.tray && <path d={pathOf(hull(corners({ ...scene.tray.size, h: 0 }, frame()).map((c) => project(cam, { x: c.x + 6, y: c.y - 6, z: 0 }))))} fill="#05070c" opacity={0.55} />}
        {!only && scene.parts.filter((p) => p.zone !== 'inside' || !scene.tray).map((p) => <path key={p.id} d={foot(p)} fill="#05070c" opacity={0.42} transform={`translate(${3 + (lift?.id === p.id ? lift.x : 0)} ${3 + (lift?.id === p.id ? lift.y : 0)})`} />)}
        {!only && t > 0.03 && scene.parts.filter((p) => p.zone === 'inside' && p.apart.z).map((p) => { const { f, o } = pose(p); const a = project(cam, mix(o, local(f, p.size.l / 2, p.size.w / 2, 0), 1)); const m = move(p); return <path key={p.id} d={`M${a.x} ${a.y}l${m.x} ${m.y}`} stroke="#72d6e8" strokeWidth={ink} strokeDasharray={`${4 * ink} ${4 * ink}`} opacity={0.55 * t} />; })}
        {enclosure && <g className="tpart" data-part={TRAY} role="button" tabIndex={0} aria-label="Enclosure" aria-pressed={picked === TRAY} onClick={() => onPick(TRAY)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(TRAY); } }}><CaseArt e={enclosure} cam={cam} ink={ink} /><path className="hit" d={pathOf(hull(corners(scene.tray!.size, frame()).map((c) => project(cam, c))))} fill="#fff" fillOpacity={0} /></g>}
        {(only ? [] : order).map((id) => {
          if (id === '#far' || id === '#near') return <g key={id} className="tpart" role="presentation" onClick={() => onPick(TRAY)} opacity={picked && picked !== TRAY ? 0.75 : 1}><Tray size={scene.tray!.size} wall={scene.tray!.wall} cam={cam} half={id === '#far' ? 'far' : 'near'} />{picked === TRAY && id === '#near' && <path d={pathOf(hull(corners(scene.tray!.size, frame()).map((c) => project(cam, c))))} fill="none" stroke="#72d6e8" strokeWidth={2.2 * ink} strokeLinejoin="round" />}</g>;
          if (id === '#plate') { const a = project(cam, { x: scene.plate!.apart.x * t, y: scene.plate!.apart.y * t, z: 0 }); return <g key={id} transform={`translate(${a.x} ${a.y})`}><Plate at={scene.plate!.at} size={scene.plate!.size} cam={cam} /></g>; }
          const p = by.get(id)!; const m = move(p); const st = states?.get(id); const on = picked === id; const shape = outline(p);
          return <g key={id} className="tpart" data-part={id} data-shape={p.shape} data-turn={p.turn || undefined} role="button" tabIndex={wide && !arrange ? -1 : 0} aria-pressed={on} aria-label={`${p.label}, ${id}${st ? `, ${STATE_SAYS[st]}` : ''}${arrange ? '. Arrow keys move the drawing, R turns it' : ''}`} transform={`translate(${m.x} ${m.y})`} opacity={picked && !near.has(id) ? 0.5 : 1} onClick={() => { if (dropped.current) { dropped.current = false; return; } onPick(id); }} onKeyDown={keys(id)} {...hold(id)}><PartArt p={p} cam={cam} />{on && <path d={shape} fill="none" stroke="#0b0d14" strokeWidth={5 * ink} strokeLinejoin="round" />}<path d={shape} className="hit" fill={marks && st && st !== 'clear' ? STATE_INK[st] : '#fff'} fillOpacity={marks && st && st !== 'clear' ? 0.24 : 0} stroke={on ? '#72d6e8' : marks && st ? STATE_INK[st] : 'transparent'} strokeWidth={(on ? 2.4 : 1.6) * ink} strokeLinejoin="round" /></g>;
        })}
        {wires.map(({ l, d, a, b, on }) => <g key={l.id} data-link={l.kind} pointerEvents="none" opacity={picked && !on ? 0.35 : 1}><path d={d} fill="none" stroke="#0b0d14" strokeOpacity={0.7} strokeWidth={4.5 * ink} /><path d={d} fill="none" stroke={LINK_INK[l.kind]} strokeWidth={(on ? 2.2 : 1.6) * ink} strokeLinecap="round" strokeDasharray={DASH[l.kind]?.split(' ').map((n) => Number(n) * ink).join(' ')} />{[a, b].map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={3 * ink} fill={LINK_INK[l.kind]} />)}</g>)}
      </g>
      {labels.map((c) => { const x = c.side === 'left' ? seen.col + 10 : w - seen.col - 10; const e = c.side === 'left' ? x + 16 : x - 16; const on = picked === c.id; return <g key={c.id} pointerEvents="none" fill="none" opacity={picked && !on ? 0.5 : 1}><path d={`M${x} ${c.y}H${e}L${c.to.x} ${c.to.y}`} stroke="#0b0d14" strokeOpacity={0.6} strokeWidth={3} /><path d={`M${x} ${c.y}H${e}L${c.to.x} ${c.to.y}`} stroke={on ? '#72d6e8' : '#6d7997'} strokeWidth={on ? 1.5 : 1} /><circle cx={c.to.x} cy={c.to.y} r={3} fill={on ? '#72d6e8' : '#c3cadb'} stroke="#0b0d14" strokeWidth={1} /></g>; })}
      {rule && <g className="ruler" pointerEvents="none">{rule.map((r, i) => <g key={i}><path d={`M${r.a.x} ${r.a.y}L${r.b.x} ${r.b.y}`} /><circle cx={r.a.x} cy={r.a.y} r={2} /><circle cx={r.b.x} cy={r.b.y} r={2} /><text x={r.m.x + (i ? 10 : 0)} y={r.m.y + (i ? 4 : 18)} textAnchor={i ? 'start' : 'middle'}>{r.text}</text></g>)}</g>}
    </svg>
    {!only && layers.notes && pins && [...pins].map(([id, n]) => { const p = by.get(id); const at = id === TRAY ? trayAt : p && anchor(v, cam, p, t); if (!at) return null; return <button key={id} className="flag" data-flag={id} style={{ left: at.x - 5, top: at.y - 24 }} aria-label={`${n} pinned ${n === 1 ? 'note' : 'notes'} on ${p?.label ?? 'the enclosure'}`} onClick={() => onPick(id)}><Flag n={n} /></button>; })}
    {labels.map((c) => { const p = by.get(c.id); const o = scene.tray?.outer; const st = p && states?.get(c.id); const name = p ? p.label : 'Enclosure'; const size = p ? p.real && [p.real.l, p.real.w] : [o!.l, o!.w]; const says = marks && st ? `${c.id}, ${STATE_SAYS[st]}` : `${p ? `${p.id}, ` : seen.col < 162 ? '' : 'Your design, '}${size ? `${Math.round(Math.max(...size))} × ${Math.round(Math.min(...size))} mm` : 'size unknown'}`; return <button key={c.id} className={`call ${c.side}`} data-call={c.id} aria-pressed={picked === c.id} style={{ top: c.y - 19, width: seen.col, [c.side]: 10 }} onClick={() => onPick(picked === c.id ? null : c.id)}><span>{name}</span><small>{st && st !== 'clear' && <i style={{ background: STATE_INK[st] }} />}{says}{st && !marks && <span className="sr">, {STATE_SAYS[st]}</span>}</small></button>; })}
  </div>;
}
