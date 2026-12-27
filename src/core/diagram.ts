// Where the boxes, pins and wires of the wiring diagram are drawn. Plain geometry, so a test can show that no wire runs through a part it does not belong to.
import type { PinPoint, ProjectDoc, ProjectPart } from './project.ts';

export const W = 216; export const ROW = 24; export const HEAD = 50;
export interface Box { p: ProjectPart; x: number; y: number; h: number; left: string[]; right: string[] }
interface More { /** A box that is being moved. */ held?: { ref: string; x: number; y: number } | null; start?: PinPoint | null; /** Pins that are drawn although nothing is wired to them. */ all?: Map<string, { name: string }[]> | undefined }

/** A pin wired in both directions is drawn on both edges, so no wire has to cross its own part. */
export function boxesOf(doc: Pick<ProjectDoc, 'parts' | 'connections'>, { held, start, all }: More = {}): Map<string, Box> {
  const pos = new Map(doc.parts.map((p) => [p.ref, held?.ref === p.ref ? held : { x: p.x, y: p.y }])); const m = new Map<string, Box>();
  for (const p of doc.parts) {
    const me = pos.get(p.ref)!; const left = new Set<string>(); const right = new Set<string>(); for (const c of doc.connections) for (const [a, b] of [[c.from, c.to], [c.to, c.from]] as const) if (a.ref === p.ref) (pos.get(b.ref)!.x < me.x ? left : right).add(a.pin);
    if (start?.ref === p.ref && !left.has(start.pin) && !right.has(start.pin)) right.add(start.pin); for (const x of all?.get(p.ref) ?? []) if (!left.has(x.name) && !right.has(x.name)) (left.size < right.size ? left : right).add(x.name);
    m.set(p.ref, { p, x: me.x, y: me.y, h: HEAD + Math.max(1, left.size, right.size) * ROW + 8, left: [...left], right: [...right] });
  }
  return m;
}
export interface End { x: number; y: number; /** The side of the box it leaves from: -1 is left, 1 is right. */ s: 1 | -1 }
export function endOf(boxes: Map<string, Box>, e: PinPoint, o: PinPoint): End { const b = boxes.get(e.ref)!; const west = boxes.get(o.ref)!.x < b.x; const i = Math.max(0, (west ? b.left : b.right).indexOf(e.pin)); return { x: west ? b.x : b.x + W, y: b.y + HEAD + i * ROW + ROW / 2, s: west ? -1 : 1 }; }

type P = readonly [number, number];
/** How many boxes a line of straight pieces runs through. Touching an edge is no crossing. */
export function crossed(line: readonly P[], boxes: Iterable<Pick<Box, 'x' | 'y' | 'h'>>): number {
  let n = 0; for (const b of boxes) for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1]!, line[i]!]; if (Math.min(p[0], q[0]) < b.x + W - 1 && Math.max(p[0], q[0]) > b.x + 1 && Math.min(p[1], q[1]) < b.y + b.h - 1 && Math.max(p[1], q[1]) > b.y + 1) { n++; break; } }
  return n;
}
const long = (l: readonly P[]) => l.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - l[i]![0]) + Math.abs(q[1] - l[i]![1]), 0);
/** The way of one wire. The short way is taken when it is free. Otherwise the wire goes above or below what stands in between. When the boxes lie on top of each other there may be no free way, and then the one with the fewest crossings is drawn. */
export function route(a: End, b: End, all: readonly Box[], i: number): { line: P[]; x: number; y: number } {
  const lane = 16 + (i % 9) * 8; let line: P[]; let at: P;
  if (a.s === b.s) { const x = a.s > 0 ? Math.max(a.x, b.x) + lane : Math.min(a.x, b.x) - lane; line = [[a.x, a.y], [x, a.y], [x, b.y], [b.x, b.y]]; at = [x, (a.y + b.y) / 2]; }
  else { const [l, r] = a.s > 0 ? [a, b] : [b, a]; const mid = l.x < r.x ? Math.min(r.x - 10, l.x + lane + Math.max(0, (r.x - l.x - 110) / 2)) : l.x + lane; line = [[l.x, l.y], [mid, l.y], [mid, r.y], [r.x, r.y]]; at = [mid, (l.y + r.y) / 2]; }
  let least = crossed(line, all); if (!least) return { line, x: at[0], y: at[1] };
  let best = { line, x: at[0], y: at[1], cost: long(line) }; const off = 7 + (i % 4) * 6; const outs = [lane, 12 + (i % 4) * 5, 84];
  const levels = [...new Set(all.flatMap((q) => [q.y - off, q.y + q.h + off]))];
  for (const p of outs) for (const q of outs) for (const y of levels) { const [x1, x2] = [a.x + a.s * p, b.x + b.s * q]; const way: P[] = [[a.x, a.y], [x1, a.y], [x1, y], [x2, y], [x2, b.y], [b.x, b.y]]; const cost = long(way); const n = cost < best.cost || least > 0 ? crossed(way, all) : Infinity; if (n < least || (n === least && cost < best.cost)) { least = n; best = { line: way, x: (x1 + x2) / 2, y, cost }; } }
  return { line: best.line, x: best.x, y: best.y };
}
export const pathText = (l: readonly P[]) => l.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
