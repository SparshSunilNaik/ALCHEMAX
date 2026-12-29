// The mechanical workbench: operations and what they refuse, the checks, sentences, drawings, and real solids from the geometry kernel.
import { describe, expect, it } from 'vitest';
import { applyMech, boxOf, connectorAt, entriesMech, MechOp, Mechanical, mechBlocks, mechFindings, onMech, outer, setsMech, titleMech, touchesMech, type MechOp as Op } from '../src/core/mech.ts';
import { drawingSvg, mechJson, panelSvg, plan, VIEWS, type View } from '../src/core/mechdraw.ts';
import { portableDeck, sensorBox } from '../src/core/mechexamples.ts';
import { mechWords } from '../src/core/mechwords.ts';
import { emptyDoc, ProjectDoc, upgradeDoc } from '../src/core/project.ts';
import { Op as ProposalOp } from '../src/core/proposal.ts';
import { spots, stands, trace } from '../src/core/trace.ts';
import { touches } from '../src/core/basis.ts';
import { scadSource, solidInput, stl } from '../src/server/shapes.ts';
import { COOKIE, startApp } from '../src/server/http.ts';
import { engine, insist, tmp } from './kit.ts';

const run = (d: ProjectDoc, ...ops: Op[]) => { ops.forEach((o, i) => applyMech(d, MechOp.parse(o), 'user', `t${i}`)); return d; };
const why = (d: ProjectDoc, o: Op) => { try { applyMech(structuredClone(d), MechOp.parse(o), 'user', 't'); return null; } catch (e) { return (e as Error).message; } };
const rules = (d: ProjectDoc, level?: string) => mechFindings(d).filter((f) => !level || f.level === level).map((f) => f.rule);
const box = () => sensorBox();

describe('the mechanical model', () => {
  it('is part of every design, also of one from before', () => { const old = { ...emptyDoc('x') } as Record<string, unknown>; delete old.mechanical; expect(upgradeDoc(old).mechanical).toEqual(Mechanical.parse({})); expect(ProjectDoc.safeParse(sensorBox()).success).toBe(true); expect(ProjectDoc.safeParse(portableDeck()).success).toBe(true); });
  it('keeps one coordinate system: a turned body covers its width along x, and its connector looks at another wall', () => { const d = box(); const b = d.mechanical.bodies.find((x) => x.id === 'board')!; expect(boxOf(b)).toMatchObject({ x0: 4, x1: 64, y0: 6, y1: 46, z0: 5, z1: 19 }); expect(connectorAt(b, b.connectors[0]!)).toMatchObject({ face: 'left', x: 4, y: 26, z: 9 }); const t = { ...b, turn: 90 as const }; expect(boxOf(t)).toMatchObject({ x1: 44, y1: 66 }); expect(connectorAt(t, b.connectors[0]!)).toMatchObject({ face: 'front', x: 24, y: 6 }); });
  it('never fills in a size: an unknown dimension stays unknown, is reported, and keeps the body out of every other check', () => { const d = run(box(), { do: 'body.add', id: 'fan', name: 'Fan', size: { l: 30 }, basis: 'verified' }); const f = d.mechanical.bodies.at(-1)!; expect(f.basis).toBe('assumption'); expect(boxOf(f)).toBeNull(); expect(mechFindings(d).find((x) => x.on.includes('fan'))).toMatchObject({ rule: 'mech.dimensions', level: 'unknown' }); expect(why(d, { do: 'body.face', id: 'fan', side: 'back' })).toMatch(/Not every dimension/); });
  it('calls a size documented only when a source is named', () => { const d = run(box(), { do: 'body.add', id: 'a', name: 'A', size: { l: 5, w: 5, h: 5 }, basis: 'verified', source: 'https://example.com/a.pdf', at: { x: 70, y: 40, z: 0 } }); expect(d.mechanical.bodies.at(-1)!.basis).toBe('verified'); expect(why(d, { do: 'body.size', id: 'display', h: 12, basis: 'verified' })).toMatch(/needs its source/); const ai = box(); applyMech(ai, MechOp.parse({ do: 'body.size', id: 'board', h: 15, basis: 'user' }), 'ai', 'x'); expect(ai.mechanical.bodies[0]!.basis).toBe('ai'); });
});

