import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CatalogFile } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { buildScene, MAX_PARTS, partStates, SHAPES, type Scene } from '../src/core/scene.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { climateDial, plantWatch } from '../starters/samples.ts';
import { bands } from '../src/web/table/Art.tsx';
import { callouts, fit, place, standing } from '../src/web/table/fit.ts';
import { bounds, camera, cornersOf, dot, hull, onTable, paintOrder, pose, project, type Solid } from '../src/web/table/iso.ts';
import { clean, DEFAULT } from '../src/web/table/layout.ts';

const catalog = ['boards', 'modules', 'power-passives'].flatMap((f) => CatalogFile.parse(JSON.parse(readFileSync(new URL(`../catalog/${f}.json`, import.meta.url), 'utf8')))); const lookup = (id: string | undefined) => catalog.find((p) => p.id === id);
const deck = cyberdeck(catalog); const dial = climateDial(catalog); const plant = plantWatch(catalog); const all: [string, ProjectDoc][] = [['cyberdeck', deck], ['climate dial', dial], ['plant watch', plant]];
const numbers = (x: unknown): number[] => (typeof x === 'number' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(numbers) : []);
const sound = (s: Scene) => { expect(numbers(s.parts).every(Number.isFinite)).toBe(true); for (const p of s.parts) { expect(SHAPES).toContain(p.shape); expect(Math.min(p.size.l, p.size.w, p.size.h)).toBeGreaterThan(0); } };

describe('the scene on the table', () => {
  it.each(all)('%s: every part becomes one drawable thing that can be traced back to it', (_, d) => { const s = buildScene(d, lookup); sound(s); expect(s.parts.map((p) => p.id).sort()).toEqual(d.parts.map((p) => p.ref).sort()); expect(s.left).toBe(0); for (const l of s.links) { expect(d.parts.some((p) => p.ref === l.a)).toBe(true); expect(d.parts.some((p) => p.ref === l.b)).toBe(true); } });
  it('shows different projects differently', () => { const [a, b, c] = all.map(([, d]) => buildScene(d, lookup).parts.map((p) => `${p.id}:${p.shape}`).join()); expect(new Set([a, b, c]).size).toBe(3); expect(buildScene(plant, lookup).tray).toBeNull(); expect(buildScene(dial, lookup).tray!.outer.l).toBeCloseTo(108.8); });
  it('chooses the drawing from the kind of part, not from the project', () => { const of = (d: ProjectDoc) => Object.fromEntries(buildScene(d, lookup).parts.map((p) => [p.id, p.shape])); expect(of(deck)).toMatchObject({ U1: 'sbc', U2: 'mcu', DS1: 'screen', KB1: 'keyboard', A1: 'storage', FAN1: 'cooler', PS1: 'supply', ENC1: 'knob', SW1: 'button', D1: 'led', R1: 'resistor' }); expect(of(plant)).toMatchObject({ U1: 'mcu', M1: 'motor', S1: 'package' }); });
  it('says where an outline came from, and admits a stand-in', () => { const u1 = buildScene(deck, lookup).parts.find((p) => p.id === 'U1')!; expect(u1).toMatchObject({ outline: 'verified', real: { l: 85, w: 56, h: null } }); expect(u1.outlineSrc).toMatch(/^https/); const x = buildScene(plant, lookup).parts.find((p) => p.id === 'X1')!; expect(x).toMatchObject({ outline: 'unknown', real: null, outlineSrc: null }); });
  it('draws an unsupported kind of part as an open box', () => { const d = emptyDoc('x', ''); d.parts.push({ ...plant.parts.at(-1)!, ref: 'Z1', name: 'Thing', role: '' }); expect(buildScene(d, lookup).parts[0]).toMatchObject({ shape: 'generic', outline: 'unknown' }); });
  it('leaves out rejected parts and says how many it could not draw', () => { const d = structuredClone(deck); d.parts[0]!.status = 'rejected'; expect(buildScene(d, lookup).parts.some((p) => p.id === 'U1')).toBe(false); const many = emptyDoc('x', ''); for (let i = 0; i < 150; i++) many.parts.push({ ...plant.parts[0]!, ref: `U${i + 1}` }); const s = buildScene(many, lookup); expect(s.parts).toHaveLength(MAX_PARTS); expect(s.left).toBe(30); sound(s); });
  it('survives an empty project and broken data', () => {
    const empty = buildScene(emptyDoc('x', ''), lookup); expect(empty).toMatchObject({ parts: [], tray: null, plate: null, links: [] }); const v = fit(empty, camera(30), 1, { w: 800, h: 500, side: 20, top: 20, bottom: 20 }); expect(numbers(v).every(Number.isFinite)).toBe(true);
    const d = structuredClone(deck); d.blocks[0]!.partRef = 'U99'; d.links.push({ id: 'zz', from: 'nowhere', to: 'pi', kind: 'data', label: '' }); d.connections.push({ ...d.connections[0]!, id: 'w99', from: { ref: 'U98', pin: 'A' } }); d.enclosure!.inner = { l: 5000, w: 5, h: 3 }; for (const dims of [{ l: NaN, w: 2 }, { l: 1e9, w: 1 }, { l: -4, w: 3 }]) sound(buildScene(d, (id) => { const c = lookup(id); return c && ({ ...c, dims: { ...dims, basis: 'verified' } } as never); }));
  });
  it('does not call ground wires a relation between parts', () => { const s = buildScene(deck, lookup); expect(s.links.find((l) => [l.a, l.b].sort().join() === 'ENC1,U2')).toMatchObject({ kind: 'data' }); });
  it('marks each part with its worst finding and never upgrades silence to proof', () => { const r = runChecks(deck, lookup); const m = partStates(buildScene(deck, lookup).parts, r); expect([...m.values()]).not.toContain('error'); expect(m.get('FAN1')).toBe('unknown'); const bad = partStates([{ id: 'A' }], { ...r, findings: [{ ...r.findings[0]!, severity: 'unknown', refs: ['A'] }, { ...r.findings[0]!, severity: 'error', refs: ['A', 'gone'] }] }); expect([...bad]).toEqual([['A', 'error']]); expect(partStates([{ id: 'A' }], null).get('A')).toBe('clear'); });
});

