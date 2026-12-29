// Mechanical design: where things sit inside the enclosure, what has to stay free, and the checks that follow from these numbers alone.
// One coordinate system for everything: millimetres, the origin in the inner lower left front corner of the enclosure, x to the right along its length, y to the back along its width, z up from the inner floor.
import { lowered } from './lowered.ts';
import { z } from 'zod';
import { Basis } from './catalog.ts';
/** A document is named by a web address that could be one: http or https, a host with a dot, and nothing that a page could take for markup. "trust me" and "https://x" name none. */
export const realUrl = (s: unknown): s is string => { if (typeof s !== 'string' || s.length > 600 || !/^https?:\/\/[^\s"'<>]+$/i.test(s) || /* Signs that cannot be seen or that turn the reading direction. */ /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(s)) return false; const host = /^https?:\/\/([^/?#:@]+)(?::\d+)?(?:[/?#]|$)/i.exec(s)?.[1]?.toLowerCase(); if (!host) return false; const l = host.split('.'); /* A name with a dot, every piece of it letters, digits and hyphens inside, and an ending made of letters. An address of numbers, this computer and the names of a local network are no place where a document is published. */ return l.length >= 2 && l.every((x) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x)) && /^[a-z]{2,}$/.test(l.at(-1)!) && !['local', 'localhost', 'lan', 'internal', 'home', 'invalid', 'test', 'example'].includes(l.at(-1)!) && host !== 'localhost'; };
import type { Enclosure, ProjectDoc } from './project.ts';

const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/); const Name = z.string().min(1).max(200); const Mm = z.number().finite().min(0).max(5000); const At = z.number().finite().min(-5000).max(5000);
export const WALLS = ['front', 'back', 'left', 'right'] as const; export type Wall = (typeof WALLS)[number];
export const MECH_SIDES = ['front', 'back', 'left', 'right', 'floor', 'lid'] as const; export type MechSide = (typeof MECH_SIDES)[number];
const Side = z.enum(MECH_SIDES);
/** What a housing is meant to be. It names the intention and sets nothing by itself, except that a mounting plate has no walls and no lid. */
export const STYLES = { box: 'Rectangular electronics enclosure', 'two-part': 'Two-part enclosure', 'removable-lid': 'Enclosure with a removable lid', desktop: 'Desktop instrument housing', display: 'Display housing', portable: 'Portable device housing', cyberdeck: 'Cyberdeck-style enclosure', plate: 'Modular mounting plate' } as const;
export type Style = keyof typeof STYLES;
const StyleId = z.enum(Object.keys(STYLES) as [Style, ...Style[]]);
/** How the lid is held. A lip is pressed in and can be pulled off. Screws go into four posts in the corners. */
export const LIDS = { lip: 'Lid with a lip that is pressed in', screws: 'Lid held by four screws' } as const;
export type LidKind = keyof typeof LIDS;
/** Side of the square post that takes a lid screw, its pilot hole and the hole in the lid. These are settings of this program and no fastener standard. */
export const POST = { side: 7, pilot: 2.5, hole: 3.2 } as const;

export const Connector = z.object({ id: Id, name: Name, /** The face of the body it looks out of, before the body is turned. */ face: z.enum([...WALLS, 'top']), /** Its centre along that face, from the lower left front corner of the body, and above the bottom of the body. On the top face these are x and y. */ along: Mm, up: Mm, w: Mm.min(0.5), h: Mm.min(0.5), /** Free space that a plug or a hand needs in front of it. */ clear: Mm.default(0), basis: Basis.default('assumption') }).strict();
export type Connector = z.infer<typeof Connector>;
const Dims = z.object({ l: Mm.optional(), w: Mm.optional(), h: Mm.optional() }).strict(); const Place = z.object({ x: At, y: At, z: At }).strict(); const Turn = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]); const Mount = z.enum([...MECH_SIDES, 'none']);
export const Body = z.object({
  id: Id, /** The same reference as in the parts list, so that it is the same thing everywhere. */ ref: z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/).optional(), name: Name,
  /** A dimension that is missing is unknown. Nothing is put in its place. */ size: Dims.default({}),
  /** Who says how large it is: a document ("verified", "reported"), you ("user"), an estimate ("assumption", "calculated", "ai"), or nobody. */ basis: Basis.default('unknown'), source: z.string().max(600).optional(),
  at: Place.default({ x: 0, y: 0, z: 0 }), /** Turned around the vertical axis, counter-clockwise seen from above. */ turn: Turn.default(0),
  /** The surface it is fixed to. */ mount: Mount.default('floor'),
  connectors: z.array(Connector).max(24).default([]),
  /** Mounting holes, from the lower left front corner of the body before it is turned. */ holes: z.array(z.object({ x: Mm, y: Mm }).strict()).max(12).default([]), holeD: z.number().min(0).max(10).optional(), holesBasis: Basis.default('unknown'),
  /** When it goes in. Lower numbers first. */ order: z.number().int().min(1).max(999).optional(), note: z.string().max(2000).optional(),
}).strict();
export type Body = z.infer<typeof Body>;
const Volume = { at: Place, size: z.object({ l: Mm, w: Mm, h: Mm }).strict() };
const ZoneKind = z.enum(['keepout', 'cable', 'air']);
export const Zone = z.object({ id: Id, name: Name, /** Space that must stay empty, a way for cables, or a way for air. */ kind: ZoneKind, ...Volume, basis: Basis.default('user') }).strict();
export type Zone = z.infer<typeof Zone>;
export const Vent = z.object({ side: Side, count: z.number().int().min(1).max(40), slotW: z.number().min(0.8).max(20), slotH: z.number().min(2).max(300), pitch: z.number().min(1.6).max(60) }).strict();
export type Vent = z.infer<typeof Vent>;
export const Limits = z.object({ /** Outside sizes that must not be passed. */ maxL: Mm.optional(), maxW: Mm.optional(), maxH: Mm.optional(), /** The thinnest wall, floor and lid that you accept. */ minWall: z.number().min(0.8).max(20).optional(), /** Gap that has to stay between two bodies. */ minClear: Mm.optional() }).strict();
export type Limits = z.infer<typeof Limits>;
export const Mechanical = z.object({
  style: StyleId.default('box'), lid: z.enum(['lip', 'screws']).default('lip'), /** Radius of the four vertical outside edges. */ cornerR: z.number().min(0).max(100).default(0),
  bodies: z.array(Body).max(120).default([]), zones: z.array(Zone).max(60).default([]), /** Rows of slots besides the one that the enclosure itself has. One row for each side. */ vents: z.array(Vent).max(6).default([]),
  limits: Limits.default({}), /** Panels that come off, by the side they close. */ panels: z.array(z.object({ id: Id, name: Name, side: Side, thickness: z.number().min(0.8).max(20) }).strict()).max(12).default([]),
}).strict().superRefine((m, c) => { const seen = new Set<string>(); for (const [k, l] of [['bodies', m.bodies], ['zones', m.zones], ['panels', m.panels]] as const) l.forEach((x, i) => { if (seen.has(`${k} ${x.id}`)) c.addIssue({ code: 'custom', message: `"${x.id}" is used twice`, path: [k, i] }); seen.add(`${k} ${x.id}`); }); m.vents.forEach((v, i) => { if (m.vents.findIndex((x) => x.side === v.side) !== i) c.addIssue({ code: 'custom', message: `The ${v.side} has two rows of slots`, path: ['vents', i] }); }); });
export type Mechanical = z.infer<typeof Mechanical>;
export const emptyMechanical = (): Mechanical => ({ style: 'box', lid: 'lip', cornerR: 0, bodies: [], zones: [], vents: [], limits: {}, panels: [] });

