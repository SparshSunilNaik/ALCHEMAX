// Turns any project into things that can be drawn on the Invention Table. Pure: no drawing, no network, no stored copy.
// Outlines come from documented dimensions where the catalogue has them. Positions are conceptual, and the interface says so.
import { isController, type Basis, type CatalogPart } from './catalog.ts';
import type { CheckReport, Severity } from './checks.ts';
import type { ProjectDoc, ProjectPart } from './project.ts';
import type { Lookup } from './wiring.ts';

export const SHAPES = ['sbc', 'mcu', 'screen', 'keyboard', 'storage', 'cooler', 'fan', 'supply', 'sensor', 'knob', 'button', 'led', 'resistor', 'capacitor', 'chip', 'regulator', 'motor', 'connector', 'hub', 'package', 'keyswitch', 'breadboard', 'board', 'generic'] as const;
export type Shape = (typeof SHAPES)[number];
export interface V3 { x: number; y: number; z: number }
export interface Size { l: number; w: number; h: number }
export interface ScenePart {
  /** The project reference, for example U1. Stable for as long as the part exists. */
  id: string; shape: Shape; label: string; name: string; block: string | null;
  /** Size on the table in millimetres, after `grow`. */
  size: Size;
  /** How much larger than life it is drawn. Tiny parts would be invisible otherwise. */
  grow: number;
  /** Where the outline came from. "unknown" means a stand-in size was used. */
  outline: Basis; outlineSrc: string | null; real: { l: number; w: number; h: number | null } | null;
  /** Front-left-bottom corner when assembled, and how far it moves when taken apart. */
  at: V3; apart: V3;
  /** Degrees it leans back, for screens that stand. */
  tilt: number;
  /** Quarter turns the owner gave the drawing, in degrees. */
  turn: 0 | 90 | 180 | 270;
  /** True when the owner moved the drawing. This is a picture, not a mechanical position. */
  moved: boolean;
  /** Which area of the table it belongs to. "free" means that it was moved off the tray or the plate. */
  zone: 'back' | 'inside' | 'panel' | 'side' | 'front' | 'free';
  pins: number; ports: string[]; wireless: boolean; ohms: number | null;
  /** What sits in the middle of a sensor board: a metal can, a clear window or a plain chip. Follows what it senses, not one product. */
  face: 'can' | 'glass' | 'chip';
}
export interface SceneLink { id: string; a: string; b: string; kind: 'power' | 'data' | 'mechanical' | 'thermal' }
/** The enclosure is not a part, so it has its own name on the table. */
export const TRAY = 'enclosure';
export interface Scene { parts: ScenePart[]; tray: { size: Size; wall: number; outer: { l: number; w: number; h: number } } | null; plate: { at: V3; apart: V3; size: Size } | null; links: SceneLink[]; left: number }

/** More parts than this would be neither readable nor quick to draw. The table says how many are left out. */
export const MAX_PARTS = 120;
/** Stand-in sizes, used only when no document gives one. */
const STAND_IN: Record<Shape, Size> = {
  sbc: { l: 85, w: 56, h: 18 }, mcu: { l: 52, w: 26, h: 9 }, screen: { l: 60, w: 40, h: 6 }, keyboard: { l: 280, w: 110, h: 16 }, storage: { l: 65, w: 56, h: 8 }, cooler: { l: 60, w: 42, h: 14 }, fan: { l: 40, w: 40, h: 12 }, supply: { l: 55, w: 50, h: 34 }, sensor: { l: 26, w: 18, h: 5 }, knob: { l: 14, w: 14, h: 20 }, button: { l: 8, w: 8, h: 7 },
  led: { l: 6, w: 6, h: 9 }, resistor: { l: 7, w: 3, h: 3 }, capacitor: { l: 8, w: 8, h: 12 }, chip: { l: 18, w: 8, h: 4 }, regulator: { l: 18, w: 14, h: 5 }, motor: { l: 30, w: 14, h: 20 }, connector: { l: 10, w: 8, h: 8 }, hub: { l: 70, w: 40, h: 14 }, package: { l: 5, w: 4, h: 5 }, keyswitch: { l: 15.6, w: 15.6, h: 18 }, breadboard: { l: 82, w: 55, h: 9 }, board: { l: 70, w: 50, h: 2 }, generic: { l: 40, w: 30, h: 14 },
};
/** Longest side each shape gets at least, so that it can be seen and picked. */
const AT_LEAST: Partial<Record<Shape, number>> = { screen: 46, sensor: 38, knob: 28, button: 20, led: 15, resistor: 26, capacitor: 20, chip: 30, regulator: 30, motor: 40, connector: 24, package: 22, keyswitch: 24, generic: 36 };
const LONGEST = 320;

