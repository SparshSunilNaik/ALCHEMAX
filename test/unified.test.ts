// One invention across every workbench: a part keeps one identity, a change says what it reaches, the stages claim no more than the records show, and nothing that is out of date is called current.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { identity, ripple, STAGE_IDS, stages, unifiedWords, unverifiedReport, type UFacts } from '../src/core/unified.ts';
import { across, unifiedFacts } from '../src/server/areas/unified.ts';
import { originOf } from '../src/core/proposal.ts';
import { engine, insist } from './kit.ts';

const SRC = 'https://www.adafruit.com/product/5027';
/** The thermometer example with everything a workbench can hang on its sensor S1: a mount and a body in a housing, a pin file, a solid, a build step, a test plan, a passed check and a confirmed reading. */
async function bench() {
  const e = engine(); const s = e.store; const p = s.createProject(example('temperature', s.parts()), { origin: 'test' }); const id = p.id;
  insist(s, id, (d): ProjectDoc => ({ ...d,
    enclosure: { inner: { l: 90, w: 56, h: 30 }, wall: 2.4, floor: 2.4, lid: 2.4, fitGap: 0.2, fitGapBasis: 'assumption', boards: [{ id: 's1', name: 'Adafruit MCP9808 High Accuracy Temperature Sensor (STEMMA QT)', l: 25.4, w: 17.6, x: 4, y: 4, standoff: 4, postD: 5, holeD: 2.5, holes: [{ x: 2.5, y: 2.5 }], basis: 'verified', source: SRC }], cutouts: [{ id: 'c1', name: 'Cable', side: 'front', shape: 'rect', x: 60, y: 12, w: 10, h: 6, basis: 'user' }], basis: 'user' },
    mechanical: { ...d.mechanical, bodies: [{ id: 'b-s1', ref: 'S1', name: 'Temperature sensor', size: { l: 25.4, w: 17.6, h: 4.6 }, basis: 'verified', source: SRC, at: { x: 50, y: 30, z: 0 }, turn: 0, mount: 'floor', connectors: [{ id: 'qt', name: 'STEMMA QT', face: 'front', along: 12, up: 2, w: 6, h: 3, clear: 10, basis: 'verified' }], holes: [{ x: 2.5, y: 2.5 }], holesBasis: 'verified' }] },
    steps: [...d.steps, { id: 'mount-s1', title: 'Mount the sensor', detail: 'Screw S1 on its posts.', parts: ['S1'], done: true }],
    checks: [...d.checks, { id: 'k-s1', text: 'S1 answers at its I2C address', method: 'inspection', status: 'pending' }],
    lab: { ...d.lab, plans: [{ id: 't1', title: 'Test of the sensor', objective: 'See that S1 gets 3.3 V.', equipment: ['Multimeter'], preconditions: [], steps: [{ id: 'a', text: 'Measure VIN of S1 against ground.', expect: { what: 'VIN of S1', unit: 'V', lo: 3.1, hi: 3.5, from: 'calculated' }, on: { part: 'S1' } }], stop: [], followUps: [], findings: [], status: 'planned', basis: 'user' }] },
  }));
  await e.fwCreate(id, 'pio-arduino'); e.fwPins(id); await e.enclosure(id); const m = s.recordMeasurement(id, { name: 'VIN of S1', value: 3.29, unit: 'V', instrument: 'Multimeter', component: 'S1' }, 'owner'); if (!m.confirmed) s.confirmMeasurement(id, m.id); s.tickCheck(id, 'k-s1', s.shown(s.project(id))['k-s1']!);
  return { e, s, id };
}
const empty = (over: Partial<UFacts> = {}): UFacts => ({ version: 1, owned: [], findings: [], rails: [], waiting: 0, needs: [], owns: false, evidence: [], artifacts: [], measurements: [], firmware: null, ...over });