describe('fitting it on the screen', () => {
  const box = { w: 1100, h: 700, side: 176, top: 40, bottom: 70 };
  it.each(all)('%s: stays inside the canvas at every separation and angle', (_, d) => { const s = buildScene(d, lookup); for (const t of [0, 0.4, 1]) for (const yaw of [12, 30, 62]) { const c = camera(yaw); const v = fit(s, c, t, box); for (const p of s.parts) { const q = place(v, c, { x: p.at.x + p.apart.x * t, y: p.at.y + p.apart.y * t, z: p.at.z + p.apart.z * t }); expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(box.w); expect(q.y).toBeGreaterThan(0); expect(q.y).toBeLessThan(box.h); } } });
  it('taking it apart moves parts away from each other', () => { const s = buildScene(deck, lookup); const c = camera(30); const p = (id: string, t: number) => { const x = s.parts.find((q) => q.id === id)!; return project(c, { x: x.at.x + x.apart.x * t, y: x.at.y + x.apart.y * t, z: x.at.z + x.apart.z * t }); }; expect(p('U1', 1).y - p('A1', 1).y).toBeGreaterThan(p('U1', 0).y - p('A1', 0).y + 40); });
  it('keeps labels apart and in order', () => { const items = Array.from({ length: 13 }, (_, i) => ({ id: `P${i}`, at: { x: 300 + ((i * 97) % 500), y: 200 + ((i * 53) % 90) } })); const c = callouts(items, { w: 1100, h: 700, top: 60, bottom: 100 }); expect(c).toHaveLength(13); for (const side of ['left', 'right']) { const ys = c.filter((x) => x.side === side).map((x) => x.y); for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(43.9); expect(Math.min(...ys)).toBeGreaterThanOrEqual(59); expect(Math.max(...ys)).toBeLessThanOrEqual(601); } });
  it('limits the angle, so the drawn faces always match the view', () => { for (const y of [-400, 12, 62, 900, NaN]) { const c = camera(y); expect(c.eye.x).toBeGreaterThan(0); expect(c.eye.y).toBeLessThan(0); expect(dot(c.eye, c.eye)).toBeCloseTo(1); } });
  it('paints what is behind and below first', () => { const s = (id: string, x: number, y: number, z: number): Solid => ({ id, lo: { x, y, z }, hi: { x: x + 10, y: y + 10, z: z + 10 } }); expect(paintOrder([s('front', 0, 0, 0), s('top', 0, 20, 10), s('back', 0, 20, 0)], camera(30).eye)).toEqual(['back', 'top', 'front']); expect(paintOrder([s('a', 0, 0, 0), s('b', 5, 5, 5)], camera(30).eye)).toHaveLength(2); expect(hull([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0.2 }, { x: 1, y: 2 }])).toHaveLength(3); });
  it('gives engineers a place at each part', () => { for (const [, d] of all) for (const p of buildScene(d, lookup).parts) for (const n of [0, 1]) expect(numbers(standing(p, n)).every(Number.isFinite)).toBe(true); });
  it('reads resistor bands from the value, and shows none for an unknown one', () => { expect(bands(330).slice(0, 3)).toEqual(['#ee8a3c', '#ee8a3c', '#7a4a2c']); expect(bands(4700).slice(0, 3)).toEqual(['#f0cf4d', '#9a6fd6', '#d9434e']); expect(bands(null)).toEqual([]); expect(bands(NaN)).toEqual([]); });
});

