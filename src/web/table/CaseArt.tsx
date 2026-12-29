// The enclosure as designed: every line comes from the stored parameters, at true proportions. It is a drawing, not the exported geometry.
import { memo, type ReactNode } from 'react';
import type { Enclosure } from '../../core/project.ts';
import type { Scene, V3 } from '../../core/scene.ts';
import { lay, pathOf, project, shade, type Cam } from './iso.ts';

const SIDE = '#2f3c5a'; const EDGE = '#7486ad'; const AMBER = '#e8b96f';
export const caseSize = (e: Enclosure) => ({ l: e.inner.l + 2 * e.wall, w: e.inner.w + 2 * e.wall, h: e.inner.h + e.floor });
/** A scene that only tells the camera how much room the drawing needs. */
export function caseScene(e: Enclosure): Scene { const s = caseSize(e); return { parts: [], links: [], left: 0, plate: null, tray: { size: { ...s, h: s.h * 1.5 + e.lid + 6 }, wall: e.wall, outer: { ...s, h: s.h + e.lid } } }; }

/** The four walls as planes to draw on: from the lower left inner corner of each, seen from outside, x to the right and y up. */
export const wallPlanes = (e: Enclosure, c: Cam) => { const { l, w } = caseSize(e); const t = e.wall; const x = { x: 1, y: 0, z: 0 }; const y = { x: 0, y: 1, z: 0 }; const up = { x: 0, y: 0, z: 1 }; return { front: lay(c, { x: t, y: 0, z: e.floor }, x, up), right: lay(c, { x: l, y: t, z: e.floor }, y, up), back: lay(c, { x: l - t, y: w - t, z: e.floor }, { x: -1, y: 0, z: 0 }, up), left: lay(c, { x: t, y: w - t, z: e.floor }, { x: 0, y: -1, z: 0 }, up) } as const; };
/** Cut-outs and slots of one side, in the plane of that side. */
export function Openings({ e, side, vents }: { e: Enclosure; side: 'front' | 'right' | 'back' | 'left' | 'lid'; vents: { side: string; count: number; slotW: number; slotH: number; pitch: number }[] }): ReactNode {
  const v = vents.find((x) => x.side === side); const span = side === 'left' || side === 'right' ? e.inner.w : e.inner.l; const tall = side === 'lid' ? e.inner.w : e.inner.h; const from = v ? (span - (v.count - 1) * v.pitch) / 2 : 0; const slot = v ? Math.min(v.slotH, tall - 2) : 0;
  return <>{e.cutouts.filter((k) => k.side === side).map((k) => (k.shape === 'round' ? <ellipse key={k.id} cx={k.x} cy={k.y} rx={k.w / 2} ry={k.h / 2} fill="#0b0d14" stroke={AMBER} strokeWidth={0.7} /> : <rect key={k.id} x={k.x - k.w / 2} y={k.y - k.h / 2} width={k.w} height={k.h} fill="#0b0d14" stroke={AMBER} strokeWidth={0.7} />))}{v && Array.from({ length: Math.min(40, v.count) }, (_, i) => <rect key={i} x={from + i * v.pitch - v.slotW / 2} y={(tall - slot) / 2} width={v.slotW} height={slot} rx={v.slotW / 2} fill="#0b0d14" stroke="#5b6785" strokeWidth={0.4} />)}</>;
}
export const CaseArt = memo(function CaseArt({ e, cam: c, ink }: { e: Enclosure; cam: Cam; ink: number }) {
  const { l, w, h } = caseSize(e); const t = e.wall; const P = (x: number, y: number, z: number) => project(c, { x, y, z }); const poly = (...p: [number, number, number][]) => pathOf(p.map(([x, y, z]) => P(x, y, z))); const line = { stroke: EDGE, strokeWidth: 1.1 * ink, strokeLinejoin: 'round' as const };
  const ax = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 }, down: { x: 0, y: 0, z: -1 }, back: { x: 0, y: -1, z: 0 }, west: { x: -1, y: 0, z: 0 } } satisfies Record<string, V3>;
  // Each side is drawn as it is measured: from its lower left inner corner, seen from outside, x to the right and y up.
  const face = { front: lay(c, { x: t, y: 0, z: e.floor }, ax.x, ax.up), right: lay(c, { x: l, y: t, z: e.floor }, ax.y, ax.up), back: lay(c, { x: l - t, y: w - t, z: e.floor }, ax.west, ax.up), left: lay(c, { x: t, y: w - t, z: e.floor }, ax.back, ax.up) } as const;
  const openings = (side: 'front' | 'right' | 'back' | 'left' | 'lid'): ReactNode => { const v = e.vents?.side === side ? e.vents : undefined; const span = side === 'left' || side === 'right' ? e.inner.w : e.inner.l; const tall = side === 'lid' ? e.inner.w : e.inner.h; const from = v ? (span - (v.count - 1) * v.pitch) / 2 : 0; const slot = v ? Math.min(v.slotH, tall - 2) : 0;
    return <>{e.cutouts.filter((k) => k.side === side).map((k) => (k.shape === 'round' ? <ellipse key={k.id} cx={k.x} cy={k.y} rx={k.w / 2} ry={k.h / 2} fill="#0b0d14" stroke={AMBER} strokeWidth={0.7} /> : <rect key={k.id} x={k.x - k.w / 2} y={k.y - k.h / 2} width={k.w} height={k.h} fill="#0b0d14" stroke={AMBER} strokeWidth={0.7} />))}{v && Array.from({ length: Math.min(40, v.count) }, (_, i) => <rect key={i} x={from + i * v.pitch - v.slotW / 2} y={(tall - slot) / 2} width={v.slotW} height={slot} rx={v.slotW / 2} fill="#0b0d14" stroke="#5b6785" strokeWidth={0.4} />)}</>; };
  const lid = h * 1.42; const tag = (q: { x: number; y: number }, s: string, dx: number, dy: number) => <text x={q.x + dx * ink} y={q.y + dy * ink} fontSize={13.5 * ink} fontWeight={600} fill={AMBER} textAnchor="middle">{s}</text>; const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); const n = (v: number) => `${Number(v.toFixed(1))} mm`;
  return <g pointerEvents="none">
    <path d={poly([6, -6, 0], [l + 6, -6, 0], [l + 6, w - 6, 0], [6, w - 6, 0])} fill="#05070c" opacity={0.5} />
    <path d={poly([t, t, e.floor], [l - t, t, e.floor], [l - t, w - t, e.floor], [t, w - t, e.floor])} fill="#1a2133" {...line} />
    <g transform={lay(c, { x: t, y: t, z: e.floor }, ax.x, ax.y)}>{e.boards.map((b) => <g key={b.id}><rect x={b.x} y={b.y} width={b.l} height={b.w} fill="#2d6e63" fillOpacity={0.42} stroke="#83c7aa" strokeWidth={0.8} strokeDasharray="3 2" />{b.holes.map((o, i) => <g key={i}><circle cx={b.x + o.x} cy={b.y + o.y} r={b.postD / 2} fill="#4b5d86" stroke={EDGE} strokeWidth={0.5} /><circle cx={b.x + o.x} cy={b.y + o.y} r={b.holeD / 2} fill="#0b0d14" /></g>)}</g>)}</g>
    <path d={poly([t, w - t, e.floor], [l - t, w - t, e.floor], [l - t, w - t, h], [t, w - t, h])} fill={shade(SIDE, 0.78)} {...line} /><g transform={face.back}>{openings('back')}</g>
    <path d={poly([t, t, e.floor], [t, w - t, e.floor], [t, w - t, h], [t, t, h])} fill={shade(SIDE, 0.66)} {...line} /><g transform={face.left}>{openings('left')}</g>
    <path d={poly([0, w, h], [l, w, h], [l - t, w - t, h], [t, w - t, h]) + poly([0, 0, h], [0, w, h], [t, w - t, h], [t, t, h])} fill="#4c5d88" {...line} />
    <path d={poly([0, 0, 0], [l, 0, 0], [l, 0, h], [0, 0, h])} fill={SIDE} fillOpacity={0.72} {...line} /><g transform={face.front}>{openings('front')}</g>
    <path d={poly([l, 0, 0], [l, w, 0], [l, w, h], [l, 0, h])} fill={shade(SIDE, 0.72)} fillOpacity={0.8} {...line} /><g transform={face.right}>{openings('right')}</g>
    <path d={poly([0, 0, h], [l, 0, h], [l - t, t, h], [t, t, h]) + poly([l, 0, h], [l, w, h], [l - t, w - t, h], [l - t, t, h])} fill="#5b6d9c" {...line} />
    {[[0, 0], [l, 0], [l, w]].map(([x, y], i) => { const [a, b] = [P(x!, y!, h), P(x!, y!, lid)]; return <path key={i} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="#72d6e8" strokeWidth={ink} strokeDasharray={`${4 * ink} ${4 * ink}`} opacity={0.5} />; })}
    <g opacity={0.82}><path d={poly([0, 0, lid], [l, 0, lid], [l, 0, lid + e.lid], [0, 0, lid + e.lid])} fill={shade(SIDE, 0.9)} {...line} /><path d={poly([l, 0, lid], [l, w, lid], [l, w, lid + e.lid], [l, 0, lid + e.lid])} fill={shade(SIDE, 0.7)} {...line} /><path d={poly([0, 0, lid + e.lid], [l, 0, lid + e.lid], [l, w, lid + e.lid], [0, w, lid + e.lid])} fill="#3b4a6d" fillOpacity={0.5} {...line} /><g transform={lay(c, { x: t, y: t, z: lid + e.lid }, ax.x, ax.y)}>{openings('lid')}</g></g>
    <g stroke={AMBER} strokeWidth={1.2 * ink} fill="none">{([[[0, -12, 0], [l, -12, 0], [0, -3, 0], [0, -16, 0], [l, -3, 0], [l, -16, 0]], [[l + 12, 0, 0], [l + 12, w, 0], [l + 3, 0, 0], [l + 16, 0, 0], [l + 3, w, 0], [l + 16, w, 0]]] as [number, number, number][][]).map((q, i) => <path key={i} d={[0, 2, 4].map((k) => pathOf([P(...q[k]!), P(...q[k + 1]!)], false)).join('')} />)}<path d={pathOf([P(-10, 0, 0), P(-10, 0, h)], false) + pathOf([P(-14, 0, 0), P(-3, 0, 0)], false) + pathOf([P(-14, 0, h), P(-3, 0, h)], false)} /></g>
    {tag(mid(P(0, -12, 0), P(l, -12, 0)), n(l), -8, 22)}{tag(mid(P(l + 12, 0, 0), P(l + 12, w, 0)), n(w), 38, 14)}{tag(mid(P(-10, 0, 0), P(-10, 0, h)), n(h), -34, 5)}
  </g>;
});