const Delta = z.number().finite().min(-2000).max(2000);
/** One operation on the mechanical design. It is carried by a proposal and applied only when the owner accepts it. */
export const MechOp = z.discriminatedUnion('do', [
  z.object({ do: z.literal('body.add'), id: Id, ref: z.string().regex(/^[A-Z]{1,4}[0-9]{1,3}$/).optional(), name: Name, size: Dims.default({}), basis: Basis.default('unknown'), source: z.string().max(600).optional(), at: Place.optional(), mount: Mount.optional() }).strict(),
  z.object({ do: z.literal('body.move'), id: Id, /** Where it goes, */ to: z.object({ x: At.optional(), y: At.optional(), z: At.optional() }).strict().optional(), /** or how far. */ by: z.object({ x: Delta.optional(), y: Delta.optional(), z: Delta.optional() }).strict().optional(), turn: Turn.optional() }).strict(),
  z.object({ do: z.literal('body.face'), id: Id, /** The wall or surface it goes to. It is set against it, in the middle. */ side: Side }).strict(),
  z.object({ do: z.literal('body.size'), id: Id, l: Mm.optional(), w: Mm.optional(), h: Mm.optional(), basis: Basis }).strict(),
  z.object({ do: z.literal('body.clear'), id: Id, /** One connector, or all of them. */ connector: Id.optional(), clear: Mm }).strict(),
  z.object({ do: z.literal('body.order'), id: Id, order: z.number().int().min(1).max(999).nullable() }).strict(),
  z.object({ do: z.literal('body.remove'), id: Id }).strict(),
  z.object({ do: z.literal('case.start'), l: Mm.min(5), w: Mm.min(5), h: Mm.min(3) }).strict(),
  z.object({ do: z.literal('case.resize'), /** New inside sizes, */ l: Mm.optional(), w: Mm.optional(), h: Mm.optional(), /** or how much more or less. */ dl: Delta.optional(), dw: Delta.optional(), dh: Delta.optional() }).strict(),
  z.object({ do: z.literal('mount.add'), /** The body whose own holes are used. */ id: Id, standoff: z.number().min(0).max(50).default(5), postD: z.number().min(2).max(20).default(6), holeD: z.number().min(0).max(10).optional() }).strict(),
  z.object({ do: z.literal('mount.remove'), id: Id }).strict(),
  z.object({ do: z.literal('opening.add'), id: Id, name: Name, side: Side, shape: z.enum(['rect', 'round']).default('rect'), x: Mm, y: Mm, w: Mm.min(0.5), h: Mm.min(0.5) }).strict(),
  z.object({ do: z.literal('opening.for'), /** An opening in front of one connector of a body, as large as the connector and a margin around it. */ id: Id, connector: Id, margin: Mm.max(20).default(1) }).strict(),
  z.object({ do: z.literal('opening.remove'), id: Id }).strict(),
  z.object({ do: z.literal('vents.set'), sides: z.array(Side).min(1).max(6), count: z.number().int().min(1).max(40).default(6), slotW: z.number().min(0.8).max(20).default(2), slotH: z.number().min(2).max(300).default(14), pitch: z.number().min(1.6).max(60).default(5) }).strict(),
  z.object({ do: z.literal('vents.remove'), sides: z.array(Side).min(1).max(6) }).strict(),
  z.object({ do: z.literal('lid.set'), kind: z.enum(['lip', 'screws']) }).strict(),
  z.object({ do: z.literal('style.set'), style: StyleId }).strict(),
  z.object({ do: z.literal('corner.set'), r: z.number().min(0).max(100) }).strict(),
  z.object({ do: z.literal('limit.set'), /** Null takes a limit away. */ maxL: Mm.nullable().optional(), maxW: Mm.nullable().optional(), maxH: Mm.nullable().optional(), minWall: z.number().min(0.8).max(20).nullable().optional(), minClear: Mm.nullable().optional() }).strict(),
  z.object({ do: z.literal('zone.add'), id: Id, name: Name, kind: ZoneKind, ...Volume }).strict(),
  z.object({ do: z.literal('zone.remove'), id: Id }).strict(),
]);
export type MechOp = z.infer<typeof MechOp>;

export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** The space a body takes, or null while one of its dimensions is unknown. */
export function boxOf(b: Pick<Body, 'size' | 'at' | 'turn'>): Box | null { const { l, w, h } = b.size; if (l === undefined || w === undefined || h === undefined) return null; const [dx, dy] = b.turn % 180 ? [w, l] : [l, w]; return { x0: b.at.x, y0: b.at.y, z0: b.at.z, x1: r3(b.at.x + dx), y1: r3(b.at.y + dy), z1: r3(b.at.z + h) }; }
const boxAt = (v: { at: { x: number; y: number; z: number }; size: { l: number; w: number; h: number } }): Box => ({ x0: v.at.x, y0: v.at.y, z0: v.at.z, x1: v.at.x + v.size.l, y1: v.at.y + v.size.w, z1: v.at.z + v.size.h });
const EPS = 0.001;
export const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;
/** The free distance between two boxes along each axis. Zero means that they touch or overlap there. */
export const gaps = (a: Box, b: Box) => ({ x: r3(Math.max(0, a.x0 - b.x1, b.x0 - a.x1)), y: r3(Math.max(0, a.y0 - b.y1, b.y0 - a.y1)), z: r3(Math.max(0, a.z0 - b.z1, b.z0 - a.z1)) });
/** The shortest free distance between two boxes. */
export const gap = (a: Box, b: Box): number => { const g = gaps(a, b); return r3(Math.hypot(g.x, g.y, g.z)); };
const TURNED: Wall[] = ['front', 'right', 'back', 'left'];
/** A point of the footprint after the body was turned, measured again from the lower left front corner of what it covers now. */
export const turnPoint = (x: number, y: number, l: number, w: number, turn: number): [number, number] => (turn === 90 ? [w - y, x] : turn === 180 ? [l - x, w - y] : turn === 270 ? [y, l - x] : [x, y]);
/** Where a connector ends up once its body is turned: the wall it looks at, and its centre in the coordinates of the enclosure. Null while the body has no known size. */
export function connectorAt(b: Body, c: Connector): { face: Wall | 'top'; x: number; y: number; z: number; /** Half of its width along the wall. */ half: number } | null {
  const { l, w, h } = b.size; if (l === undefined || w === undefined || h === undefined) return null; if (c.face === 'top') { const [x, y] = turnPoint(c.along, c.up, l, w, b.turn); return { face: 'top', x: r3(b.at.x + x), y: r3(b.at.y + y), z: r3(b.at.z + h), half: c.w / 2 }; }
  const p: [number, number] = c.face === 'front' ? [c.along, 0] : c.face === 'back' ? [c.along, w] : c.face === 'left' ? [0, c.along] : [l, c.along]; const [x, y] = turnPoint(p[0], p[1], l, w, b.turn);
  return { face: TURNED[(TURNED.indexOf(c.face) + b.turn / 90) % 4]!, x: r3(b.at.x + x), y: r3(b.at.y + y), z: r3(b.at.z + c.up), half: c.w / 2 };
}
/** Outside sizes of the closed enclosure. */
export const outer = (e: Enclosure) => ({ l: r3(e.inner.l + 2 * e.wall), w: r3(e.inner.w + 2 * e.wall), h: r3(e.inner.h + e.floor + e.lid) });
/** Width and height of one face on the inside. */
export const faceSize = (e: Enclosure, side: MechSide): [number, number] => (side === 'front' || side === 'back' ? [e.inner.l, e.inner.h] : side === 'left' || side === 'right' ? [e.inner.w, e.inner.h] : [e.inner.l, e.inner.w]);
/** An opening is measured on its face as seen from outside. This turns a place in the enclosure into the measure across that face. */
export const acrossOn = (e: Enclosure, side: MechSide, x: number, y: number): number => (side === 'front' || side === 'floor' ? x : side === 'back' || side === 'lid' ? r3(e.inner.l - x) : side === 'left' ? r3(e.inner.w - y) : y);
/** How places are given, in words for people and programs. */
export const MECH_COORDINATES = 'All places are in millimetres from the inner lower left front corner of the housing: x to the right, y to the back, z up. A body is placed by its lower left front corner, after it was turned. An opening is placed by its CENTRE on its side, seen from outside: on the front and the floor x is the x of the housing, on the right it is the y of the housing, on the back and the lid it is the inner length minus x, and on the left it is the inner width minus y. The second number of an opening is the height z on the four walls, and the y of the housing on the floor and the lid.';
/** The part of a face that a body covers, in the measures of the openings there, and how far the body is from it. */
export const shadowOn = (e: Enclosure, side: MechSide, x: Box): { u0: number; u1: number; v0: number; v1: number; off: number } => { const flat = side === 'lid' || side === 'floor'; const [a, b] = [acrossOn(e, side, x.x0, x.y0), acrossOn(e, side, x.x1, x.y1)]; return { u0: Math.min(a, b), u1: Math.max(a, b), v0: flat ? x.y0 : x.z0, v1: flat ? x.y1 : x.z1, off: r3(side === 'front' ? x.y0 : side === 'back' ? e.inner.w - x.y1 : side === 'left' ? x.x0 : side === 'right' ? e.inner.l - x.x1 : side === 'lid' ? e.inner.h - x.z1 : x.z0) }; };
/** The rows of slots of every side: the one the enclosure has, and the ones added here. */
export const allVents = (doc: Pick<ProjectDoc, 'enclosure' | 'mechanical'>): Vent[] => [...(doc.enclosure?.vents && doc.enclosure.vents.count > 0 ? [doc.enclosure.vents as Vent] : []), ...doc.mechanical.vents.filter((v) => v.side !== doc.enclosure?.vents?.side)];
/** The rectangle that a row of slots covers on its face, around the middle. */
export const ventSpan = (e: Enclosure, v: Vent) => { const [W, H] = faceSize(e, v.side); const w = (v.count - 1) * v.pitch + v.slotW; const h = Math.min(v.slotH, H - 2); return { u0: W / 2 - w / 2, u1: W / 2 + w / 2, v0: H / 2 - h / 2, v1: H / 2 + h / 2 }; };
/** The four posts for the lid screws, by their centres. */
export const lidPosts = (e: Enclosure): { x: number; y: number }[] => { const s = POST.side / 2; return [[s, s], [e.inner.l - s, s], [s, e.inner.w - s], [e.inner.l - s, e.inner.w - s]].map(([x, y]) => ({ x: x!, y: y! })); };
/** The largest corner radius that leaves the walls whole. */
export const maxCorner = (e: Enclosure): number => r3(Math.max(0, Math.min((e.wall * Math.SQRT2 - 0.8) / (Math.SQRT2 - 1), (e.inner.l + 2 * e.wall) / 2 - 0.5, (e.inner.w + 2 * e.wall) / 2 - 0.5)));
/** Estimated or unknown sizes may be drawn, and they are never called documented. */
export const sizeWord = (b: Basis): string => (b === 'verified' || b === 'reported' ? 'documented' : b === 'user' ? 'entered by you' : b === 'unknown' ? 'unknown' : 'estimated');