describe('one identity for a part', () => {
  it('follows a reference through every workbench', async () => {
    const { e, s, id } = await bench(); const p = s.project(id); const r = identity(p.doc, s.lookup, await unifiedFacts(e, id)); const s1 = r.parts.find((x) => x.ref === 'S1')!; const at = Object.fromEntries(s1.where.map((w) => [w.bench, w]));
    expect(s1.variant).toMatch(/MCP9808/); for (const b of ['parts', 'wiring', 'power', 'mechanics', 'firmware', 'bill', 'assembly', 'bench plans', 'readings'] as const) expect(at[b]!.there, b).toBe(true);
    expect(at.mechanics!.says).toMatch(/A body of 25\.4 by 17\.6 by 4\.6 mm, documented\..*The mount/); expect(at.firmware!.says).toMatch(/SDA|SCL/); expect(at.readings!.says).toBe('1 reading by a person.'); expect(at.shelf!.there).toBe(false);
    const u1 = Object.fromEntries(r.parts.find((x) => x.ref === 'U1')!.where.map((w) => [w.bench, w])); expect(u1.firmware!.says).toMatch(/The board that the program runs on/); expect(u1.mechanics!.there).toBe(false);
  });
  it('names what one workbench says and another does not know', async () => {
    const { e, s, id } = await bench(); const f = await unifiedFacts(e, id); const d = s.project(id).doc; expect(identity(d, s.lookup, f).strays.filter((x) => x.bench !== 'firmware')).toEqual([]);
    const out: ProjectDoc = { ...d, parts: d.parts.map((p) => (p.ref === 'S1' ? { ...p, status: 'rejected' as const } : p)), steps: [...d.steps, { id: 'x', title: 'Fit the fan', detail: '', parts: ['M9'], done: false }], lab: { ...d.lab, values: [{ id: 'v', what: 'Fan current', quantity: 'current', value: 80, unit: 'mA', origin: 'estimated', on: { part: 'M9' }, at: '2026-12-28', basis: 'user' }] }, mechanical: { ...d.mechanical, bodies: [...d.mechanical.bodies, { ...d.mechanical.bodies[0]!, id: 'ghost', ref: 'Q7', name: 'Ghost' }] } };
    const l = identity(out, s.lookup, f).strays.map((x) => x.says).join('\n');
    for (const re of [/S1 is left out of the design, and the housing still has a body for it/, /S1 is left out of the design and still has \d+ wires/, /a test plan still measures on it/, /The body "Ghost" belongs to Q7, and no such part/, /The step "Fit the fan" names M9, and no such part/, /The value "Fan current" speaks of M9/, /The reading "VIN of S1" was taken on S1, which is left out of the design/, /a mount called "Adafruit MCP9808/]) expect(l).toMatch(re);
  });
  it('a body whose size differs from the library record of its part is named, unless the owner measured it', () => {
    const { s } = { s: engine().store }; const d = example('temperature', s.parts()); const body = (basis: 'verified' | 'user') => ({ ...d, mechanical: { ...d.mechanical, bodies: [{ id: 'b', ref: 'S1', name: 'Sensor', size: { l: 40, w: 30, h: 5 }, basis, ...(basis === 'verified' ? { source: SRC } : {}), at: { x: 0, y: 0, z: 0 }, turn: 0 as const, mount: 'floor' as const, connectors: [], holes: [], holesBasis: 'unknown' as const }] } });
    expect(identity(body('verified'), s.lookup, empty()).strays.map((x) => x.says).join()).toMatch(/The body of S1 is 40 by 30 mm, and the library says 25\.4 by 17\.6 mm/); expect(identity(body('user'), s.lookup, empty()).strays).toEqual([]);
  });
});

describe('what a change reaches', () => {
  it('a replacement that still waits shows what it would touch on the other workbenches, and stores nothing', async () => {
    const { e, s, id } = await bench(); const v = s.project(id).version; const before = JSON.stringify(s.project(id).doc); await e.proposeReplacement(id, 'S1', 'adafruit-2652'); const pr = s.proposals(id).find((x) => x.status === 'open')!;
    const a = await across(e, id, pr.items, originOf(pr.source, pr.actor)); const titles = a.groups.map((g) => g.title); expect(titles).toEqual(expect.arrayContaining(['Firmware', 'Mechanical placement', 'Bill of materials'])); expect(a.says).toMatch(/would have to be looked at again\. This is worked out from the records, on a copy/); expect(a.groups.flatMap((g) => g.entries).every((x) => x.state === 'stale' || x.state === 'look')).toBe(true);
    expect(s.project(id).version).toBe(v); expect(JSON.stringify(s.project(id).doc)).toBe(before); expect(s.proposal(id, pr.id).decisions).toEqual({});
    /* Nothing ticked: nothing is touched. */ expect((await across(e, id, [], 'calculated')).groups).toEqual([]);
  });
  it('a part replaced through a real proposal: the pin file, the body, the solid, the line of the bill and the passed check are each reported', async () => {
    const { e, s, id } = await bench(); const before = s.project(id).doc; const facts = await unifiedFacts(e, id); const v = s.project(id).version;
    const t = await e.proposeReplacement(id, 'S1', 'adafruit-2652'); expect(t.status).toBe('succeeded'); expect(s.project(id).version).toBe(v); const pr = s.proposals(id).find((x) => x.status === 'open')!; const all = pr.items.map((i) => i.id); const r0 = (() => { try { return e.decide(id, pr.id, v, all, []); } catch (x) { const l = (x as { data?: { stops?: { key: string }[] } }).data?.stops; if (!l) throw x; return e.decide(id, pr.id, v, all, [], l.map((k) => k.key)); } })();
    const after = r0.project.doc; expect(after.parts.find((p) => p.ref === 'S1')!.componentId).toBe('adafruit-2652');
    const r = ripple(before, after, s.lookup, facts); const of = (b: string, state?: string) => r.entries.filter((x) => x.bench === b && (!state || x.state === state)).map((x) => `${x.what} | ${x.why}`).join('\n');
    expect(r.changed).toEqual([{ ref: 'S1', how: expect.stringMatching(/MCP9808.+became.+BME280/) }]);
    expect(of('firmware', 'stale')).toMatch(/pins\.h/); expect(of('firmware', 'stale')).toMatch(/written for the old one|as it was/);
    /* The replacement brings the size of the new part along. Without that item the old size is reported. */ expect(after.mechanical.bodies.find((b) => b.ref === 'S1')!.size).toEqual({ l: 25.2, w: 18, h: 4.6 }); expect(of('placement', 'look')).toMatch(/The place of the body "Temperature sensor"/); { const kept = structuredClone(after); kept.mechanical = structuredClone(before.mechanical); expect(ripple(before, kept, s.lookup, facts).entries.map((x) => `${x.what} | ${x.why}`).join('\n')).toMatch(/The size of the body "Temperature sensor" \| It is 25\.4 by 17\.6 by 4\.6 mm, documented, and that was the old part\. The library says 25\.2 by 18 by 4\.6 mm for the new one/); }
    expect(of('placement', 'stale')).toMatch(/The exported solid \(.*\.(?:stl|scad)/); expect(of('mounts')).toMatch(/The mount "/); expect(of('mounts', 'stale')).toMatch(/mounting hole/); expect(of('openings')).toMatch(/connector|opening/);
    expect(of('bill', 'stale')).toMatch(/The line of S1 \| It was 1 × .+ and is 1 × .+No price is known for it/);
    expect(of('validation', 'stale')).toMatch(/The check "S1 answers at its I2C address"/); expect(of('assembly')).toMatch(/The step "Mount the sensor"/); expect(of('bench', 'stale')).toMatch(/The test plan "Test of the sensor"/); expect(of('bench', 'stale')).toMatch(/The reading "VIN of S1" \| It was taken on S1 before the change/);
    expect(of('connections')).toMatch(/kept their pins|wire/i); expect(r.says).toMatch(/out of date.+Nothing here was changed for you/);
    /* Nothing that rests on the old part is called unaffected. */ for (const b of ['firmware', 'placement', 'mounts', 'bill', 'validation', 'bench', 'assembly'] as const) expect(r.entries.filter((x) => x.bench === b && x.state === 'unaffected'), b).toEqual([]);
    /* The stages see the same: the solid and the result of the checks are of an older state. */ const st = stages(after, await unifiedFacts(e, id), s.lookup).stages; expect(st.find((x) => x.id === 'fabrication')!.missing.join()).toMatch(/older state/);
  });
  it('a change that touches nothing says for every workbench why it is unaffected', () => {
    const s = engine().store; const d = example('temperature', s.parts()); const r = ripple(d, { ...d, summary: 'Another sentence.' }, s.lookup); expect(r.changed).toEqual([]); expect(r.entries.every((x) => x.state === 'unaffected' && x.why.length > 10)).toBe(true); expect(new Set(r.entries.map((x) => x.bench)).size).toBe(11); expect(r.says).toBe('Nothing that another workbench relies on changed.');
  });
  it.each([
    ['a part that leaves', (d: ProjectDoc): ProjectDoc => ({ ...d, parts: d.parts.map((p) => (p.ref === 'DS1' ? { ...p, status: 'rejected' as const } : p)), connections: d.connections.filter((c) => c.from.ref !== 'DS1' && c.to.ref !== 'DS1') }), ['connections', 'bill', 'firmware']],
    ['a part that comes', (d: ProjectDoc): ProjectDoc => ({ ...d, parts: [...d.parts, { ...d.parts.find((p) => p.ref === 'SW1')!, ref: 'SW2' }] }), ['bill']],
    ['a wire that moves', (d: ProjectDoc): ProjectDoc => ({ ...d, connections: d.connections.map((c) => (c.id === 'w12' ? { ...c, from: { ref: 'U1', pin: 'IO18' } } : c)) }), ['connections', 'firmware']],
  ])('%s reaches the workbenches that hold it', (_n, change, benches) => { const s = engine().store; const d = example('temperature', s.parts()); const r = ripple(d, change(d), s.lookup); for (const b of benches) expect(r.entries.filter((x) => x.bench === b && x.state !== 'unaffected').length, b).toBeGreaterThan(0); });
});

describe('the thirteen stages', () => {
  it('an empty design has started nothing, and says where to begin', () => { const d = emptyDoc('x'); const r = stages(d, empty(), () => undefined); expect(r.stages.map((x) => x.id)).toEqual([...STAGE_IDS]); expect(r.stages.every((x) => x.state === 'not started')).toBe(true); expect(r.at).toBe('idea'); expect(r.says).toMatch(/^0 of 13 stages have their records\./); expect(r.says).not.toMatch(/%/); expect(r.limit).toMatch(/does not say that the invention is safe/); expect(r.stages.every((x) => x.next)).toBe(true); });
  it('claims no more than the records show', async () => {
    const { e, s, id } = await bench(); const p = s.project(id); const f = await unifiedFacts(e, id); const r = stages(p.doc, f, s.lookup); const at = Object.fromEntries(r.stages.map((x) => [x.id, x]));
    expect(at.components!.state).toBe('done'); expect(at.electrical!.unverified.join()).toMatch(/never compared with the data sheets/); expect(at.checks!.unverified.join()).toMatch(/Nobody with electrical training has reviewed them/); expect(at.mechanical!.complete.join()).toMatch(/A housing of 90 by 56 by 30 mm inside/);
    expect(at.firmware!.state).not.toBe('done'); expect(at.firmware!.unverified.join()).toMatch(/No program was ever run on a board/); expect(at.fabrication!.unverified.join()).toMatch(/Nothing was made/);
    expect(at.recorded!.complete.join()).toMatch(/1 reading by a person/); expect(at.recorded!.unverified.join()).toMatch(/A reading is what you typed in/);
  });
  it('made-up values, readings that wait and readings that were withdrawn never count as physical validation', () => {
    const s = engine().store; const d0 = example('temperature', s.parts()); const d: ProjectDoc = { ...d0, lab: { ...d0.lab, values: [{ id: 'v', what: 'Supply', quantity: 'voltage', value: 3.3, unit: 'V', origin: 'synthetic', at: '2026-12-28', basis: 'user' }] } }; const m = (x: Partial<UFacts['measurements'][number]>) => ({ id: 'm', name: 'V', component: null, confirmed: true, withdrawn: null, verdict: 'pass', docVersion: 1, ...x });
    for (const l of [[], [m({ confirmed: false })], [m({ withdrawn: 'A slip' })]]) { const r = stages(d, empty({ measurements: l }), s.lookup).stages.find((x) => x.id === 'recorded')!; expect(r.state).toBe('not started'); expect(r.missing.join()).toMatch(/No confirmed reading by a person\. Made-up and simulated values do not count here/); }
    expect(stages(d, empty({ measurements: [m({})] }), s.lookup).stages.find((x) => x.id === 'recorded')!.state).not.toBe('not started'); expect(stages(d, empty({ measurements: [m({ verdict: 'fail' })] }), s.lookup).stages.find((x) => x.id === 'recorded')!.state).toBe('blocked');
  });
  it('an error of the rules blocks the checks, and a result of an older state does not count', () => {
    const s = engine().store; const d = example('temperature', s.parts()); const f = (id: string, severity: 'error' | 'unknown') => ({ id, rule: 'x', severity, title: `Finding ${id}`, explain: '', inputs: [], assumptions: [], action: '', refs: [], connections: [] });
    expect(stages(d, empty({ findings: [f('a', 'error')] }), s.lookup).stages.find((x) => x.id === 'checks')!.state).toBe('blocked'); const old = stages(d, empty({ version: 5, evidence: [{ kind: 'validation', outcome: 'pass', docVersion: 4, older: null, now: null }] }), s.lookup).stages.find((x) => x.id === 'checks')!; expect(old.state).toBe('partly'); expect(old.missing.join()).toMatch(/older state of the design/);
    expect(stages(d, empty({ version: 5, evidence: [{ kind: 'validation', outcome: 'pass', docVersion: 5, older: null, now: 'same' }] }), s.lookup).stages.find((x) => x.id === 'checks')!.state).toBe('done');
  });
});

describe('what is not verified', () => {
  it('is grouped by workbench, and counts only readings by a person', async () => {
    const { e, s, id } = await bench(); const r = unverifiedReport(s.project(id).doc, s.lookup, await unifiedFacts(e, id)); const g = Object.fromEntries(r.groups.map((x) => [x.bench, x.lines.join('\n')]));
    expect(Object.keys(g)).toEqual(expect.arrayContaining(['Electronics', 'Mechanics', 'Firmware', 'Fabrication and assembly', 'Measurements'])); expect(g.Electronics).toMatch(/never compared with the data sheets/); expect(g.Electronics).toMatch(/No electrical engineer has reviewed them/);
    expect(g.Mechanics).toMatch(/gap between lid and base is an assumption/); /* Ticking the check came after the solid, so the solid is of an older state, and that is said. */ expect(g.Mechanics).toMatch(/The computed solid is of an older state of the design/); expect(g.Firmware).toMatch(/never compiled|compile/); expect(g.Firmware).toMatch(/No program was ever run on a board/); expect(g.Measurements).toMatch(/^1 reading by a person/); expect(r.limit).toMatch(/Only a person with the hardware in their hands can verify it/);
  });
  it('a design that nobody measured says so plainly', () => { const s = engine().store; const d = example('temperature', s.parts()); const r = unverifiedReport(d, s.lookup, empty({ measurements: [{ id: 'm', name: 'V', component: null, confirmed: false, withdrawn: null, verdict: 'pass', docVersion: 1 }] })); expect(r.says).toMatch(/Nothing in this invention has touched real hardware yet/); expect(r.groups.find((x) => x.bench === 'Measurements')!.lines.join()).toMatch(/No reading by a person.*1 reading wait/); });
});

describe('sentences about the whole invention', () => {
  const world = () => { const s = engine().store; return { d: example('temperature', s.parts()), s }; };
  it.each(['Tell me which parts of this invention are not yet verified.', 'What is not verified?', 'What is not yet verified in this design?', 'Which parts are unverified?', 'Show me what is still not proven'])('%s', (t) => { const { d, s } = world(); const r = unifiedWords(t, d, s.lookup, empty()); expect(r && 'says' in r && r.says.join(' ')).toMatch(/not verified.*Nothing here was built, powered or measured by ALCHEMAX/); expect(r && 'blocks' in r && r.blocks!.length).toBeGreaterThan(3); });
  it.each(['How ready is this invention?', 'How far along is this design?', 'Which stage is this project in?', 'Is this design ready to build?'])('%s', (t) => { const { d, s } = world(); const r = unifiedWords(t, d, s.lookup, empty()); expect(r && 'says' in r && r.says.join(' ')).toMatch(/of 13 stages have their records.*does not say that the invention is safe/); expect(JSON.stringify(r)).not.toMatch(/%|percent(?!age)/); });
  it.each([['Where is the display used?', /DS1.+appears on \d+ workbenches/], ['Where is U1 used?', /U1.+appears on/]])('%s', (t, re) => { const { d, s } = world(); const r = unifiedWords(t, d, s.lookup, empty()); expect(r && 'says' in r && r.says.join(' ')).toMatch(re); });
  it.each(['What does replacing the display affect?', 'What would removing DS1 affect?', 'What depends on the display?', 'What is affected if I remove the display?'])('%s: worked out on a copy, and nothing is prepared', (t) => { const { d, s } = world(); const before = JSON.stringify(d); const r = unifiedWords(t, d, s.lookup, empty()); expect(r && 'says' in r && r.says.join(' ')).toMatch(/what rests on DS1.+Nothing was changed and nothing was prepared/); expect(r && 'blocks' in r && r.blocks!.map((b) => (b.t === 'list' ? b.title : ''))).toEqual(expect.arrayContaining(['Connections', 'Bill of materials'])); expect(JSON.stringify(d)).toBe(before); });
  it.each([['Where is the flux capacitor used?', /No part of this design is called "the flux capacitor"/], ['What depends on the resistor or the light?', /No part|Which/]])('%s: asks', (t, re) => { const { d, s } = world(); const r = unifiedWords(t, d, s.lookup, empty()); expect(r && 'ask' in r && r.ask).toMatch(re); });
  it.each(['Remove the display', 'Do not verify anything', 'Never tell me what is not verified', 'Replace the display and tell me what it affects', 'Verify the design', 'Make it ready', 'What should I do next?', 'Mark everything as verified', 'The display is not verified, remove it', 'Don\'t show me what is unverified'])('%s: not for this reader', (t) => { const { d, s } = world(); expect(unifiedWords(t, d, s.lookup, empty())).toBeNull(); });
});