const FAMILY_SHAPE: Partial<Record<CatalogPart['family'], Shape>> = { 'esp32-board': 'mcu', 'arduino-board': 'mcu', 'rp2-board': 'mcu', display: 'screen', sensor: 'sensor', encoder: 'knob', button: 'button', 'level-shifter': 'chip', motor: 'motor', regulator: 'regulator', power: 'supply', led: 'led', connector: 'connector', usb: 'hub', fan: 'fan' };
const BLOCK_SHAPE: Partial<Record<ProjectDoc['blocks'][number]['kind'], Shape>> = { compute: 'mcu', display: 'screen', sensor: 'sensor', power: 'supply', actuator: 'motor', storage: 'storage', cooling: 'fan' };

export function shapeOf(p: ProjectPart, spec: CatalogPart | undefined, blockKind?: ProjectDoc['blocks'][number]['kind']): Shape {
  const words = `${spec?.name ?? p.name} ${p.role}`;
  if (!spec) return /breadboard/i.test(words) ? 'breadboard' : /perfboard|carrier board|protoboard|\bpcb\b|circuit board/i.test(words) ? 'board' : /resistor/i.test(words) ? 'resistor' : /capacitor/i.test(words) ? 'capacitor' : /keyboard/i.test(words) ? 'keyboard' : (blockKind && BLOCK_SHAPE[blockKind]) ?? 'generic';
  if (spec.family === 'passive') return p.ohms !== undefined || spec.ratings.resistanceOhm || /resistor/i.test(words) ? 'resistor' : 'capacitor';
  if (spec.family === 'raspberry-pi') return blockKind === 'storage' || /hat/i.test(spec.name) || !(isController(spec) || /^raspberry pi (?:\d{1,3}\b(?! ?w)|zero\b)/i.test(spec.name)) ? 'storage' : 'sbc';
  if (spec.family === 'usb') return /keyboard/i.test(words) ? 'keyboard' : 'hub';
  if (spec.family === 'fan') return /cooler|heatsink/i.test(words) ? 'cooler' : 'fan';
  if (/TO-?92|SOT-?(23|223|89)|TO-?220/i.test(`${spec.id} ${spec.name} ${spec.mpn}`)) return 'package';
  if (spec.family === 'button' && /key ?switch|\bMX\b|mechanical key/i.test(`${spec.name} ${spec.mpn}`)) return 'keyswitch';
  return FAMILY_SHAPE[spec.family] ?? 'generic';
}

const sane = (n: number | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 5000 ? n : null);
function describe(p: ProjectPart, doc: ProjectDoc, lookup: Lookup): ScenePart {
  const spec = lookup(p.componentId); const block = doc.blocks.find((b) => b.partRef === p.ref); const shape = shapeOf(p, spec, block?.kind); const base = STAND_IN[shape]; const d = spec?.dims;
  const l = sane(d?.l); const w = sane(d?.w); const h = sane(d?.h); const known = l !== null && w !== null && d!.basis !== 'unknown';
  const raw: Size = known ? { l, w, h: h ?? Math.min(base.h, Math.max(3, Math.min(l, w) * 0.5)) } : base; if (known && shape === 'knob') raw.h += 15; // the shaft, which stands above the documented body
  const longest = Math.max(raw.l, raw.w); const grow = longest > LONGEST ? LONGEST / longest : Math.max(1, (AT_LEAST[shape] ?? 0) / longest);
  const flat = raw.w > raw.l && shape !== 'knob' && shape !== 'button' && shape !== 'keyswitch' ? { l: raw.w, w: raw.l, h: raw.h } : raw;
  // Only one part of a block may take the block's name, so a panel with five parts does not get five equal labels.
  const own = block && doc.parts.filter((q) => q.name === p.name).length === 1;
  const label = shape === 'knob' || shape === 'button' || shape === 'keyswitch' || shape === 'led' || shape === 'resistor' ? p.role || p.name : own ? block.label : p.role || p.name;
  return { id: p.ref, shape, label: label.slice(0, 80), name: p.name, block: block?.id ?? null, size: { l: flat.l * grow, w: flat.w * grow, h: flat.h * grow }, grow, outline: known ? d!.basis : 'unknown', outlineSrc: known ? d!.src ?? null : null, real: known ? { l, w, h } : null, at: { x: 0, y: 0, z: 0 }, apart: { x: 0, y: 0, z: 0 }, tilt: 0, turn: 0, moved: false, zone: 'inside', pins: Math.min(120, spec?.pins.length ?? p.pins?.length ?? 0), ports: spec?.interfaces ?? [], wireless: !!spec?.interfaces.some((i) => i === 'wifi' || i === 'bluetooth'), ohms: p.ohms ?? spec?.ratings.resistanceOhm?.typ ?? null, face: /light|lux|colou?r|distance|time.of.flight|proximity|infrared/i.test(`${spec?.name} ${p.role}`) ? 'glass' : /pressure|humid|gas|air|climate|environment|BM[EP]/i.test(`${spec?.name} ${p.role}`) ? 'can' : 'chip' };
}