const no = (m: string): never => { throw new Error(m); };
const sized = (b: Body) => boxOf(b) ?? no(`Not every dimension of ${b.name} is known. Enter its length, width and height first.`);
/** Says why the enclosure cannot have these inside sizes, or nothing. Bodies whose size is unknown are not asked. */
function fits(doc: ProjectDoc, e: Enclosure): void {
  const m = doc.mechanical; const o = outer(e); const L = m.limits;
  for (const [k, max, word] of [['l', L.maxL, 'long'], ['w', L.maxW, 'wide'], ['h', L.maxH, 'high']] as const) if (max !== undefined && o[k] > max + EPS) no(`The enclosure would be ${o[k]} mm ${word} on the outside. Your limit is ${max} mm.`);
  for (const b of m.bodies) { const x = boxOf(b); if (x && (x.x1 > e.inner.l + EPS || x.y1 > e.inner.w + EPS || x.z1 > e.inner.h + EPS)) no(`${b.name} would no longer fit inside. It reaches to ${x.x1} by ${x.y1} by ${x.z1} mm, and the inside would be ${e.inner.l} by ${e.inner.w} by ${e.inner.h} mm.`); }
  for (const b of e.boards) if (b.x + b.l > e.inner.l + EPS || b.y + b.w > e.inner.w + EPS || b.standoff >= e.inner.h) no(`The mount of ${b.name} would no longer fit on the floor.`);
  for (const c of e.cutouts) { const [W, H] = faceSize(e, c.side); if (c.x + c.w / 2 > W + EPS || c.y + c.h / 2 > H + EPS) no(`The opening "${c.name}" would run past the edge of the ${c.side}. Its centre is at ${c.x}, ${c.y} mm, and it is ${c.w} by ${c.h} mm.`); }
  for (const v of allVents({ enclosure: e, mechanical: m })) { const [W] = faceSize(e, v.side); if ((v.count - 1) * v.pitch + v.slotW > W - 2) no(`The ventilation slots would no longer fit on the ${v.side}.`); }
  if (m.cornerR > maxCorner(e) + EPS) no(`A corner radius of ${m.cornerR} mm would cut through the walls. With these walls ${maxCorner(e)} mm is the most.`);
  if (m.lid === 'screws' && m.style !== 'plate' && (e.inner.l < 3 * POST.side || e.inner.w < 3 * POST.side)) no(`The inside would be too small for the four screw posts of the lid.`);
}
/** A body with a complete size has to be inside an enclosure that is there. Moving, placing and resizing it are held to the same. */
function within(d: ProjectDoc, b: Body): void { const x = boxOf(b); const e = d.enclosure; if (x && e && (x.x0 < -EPS || x.y0 < -EPS || x.z0 < -EPS || x.x1 > e.inner.l + EPS || x.y1 > e.inner.w + EPS || x.z1 > e.inner.h + EPS)) no(`${b.name} would stick out of the enclosure: it reaches to ${x.x1} by ${x.y1} by ${x.z1} mm, and the inside is ${e.inner.l} by ${e.inner.w} by ${e.inner.h} mm.`); }
const hash = (s: string): string => { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0; return a.toString(36); };
/** Applies it to a copy of the design. Throws an Error with a sentence for the owner when it cannot be done. */
function applyMechAs(d: ProjectDoc, o: MechOp, basis: 'ai' | 'calculated' | 'user', _id: string): void {
  const m = d.mechanical; const body = (id: string) => m.bodies.find((b) => b.id === id) ?? no(`There is no body "${id}" in the mechanical design`); const box = () => d.enclosure ?? no('This project has no enclosure yet. Start one first.');
  switch (o.do) {
    case 'body.add': { if (m.bodies.some((b) => b.id === o.id)) no(`There is a body "${o.id}" already`); if (o.ref && !d.parts.some((p) => p.ref === o.ref)) no(`${o.ref} is not in the parts list`); if (o.ref && m.bodies.some((b) => b.ref === o.ref)) no(`${o.ref} is placed already`); if (m.bodies.length >= 120) no('There is no room for more bodies');
      const known = Object.values(o.size).some((v) => v !== undefined); /* A document is named by its source. Without one, a size that calls itself documented is an estimate. What came through a proposal of a program stays its suggestion. */ /* What an AI program proposes is its suggestion, whatever the item calls itself. Found by the review of the new workbenches. */ const said: Basis = !known ? 'unknown' : basis === 'ai' ? 'ai' : o.basis === 'verified' || o.basis === 'reported' ? (realUrl(o.source) ? o.basis : 'assumption') : basis === 'user' ? o.basis : basis;
      m.bodies.push({ id: o.id, ...(o.ref ? { ref: o.ref } : {}), name: o.name, size: { ...o.size }, basis: said, ...(realUrl(o.source) ? { source: o.source } : {}), at: o.at ?? { x: 0, y: 0, z: 0 }, turn: 0, mount: o.mount ?? 'floor', connectors: [], holes: [], holesBasis: 'unknown' }); /* A body may be placed before its housing has grown around it. Whether it sticks out is put before the owner when the item is accepted. */ break; }
    case 'body.move': { const b = body(o.id); if (!o.to && !o.by && o.turn === undefined) no('This says neither where to nor how far'); const at = { x: (o.to?.x ?? b.at.x) + (o.by?.x ?? 0), y: (o.to?.y ?? b.at.y) + (o.by?.y ?? 0), z: (o.to?.z ?? b.at.z) + (o.by?.z ?? 0) }; const next = { ...b, at, turn: o.turn ?? b.turn }; const x = boxOf(next); const e = d.enclosure;
      if (x && e && (x.x0 < -EPS || x.y0 < -EPS || x.z0 < -EPS || x.x1 > e.inner.l + EPS || x.y1 > e.inner.w + EPS || x.z1 > e.inner.h + EPS)) no(`${b.name} would stick out of the enclosure there.`); /* A body that stands on its posts takes them along. A turned body does not: its holes are somewhere else then, and the check says so. */ const q = e?.boards.find((k) => k.id === b.id); if (q && next.turn === b.turn) { q.x = r3(q.x + at.x - b.at.x); q.y = r3(q.y + at.y - b.at.y); } b.at = { x: r3(at.x), y: r3(at.y), z: r3(at.z) }; b.turn = next.turn; break; }
    case 'body.face': { const b = body(o.id); const e = box(); const x = sized(b); const [dx, dy, dz] = [x.x1 - x.x0, x.y1 - x.y0, x.z1 - x.z0]; if (dx > e.inner.l + EPS || dy > e.inner.w + EPS || dz > e.inner.h + EPS) no(`${b.name} is larger than the inside of the enclosure.`); const mid = (span: number, own: number) => r3((span - own) / 2);
      b.at = o.side === 'front' ? { x: mid(e.inner.l, dx), y: 0, z: mid(e.inner.h, dz) } : o.side === 'back' ? { x: mid(e.inner.l, dx), y: r3(e.inner.w - dy), z: mid(e.inner.h, dz) } : o.side === 'left' ? { x: 0, y: mid(e.inner.w, dy), z: mid(e.inner.h, dz) } : o.side === 'right' ? { x: r3(e.inner.l - dx), y: mid(e.inner.w, dy), z: mid(e.inner.h, dz) } : o.side === 'floor' ? { x: mid(e.inner.l, dx), y: mid(e.inner.w, dy), z: 0 } : { x: mid(e.inner.l, dx), y: mid(e.inner.w, dy), z: r3(e.inner.h - dz) }; b.mount = o.side; break; }
    case 'body.size': { const b = body(o.id); if (o.l === undefined && o.w === undefined && o.h === undefined) no('This names no dimension'); if ((o.basis === 'verified' || o.basis === 'reported') && !b.source) no('A documented size needs its source. Enter the size as your own, or name the document.'); for (const k of ['l', 'w', 'h'] as const) if (o[k] !== undefined) b.size[k] = o[k]; b.basis = basis === 'user' ? o.basis : basis; within(d, b); break; }
    case 'body.clear': { const b = body(o.id); const l = o.connector ? b.connectors.filter((c) => c.id === o.connector) : b.connectors; if (!l.length) no(o.connector ? `${b.name} has no connector "${o.connector}"` : `${b.name} has no connectors on record. Enter where they are first.`); for (const c of l) c.clear = o.clear; break; }
    case 'body.order': { const b = body(o.id); if (o.order === null) delete b.order; else b.order = o.order; break; }
    case 'body.remove': { body(o.id); m.bodies = m.bodies.filter((b) => b.id !== o.id); /* Its posts would stay in the solid with nothing on them. */ if (d.enclosure) d.enclosure.boards = d.enclosure.boards.filter((b) => b.id !== o.id); break; }
    case 'case.start': { if (d.enclosure) no('This project has an enclosure already. Change its size instead.'); if (o.l > 2000 || o.w > 2000 || o.h > 2000) no('That is larger than this program can draw.'); const t = Math.max(2.4, m.limits.minWall ?? 0); const e: Enclosure = { inner: { l: o.l, w: o.w, h: o.h }, wall: t, floor: t, lid: t, fitGap: 0.3, fitGapBasis: 'assumption', boards: [], cutouts: [], basis }; fits(d, e); d.enclosure = e; break; }
    case 'case.resize': { const e = box(); const next = { l: r3((o.l ?? e.inner.l) + (o.dl ?? 0)), w: r3((o.w ?? e.inner.w) + (o.dw ?? 0)), h: r3((o.h ?? e.inner.h) + (o.dh ?? 0)) }; if (next.l === e.inner.l && next.w === e.inner.w && next.h === e.inner.h) no('This changes no size'); if (next.l < 5 || next.w < 5 || next.h < 3) no('The inside cannot be smaller than 5 by 5 by 3 mm.'); if (next.l > 2000 || next.w > 2000 || next.h > 2000) no('That is larger than this program can draw.'); fits(d, { ...e, inner: next }); e.inner = next; e.basis = basis; break; }
    case 'mount.add': { const b = body(o.id); const e = box(); const x = sized(b); if (!b.holes.length) no(`No mounting holes of ${b.name} are on record. Enter them from its drawing first. Nothing is guessed here.`); if (b.holesBasis === 'unknown') no(`Nobody has said where the holes of ${b.name} come from.`); if (b.mount !== 'floor') no(`${b.name} is not fixed to the floor. Standoffs are only made there.`); if (e.boards.some((q) => q.id === b.id)) no(`${b.name} has a mount already`); if (e.boards.length >= 12) no('There is no room for more mounts');
      const [l, w] = [b.size.l!, b.size.w!]; const holeD = o.holeD ?? b.holeD ?? 0; if (holeD > 0 && o.postD - holeD < 2) no('The posts would have walls thinner than 1 mm around the screw hole.'); if (o.standoff + (x.z1 - x.z0) > e.inner.h + EPS) no(`On standoffs of ${o.standoff} mm, ${b.name} would be taller than the inside.`);
      e.boards.push({ id: b.id, name: b.name, l: r3(x.x1 - x.x0), w: r3(x.y1 - x.y0), x: b.at.x, y: b.at.y, standoff: o.standoff, postD: o.postD, holeD, holes: b.holes.map((h) => { const [hx, hy] = turnPoint(h.x, h.y, l, w, b.turn); return { x: r3(hx), y: r3(hy) }; }), /* The posts were worked out from the holes. They are as good as the holes are. */ basis: b.holesBasis === 'verified' || b.holesBasis === 'reported' ? 'calculated' : b.holesBasis }); /* The body stands on its posts. */ b.at.z = o.standoff; break; }
    case 'mount.remove': { const e = box(); if (!e.boards.some((q) => q.id === o.id)) no('That mount no longer exists'); e.boards = e.boards.filter((q) => q.id !== o.id); break; }
    case 'opening.add': { const e = box(); if (e.cutouts.some((c) => c.id === o.id)) no(`There is an opening "${o.id}" already`); if (e.cutouts.length >= 60) no('There is no room for more openings'); const [W, H] = faceSize(e, o.side); if (o.x - o.w / 2 < -EPS || o.x + o.w / 2 > W + EPS || o.y - o.h / 2 < -EPS || o.y + o.h / 2 > H + EPS) no(`The opening would run past the edge of the ${o.side}, which is ${W} by ${H} mm. x and y are the centre of an opening, so it would reach from ${r3(o.x - o.w / 2)} to ${r3(o.x + o.w / 2)} across and from ${r3(o.y - o.h / 2)} to ${r3(o.y + o.h / 2)} up. A body is placed by its lower left front corner instead.`); const { do: _d, ...c } = o; e.cutouts.push({ ...c, basis }); break; }
    case 'opening.for': { const b = body(o.id); const e = box(); const c = b.connectors.find((x) => x.id === o.connector) ?? no(`${b.name} has no connector "${o.connector}"`); const p = connectorAt(b, c) ?? no(`Not every dimension of ${b.name} is known. Enter its length, width and height first.`); const side: MechSide = p.face === 'top' ? 'lid' : p.face; /* Long names are cut, and two cut names could be the same. The end of the name then says which one it is. */ const full = `o-${b.id}-${c.id}`; const id = full.length <= 48 ? full : `${full.slice(0, 38)}-${hash(full)}`; if (e.cutouts.some((x) => x.id === id)) no(`There is an opening for ${c.name} already`);
      const [W, H] = faceSize(e, side); const x = acrossOn(e, side, p.x, p.y); const y = side === 'lid' ? p.y : p.z; const w = c.w + 2 * o.margin; const h = c.h + 2 * o.margin; if (x - w / 2 < -EPS || x + w / 2 > W + EPS || y - h / 2 < -EPS || y + h / 2 > H + EPS) no(`An opening for ${c.name} would run past the edge of the ${side}. Move ${b.name} first.`); if (e.cutouts.length >= 60) no('There is no room for more openings'); e.cutouts.push({ id, name: `${c.name} of ${b.name}`.slice(0, 200), side, shape: 'rect', x: r3(x), y: r3(y), w: r3(w), h: r3(h), basis }); break; }
    case 'opening.remove': { const e = box(); if (!e.cutouts.some((c) => c.id === o.id)) no('That opening no longer exists'); e.cutouts = e.cutouts.filter((c) => c.id !== o.id); break; }
    case 'vents.set': { const e = box(); for (const side of new Set(o.sides)) { const v: Vent = { side, count: o.count, slotW: o.slotW, slotH: o.slotH, pitch: o.pitch }; const [W, H] = faceSize(e, side); if (o.pitch - o.slotW < 1) no('The slots would leave less than 1 mm of material between them.'); if ((o.count - 1) * o.pitch + o.slotW > W - 2) no(`${o.count} slots do not fit on the ${side}, which is ${W} mm wide.`); if (H - 2 < 2) no(`The ${side} is too low for slots.`); if (e.vents?.side === side) e.vents = v; else { m.vents = m.vents.filter((x) => x.side !== side); m.vents.push(v); } } break; }
    case 'vents.remove': { const e = box(); if (!allVents(d).some((v) => o.sides.includes(v.side))) no('There are no slots on that side'); if (e.vents && o.sides.includes(e.vents.side)) delete e.vents; m.vents = m.vents.filter((v) => !o.sides.includes(v.side)); break; }
    case 'lid.set': { if (m.style === 'plate') no('A mounting plate has no lid.'); const e = d.enclosure; if (o.kind === 'screws' && e && (e.inner.l < 3 * POST.side || e.inner.w < 3 * POST.side)) no(`The inside is too small for four screw posts of ${POST.side} mm.`); m.lid = o.kind; break; }
    case 'style.set': m.style = o.style; break;
    case 'corner.set': { const e = d.enclosure; if (e && o.r > maxCorner(e) + EPS) no(`A corner radius of ${o.r} mm would cut through the walls. With these walls ${maxCorner(e)} mm is the most.`); m.cornerR = o.r; break; }
    case 'limit.set': { const { do: _d, ...l } = o; if (!Object.values(l).some((v) => v !== undefined)) no('This names no limit'); for (const [k, v] of Object.entries(l) as [keyof Limits, number | null | undefined][]) { if (v === null) delete m.limits[k]; else if (v !== undefined) m.limits[k] = v; } break; }
    case 'zone.add': { if (m.zones.some((z) => z.id === o.id)) no(`There is a zone "${o.id}" already`); if (m.zones.length >= 60) no('There is no room for more zones'); const { do: _d, ...zone } = o; m.zones.push({ ...zone, basis }); break; }
    case 'zone.remove': { if (!m.zones.some((z) => z.id === o.id)) no('That zone no longer exists'); m.zones = m.zones.filter((z) => z.id !== o.id); break; }
  }
}
const mm = (n: number) => `${r3(n)} mm`;
/** One line that says what the operation would do. */
export const titleMech = (o: MechOp, doc?: ProjectDoc): string => {
  const name = (id: string) => doc?.mechanical.bodies.find((b) => b.id === id)?.name ?? id; const dims = (x: { l?: number | undefined; w?: number | undefined; h?: number | undefined }) => (['l', 'w', 'h'] as const).filter((k) => x[k] !== undefined).map((k) => `${{ l: 'length', w: 'width', h: 'height' }[k]} ${mm(x[k]!)}`).join(', ');
  switch (o.do) {
    case 'body.add': return `Place ${o.name}${dims(o.size) ? `, ${dims(o.size)}` : ', size unknown'}`;
    case 'body.move': return `Move ${name(o.id)}${o.to ? ` to ${(['x', 'y', 'z'] as const).filter((k) => o.to![k] !== undefined).map((k) => `${k} ${mm(o.to![k]!)}`).join(', ')}` : ''}${o.by ? ` by ${(['x', 'y', 'z'] as const).filter((k) => o.by![k]).map((k) => `${k} ${o.by![k]! > 0 ? '+' : ''}${mm(o.by![k]!)}`).join(', ')}` : ''}${o.turn !== undefined ? `, turned to ${o.turn}°` : ''}`;
    case 'body.face': return `Put ${name(o.id)} against the ${o.side}`; case 'body.size': return `Size of ${name(o.id)}: ${dims(o)}`; case 'body.clear': return `Keep ${mm(o.clear)} free in front of ${o.connector ? `connector ${o.connector}` : 'the connectors'} of ${name(o.id)}`;
    case 'body.order': return o.order === null ? `${name(o.id)} goes in at any time` : `${name(o.id)} goes in as number ${o.order}`; case 'body.remove': return `Take ${name(o.id)} out of the mechanical design`;
    case 'case.start': return `Start an enclosure, ${mm(o.l)} by ${mm(o.w)} by ${mm(o.h)} inside`;
    case 'case.resize': { const e = doc?.enclosure; const part = (k: 'l' | 'w' | 'h', word: string) => { const abs = o[k]; const d = o[`d${k}` as 'dl' | 'dw' | 'dh']; if (abs === undefined && !d) return null; const now = e ? r3((abs ?? e.inner[k]) + (d ?? 0)) : null; return abs !== undefined && !d ? `${word} ${mm(abs)}` : `${word} ${d! > 0 ? '+' : ''}${mm(d!)}${now !== null ? `, to ${mm(now)}` : ''}`; }; return `Inside of the enclosure: ${[part('l', 'length'), part('w', 'width'), part('h', 'height')].filter(Boolean).join(', ')}`; }
    case 'mount.add': return `Standoffs of ${mm(o.standoff)} under ${name(o.id)}, at its own holes`; case 'mount.remove': return `Take away the mount of ${name(o.id)}`;
    case 'opening.add': return `Opening "${o.name}" in the ${o.side}, ${mm(o.w)} by ${mm(o.h)}`; case 'opening.for': return `Opening in front of ${doc?.mechanical.bodies.find((b) => b.id === o.id)?.connectors.find((c) => c.id === o.connector)?.name ?? `connector ${o.connector}`} of ${name(o.id)}`; case 'opening.remove': return `Close the opening ${doc?.enclosure?.cutouts.find((c) => c.id === o.id)?.name ?? o.id}`;
    case 'vents.set': return `${o.count} ventilation slots on the ${o.sides.join(' and the ')}`; case 'vents.remove': return `No ventilation slots on the ${o.sides.join(' and the ')}`;
    case 'lid.set': return LIDS[o.kind]; case 'style.set': return `Kind of housing: ${STYLES[o.style]}`; case 'corner.set': return `Corner radius ${mm(o.r)}`;
    case 'limit.set': { const w = { maxL: 'at most # long', maxW: 'at most # wide', maxH: 'at most # high', minWall: 'walls of at least #', minClear: 'at least # between bodies' } as const; return `Limits: ${(Object.keys(w) as (keyof typeof w)[]).filter((k) => o[k] !== undefined).map((k) => (o[k] === null ? `no limit "${w[k].replace(' #', '')}"` : w[k].replace('#', mm(o[k]!)))).join(', ')}`; }
    case 'zone.add': return `${{ keepout: 'Space that stays empty', cable: 'Way for cables', air: 'Way for air' }[o.kind]}: ${o.name}`; case 'zone.remove': return `Take away the zone ${doc?.mechanical.zones.find((z) => z.id === o.id)?.name ?? o.id}`;
  }
};
/** The records it was worked out from. When one of them changes before the owner decides, the item is out of date. */
export const touchesMech = (o: MechOp, doc: ProjectDoc): Record<string, unknown> => {
  const m = doc.mechanical; const e = doc.enclosure; const body = (id: string) => { const b = m.bodies.find((x) => x.id === id); return { [`the body ${id}`]: b ? [b.size, b.at, b.turn, b.mount, b.connectors, b.holes, b.holesBasis] : null }; };
  const inside = { 'the inside of the enclosure': e ? [e.inner, e.wall, e.floor, e.lid] : null }; const all = { 'the placed bodies': m.bodies.map((b) => [b.id, b.size, b.at, b.turn]), 'the mounts': e?.boards.map((b) => [b.id, b.x, b.y, b.l, b.w, b.standoff]) ?? null, 'the openings': e?.cutouts.map((c) => [c.id, c.side, c.x, c.y, c.w, c.h]) ?? null };
  switch (o.do) {
    case 'body.add': return { [`the body ${o.id}`]: m.bodies.some((b) => b.id === o.id), ...(o.ref ? { [`part ${o.ref}`]: doc.parts.find((p) => p.ref === o.ref)?.componentId ?? null } : {}) };
    case 'body.move': case 'body.face': return { ...body(o.id), ...inside }; case 'body.size': case 'body.clear': case 'body.order': case 'body.remove': return body(o.id);
    case 'case.start': return { ...inside, 'the limits': m.limits, 'the placed bodies': all['the placed bodies'] }; case 'case.resize': return { ...inside, ...all, 'the limits': m.limits, 'the corner radius': m.cornerR, 'the ventilation': allVents(doc), 'the lid': m.lid };
    case 'mount.add': case 'mount.remove': return { ...body(o.id), ...inside, [`the mount ${o.id}`]: e?.boards.find((b) => b.id === o.id) ?? null }; case 'opening.for': return { ...body(o.id), ...inside };
    case 'opening.add': case 'opening.remove': return { ...inside, [`the opening ${o.id}`]: e?.cutouts.find((c) => c.id === o.id) ?? null };
    case 'vents.set': case 'vents.remove': return { ...inside, 'the ventilation': allVents(doc) }; case 'lid.set': return { ...inside, 'the kind of housing': m.style, 'the lid': m.lid }; case 'style.set': return { 'the kind of housing': m.style };
    case 'corner.set': return { ...inside, 'the corner radius': m.cornerR }; case 'limit.set': return { 'the limits': m.limits }; case 'zone.add': case 'zone.remove': return { [`the zone ${o.id}`]: m.zones.find((z) => z.id === o.id) ?? null };
  }
};
/** The entries of this area by name, for the record of what an accepted item left behind. The inside of the enclosure, its mounts and its openings are listed too, because operations of this area change them. */
export const entriesMech = (doc: ProjectDoc): [string, object][] => {
  const m = doc.mechanical; const e = doc.enclosure;
  return [['settings', { style: m.style, lid: m.lid, cornerR: m.cornerR, limits: m.limits }], ...m.bodies.map((b): [string, object] => [`bodies ${b.id}`, b]), ...m.zones.map((z): [string, object] => [`zones ${z.id}`, z]), ...allVents(doc).map((v): [string, object] => [`vents ${v.side}`, v]),
    ...(e ? [['case', { inner: e.inner, wall: e.wall, floor: e.floor, lid: e.lid }] as [string, object], ...e.boards.map((b): [string, object] => [`mounts ${b.id}`, b]), ...e.cutouts.map((c): [string, object] => [`openings ${c.id}`, c])] : [])];
};
/** The entry an operation speaks of, and the fields it sets there. */
export const onMech = (o: MechOp, _doc: ProjectDoc): string | null => {
  switch (o.do) {
    case 'body.move': case 'body.face': case 'body.size': case 'body.clear': case 'body.order': return `bodies ${o.id}`; case 'case.resize': return 'case'; case 'lid.set': case 'style.set': case 'corner.set': case 'limit.set': return 'settings'; case 'mount.add': return `mounts ${o.id}`;
    default: return null;
  }
};
export const setsMech = (o: MechOp): string[] => {
  switch (o.do) {
    case 'body.move': return [...(['x', 'y', 'z'] as const).filter((k) => o.to?.[k] !== undefined || o.by?.[k]).map((k) => `at.${k}`), ...(o.turn !== undefined ? ['turn'] : [])]; case 'body.face': return ['mount', 'at.x', 'at.y', 'at.z']; case 'body.size': return (['l', 'w', 'h'] as const).filter((k) => o[k] !== undefined).map((k) => `size.${k}`);
    case 'body.clear': return ['connectors']; case 'body.order': return ['order']; case 'case.resize': return (['l', 'w', 'h'] as const).filter((k) => o[k] !== undefined || o[`d${k}` as 'dl']).map((k) => `inner.${k}`); case 'lid.set': return ['lid']; case 'style.set': return ['style']; case 'corner.set': return ['cornerR'];
    case 'limit.set': return (['maxL', 'maxW', 'maxH', 'minWall', 'minClear'] as const).filter((k) => o[k] !== undefined).map((k) => `limits.${k}`); case 'mount.add': return ['standoff'];
    default: return [];
  }
};

