// The mechanical design as the table draws it: recorded sizes at recorded places, to scale, and nothing made up for what is not on record.
import { describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { applyMech, type MechOp } from '../src/core/mech.ts';
import { portableDeck, sensorBox } from '../src/core/mechexamples.ts';
import { bodyName, boxSays, mechScene } from '../src/core/mechscene.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { buildScene } from '../src/core/scene.ts';
import { invention } from '../starters/inventions.ts';
import { planItems } from '../src/core/inventplan.ts';
import { example } from '../starters/examples.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, PARTS, lookup } from './kit.ts';

const none = () => undefined; const run = (d: ProjectDoc, l: MechOp[]) => { for (const o of l) applyMech(d, o, 'user', 'x'); return d; };
const view = (d: ProjectDoc, look: (id: string | undefined) => CatalogPart | undefined = none) => mechScene(d, buildScene(d, look));
describe('the mechanical design on the table', () => {
  it('a design without placed bodies keeps its illustration', () => { expect(view(emptyDoc('x'))).toBeNull(); expect(view(example('led', PARTS), lookup)).toBeNull(); });
  it('every body is a box of its recorded size at its recorded place, inside the walls and on the floor', () => {
    const d = sensorBox(); const m = view(d)!; const e = d.enclosure!; expect(m.scene.parts).toHaveLength(2); const board = m.scene.parts.find((p) => p.id === bodyName('board'))!; const b = d.mechanical.bodies.find((x) => x.id === 'board')!;
    expect(board.size).toEqual({ l: 60, w: 40, h: 14 }); expect(board.grow).toBe(1); expect(board.at).toEqual({ x: e.wall + b.at.x, y: e.wall + b.at.y, z: e.floor + b.at.z }); expect(m.origin).toEqual({ x: e.wall, y: e.wall, z: e.floor });
    expect(m.scene.tray!.size).toEqual({ l: e.inner.l + 2 * e.wall, w: e.inner.w + 2 * e.wall, h: e.floor + e.inner.h }); expect(m.shell!.outside).toEqual({ l: 94.8, w: 60.8, h: 34.8 }); expect(m.shell!.vents.map((v) => v.side)).toEqual(['back']);
  });
  it('a turned body covers what it covers in the design', () => { const d = run(sensorBox(), [{ do: 'body.move', id: 'display', to: { x: 70, y: 10 }, turn: 90 }]); const p = view(d)!.scene.parts.find((x) => x.id === bodyName('display'))!; expect([p.size.l, p.size.w]).toEqual([4, 30]); expect(p.at.x).toBe(d.enclosure!.wall + 70); expect(p.turn).toBe(0); });
  it('says who vouches for each size, in the words of the Mechanical page', () => { const m = view(sensorBox())!; expect(m.boxes.get(bodyName('board'))!.tone).toBe('entered by you'); expect(m.boxes.get(bodyName('display'))!.tone).toBe('estimated'); expect(m.says[0]).toBe('Drawn from the mechanical design'); expect(m.says[1]).toMatch(/^0 of 2 sizes documented\. It shows where things are meant to be, and proves no fit\./); });
  it('a body without a height lies flat and is marked, and no height is made up', () => {
    const d = sensorBox(); delete d.mechanical.bodies.find((x) => x.id === 'display')!.size.h; const m = view(d)!; const p = m.scene.parts.find((x) => x.id === bodyName('display'))!; const b = m.boxes.get(bodyName('display'))!;
    expect(p.size.h).toBe(0); expect(p.real!.h).toBeNull(); expect(b.flat).toBe(true); expect(b.real.h).toBeUndefined(); expect(boxSays(b)).toContain('height not on record'); expect(m.says[1]).toContain('1 without a height on record lies flat');
  });
  it('a body without a length or a width is not drawn, and is named', () => { const d = sensorBox(); delete d.mechanical.bodies.find((x) => x.id === 'display')!.size.l; const m = view(d)!; expect(m.scene.parts.map((p) => p.id)).toEqual([bodyName('board')]); expect(m.undrawn).toEqual([{ id: 'display', label: 'Small display', why: 'length not on record' }]); expect(m.says[1]).toContain('1 without a length or a width is not drawn'); });
  it('a finding of the mechanical checks marks the body it names, with its sentence', () => { const d = sensorBox(); d.mechanical.bodies.find((x) => x.id === 'display')!.at = { x: 80, y: 0, z: 0 }; const b = view(d)!.boxes.get(bodyName('display'))!; expect(b.level).toBe('error'); expect(b.says.join(' ')).toMatch(/sticks out of the enclosure/); expect(boxSays(b)).toMatch(/error: .*sticks out/); expect(view(sensorBox())!.boxes.get(bodyName('board'))!.level).toBeNull(); });
  it('the screw posts of a lid and the room that has to stay free are there when the design has them', () => { const m = view(portableDeck())!; expect(m.shell!.posts).toHaveLength(4); expect(view(sensorBox())!.shell!.posts).toEqual([]); const d = run(sensorBox(), [{ do: 'zone.add', id: 'z1', name: 'Plug', kind: 'keepout', at: { x: 70, y: 40, z: 0 }, size: { l: 10, w: 10, h: 10 } }]); const z = view(d)!.zones[0]!; expect(z.at).toEqual({ x: d.enclosure!.wall + 70, y: d.enclosure!.wall + 40, z: d.enclosure!.floor }); });
  it('a body that belongs to a part carries the name of that part, and parts without a place are listed', () => {
    const d = example('temperature', PARTS); run(d, [{ do: 'body.add', id: 'b-ds1', ref: 'DS1', name: 'Display', size: { l: 29, w: 27, h: 6 }, basis: 'user', at: { x: 0, y: 0, z: 0 } }]); const m = view(d, lookup)!;
    expect(m.scene.parts.map((p) => p.id)).toEqual(['DS1']); expect(m.boxes.get('DS1')!.part).toBe(true); expect(m.unplaced.map((p) => p.id).sort()).toEqual(['D1', 'R1', 'S1', 'SW1', 'U1']); expect(m.scene.tray).toBeNull(); expect(m.shell).toBeNull(); expect(m.says[1]).toContain('5 parts have no place yet');
    expect(m.scene.links.every((k) => k.a === 'DS1' && k.b === 'DS1')).toBe(true);
  });
  it('the bodies lift out of the enclosure together when it is taken apart, and the lid above them', () => { const m = view(sensorBox())!; const e = sensorBox().enclosure!; for (const p of m.scene.parts) expect(p.apart).toEqual({ x: 0, y: 0, z: e.inner.h + 14 }); expect(m.shell!.lift).toBeGreaterThan(e.inner.h + 14); });
  it('a made-up invention is drawn from its plan once the plan is in, with its parts under their own references, and the Cyberdeck starter keeps its illustration', () => {
    const e = engine(); const look = (id: string | undefined) => e.store.lookup(id); expect(view(cyberdeck(e.store.parts()), look)).toBeNull(); const d = invention('clock', e.store.parts()); expect(view(d, look)).toBeNull();
    for (const i of planItems(d, look, [], { all: e.store.parts() })) if (i.op.op === 'mech.do') applyMech(d, i.op.do, 'calculated', i.id); const m = view(d, look)!; expect(m.scene.parts.length).toBeGreaterThan(1); for (const p of m.scene.parts) { expect(d.parts.some((x) => x.ref === p.id)).toBe(true); expect(m.boxes.get(p.id)!.part).toBe(true); } expect(m.scene.tray).not.toBeNull(); expect(m.flat + m.undrawn.length + m.scene.parts.filter((p) => p.size.h > 0).length).toBeGreaterThanOrEqual(m.scene.parts.length);
    expect(view(portableDeck())!.scene.parts.length).toBe(portableDeck().mechanical.bodies.length);
  });
});
