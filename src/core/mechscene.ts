// The mechanical design as something the Invention Table can draw: every body as a box of its recorded size at its recorded place, and the enclosure around them. Pure: no drawing, nothing stored.
// Nothing here is made up. A body without a height is laid flat and marked, a body without a length or a width is not drawn and is named, and a part that has no place yet is listed beside the table.
import type { Basis } from './catalog.ts';
import { allVents, lidPosts, mechFindings, outer, sizeWord, type Body, type Vent } from './mech.ts';
import type { ProjectDoc } from './project.ts';
import { TRAY, type Scene, type ScenePart, type V3 } from './scene.ts';

/** Who says how large a body is, in the words of the Mechanical page. */
export type Tone = 'documented' | 'entered by you' | 'estimated' | 'unknown';
export interface MechBox {
  /** Its name on the table: the reference of the part when the body belongs to one, otherwise a name of its own that is no part. */
  id: string; body: string; label: string; /** True when the body stands for a part of the design, so that picking it picks that part. */ part: boolean;
  tone: Tone; basis: Basis; /** Drawn flat, because no height is on record. */ flat: boolean;
  /** Length, width and height as recorded, before the turn. A missing one is unknown. */ real: { l?: number; w?: number; h?: number }; at: { x: number; y: number; z: number }; turn: number;
  /** The worst thing the mechanical checks say about it, and their sentences. */ level: 'error' | 'warning' | null; says: string[];
}
export interface MechScene {
  scene: Scene; boxes: Map<string, MechBox>;
  /** Parts of the design that have no body with a place. They are not drawn here. */ unplaced: { id: string; label: string }[];
  /** Bodies that cannot be drawn at all, with the reason. */ undrawn: { id: string; label: string; why: string }[];
  /** How many of the bodies have a size from a document, and how many there are. */ documented: number; total: number; flat: number;
  /** What kind of picture this is, as a title and a sentence. */ says: [string, string];
  /** The inner lower left front corner of the enclosure on the table, to which every place is added. */ origin: V3;
  /** Present with an enclosure: where its lid lies, how far it lifts when taken apart, the posts of a screwed lid, and every row of slots. */
  shell: { l: number; w: number; deck: number; lid: number; lift: number; posts: { x: number; y: number }[]; vents: Vent[]; outside: { l: number; w: number; h: number } } | null;
  zones: { id: string; name: string; kind: 'keepout' | 'cable' | 'air'; at: V3; size: { l: number; w: number; h: number } }[];
}
const toneOf = (b: Basis): Tone => sizeWord(b) as Tone;
const RANK = { error: 2, warning: 1 } as const;
/** A name on the table for a body that is no part. It can never be taken for a reference such as U1. */
export const bodyName = (id: string) => `body:${id}`;