export type MechLevel = 'error' | 'warning' | 'unknown' | 'info';
export interface MechFinding { rule: keyof typeof MECH_RULES; level: MechLevel; title: string; detail: string; /** Bodies, mounts, openings and zones it speaks of, by their names in the design. */ on: string[] }
export const MECH_RULES = {
  'mech.dimensions': 'Every body needs a length, a width and a height before anything about it can be checked.', 'mech.inside': 'A body has to be inside the enclosure completely.', 'mech.overlap': 'Two bodies cannot be in the same place.', 'mech.clearance': 'Space that has to stay free is free, and bodies keep the distance you asked for.',
  'mech.access': 'A connector needs free space in front of it, and an opening when it sits at a wall.', 'mech.window': 'What people look at or press needs an opening where it meets a wall or the lid.', 'mech.mount': 'A mount matches the body that stands on it.', 'mech.wall': 'Walls, floor and lid are at least as thick as you asked for.', 'mech.hardware': 'Posts and screws do not run through a body.',
  'mech.cables': 'A way for cables stays free.', 'mech.vents': 'Ventilation slots are not covered from inside.', 'mech.order': 'What lies below goes in first.', 'mech.limits': 'The outside stays within your limits.', 'mech.geometry': 'The enclosure can be built from these numbers.',
} as const;
/** What these checks can never say. */
export const MECH_BLIND = 'These checks compare boxes made from the numbers in the design. They say nothing about strength, heat, water, whether it can be printed, or whether your real parts have these sizes.';
/** The openings that lie over a body: on the side it is fixed to, and on every side that it nearly touches. */
export function openingsOver(e: Enclosure, b: Body): Enclosure['cutouts'] { const x = boxOf(b); return x ? e.cutouts.filter((c) => { const s = shadowOn(e, c.side, x); return (b.mount === c.side || s.off <= 3 + EPS) && c.x - c.w / 2 < s.u1 - EPS && c.x + c.w / 2 > s.u0 + EPS && c.y - c.h / 2 < s.v1 - EPS && c.y + c.h / 2 > s.v0 + EPS; }) : []; }
/** What a person does with it: look at it or press it. Only whole words count, in the name of the body, then in the name of its part, then in a short role of the part. A driver, a cable or a holder for one is none itself, and neither is a switch that no finger presses. */
const usedAs = (doc: ProjectDoc, b: Body): 'look' | 'press' | null => { const p = b.ref ? doc.parts.find((x) => x.ref === b.ref) : undefined;
  for (const t of [b.name, p?.name ?? '', p && p.role.trim().split(/\s+/).length <= 4 ? p.role : '']) { if (!t) continue; if (/\b(?:drivers?|controllers?|cables?|ribbons?|adapters?|adaptors?|brackets?|holders?|mounts?|regulators?|converters?|expanders?|resistors?|shields?|connectors?|(?:network|ethernet|usb|load|analog|mosfet|limit|tilt|reed|float|level|door|thermal)[ -]switch(?:es)?)\b/i.test(t)) return null; if (/\b(?:displays?|screens?|oleds?|lcds?)\b/i.test(t)) return 'look'; if (/\b(?:buttons?|switch(?:es)?|keys?|knobs?|encoders?|leds?)\b/i.test(t)) return 'press'; } return null; };