describe('operations refuse what cannot be', () => {
  it.each<[string, Op, RegExp]>([
    ['a resize past a limit', { do: 'case.resize', dl: 40 }, /Your limit is 120 mm/],
    ['a shrink that leaves a part outside', { do: 'case.resize', dl: -30 }, /Controller board would no longer fit/],
    ['a shrink below the smallest box', { do: 'case.resize', h: 1 }, /cannot be smaller/],
    ['a resize that changes nothing', { do: 'case.resize', dl: 0 }, /changes no size/],
    ['a move out of the box', { do: 'body.move', id: 'board', by: { x: 60 } }, /stick out/],
    ['a body that is not there', { do: 'body.move', id: 'nope', by: { x: 1 } }, /no body "nope"/],
    ['a second enclosure', { do: 'case.start', l: 50, w: 50, h: 20 }, /already/],
    ['standoffs for holes that nobody knows', { do: 'mount.add', id: 'display', standoff: 5, postD: 6 }, /No mounting holes/],
    ['an opening past the edge', { do: 'opening.add', id: 'o9', name: 'Slot', side: 'front', shape: 'rect', x: 88, y: 10, w: 10, h: 5 }, /past the edge/],
    ['too many slots for a wall', { do: 'vents.set', sides: ['left'], count: 30, slotW: 2, slotH: 14, pitch: 5 }, /do not fit/],
    ['slots without material between them', { do: 'vents.set', sides: ['left'], count: 3, slotW: 2, slotH: 14, pitch: 2.5 }, /less than 1 mm/],
    ['a corner radius through the wall', { do: 'corner.set', r: 30 }, /cut through the walls/],
    ['a part of the list that does not exist', { do: 'body.add', id: 'z', ref: 'U9', name: 'Z', size: {}, basis: 'unknown' }, /not in the parts list/],
    ['an empty limit', { do: 'limit.set' }, /names no limit/],
  ])('%s', (_n, o, re) => { const d = box(); const before = JSON.stringify(d); expect(why(d, o)).toMatch(re); expect(JSON.stringify(d)).toBe(before); });
  it('keeps what depends on a size: the outside follows, a mount moves the body onto its posts, an opening follows its connector', () => {
    const d = box(); expect(outer(d.enclosure!)).toEqual({ l: 94.8, w: 60.8, h: 34.8 }); const m = d.enclosure!.boards[0]!; expect(m).toMatchObject({ id: 'board', x: 4, y: 6, l: 60, w: 40, standoff: 5 }); expect(m.holes).toHaveLength(4); expect(d.mechanical.bodies[0]!.at.z).toBe(5);
    const o = d.enclosure!.cutouts.find((c) => c.id === 'o-board-usb')!; expect(o).toMatchObject({ side: 'left', x: 56 - 26, y: 9, w: 11, h: 6 }); expect(d.mechanical.bodies[1]).toMatchObject({ mount: 'front', at: { x: 30, y: 0, z: 7 } });
    run(d, { do: 'case.resize', dw: 10 }); expect(outer(d.enclosure!).w).toBe(70.8); expect(why(d, { do: 'limit.set', maxW: 70 })).toBeNull();
  });
  it('a title says what would happen, in words', () => { const d = box(); expect(titleMech({ do: 'case.resize', dw: 20 }, d)).toBe('Inside of the enclosure: width +20 mm, to 76 mm'); expect(titleMech({ do: 'body.face', id: 'display', side: 'front' }, d)).toBe('Put Small display against the front'); expect(titleMech(MechOp.parse({ do: 'limit.set', maxW: 250, maxH: null }), d)).toBe('Limits: at most 250 mm wide, no limit "at most high"'); });
});