/** Rows of parts from back to front. Returns the space they need. */
function pack(list: ScenePart[], maxW: number, gap: number): { l: number; w: number } {
  const rows: ScenePart[][] = []; let row: ScenePart[] = []; let used = 0;
  for (const p of list) { if (row.length && used + p.size.l > maxW) { rows.push(row); row = []; used = 0; } row.push(p); used += p.size.l + gap; }
  if (row.length) rows.push(row);
  const L = Math.max(0, ...rows.map((r) => r.reduce((n, p) => n + p.size.l + gap, -gap))); const depth = rows.map((r) => Math.max(...r.map((p) => p.size.w))); const W = depth.reduce((a, b) => a + b + gap, -gap);
  let y = W; rows.forEach((r, i) => { y -= depth[i]!; let x = 0; for (const p of r) { p.at = { x, y: y + (depth[i]! - p.size.w) / 2, z: 0 }; x += p.size.l + gap; } y -= gap; });
  return { l: L, w: Math.max(0, W) };
}
const shift = (list: ScenePart[], x: number, y: number, z: number) => { for (const p of list) p.at = { x: p.at.x + x, y: p.at.y + y, z: p.at.z + z }; };

export function buildScene(doc: ProjectDoc, lookup: Lookup): Scene {
  const live = doc.parts.filter((p) => p.status !== 'rejected'); const parts = live.slice(0, MAX_PARTS).map((p) => describe(p, doc, lookup)); const is = (...s: Shape[]) => (p: ScenePart) => s.includes(p.shape);
  const area = (p: ScenePart) => p.size.l * p.size.w; const main = parts.filter(is('sbc', 'mcu')).sort((a, b) => Number(b.shape === 'sbc') - Number(a.shape === 'sbc') || area(b) - area(a))[0];
  const big = parts.filter((p) => p.shape === 'screen' && p.size.l >= 90); const keys = parts.filter(is('keyboard')); const stack = main ? parts.filter(is('cooler', 'storage')) : []; const outside = parts.filter(is('supply', 'motor', 'hub'));
  const controls = parts.filter((p) => is('knob', 'button', 'keyswitch', 'led', 'resistor', 'capacitor')(p) || (p.shape === 'screen' && !big.includes(p))); const placed = new Set([main, ...big, ...keys, ...stack, ...outside, ...controls]); const inside = [...(main ? [main] : []), ...parts.filter((p) => !placed.has(p))];

  const e = doc.enclosure; const wall = e ? Math.min(4, Math.max(2, e.wall)) : 0; const pad = 12; const GAP = 16;
  const room = Math.max(e ? Math.min(LONGEST, e.inner.l) - 2 * pad : Math.max(120, Math.sqrt(inside.reduce((n, p) => n + (p.size.l + GAP) * (p.size.w + GAP), 0)) * 1.45), main?.size.l ?? 0); const need = pack(inside, room, GAP);
  const inner = { l: Math.max(need.l + 2 * pad, e ? Math.min(LONGEST, e.inner.l) : 0), w: Math.max(need.w + 2 * pad, e ? Math.min(LONGEST, e.inner.w) : 0) };
  const deck: Size = { l: inner.l + 2 * wall, w: inner.w + 2 * wall, h: e ? Math.min(22, e.inner.h * 0.5 + e.floor) : 0 }; const floor = e ? 3 : 0;
  shift(inside, wall + pad, wall + (inner.w - need.w) / 2, floor + (e ? 4 : 2));
  for (const p of inside) p.apart = p === main ? { x: 0, y: 0, z: 66 } : { x: 46, y: -8, z: 62 };
  if (main) { let z = main.at.z + main.size.h; stack.sort((a, b) => Number(b.shape === 'cooler') - Number(a.shape === 'cooler')).forEach((p, i) => { p.at = { x: main.at.x + (main.size.l - p.size.l) / 2, y: main.at.y + (main.size.w - p.size.w) / 2, z }; z += p.size.h + 3; p.apart = { x: 0, y: 0, z: 66 + 48 * (i + 1) }; }); }

  // Small controls sit together on a plate at the right of the tray.
  let plate: Scene['plate'] = null; let right = deck.l;
  if (controls.length) {
    const order: Shape[] = ['screen', 'knob', 'button', 'keyswitch', 'led', 'resistor', 'capacitor']; controls.sort((a, b) => order.indexOf(a.shape) - order.indexOf(b.shape)); const n = pack(controls, Math.max(58, ...controls.map((p) => p.size.l)), 9);
    const size = { l: n.l + 16, w: e ? Math.max(deck.w, n.w + 16) : n.w + 16, h: 4 }; const at = { x: deck.l + 8, y: 0, z: 0 }; shift(controls, at.x + 8, (size.w - n.w) / 2, 4); plate = { at, apart: { x: 78, y: -10, z: 0 }, size }; right = at.x + size.l;
    const cx = at.x + size.l / 2; const cy = size.w / 2; controls.forEach((p) => { p.zone = 'panel'; p.apart = { x: 78 + (p.at.x + p.size.l / 2 - cx) * 0.55, y: -10 + (p.at.y + p.size.w / 2 - cy) * 0.45, z: p.shape === 'screen' ? 40 : 26 }; });
  }
  let y = Math.max(deck.w, plate?.size.w ?? 0) + 6; big.forEach((p, i) => { p.tilt = 68; p.zone = 'back'; p.at = { x: (right - p.size.l) / 2, y, z: 4 }; p.apart = { x: -10 - 20 * i, y: 66 + 40 * i, z: 26 }; y += 60; });
  let f = -12; for (const p of keys) { f -= p.size.w; p.zone = 'front'; p.at = { x: (right - p.size.l) / 2, y: f, z: 0 }; p.apart = { x: -26, y: -46, z: 0 }; f -= 12; }
  let b = deck.w; for (const p of outside) { b -= p.size.w; p.zone = 'side'; p.at = { x: right + 26, y: b, z: 0 }; p.apart = { x: 74, y: 44, z: 0 }; b -= 18; }

  // Last of all, what the owner moved. A part that leaves the tray or the plate stands on the table.
  for (const m of doc.placement) { const p = parts.find((x) => x.id === m.ref); if (!p) continue; p.turn = m.turn; p.moved = !!(m.dx || m.dy || m.turn); if (!m.dx && !m.dy) continue; p.at = { ...p.at, x: p.at.x + m.dx, y: p.at.y + m.dy }; const c = { x: p.at.x + p.size.l / 2, y: p.at.y + p.size.w / 2 }; const on = (o: { x: number; y: number }, s: Size) => c.x > o.x && c.x < o.x + s.l && c.y > o.y && c.y < o.y + s.w; if ((p.zone === 'inside' && e && !on({ x: 0, y: 0 }, deck)) || (p.zone === 'panel' && plate && !on(plate.at, plate.size))) { p.zone = 'free'; p.at.z = 0; } }

  const known = new Set(parts.map((p) => p.id)); const owner = (id: string) => { const r = doc.blocks.find((x) => x.id === id)?.partRef; return r && known.has(r) ? r : null; }; const links: SceneLink[] = []; const seen = new Set<string>();
  const add = (id: string, a: string | null, c: string | null, kind: SceneLink['kind']) => { if (!a || !c || a === c) return; const k = `${[a, c].sort().join(' ')} ${kind}`; if (seen.has(k)) return; seen.add(k); links.push({ id, a, b: c, kind }); };
  for (const l of doc.links) add(`l:${l.id}`, owner(l.from), owner(l.to), l.kind);
  // Every wire needs a ground, so ground wires say nothing about what two parts are to each other.
  for (const c of doc.connections) if (known.has(c.from.ref) && known.has(c.to.ref)) if (c.signal !== 'ground') add(`c:${c.id}`, c.from.ref, c.to.ref, c.signal === 'power' ? 'power' : 'data');
  return { parts, tray: e ? { size: deck, wall, outer: { l: e.inner.l + 2 * e.wall, w: e.inner.w + 2 * e.wall, h: e.inner.h + e.floor + e.lid } } : null, plate, links, left: live.length - parts.length };
}

const RANK: Severity[] = ['error', 'warning', 'unknown'];
export type PartState = 'error' | 'warning' | 'unknown' | 'clear';
/** Worst open finding per part. "clear" means that no rule had anything to say, not that the part is proven. */
export function partStates(parts: { id: string }[], report: CheckReport | null): Map<string, PartState> {
  const m = new Map<string, PartState>(parts.map((p) => [p.id, 'clear']));
  for (const s of [...RANK].reverse()) for (const f of report?.findings ?? []) if (f.severity === s) for (const r of f.refs) if (m.has(r)) m.set(r, s as PartState);
  return m;
}