/** Deterministic checks of the mechanical design. Every body is a box, as large as its outside sizes. */
export function mechFindings(doc: ProjectDoc): MechFinding[] {
  const m = doc.mechanical; const e = doc.enclosure; const out: MechFinding[] = []; const add = (rule: keyof typeof MECH_RULES, level: MechLevel, title: string, detail: string, on: string[]) => out.push({ rule, level, title, detail, on });
  const boxes = m.bodies.map((b) => ({ b, x: boxOf(b) }));
  for (const { b, x } of boxes) { if (!x) { const miss = (['l', 'w', 'h'] as const).filter((k) => b.size[k] === undefined).map((k) => ({ l: 'length', w: 'width', h: 'height' })[k]); add('mech.dimensions', 'unknown', `The ${miss.join(' and ')} of ${b.name} ${miss.length > 1 ? 'are' : 'is'} unknown`, 'Nothing about its place can be checked until you enter it. No value is guessed.', [b.id]); } else if (b.basis !== 'verified' && b.basis !== 'reported' && b.basis !== 'user') add('mech.dimensions', 'info', `The size of ${b.name} is ${sizeWord(b.basis)}`, 'Measure the real part before you rely on this place.', [b.id]); }
  if (m.bodies.length && !e && m.style !== 'plate') add('mech.geometry', 'unknown', 'There is no enclosure yet', 'Bodies are placed, but nothing says how large the inside is.', []);
  if (e) {
    const o = outer(e); const L = m.limits;
    for (const [k, max, word] of [['l', L.maxL, 'long'], ['w', L.maxW, 'wide'], ['h', L.maxH, 'high']] as const) if (max !== undefined && o[k] > max + EPS) add('mech.limits', 'error', `The enclosure is ${mm(o[k])} ${word}, and your limit is ${mm(max)}`, 'Outside size, with walls, floor and lid.', []);
    if (L.minWall !== undefined) for (const [k, word] of [['wall', 'walls are'], ['floor', 'floor is'], ['lid', 'lid is']] as const) if (e[k] < L.minWall - EPS) add('mech.wall', 'error', `The ${word} ${mm(e[k])} thick, and you asked for at least ${mm(L.minWall)}`, 'Whether a wall is strong enough is not checked here. This only compares the two numbers.', []);
    if (m.cornerR > maxCorner(e) + EPS) add('mech.geometry', 'error', `A corner radius of ${mm(m.cornerR)} cuts through the walls`, `With these walls ${mm(maxCorner(e))} is the most.`, []);
    if (m.lid === 'screws' && m.style !== 'plate' && (e.inner.l < 3 * POST.side || e.inner.w < 3 * POST.side)) add('mech.geometry', 'error', 'The inside is too small for the four screw posts of the lid', `Each post is ${POST.side} mm wide.`, []);
    for (const { b, x } of boxes) if (x && (x.x0 < -EPS || x.y0 < -EPS || x.z0 < -EPS || x.x1 > e.inner.l + EPS || x.y1 > e.inner.w + EPS || x.z1 > e.inner.h + EPS)) add('mech.inside', 'error', `${b.name} sticks out of the enclosure`, `It reaches from ${x.x0}, ${x.y0}, ${x.z0} to ${x.x1}, ${x.y1}, ${x.z1} mm, and the inside is ${e.inner.l} by ${e.inner.w} by ${e.inner.h} mm.`, [b.id]);
    // Posts under boards and for the lid are solid. A body that is not the one standing on them cannot be there.
    const posts: { name: string; own: string | null; x: Box }[] = [...e.boards.flatMap((q) => (q.standoff > 0 ? q.holes.map((h) => ({ name: `A standoff of ${q.name}`, own: q.id as string | null, x: { x0: q.x + h.x - q.postD / 2, x1: q.x + h.x + q.postD / 2, y0: q.y + h.y - q.postD / 2, y1: q.y + h.y + q.postD / 2, z0: 0, z1: q.standoff } })) : [])), ...(m.lid === 'screws' && m.style !== 'plate' ? lidPosts(e).map((p) => ({ name: 'A screw post of the lid', own: null, x: { x0: p.x - POST.side / 2, x1: p.x + POST.side / 2, y0: p.y - POST.side / 2, y1: p.y + POST.side / 2, z0: 0, z1: e.inner.h } })) : [])];
    for (const p of posts) for (const { b, x } of boxes) if (x && b.id !== p.own && overlap(p.x, x)) add('mech.hardware', 'error', `${p.name} runs through ${b.name}`, 'Move the body, or the mount.', [b.id, ...(p.own ? [p.own] : [])]);
    for (const q of e.boards) { const b = m.bodies.find((x) => x.id === q.id); const x = b && boxOf(b); if (!b || !x) continue; const l = b.size.l!; const w = b.size.w!; const want = b.holes.map((h) => turnPoint(h.x, h.y, l, w, b.turn).map(r3).join(',')).sort().join(' '); const have = q.holes.map((h) => `${r3(h.x)},${r3(h.y)}`).sort().join(' ');
      const why = Math.abs(q.x - x.x0) > EPS || Math.abs(q.y - x.y0) > EPS ? `The mount is at ${q.x}, ${q.y} mm and the body at ${x.x0}, ${x.y0} mm.` : Math.abs(q.l - (x.x1 - x.x0)) > EPS || Math.abs(q.w - (x.y1 - x.y0)) > EPS ? `The mount is made for ${q.l} by ${q.w} mm and the body covers ${r3(x.x1 - x.x0)} by ${r3(x.y1 - x.y0)} mm.` : want !== have ? 'The posts are not where the holes of the body are.' : Math.abs(q.standoff - x.z0) > EPS ? `The posts are ${mm(q.standoff)} high and the body starts at ${mm(x.z0)}.` : null; if (why) add('mech.mount', 'error', `The mount of ${q.name} does not match the body`, why, [b.id]); }
    for (const { b, x } of boxes) { if (!x) continue; for (const c of b.connectors) { const p = connectorAt(b, c)!; const side: MechSide = p.face === 'top' ? 'lid' : p.face; const reach = Math.max(c.clear, 0); const hz = c.face === 'top' ? 0 : c.h / 2;
      const front: Box = p.face === 'front' ? { x0: p.x - p.half, x1: p.x + p.half, y0: p.y - reach, y1: p.y, z0: p.z - hz, z1: p.z + hz } : p.face === 'back' ? { x0: p.x - p.half, x1: p.x + p.half, y0: p.y, y1: p.y + reach, z0: p.z - hz, z1: p.z + hz } : p.face === 'left' ? { x0: p.x - reach, x1: p.x, y0: p.y - p.half, y1: p.y + p.half, z0: p.z - hz, z1: p.z + hz } : p.face === 'right' ? { x0: p.x, x1: p.x + reach, y0: p.y - p.half, y1: p.y + p.half, z0: p.z - hz, z1: p.z + hz } : { x0: p.x - p.half, x1: p.x + p.half, y0: p.y - c.h / 2, y1: p.y + c.h / 2, z0: p.z, z1: p.z + reach };
      const blocker = reach > 0 ? boxes.find((q) => q.b.id !== b.id && q.x && overlap(front, q.x)) : undefined; if (blocker) add('mech.access', 'error', `${blocker.b.name} is in front of ${c.name} of ${b.name}`, `${mm(c.clear)} have to stay free there.`, [b.id, blocker.b.id]);
      const toWall = p.face === 'front' ? p.y : p.face === 'back' ? e.inner.w - p.y : p.face === 'left' ? p.x : p.face === 'right' ? e.inner.l - p.x : e.inner.h - p.z; if (toWall > reach + EPS && toWall > 2) continue;
      // It sits at the wall, or its free space reaches through it. So the wall needs a hole that covers it.
      const u = acrossOn(e, side, p.x, p.y); const v = side === 'lid' ? p.y : p.z; const open = e.cutouts.some((k) => k.side === side && k.x - k.w / 2 <= u - p.half + EPS && k.x + k.w / 2 >= u + p.half - EPS && k.y - k.h / 2 <= v - c.h / 2 + EPS && k.y + k.h / 2 >= v + c.h / 2 - EPS); if (!open) add('mech.access', 'warning', `${c.name} of ${b.name} faces the ${side}, and there is no opening for it`, toWall > EPS ? `It is ${mm(toWall)} from the wall and needs ${mm(c.clear)} of free space.` : 'It sits right at the wall.', [b.id]); } }
    // What people look at or press. A mounting plate has no walls in front of it.
    if (m.style !== 'plate') for (const { b, x } of boxes) { const use = x && usedAs(doc, b); if (!x || !use) continue; const [dx, dy, dz] = [x.x1 - x.x0, x.y1 - x.y0, x.z1 - x.z0]; const slim = Math.min(dx, dy, dz);
      /* It belongs to the side it is fixed to. Otherwise to the sides that it nearly touches, and a display only to one that its broad face can look at. A display that lies near a wall with its edge is not read through that wall. */ const near: MechSide[] = b.mount !== 'floor' && b.mount !== 'none' ? [b.mount] : MECH_SIDES.filter((s) => s !== 'floor' && shadowOn(e, s, x).off <= 3 + EPS && (use === 'press' || (s === 'lid' ? dz : s === 'front' || s === 'back' ? dy : dx) <= slim + EPS)); if (!near.length) continue;
      const seen = near.map((side) => { const s = shadowOn(e, side, x); const over = e.cutouts.filter((c) => c.side === side && !b.connectors.some((k) => c.id === `o-${b.id}-${k.id}`) && c.x - c.w / 2 < s.u1 - EPS && c.x + c.w / 2 > s.u0 + EPS && c.y - c.h / 2 < s.v1 - EPS && c.y + c.h / 2 > s.v0 + EPS); const good = over.some((c) => (use === 'look' ? c.x - c.w / 2 >= s.u0 - EPS && c.x + c.w / 2 <= s.u1 + EPS && c.y - c.h / 2 >= s.v0 - EPS && c.y + c.h / 2 <= s.v1 + EPS : c.x >= s.u0 - EPS && c.x <= s.u1 + EPS && c.y >= s.v0 - EPS && c.y <= s.v1 + EPS)); return { side, s, over, good }; }); if (seen.some((q) => q.good)) continue;
      const q = seen.find((k) => k.over.length) ?? [...seen].sort((a, c) => a.s.off - c.s.off || Number(c.side === 'lid') - Number(a.side === 'lid'))[0]!; const span = `Measured as openings are, ${b.name} covers ${r3(q.s.u0)} to ${r3(q.s.u1)} mm across and ${r3(q.s.v0)} to ${r3(q.s.v1)} mm up on the ${q.side}, so its middle is at ${r3((q.s.u0 + q.s.u1) / 2)}, ${r3((q.s.v0 + q.s.v1) / 2)}.`; const c = q.over[0];
      add('mech.window', 'warning', !c ? `${b.name} is at the ${q.side}, and there is no opening over it` : use === 'look' ? `The opening "${c.name}" reaches past the edge of ${b.name}` : `The opening "${c.name}" is not centred over ${b.name}`, `${!c ? (use === 'look' ? 'Nobody can see it from outside.' : 'Nobody can reach or see it from outside.') : `The opening has its centre at ${c.x}, ${c.y} mm and is ${c.w} by ${c.h} mm.`} ${span}`, [b.id, ...(c ? [c.id] : [])]); }
    for (const v of allVents(doc)) { const s = ventSpan(e, v); const cover = boxes.find((q) => { if (!q.x) return false; if (v.side === 'floor' || v.side === 'lid') { const [a0, a1] = v.side === 'floor' ? [q.x.x0, q.x.x1] : [e.inner.l - q.x.x1, e.inner.l - q.x.x0]; return (v.side === 'floor' ? q.x.z0 : e.inner.h - q.x.z1) < 2 && a0 <= s.u0 + EPS && a1 >= s.u1 - EPS && q.x.y0 <= s.v0 + EPS && q.x.y1 >= s.v1 - EPS; }
      const near = v.side === 'front' ? q.x.y0 : v.side === 'back' ? e.inner.w - q.x.y1 : v.side === 'left' ? q.x.x0 : e.inner.l - q.x.x1; const [a0, a1] = v.side === 'front' ? [q.x.x0, q.x.x1] : v.side === 'back' ? [e.inner.l - q.x.x1, e.inner.l - q.x.x0] : v.side === 'left' ? [e.inner.w - q.x.y1, e.inner.w - q.x.y0] : [q.x.y0, q.x.y1]; return near < 2 && a0 <= s.u0 + EPS && a1 >= s.u1 - EPS && q.x.z0 <= s.v0 + EPS && q.x.z1 >= s.v1 - EPS; });
      if (cover) add('mech.vents', 'warning', `${cover.b.name} covers the slots in the ${v.side}`, 'It is within 2 mm of them and in front of all of them. How much air a slot needs is not worked out here.', [cover.b.id]); }
  }
  boxes.forEach((a, i) => { if (!a.x) return; for (const c of boxes.slice(i + 1)) { if (!c.x) continue; if (overlap(a.x, c.x)) add('mech.overlap', 'error', `${a.b.name} and ${c.b.name} are in the same place`, 'Their boxes run through each other.', [a.b.id, c.b.id]); else if (m.limits.minClear !== undefined && gap(a.x, c.x) < m.limits.minClear - EPS) add('mech.clearance', 'warning', `${a.b.name} and ${c.b.name} are ${mm(gap(a.x, c.x))} apart`, `You asked for at least ${mm(m.limits.minClear)}.`, [a.b.id, c.b.id]); } });
  for (const z of m.zones) for (const { b, x } of boxes) if (x && overlap(boxAt(z), x)) add(z.kind === 'cable' ? 'mech.cables' : z.kind === 'air' ? 'mech.vents' : 'mech.clearance', z.kind === 'keepout' ? 'error' : 'warning', z.kind === 'cable' ? `${b.name} blocks the way for cables "${z.name}"` : z.kind === 'air' ? `${b.name} stands in the way for air "${z.name}"` : `${b.name} reaches into "${z.name}", which has to stay empty`, 'Move the body, or change the zone.', [b.id, z.id]);
  // Whatever lies on top of something else cannot go in before it.
  for (const a of boxes) { if (!a.x || a.b.order === undefined) continue; for (const c of boxes) { if (!c.x || c.b.order === undefined || c === a) continue; const above = a.x.z0 >= c.x.z1 - EPS && a.x.x0 < c.x.x1 - EPS && c.x.x0 < a.x.x1 - EPS && a.x.y0 < c.x.y1 - EPS && c.x.y0 < a.x.y1 - EPS; if (above && a.b.order < c.b.order) add('mech.order', 'error', `${a.b.name} lies above ${c.b.name} and is meant to go in first`, `${a.b.name} is number ${a.b.order} and ${c.b.name} number ${c.b.order}. From above, the lower one has to go in before.`, [a.b.id, c.b.id]); } }
  return out;
}
/** Why solids cannot be built from this design, or nothing. Anything in this list keeps an export from being called valid. */
export function mechBlocks(doc: ProjectDoc): string[] { return mechFindings(doc).filter((f) => f.level === 'error' && ['mech.geometry', 'mech.hardware', 'mech.inside', 'mech.overlap', 'mech.mount'].includes(f.rule)).map((f) => f.title); }
/** The smallest inside that holds every body with a known size where it stands, with this much air around. Null when no body has a known size. */
export function around(doc: ProjectDoc, air = 3): { l: number; w: number; h: number; left: string[] } | null { const l = doc.mechanical.bodies.map((b) => ({ b, x: boxOf(b) })); const known = l.filter((q) => q.x); if (!known.length) return null; const up = (n: number) => Math.ceil(n + air); return { l: Math.max(5, up(Math.max(...known.map((q) => q.x!.x1)))), w: Math.max(5, up(Math.max(...known.map((q) => q.x!.y1)))), h: Math.max(3, up(Math.max(...known.map((q) => q.x!.z1)))), left: l.filter((q) => !q.x).map((q) => q.b.name) }; }
/** Applies it to a copy of the design. Whatever a program changed with it ends as its suggestion, in every mark the changed entries have: that is decided here by comparing before and after, and by no single operation. */
export function applyMech(d: ProjectDoc, o: MechOp, basis: 'ai' | 'calculated' | 'user', id: string): void { const was = basis === 'ai' ? structuredClone({ m: d.mechanical, e: d.enclosure }) : null; applyMechAs(d, o, basis, id); if (was) { lowered(was.m, d.mechanical); lowered(was.e, d.enclosure); } }