describe('the checks', () => {
  it('finds nothing wrong in the two examples, and says which sizes are estimates', () => { /* The display of the small box stands at the front, and nobody cut a window for it. That is a finding since 1.9.0-dev.2. */ for (const [d, warns] of [[sensorBox(), ['mech.window']], [portableDeck(), []]] as const) { expect(rules(d, 'error')).toEqual([]); expect(rules(d, 'warning')).toEqual(warns); expect(mechBlocks(d)).toEqual([]); } expect(mechFindings(portableDeck()).filter((f) => f.level === 'info').map((f) => f.title)).toContain('The size of Display panel is estimated'); });
  it.each<[string, (d: ProjectDoc) => void, string, string]>([
    ['a body outside the enclosure', (d) => { d.mechanical.bodies[0]!.at.x = 40; }, 'mech.inside', 'error'],
    ['two bodies in one place', (d) => { d.mechanical.bodies[1]!.at = { x: 10, y: 10, z: 6 }; }, 'mech.overlap', 'error'],
    ['bodies closer than asked', (d) => { d.mechanical.bodies[1]!.at = { x: 30, y: 4.5, z: 7 }; d.mechanical.bodies[1]!.size = { l: 30, w: 1, h: 6 }; }, 'mech.clearance', 'warning'],
    ['a body in space that stays empty', (d) => { d.mechanical.zones.push({ id: 'z', name: 'Hand room', kind: 'keepout', at: { x: 0, y: 0, z: 0 }, size: { l: 20, w: 20, h: 20 }, basis: 'user' }); }, 'mech.clearance', 'error'],
    ['a blocked way for cables', (d) => { d.mechanical.zones.push({ id: 'c', name: 'Ribbon', kind: 'cable', at: { x: 30, y: 0, z: 8 }, size: { l: 10, w: 30, h: 4 }, basis: 'user' }); }, 'mech.cables', 'warning'],
    ['a connector at a wall without an opening', (d) => { d.enclosure!.cutouts = []; }, 'mech.access', 'warning'],
    ['a body in front of a connector', (d) => { d.mechanical.bodies[0]!.at.x = 10; d.enclosure!.boards[0]!.x = 10; d.mechanical.bodies.push({ ...d.mechanical.bodies[1]!, id: 'plug', name: 'Block', size: { l: 3, w: 10, h: 10 }, at: { x: 6.5, y: 22, z: 5 }, connectors: [], holes: [] }); }, 'mech.access', 'error'],
    ['a mount that the body has left', (d) => { d.mechanical.bodies[0]!.at.y = 8; }, 'mech.mount', 'error'],
    ['a post through another body', (d) => { d.mechanical.bodies[1]!.at = { x: 60, y: 44, z: 0 }; }, 'mech.hardware', 'error'],
    ['a wall thinner than asked', (d) => { d.mechanical.limits.minWall = 3; }, 'mech.wall', 'error'],
    ['an outside past its limit', (d) => { d.mechanical.limits.maxL = 90; }, 'mech.limits', 'error'],
    ['covered slots', (d) => { d.mechanical.bodies.push({ ...d.mechanical.bodies[1]!, id: 'slab', name: 'Slab', size: { l: 60, w: 3, h: 24 }, at: { x: 15, y: 52, z: 3 } }); }, 'mech.vents', 'warning'],
    ['an order that cannot be followed', (d) => { d.mechanical.bodies.push({ ...d.mechanical.bodies[1]!, id: 'top', name: 'Cover plate', size: { l: 20, w: 20, h: 2 }, at: { x: 10, y: 10, z: 22 }, order: 1 }); d.mechanical.bodies[0]!.order = 2; }, 'mech.order', 'error'],
    ['screw posts in a box that is too small', (d) => { d.mechanical.lid = 'screws'; d.enclosure!.inner.w = 18; d.mechanical.bodies = []; d.enclosure!.boards = []; d.enclosure!.cutouts = []; }, 'mech.geometry', 'error'],
  ])('%s', (_n, change, rule, level) => { const d = box(); change(d); expect(mechFindings(d).filter((f) => f.rule === rule).map((f) => f.level)).toContain(level); });
  it('speaks of numbers only: no finding claims strength, heat, water or printing', () => { const d = box(); d.mechanical.limits.minWall = 3; expect(mechFindings(d).map((f) => `${f.title} ${f.detail}`).join(' ')).not.toMatch(/strong enough to|will (?:not )?overheat|waterproof|prints? (?:well|fine)/i); });
});