describe('the stored layout', () => {
  it('falls back to the default when it is unreadable', () => { for (const x of [null, 7, 'x', [], {}, { view: 'castle', t: 'no', yaw: NaN, side: 1, sideW: Infinity, tool: 'laser' }]) expect(clean(x)).toEqual(DEFAULT); });
  it('keeps good values and limits the rest', () => { expect(clean({ view: 'electrical', t: 9, yaw: -5, side: false, sideW: 9999, tool: 'pins', toolH: 1 })).toMatchObject({ view: 'electrical', t: 1, yaw: 12, side: false, sideW: 560, tool: 'pins', toolH: 140 }); });
});

describe('the fictional samples', () => {
  it.each(all.slice(1))('%s: says it is fictional, breaks no rule and claims nothing', (_, d) => { expect(d.name).toMatch(/fictional sample/); expect(ProjectDoc.safeParse(d).success).toBe(true); const r = runChecks(d, lookup); expect(r.counts.error).toBe(0); expect(r.counts.unknown).toBeGreaterThan(0); expect(d.checks.every((c) => c.status === 'pending')).toBe(true); expect([...d.requirements, ...d.parts].every((x) => x.status === 'proposed')).toBe(true); });
});

describe('arranging the drawing', () => {
  const mid = (p: Parameters<typeof cornersOf>[0]) => { const b = bounds('x', cornersOf(p)); return { x: (b.lo.x + b.hi.x) / 2, y: (b.lo.y + b.hi.y) / 2 }; };
  it('turns a part around its own middle and keeps its size', () => { for (const turn of [0, 90, 180, 270] as const) for (const tilt of [0, 68]) { const p = { at: { x: 10, y: 20, z: 3 }, size: { l: 80, w: 30, h: 5 }, tilt, turn }; const { f } = pose(p); for (const [a, b] of [['u', 'v'], ['v', 'w'], ['u', 'w']] as const) expect(dot(f[a], f[b])).toBeCloseTo(0, 9); if (!tilt) { const m = mid(p); expect(m.x).toBeCloseTo(50, 9); expect(m.y).toBeCloseTo(35, 9); const b = bounds('x', cornersOf(p)); expect(b.hi.x - b.lo.x).toBeCloseTo(turn % 180 ? 30 : 80, 9); } } });
  it('reads a move on the screen as the same move on the table', () => { for (const yaw of [12, 30, 62]) { const c = camera(yaw); const q = project(c, { x: 37, y: -12, z: 0 }); const d = onTable(c, q.x, q.y); expect(d.dx).toBeCloseTo(37, 9); expect(d.dy).toBeCloseTo(-12, 9); } });
  it('paints in the right order from every side', () => { const s = (id: string, x: number, y: number): Solid => ({ id, lo: { x, y, z: 0 }, hi: { x: x + 5, y: y + 5, z: 5 } }); const two = [s('left', 0, 0), s('right', 20, 0)]; expect(paintOrder(two, { x: 1, y: -1, z: 1 })).toEqual(['left', 'right']); expect(paintOrder(two, { x: -1, y: -1, z: 1 })).toEqual(['right', 'left']); const row = [s('near', 0, 0), s('far', 0, 20)]; expect(paintOrder(row, { x: 1, y: -1, z: 1 })).toEqual(['far', 'near']); expect(paintOrder(row, { x: 1, y: 1, z: 1 })).toEqual(['near', 'far']); });
  it('puts a part that leaves the tray on the table, and only that one', () => { const d = structuredClone(deck); const a = buildScene(d, lookup); d.placement = [{ ref: 'U2', dx: -400, dy: 0, turn: 180 }, { ref: 'GONE', dx: 5, dy: 5, turn: 0 }]; const b = buildScene(d, lookup); const get = (s: Scene, id: string) => s.parts.find((p) => p.id === id)!; expect(get(a, 'U2').zone).toBe('inside'); expect(get(b, 'U2')).toMatchObject({ zone: 'free', turn: 180, moved: true, at: { z: 0 }, real: get(a, 'U2').real }); expect(b.parts.filter((p) => p.moved).map((p) => p.id)).toEqual(['U2']); expect(b.links).toEqual(a.links); expect(b.tray).toEqual(a.tray); });
  it('ignores stored layers and hidden parts that make no sense', () => { expect(clean({ layers: { power: 'yes', crew: false, bad: true }, hide: [1, 'U1', 'x'.repeat(99)], only: 7 })).toEqual({ ...DEFAULT, layers: { ...DEFAULT.layers, crew: false }, hide: ['U1'] }); });
});
