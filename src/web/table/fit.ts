// Where things land on the screen: fitting the scene into the canvas, callout columns and places to stand. Pure and testable.
import type { Scene, ScenePart, V3 } from '../../core/scene.ts';
import { camera, corners, cornersOf, frame, local, mix, pose, project, type Cam, type P2 } from './iso.ts';

export interface View { scale: number; x: number; y: number }
export const partCorners = (p: ScenePart, t: number): V3[] => cornersOf(p).map((c) => mix(c, p.apart, t));
/** Fits everything at separation t between the margins. An empty table still gets a sensible view. */
export function fit(scene: Scene, cam: Cam, t: number, box: { w: number; h: number; side: number; top: number; bottom: number }, zoom = 1, on: string | null = null): View {
  const all = scene.parts.flatMap((p) => partCorners(p, t)); if (scene.tray) { const s = scene.tray.size; all.push(...corners(s, frame())); } if (scene.plate) all.push(...corners(scene.plate.size, frame()).map((c) => mix(mix(scene.plate!.at, scene.plate!.apart, t), c, 1)));
  if (!all.length) all.push({ x: -80, y: -60, z: 0 }, { x: 80, y: 60, z: 0 });
  const q = all.map((v) => project(cam, v)); const [x0, x1, y0, y1] = [Math.min(...q.map((v) => v.x)), Math.max(...q.map((v) => v.x)), Math.min(...q.map((v) => v.y)), Math.max(...q.map((v) => v.y))];
  const W = Math.max(60, box.w - 2 * box.side); const H = Math.max(60, box.h - box.top - box.bottom); const base = Math.min(W / Math.max(1, x1 - x0), H / Math.max(1, y1 - y0), 5.2); const scale = base * zoom;
  const target = zoom > 1.01 && on ? scene.parts.find((p) => p.id === on) : undefined; const mid = target ? project(cam, middle(target, t)) : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  return { scale, x: box.w / 2 - mid.x * scale, y: box.top + H / 2 - mid.y * scale };
}
const middle = (p: ScenePart, t: number): V3 => { const { f, o } = pose(p); return mix(mix(o, p.apart, t), local(f, p.size.l / 2, p.size.w / 2, p.size.h), 1); };
export const place = (v: View, c: Cam, p: V3): P2 => { const q = project(c, p); return { x: v.x + q.x * v.scale, y: v.y + q.y * v.scale }; };
export const anchor = (v: View, c: Cam, p: ScenePart, t: number): P2 => place(v, c, middle(p, t));

/** The one view everything on the table shares: the drawing, its labels and the engineers standing on it. */
export function look(scene: Scene, yaw: number, t: number, box: { w: number; h: number }, zoom: number, on: string | null): { cam: Cam; view: View; t: number; wide: boolean; /** Width of a column of names. Slim ones keep the names readable beside an open panel. */ col: number } { const cam = camera(yaw); const col = zoom > 1.01 || box.w < 600 ? 0 : box.w >= 860 ? 162 : 140; const wide = col > 0; return { cam, t, wide, col, view: fit(scene, cam, t, { ...box, side: wide ? col + 14 : 26, top: box.h < 400 ? 62 : box.w >= 860 ? 84 : 104, bottom: box.h < 400 ? 46 : 58 }, zoom, on) }; }
/** Where a leader line meets a part: near the edge that faces its label, so the line does not run across the drawing. */
export function edge(v: View, c: Cam, p: ScenePart, t: number, side: 'left' | 'right'): P2 { const m = anchor(v, c, p, t); const xs = partCorners(p, t).map((q) => place(v, c, q)); const e = xs.reduce((a, b) => (side === 'left' ? b.x < a.x : b.x > a.x) ? b : a); return { x: e.x + (m.x - e.x) * 0.3, y: e.y + (m.y - e.y) * 0.3 }; }

export interface Callout { id: string; side: 'left' | 'right'; y: number; to: P2 }
/** Labels in two columns, in the same order as the parts they point to, so leader lines do not cross within a column. */
export function callouts(items: { id: string; at: P2 }[], box: { w: number; top: number; bottom: number; h: number }, gap = 44): Callout[] {
  const room = Math.max(1, Math.floor((box.h - box.top - box.bottom) / gap) + 1); const byX = [...items].sort((a, b) => a.at.x - b.at.x || a.id.localeCompare(b.id)); const half = Math.min(Math.max(byX.filter((i) => i.at.x < box.w / 2).length, Math.floor(byX.length * 0.4)), Math.ceil(byX.length * 0.6));
  const column = (list: typeof items, side: Callout['side']): Callout[] => {
    const s = [...list].sort((a, b) => a.at.y - b.at.y || a.id.localeCompare(b.id)).slice(0, room); const lo = box.top; const hi = box.h - box.bottom; const ys = s.map((i) => i.at.y); 
    for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i]!, i ? ys[i - 1]! + gap : lo);
    for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i]!, i === ys.length - 1 ? hi : ys[i + 1]! - gap);
    return s.map((i, k) => ({ id: i.id, side, y: ys[k]!, to: i.at }));
  };
  return [...column(byX.slice(0, half), 'left'), ...column(byX.slice(half), 'right')];
}
/** Where an engineer can stand at a part: on it when it is large, next to it when it is small, on the top edge of a standing screen. */
export function standing(p: ScenePart, n = 0): { at: V3; sit: boolean } {
  const { f, o } = pose(p); const to = (a: number, b: number, c: number) => mix(o, local(f, a, b, c), 1); if (p.tilt) return { at: mix(o, local(f, p.size.l * (n ? 0.8 : 0.2), p.size.w, p.size.h), 1), sit: true };
  if (p.size.l >= 60) return { at: to(p.size.l * (n ? 0.86 : 0.13), p.size.w * (n ? 0.25 : 0.42), p.size.h * (p.shape === 'sbc' ? 0.1 : 1)), sit: false };
  return { at: mix(p.at, { x: n ? p.size.l + 9 : -9, y: p.size.w * 0.3, z: 0 }, 1), sit: false };
}