describe('as part of a proposal', () => {
  const d = box(); const item = (o: Op) => ProposalOp.parse({ op: 'mech.do', do: o }) as Extract<ProposalOp, { op: 'mech.do' }>;
  it('rests on the records it was worked out from, so that it goes out of date when they change', () => { const o = item({ do: 'case.resize', dw: 20 }); const was = JSON.stringify(touches(o, d, () => undefined)); const moved = structuredClone(d); moved.mechanical.bodies[0]!.at.x = 6; expect(JSON.stringify(touches(o, moved, () => undefined))).not.toBe(was); const lim = structuredClone(d); lim.mechanical.limits.maxW = 70; expect(JSON.stringify(touches(o, lim, () => undefined))).not.toBe(was); const other = structuredClone(d); other.name = 'Other'; expect(JSON.stringify(touches(o, other, () => undefined))).toBe(was); expect(Object.keys(touchesMech(o.do, d))).toContain('the limits'); });
  it('leaves a record of what it did, which no longer stands once somebody changes it back', () => { const o = item({ do: 'case.resize', dw: 20 }); const after = run(structuredClone(d), o.do); const left = trace(after, spots(d, after, o)); expect(left.join(' ')).toMatch(/"mechanical","case","inner.w","/); expect(stands(after, left)).toBe(true); const back = run(structuredClone(after), { do: 'case.resize', dw: -20 }); expect(stands(back, left)).toBe(false); expect(onMech(o.do, d)).toBe('case'); expect(setsMech(o.do)).toEqual(['inner.w']); expect(entriesMech(after).map(([k]) => k)).toEqual(expect.arrayContaining(['settings', 'bodies board', 'case', 'mounts board', 'openings o-board-usb', 'vents back'])); });
});

describe('sentences', () => {
  const d = box(); const ops = (t: string, doc = d) => { const r = mechWords(t, doc); return r && 'ops' in r ? r.ops : r; };
  it.each<[string, unknown]>([
    ['Make the enclosure 20 millimetres wider.', [{ do: 'case.resize', dw: 20 }]],
    ['Make the case 1.5 cm taller', [{ do: 'case.resize', dh: 15 }]],
    ['make the box 5mm shorter', [{ do: 'case.resize', dl: -5 }]],
    ['Move the display to the front panel.', [{ do: 'body.face', id: 'display', side: 'front' }]],
    ['Move the controller board 5 mm to the right', [{ do: 'body.move', id: 'board', by: { x: 5 } }]],
    ['Add mounting holes for the display', []],
    ['Give the USB ports 8 mm more clearance.', [{ do: 'body.clear', id: 'board', connector: 'usb', clear: 8 }]],
    ['Make the lid removable.', [{ do: 'lid.set', kind: 'screws' }]],
    ['Create ventilation openings on both sides.', [{ do: 'vents.set', sides: ['left', 'right'], count: 6, slotW: 2, slotH: 14, pitch: 5 }]],
    ['Keep the enclosure below 250 millimetres wide.', [{ do: 'limit.set', maxW: 250 }]],
    ['Round the corners by 3 mm', [{ do: 'corner.set', r: 3 }]],
    ['Generate a 3D-printable enclosure.', []],
  ])('%s', (t, want) => { expect(ops(t)).toEqual(want); for (const o of (ops(t) as Op[])) expect(MechOp.safeParse(o).success).toBe(true); });
  it.each<[string, RegExp]>([['Make the enclosure wider', /how many millimetres/i], ['Make the enclosure 20 wider', /with its unit/], ['Give the USB ports more clearance.', /How many millimetres should stay free in front of USB port\? Now it is 4 mm/], ['Create ventilation openings', /which sides/i], ['Keep the enclosure under a certain size wide', /How many millimetres is the limit/], ['Make the enclosure 10 mm bigger', /which direction/i]])('asks instead of guessing: %s', (t, re) => { const r = mechWords(t, d); expect(r && 'ask' in r ? r.ask : JSON.stringify(r)).toMatch(re); });
  it('says why nothing is prepared: holes that nobody knows, a part without a place, a name that fits two things', () => { const says = (t: string, doc = d) => { const r = mechWords(t, doc); return r && 'says' in r ? r.says.join(' ') : r && 'ask' in r ? r.ask : ''; }; expect(says('Add mounting holes for the display')).toMatch(/never guessed/); expect(says('Move the fan to the back')).toMatch(/Nothing in the mechanical design is called "the fan"/); const two = portableDeck(); two.mechanical.bodies[1]!.name = 'Display keyboard'; expect(says('Move the display to the lid', two)).toMatch(/Which one do you mean/); expect(says('Generate a 3D-printable enclosure.')).toMatch(/not checked here/); });
  it('starts an enclosure around the parts when there is none, and asks when no size is known', () => { const none = box(); none.enclosure = null; const r = mechWords('Create an enclosure with a removable lid', none); expect(r && 'ops' in r && r.ops).toEqual([{ do: 'case.start', l: 67, w: 49, h: 26 }, { do: 'lid.set', kind: 'screws' }]); const empty = emptyDoc('x'); const q = mechWords('Generate an enclosure', empty); expect(q && 'ask' in q && q.ask).toMatch(/How large/); });
  it.each(['Add a BME280', 'What does the display draw?', 'Make the enclosure smaller', 'Move the button from IO19 to IO18', 'Disconnect the display but keep the power connection'])('leaves alone what is not its business: %s', (t) => { expect(mechWords(t, d)).toBeNull(); });
});

describe('drawings and data', () => {
  it.each(Object.keys(VIEWS) as View[])('the %s view is a drawing with the sizes in it, and no text of the owner becomes markup', (v) => { const d = box(); d.mechanical.bodies[0]!.name = 'Board <script>alert(1)</script> & "co"'; d.name = '<b>Box</b>'; const s = drawingSvg(d, v); expect(s).toMatch(/^<\?xml[^]*<svg [^]*<\/svg>\n$/); expect(s).not.toMatch(/<script|<b>/); expect(s).toContain('mm outside'); expect(s).toContain('Proves no fit'); expect(plan(d, v).shapes.filter((q) => q.kind.startsWith('body') && q.form === 'rect').length).toBe(v === 'mounting' ? 1 : 2); });
  it('a body with an unknown dimension is left out of the drawing and named below it', () => { const d = run(box(), { do: 'body.add', id: 'fan', name: 'Fan', size: { l: 30 }, basis: 'user' }); const p = plan(d, 'top'); expect(p.shapes.some((q) => q.id === 'fan')).toBe(false); expect(p.says).toMatch(/Not drawn, because a dimension is unknown: Fan/); expect(p.says).toMatch(/nobody has confirmed: Small display \(estimated\)/); });
  it('a panel drawing is true to scale and holds every opening and slot of its side', () => { const d = box(); const left = panelSvg(d, 'left'); expect(left).toContain('width="72mm"'); expect(left).toContain('USB port of Controller board: 11 x 6 at 30, 9'); expect((panelSvg(d, 'back').match(/stroke="#c00"/g) ?? []).length).toBe(6); expect((panelSvg(d, 'floor').match(/<circle/g) ?? []).length).toBe(4); const none = emptyDoc('x'); expect(() => panelSvg(none, 'left')).toThrow(/Define an enclosure/); });
  it('the data says where every number comes from', () => { const d = portableDeck(); const j = mechJson(d, mechFindings(d)) as { units: string; outside: { l: number }; bodies: { id: string; sizeFrom: string; box: unknown }[] }; expect(j.units).toBe('mm'); expect(j.outside.l).toBe(236.8); expect(j.bodies.find((b) => b.id === 'sbc')).toMatchObject({ sizeFrom: 'estimated' }); });
});

describe('real solids', () => {
  type Solid = { status: string; bodies: number; volumeMm3: number; size: number[]; positions: number[]; triangles: number[] }; const build = (input: string) => engine().worker<{ base: Solid; lid?: Solid }>('geometry', input, AbortSignal.timeout(60_000), 60_000);
  it('the two examples become closed solids of the expected outside size, and the extras change the volume as they must', async () => {
    const d = sensorBox(); /* Slots that the mechanical design adds are cut exactly like the row that the enclosure itself can have. */ const plain = await build(JSON.stringify({ ...d.enclosure, vents: d.mechanical.vents[0] })); const same = await build(solidInput(d)); expect(same.base.volumeMm3).toBeCloseTo(plain.base.volumeMm3, 3); expect(same.lid!.volumeMm3).toBeCloseTo(plain.lid!.volumeMm3, 3);
    for (const k of ['base', 'lid'] as const) { expect(same[k]!.status).toBe('NoError'); expect(same[k]!.bodies).toBe(1); } expect(same.base.size.map((n) => Math.round(n * 100) / 100)).toEqual([94.8, 60.8, 32.4]); expect(stl(same.base).length).toBe(84 + (same.base.triangles.length / 3) * 50);
    const deck = portableDeck(); const m = await build(solidInput(deck)); expect(m.base.status).toBe('NoError'); expect(m.base.bodies).toBe(1); expect(m.lid!.bodies).toBe(1); expect(m.base.size.map((n) => Math.round(n * 100) / 100)).toEqual([236.8, 160.8, 36.4]);
    // The same housing with a pressed lid, square corners and no slots at the sides: more material in the walls, less in the corners, and a lid with a lip.
    const square = structuredClone(deck); square.mechanical.cornerR = 0; const sq = await build(solidInput(square)); expect(sq.base.volumeMm3).toBeGreaterThan(m.base.volumeMm3); const lip = structuredClone(deck); lip.mechanical.lid = 'lip'; const lp = await build(solidInput(lip)); expect(lp.lid!.volumeMm3).toBeGreaterThan(m.lid!.volumeMm3); expect(lp.base.volumeMm3).toBeLessThan(m.base.volumeMm3);
    const shut = structuredClone(deck); shut.mechanical.vents = []; const sh = await build(solidInput(shut)); expect(sh.base.volumeMm3 - m.base.volumeMm3).toBeCloseTo(2 * 8 * 2 * 16 * 2.4, 0);
  }, 60_000);
  it('a mounting plate is one slab with its posts, and has no lid', async () => { const d = sensorBox(); d.mechanical.style = 'plate'; d.mechanical.bodies[1]!.at = { x: 50, y: 50, z: 0 }; expect(() => solidInput(d)).toThrow(/no walls and no lid/); const m = await build(solidInput(d, { plate: true })); expect(m.lid).toBeUndefined(); expect(m.base.bodies).toBe(1); expect(m.base.size.map((n) => Math.round(n * 100) / 100)).toEqual([94.8, 60.8, 7.4]); }, 60_000);
  it('a design that cannot be built is never handed to the kernel', () => { const d = sensorBox(); d.mechanical.bodies[0]!.at.x = 40; expect(() => solidInput(d)).toThrow(/cannot be built from these numbers: Controller board sticks out/); const none = emptyDoc('x'); expect(() => solidInput(none)).toThrow(/Define an enclosure/); });
  it('the OpenSCAD source describes the same extras, and is the old source when there are none', () => { const d = sensorBox(); d.mechanical.vents = []; expect(scadSource(d.enclosure!, d.name, d.mechanical)).toBe(scadSource(d.enclosure!, d.name)); const k = portableDeck(); const s = scadSource(k.enclosure!, k.name, k.mechanical); expect(s).toContain('corner_r = 3;'); expect(s).toContain('module shell(a, b, c)'); expect((s.match(/post for a lid screw/g) ?? []).length).toBe(4); expect(s).toContain('*difference()'); expect((s.match(/rotate\(\[90,0,90\]\) cube\(\[2,16,deep\]/g) ?? []).length).toBe(16); });
});

describe('through the program', () => {
  it('a mechanical change is a proposal like any other: nothing moves until the owner accepts it, and it is refused once the design under it changed', () => {
    const e = engine(); const s = e.store; const p = s.createProject(sensorBox(), { origin: 'test' }); const made = s.addProposal(p.id, { title: 'Wider', items: [{ id: 'm1', op: { op: 'mech.do', do: { do: 'case.resize', dw: 20 } } }, { id: 'm2', op: { op: 'mech.do', do: { do: 'case.resize', dl: 60 } } }] }, { source: 'rules', author: 'test', actor: 'owner' });
    expect(s.project(p.id).doc.enclosure!.inner.w).toBe(56); const r = e.decide(p.id, made.id, s.project(p.id).version, ['m1'], []); expect(r.project.doc.enclosure!.inner.w).toBe(76); expect(r.project.doc.enclosure!.basis).toBe('calculated');
    // The second item would pass the limit of 120 mm. It is refused with the reason, and the design stays as it is.
    expect(() => e.decide(p.id, made.id, s.project(p.id).version, ['m2'], [])).toThrow(/limit is 120 mm|changed after this was worked out/); expect(s.project(p.id).doc.enclosure!.inner.l).toBe(90);
  });
  it('the routes give findings, a look ahead that stores nothing, drawings and data, and refuse what does not exist', async () => {
    const dir = tmp(); const e = engine({ dir }); const p = e.store.createProject(sensorBox(), { origin: 'test' }); const app = await startApp({ port: 0, engine: e, dataDir: dir });
    try { const get = (path: string, o: RequestInit = {}) => fetch(`${app.url().replace(/\/$/, '')}/api/projects/${p.id}/mechanical${path}`, { ...o, headers: { cookie: `${COOKIE}=${app.token}`, 'x-alchemax': '1', 'content-type': 'application/json' } });
      const f = await (await get('')).json() as { findings: unknown[]; outside: { l: number } }; expect(f.outside.l).toBe(94.8);
      const look = await (await get('/preview', { method: 'POST', body: JSON.stringify({ ops: [{ do: 'body.move', id: 'display', to: { x: 10, y: 10, z: 6 } }] }) })).json() as { ok: boolean; after: { rule: string }[] }; expect(look.ok).toBe(true); expect(look.after.map((x) => x.rule)).toContain('mech.overlap'); expect(e.store.project(p.id).doc.mechanical.bodies[1]!.at.y).toBe(0);
      const no = await (await get('/preview', { method: 'POST', body: JSON.stringify({ ops: [{ do: 'case.resize', dl: 60 }] }) })).json() as { ok: boolean; why: string }; expect(no).toMatchObject({ ok: false }); expect(no.why).toMatch(/limit/);
      const svg = await get('/drawing/top'); expect(svg.headers.get('content-type')).toBe('image/svg+xml'); expect(await svg.text()).toContain('</svg>'); expect((await get('/drawing/nope')).status).toBe(404); expect(await (await get('/panel/left')).text()).toContain('USB port'); expect((await get('/panel/roof')).status).toBe(404);
      expect(((await (await get('/data')).json()) as { format: string }).format).toBe('alchemax-mechanical'); expect((await get('/plate', { method: 'POST' })).status).toBe(400);
      const w = await (await get('/words', { method: 'POST', body: JSON.stringify({ text: 'Make the enclosure 20 mm wider' }) })).json() as { result: { ops: unknown[] } }; expect(w.result.ops).toEqual([{ do: 'case.resize', dw: 20 }]);
      // The export that was there before now builds the extras too, and refuses a design with a body outside.
      const t = await e.enclosure(p.id); expect(t.status).toBe('succeeded'); /* A body outside is put before the owner first, like a wrong voltage. */ expect(() => e.store.updateDoc(p.id, null, (d) => { d.mechanical.bodies[0]!.at.x = 40; return d; })).toThrow(/sticks out of the enclosure/); insist(e.store, p.id, (d) => { d.mechanical.bodies[0]!.at.x = 40; return d; }); expect((await e.enclosure(p.id)).status).toBe('failed');
    } finally { await app.close(); }
  }, 60_000);
});
