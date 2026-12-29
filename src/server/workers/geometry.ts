// Builds enclosure solids with the Manifold kernel and returns meshes. Reads parameters on stdin, writes JSON on stdout.
import Module from 'manifold-3d';
import type { Enclosure } from '../../core/project.ts';
import type { SolidExtras } from '../shapes.ts';

let text = '';
for await (const c of process.stdin) text += c;
const e = JSON.parse(text) as Enclosure & { mech?: SolidExtras }; const x: SolidExtras = e.mech ?? { cornerR: 0, lid: 'lip', vents: [], plate: false, post: { side: 7, pilot: 2.5, hole: 3.2 } };
const wasm = await Module();
wasm.setup();
const { Manifold } = wasm;
type M = InstanceType<typeof Manifold>;
const { l, w, h } = e.inner; const t = e.wall; const eps = 0.05;
const outer = { l: l + 2 * t, w: w + 2 * t, h: h + e.floor };
const box = (x: number, y: number, z: number, a: number, b: number, c: number): M => Manifold.cube([a, b, c]).translate([x, y, z]);
const cyl = (x: number, y: number, z: number, height: number, d: number): M => Manifold.cylinder(height, d / 2, d / 2, 32).translate([x, y, z]);

/** A prism through one face. u and v are the in-plane coordinates of its centre, measured from the inner corner. */
function through(side: string, shape: string, u: number, v: number, du: number, dv: number): M {
  const depth = Math.max(t, e.floor, e.lid) * 3 + 2;
  let p = shape === 'round' ? Manifold.cylinder(depth, 0.5, 0.5, 48, true).scale([du, dv, 1]) : Manifold.cube([du, dv, depth], true);
  if (side === 'floor') return p.translate([t + u, t + v, e.floor / 2]);
  if (side === 'lid') return p.translate([t + u, t + v, 0]);
  p = p.rotate([90, 0, 0]); // now spans x (u) and z (v), pierces y
  if (side === 'front') return p.translate([t + u, t / 2, e.floor + v]);
  if (side === 'back') return p.translate([t + l - u, w + 1.5 * t, e.floor + v]);
  p = p.rotate([0, 0, 90]);
  return side === 'left' ? p.translate([t / 2, t + w - u, e.floor + v]) : p.translate([l + 1.5 * t, t + u, e.floor + v]);
}

/** A box whose four vertical edges are rounded. Without a radius it is the plain box, corner for corner as before. */
const shell = (a: number, b: number, c: number): M => { const r = Math.min(x.cornerR, a / 2 - 0.01, b / 2 - 0.01); return r > 0 ? Manifold.hull([[r, r], [a - r, r], [r, b - r], [a - r, b - r]].map(([u, v]) => Manifold.cylinder(c, r, r, 48).translate([u!, v!, 0]))) : box(0, 0, 0, a, b, c); };
// A mounting plate is the floor alone, with its posts and its holes.
let base = x.plate ? shell(outer.l, outer.w, e.floor) : shell(outer.l, outer.w, outer.h).subtract(box(t, t, e.floor, l, w, h + 1));
const posts = x.lid === 'screws' && !x.plate ? [[x.post.side / 2, x.post.side / 2], [l - x.post.side / 2, x.post.side / 2], [x.post.side / 2, w - x.post.side / 2], [l - x.post.side / 2, w - x.post.side / 2]] as [number, number][] : [];
for (const [u, v] of posts) { const deep = Math.min(10, h - 1); base = base.add(box(t + u - x.post.side / 2, t + v - x.post.side / 2, e.floor - eps, x.post.side, x.post.side, h + eps)).subtract(cyl(t + u, t + v, e.floor + h - deep, deep + 1, x.post.pilot)); }
for (const b of e.boards) for (const p of b.holes) {
  if (b.standoff <= 0) continue;
  const x = t + b.x + p.x; const y = t + b.y + p.y;
  base = base.add(cyl(x, y, e.floor - eps, b.standoff + eps, b.postD));
  if (b.holeD > 0) base = base.subtract(cyl(x, y, e.floor + 0.6, b.standoff + 1, b.holeD));
}
for (const c of e.cutouts) if (c.side !== 'lid' && (!x.plate || c.side === 'floor')) base = base.subtract(through(c.side, c.shape, c.x, c.y, c.w, c.h));
const rows = [...(e.vents && e.vents.count > 0 ? [e.vents] : []), ...x.vents.filter((v) => v.side !== e.vents?.side)];
for (const v of rows) {
  if (x.plate && v.side !== 'floor') continue; const span = v.side === 'left' || v.side === 'right' ? w : l; const tall = v.side === 'floor' || v.side === 'lid' ? w : h;
  for (let i = 0; i < v.count; i++) { const u = span / 2 + (i - (v.count - 1) / 2) * v.pitch; if (v.side !== 'lid') base = base.subtract(through(v.side, 'rect', u, tall / 2, v.slotW, Math.min(v.slotH, tall - 2))); }
}
// Lid: a plate with a lip that drops inside the walls, with the fit gap on every side.
const lipH = Math.min(5, h / 3); const g = e.fitGap; const lipT = Math.max(1.2, t * 0.6);
let lid = shell(outer.l, outer.w, e.lid);
// A lid that is screwed down lies flat on the walls and the posts, so it has no lip.
for (const [u, v] of posts) lid = lid.subtract(cyl(t + u, t + v, -1, e.lid + 2, x.post.hole));
if (!posts.length) lid = lid.add(box(t + g, t + g, e.lid - eps, l - 2 * g, w - 2 * g, lipH).subtract(box(t + g + lipT, t + g + lipT, e.lid - 1, l - 2 * g - 2 * lipT, w - 2 * g - 2 * lipT, lipH + 2)));
for (const c of e.cutouts) if (c.side === 'lid') lid = lid.subtract(through('lid', c.shape, l - c.x, c.y, c.w, c.h));
for (const v of rows) if (v.side === 'lid') for (let i = 0; i < v.count; i++) lid = lid.subtract(through('lid', 'rect', l / 2 + (i - (v.count - 1) / 2) * v.pitch, w / 2, v.slotW, Math.min(v.slotH, w - 2)));

const pack = (m: M) => {
  const mesh = m.getMesh(); const bb = m.boundingBox(); const n = mesh.numProp; const pos: number[] = [];
  for (let i = 0; i < mesh.vertProperties.length; i += n) pos.push(Math.round(mesh.vertProperties[i]! * 1000) / 1000, Math.round(mesh.vertProperties[i + 1]! * 1000) / 1000, Math.round(mesh.vertProperties[i + 2]! * 1000) / 1000);
  return { status: String(m.status()), bodies: m.decompose().length, volumeMm3: m.volume(), size: [0, 1, 2].map((i) => bb.max[i]! - bb.min[i]!), positions: pos, triangles: [...mesh.triVerts] };
};
process.stdout.write(JSON.stringify(x.plate ? { base: pack(base) } : { base: pack(base), lid: pack(lid) }));