/** The table's view of the mechanical design, or null when no body can be drawn. Then the table keeps its illustration. `base` is the conceptual scene of the same design: names, shapes and wires of the parts come from it. */
export function mechScene(doc: ProjectDoc, base: Scene): MechScene | null {
  const m = doc.mechanical; const e = doc.enclosure; if (!m?.bodies?.length) return null;
  const able = (b: Body) => b.size.l !== undefined && b.size.w !== undefined; const drawn = m.bodies.filter(able); if (!drawn.length) return null;
  const origin: V3 = e ? { x: e.wall, y: e.wall, z: e.floor } : { x: 0, y: 0, z: 0 }; const deck = e ? e.floor + e.inner.h : 0; const lift = e ? e.inner.h + 14 : 0;
  const found = mechFindings(doc); const byPart = new Map(base.parts.map((p) => [p.id, p])); const live = new Set(doc.parts.filter((p) => p.status !== 'rejected').map((p) => p.ref)); const boxes = new Map<string, MechBox>(); const parts: ScenePart[] = []; const used = new Set<string>();
  for (const b of drawn) {
    const own = b.ref && live.has(b.ref) && !used.has(b.ref) ? b.ref : null; const id = own ?? bodyName(b.id); if (own) used.add(own); const from = own ? byPart.get(own) : undefined;
    const [l, w] = b.turn % 180 ? [b.size.w!, b.size.l!] : [b.size.l!, b.size.w!]; const flat = b.size.h === undefined; const mine = found.filter((f) => f.on.includes(b.id) && (f.level === 'error' || f.level === 'warning')); const level = mine.reduce<'error' | 'warning' | null>((a, f) => (!a || RANK[f.level as 'error' | 'warning'] > RANK[a] ? (f.level as 'error' | 'warning') : a), null);
    boxes.set(id, { id, body: b.id, label: from?.label ?? b.name, part: !!own, tone: toneOf(b.basis), basis: b.basis, flat, real: { ...b.size }, at: { ...b.at }, turn: b.turn, level, says: mine.map((f) => `${f.title}. ${f.detail}`) });
    parts.push({
      id, shape: from?.shape ?? 'generic', label: from?.label ?? b.name, name: from?.name ?? b.name, block: from?.block ?? null, size: { l, w, h: flat ? 0 : b.size.h! }, grow: 1, outline: b.basis, outlineSrc: null, real: { l: b.size.l!, w: b.size.w!, h: b.size.h ?? null },
      at: { x: origin.x + b.at.x, y: origin.y + b.at.y, z: origin.z + b.at.z }, apart: { x: 0, y: 0, z: lift }, tilt: 0, turn: 0, moved: false, zone: e ? 'inside' : 'free', pins: from?.pins ?? 0, ports: from?.ports ?? [], wireless: from?.wireless ?? false, ohms: from?.ohms ?? null, face: from?.face ?? 'chip',
    });
  }
  const undrawn = m.bodies.filter((b) => !able(b)).map((b) => ({ id: b.id, label: b.name, why: `${[b.size.l === undefined ? 'length' : '', b.size.w === undefined ? 'width' : ''].filter(Boolean).join(' and ')} not on record` }));
  const unplaced = base.parts.filter((p) => !used.has(p.id) && !m.bodies.some((b) => b.ref === p.id)).map((p) => ({ id: p.id, label: p.label }));
  const documented = m.bodies.filter((b) => toneOf(b.basis) === 'documented').length; const flat = [...boxes.values()].filter((b) => b.flat).length; const o = e ? outer(e) : null;
  const says: [string, string] = ['Drawn from the mechanical design', `${documented} of ${m.bodies.length} sizes documented. It shows where things are meant to be, and proves no fit.${flat ? ` ${flat} without a height on record ${flat === 1 ? 'lies' : 'lie'} flat.` : ''}${undrawn.length ? ` ${undrawn.length} without a length or a width ${undrawn.length === 1 ? 'is' : 'are'} not drawn.` : ''}${unplaced.length ? ` ${unplaced.length} ${unplaced.length === 1 ? 'part has' : 'parts have'} no place yet.` : ''}`];
  return {
    scene: { parts, links: base.links.filter((k) => boxes.has(k.a) && boxes.has(k.b)), plate: null, left: base.left, tray: e && o ? { size: { l: o.l, w: o.w, h: deck }, wall: e.wall, outer: o } : null },
    boxes, unplaced, undrawn, documented, total: m.bodies.length, flat, says, origin,
    shell: e && o ? { l: o.l, w: o.w, deck, lid: e.lid, lift: lift + 6, posts: m.lid === 'screws' && m.style !== 'plate' ? lidPosts(e).map((p) => ({ x: origin.x + p.x, y: origin.y + p.y })) : [], vents: allVents(doc), outside: o } : null,
    zones: m.zones.map((z) => ({ id: z.id, name: z.name, kind: z.kind, at: { x: origin.x + z.at.x, y: origin.y + z.at.y, z: origin.z + z.at.z }, size: { ...z.size } })),
  };
}
/** What a reader of the screen hears about a body, beyond its name. */
export const boxSays = (b: MechBox): string => `size ${b.tone}${b.flat ? ', height not on record' : ''}${b.level ? `, ${b.level}: ${b.says.join(' ')}` : ''}`;
export { TRAY };
