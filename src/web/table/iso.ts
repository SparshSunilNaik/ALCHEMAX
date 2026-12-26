// A tiny orthographic projector. Everything stays flat SVG: a face of a box is a flat drawing under one matrix.
import type { Size, V3 } from '../../core/scene.ts';

export interface Cam { yaw: number; pitch: number; ex: P2; ey: P2; ez: P2; eye: V3 }
export interface P2 { x: number; y: number }
export const YAW = { min: 12, max: 62, start: 30 } as const; const PITCH = 36;

/** x runs to the right and towards the viewer, y to the back, z up. Within these limits the same three faces stay visible. */
export function camera(yawDeg: number, pitchDeg = PITCH): Cam {
  const t = (Math.min(YAW.max, Math.max(YAW.min, Number.isFinite(yawDeg) ? yawDeg : YAW.start)) * Math.PI) / 180; const f = (pitchDeg * Math.PI) / 180; const [c, s, cf, sf] = [Math.cos(t), Math.sin(t), Math.cos(f), Math.sin(f)];
  return { yaw: yawDeg, pitch: pitchDeg, ex: { x: c, y: s * sf }, ey: { x: s, y: -c * sf }, ez: { x: 0, y: -cf }, eye: { x: s * cf, y: -c * cf, z: sf } };
}
export const project = (c: Cam, p: V3): P2 => ({ x: p.x * c.ex.x + p.y * c.ey.x + p.z * c.ez.x, y: p.x * c.ex.y + p.y * c.ey.y + p.z * c.ez.y });
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const mix = (a: V3, b: V3, t: number): V3 => ({ x: a.x + b.x * t, y: a.y + b.y * t, z: a.z + b.z * t });

/** Local axes of a part. A leaning part turns around its own front edge. */
export interface Frame { u: V3; v: V3; w: V3 }
const spin = (v: V3, turn: number): V3 => (turn === 90 ? { x: -v.y, y: v.x, z: v.z } : turn === 180 ? { x: -v.x, y: -v.y, z: v.z } : turn === 270 ? { x: v.y, y: -v.x, z: v.z } : v);
export function frame(tilt = 0, turn = 0): Frame { const a = (tilt * Math.PI) / 180; return { u: spin({ x: 1, y: 0, z: 0 }, turn), v: spin({ x: 0, y: Math.cos(a), z: Math.sin(a) }, turn), w: spin({ x: 0, y: -Math.sin(a), z: Math.cos(a) }, turn) }; }
export const local = (f: Frame, a: number, b: number, c: number): V3 => ({ x: f.u.x * a + f.v.x * b + f.w.x * c, y: f.u.y * a + f.v.y * b + f.w.y * c, z: f.u.z * a + f.v.z * b + f.w.z * c });
/** How a part stands: its axes, and where its own corner is. A turned part turns around its middle, so it stays in place. */
export function pose(p: { at: V3; size: Size; tilt: number; turn: number }): { f: Frame; o: V3 } { const f = frame(p.tilt, p.turn); if (!p.turn) return { f, o: p.at }; const [a, b] = [local(frame(p.tilt), p.size.l / 2, p.size.w / 2, 0), local(f, p.size.l / 2, p.size.w / 2, 0)]; return { f, o: { x: p.at.x + a.x - b.x, y: p.at.y + a.y - b.y, z: p.at.z } }; }
/** The eight corners of a part where it stands when assembled. */
export const cornersOf = (p: { at: V3; size: Size; tilt: number; turn: number }): V3[] => { const { f, o } = pose(p); return corners(p.size, f).map((c) => mix(o, c, 1)); };
/** A move on the screen, in drawing units, as a move on the table top in millimetres. */
export function onTable(c: Cam, x: number, y: number): { dx: number; dy: number } { const d = c.ex.x * c.ey.y - c.ey.x * c.ex.y; return { dx: (x * c.ey.y - c.ey.x * y) / d, dy: (c.ex.x * y - x * c.ex.y) / d }; }
const n = (x: number) => Math.round(x * 1000) / 1000;
/** SVG matrix that lays a drawing with its origin at o along the directions u (right) and v (down). */
export function lay(c: Cam, o: V3, u: V3, v: V3): string { const O = project(c, o); const U = project(c, u); const V = project(c, v); return `matrix(${n(U.x)} ${n(U.y)} ${n(V.x)} ${n(V.y)} ${n(O.x)} ${n(O.y)})`; }

export const corners = (s: Size, f: Frame): V3[] => [0, s.l].flatMap((a) => [0, s.w].flatMap((b) => [0, s.h].map((h) => local(f, a, b, h))));
export function hull(ps: P2[]): P2[] {
  const s = [...ps].sort((a, b) => a.x - b.x || a.y - b.y); const cross = (o: P2, a: P2, b: P2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); const half = (list: P2[]) => { const h: P2[] = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(s), ...half([...s].reverse())];
}
export const pathOf = (ps: P2[], close = true) => (ps.length ? `M${ps.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}${close ? 'Z' : ''}` : '');

export interface Solid { id: string; lo: V3; hi: V3 }
export const solid = (id: string, at: V3, s: Size, f: Frame): Solid => bounds(id, corners(s, f).map((p) => mix(at, p, 1)));
export const bounds = (id: string, c: V3[]): Solid => { const g = (k: keyof V3, m: (...n: number[]) => number) => m(...c.map((p) => p[k])); return { id, lo: { x: g('x', Math.min), y: g('y', Math.min), z: g('z', Math.min) }, hi: { x: g('x', Math.max), y: g('y', Math.max), z: g('z', Math.max) } }; };
/** Order in which solids have to be painted, back to front, for an eye in any direction. */
export function paintOrder(list: Solid[], eye: V3): string[] {
  const E = 0.01; const far = (s: Solid) => dot(eye, mix(s.lo, s.hi, 1)) / 2;
  const away = (a: Solid, b: Solid, k: keyof V3) => (eye[k] > 0 ? a.hi[k] <= b.lo[k] + E : a.lo[k] >= b.hi[k] - E); const behind = (a: Solid, b: Solid) => away(a, b, 'y') || away(a, b, 'x') || away(a, b, 'z'); // a may be painted before b
  const left = [...list].sort((a, b) => far(a) - far(b)); const out: string[] = [];
  while (left.length) { let i = left.findIndex((a) => left.every((b) => a === b || behind(a, b))); if (i < 0) i = 0; out.push(left[i]!.id); left.splice(i, 1); }
  return out;
}
export function shade(hex: string, k: number): string { const v = parseInt(hex.slice(1), 16); const ch = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(k <= 1 ? x * k : x + (255 - x) * (k - 1))); return `#${ch.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('')}`; }
