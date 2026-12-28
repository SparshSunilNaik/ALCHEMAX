import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { advise, assemblyPlan } from '../src/core/advise.ts';
import { Circuit, circuitIssues, circuitNetlist, DIODES, solveLinear, type Element } from '../src/core/circuit.ts';
import { diffDocs } from '../src/core/diff.ts';
import { convert, judge, parseReadings } from '../src/core/measure.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { applyItems, type Op, type ProposalItem } from '../src/core/proposal.ts';
import { openDb } from '../src/server/db.ts';
import { restrainAgent } from '../src/core/gate.ts';
import { cleanLine, SerialMonitor } from '../src/server/serial.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { design, engine, insist, lookup, tmp } from './kit.ts';

const lab = (doc: (e: ReturnType<typeof engine>) => ProjectDoc = () => emptyDoc('Lamp')) => { const e = engine(); const p = e.store.createProject(doc(e), { origin: 'test' }); return { e, s: e.store, id: p.id, doc: () => e.store.project(p.id).doc, v: () => e.store.project(p.id).version }; };
const step = (id: string, x: object = {}) => ({ id, title: `Step ${id}`, detail: '', done: false, ...x }) as ProjectDoc['steps'][number];

describe('undo', () => {
  it('goes back and forth, one change at a time', () => {
    const { s, id, doc, v } = lab(); for (const t of ['a', 'b', 'c']) s.updateDoc(id, null, (d) => ({ ...d, summary: t }));
    s.undo(id, v()); expect(doc().summary).toBe('b'); s.undo(id, v()); expect(doc().summary).toBe('a'); s.undo(id, v(), true); expect(doc().summary).toBe('b'); expect(s.undoState(id)).toEqual({ undo: 'Summary', redo: 'Summary' });
    s.updateDoc(id, null, (d) => ({ ...d, summary: 'z' })); expect(() => s.undo(id, v(), true)).toThrow(/nothing/); expect(doc().summary).toBe('z');
  });
  it('never touches evidence, events, revisions, readings or finished steps', () => {
    const { s, id, v, doc } = lab(); s.updateDoc(id, null, (d) => ({ ...d, steps: [step('a')] })); s.updateDoc(id, null, (d) => ({ ...d, summary: 'x', steps: [{ ...d.steps[0]!, detail: 'new' }] }));
    s.assembly(id, 'a', 'done'); s.recordMeasurement(id, { name: 'Rail', value: 5, unit: 'V', instrument: 'Meter' }, 'owner'); s.createRevision(id, 'R'); const before = [s.evidenceList(id).length, s.measurements(id).length, s.revisions(id).length, s.assemblyLog(id).length]; const seq = s.lastSeq();
    s.undo(id, v()); expect(doc().summary).toBe(''); expect(doc().steps[0]).toMatchObject({ detail: '', done: true }); expect([s.evidenceList(id).length, s.measurements(id).length, s.revisions(id).length, s.assemblyLog(id).length]).toEqual(before); expect(s.lastSeq()).toBeGreaterThan(seq);
  });
  it('refuses when the project moved on, and keeps a bounded history', () => { const { s, id, v } = lab(); for (let i = 0; i < 50; i++) s.updateDoc(id, null, (d) => ({ ...d, summary: `${i}` })); expect(() => s.undo(id, 1)).toThrow(/changed somewhere else/); let n = 0; while (s.undoState(id).undo) { s.undo(id, v()); n++; } expect(n).toBe(40); });
  it('moving a drawing changes no dimension and no wire', () => { const { s, id, doc } = lab((e) => cyberdeck(e.store.parts())); const a = doc(); s.updateDoc(id, null, (d) => ({ ...d, placement: [{ ref: 'U1', dx: 40, dy: -10, turn: 90 }] })); const { placement: _a, ...x } = a; const { placement: _b, ...y } = doc(); expect(y).toEqual(x); expect(diffDocs(a, doc()).map((c) => c.id)).toEqual(['placement']); });
});

describe('proposals', () => {
  const items = (...ops: Op[]): ProposalItem[] => ops.map((op, i) => ({ id: `i${i + 1}`, op, why: '' }));
  const add: Op = { op: 'requirement.add', text: 'Runs for a day', kind: 'functional', priority: 'must' }; const by = { source: 'client' as const, author: 'test', actor: 'mcp' as const };
  it('asked for again after an undo, the same proposal waits once more instead of a second one', () => {
    const { e, s, id, v } = lab(); const own = { source: 'rules' as const, author: 'ALCHEMAX rules', actor: 'owner' as const }; const ask = () => s.addProposal(id, { title: 'Two things', reason: 'Asked for', items: items(add, { op: 'question.add', text: 'How loud?' }) }, own); let last = '';
    for (let i = 0; i < 25; i++) { const p = ask(); expect(p.decisions).toEqual({}); if (last) expect(p.id).toBe(last); last = p.id; e.decide(id, p.id, v(), ['i1'], ['i2']); s.undo(id, null); } expect(s.proposals(id, true)).toHaveLength(1);
    const p = ask(); e.decide(id, p.id, v(), ['i1'], []); expect(ask().id).not.toBe(p.id);
  });
  it('AI clients cannot use up the places of the owner', () => {
    const { s, id } = lab(); const one = (k: number) => ({ title: `T${k}`, items: items({ ...add, text: `Wish ${k}` }) }); for (let k = 0; k < 20; k++) s.addProposal(id, one(k), by); expect(() => s.addProposal(id, one(20), by)).toThrow(/AI clients/);
    const own = { source: 'rules' as const, author: 'ALCHEMAX rules', actor: 'owner' as const }; for (let k = 0; k < 20; k++) s.addProposal(id, one(k), own); expect(() => s.addProposal(id, one(20), own)).toThrow(/Decide about some/);
  });
  it('change nothing until the owner accepts, then only what was accepted', () => {
    const { e, s, id, doc, v } = lab(); const p = s.addProposal(id, { title: 'T', items: items(add, { op: 'question.add', text: 'How loud?' }) }, by); expect(doc().requirements).toHaveLength(0); expect(v()).toBe(1);
    const r = e.decide(id, p.id, v(), ['i1'], []); expect(doc().requirements[0]).toMatchObject({ text: 'Runs for a day', basis: 'ai' }); expect(doc().unknowns).toHaveLength(0); expect(r.proposal.status).toBe('open'); expect(r.revision).toBe(1); expect(s.revisionDoc(id, 1).requirements).toHaveLength(0);
    e.decide(id, p.id, v(), [], ['i2']); expect(s.proposal(id, p.id)).toMatchObject({ status: 'closed', decisions: { i1: 'accepted', i2: 'rejected' } }); expect(s.events({ projectId: id, type: 'proposal.decided' })).toHaveLength(2); expect(() => e.decide(id, p.id, v(), ['i1'], [])).toThrow(/already decided/);
  });
  it('apply together or not at all', () => {
    const { e, s, id, doc, v } = lab(() => design({ parts: ['U1=mcu3@r3'] })); const wire: Op = { op: 'connection.add', from: { ref: 'U1', pin: 'GND' }, to: { ref: 'U9', pin: 'GND' }, signal: 'ground' };
    const p = s.addProposal(id, { title: 'T', items: items(add, wire) }, by); const before = JSON.stringify(doc()); const n = s.revisions(id).length; expect(() => e.decide(id, p.id, v(), ['i1', 'i2'], [])).toThrow(/U9 is not in the project.*Nothing was changed/); expect(JSON.stringify(doc())).toBe(before); expect(s.revisions(id)).toHaveLength(n); expect(s.proposal(id, p.id).decisions).toEqual({});
  });
  it('undo a firmware file when a later one fails', () => {
    const { e, s, id, v } = lab(); e.fwWrite(id, 'src/b.cpp', 'int b;', null); const p = s.addProposal(id, { title: 'T', items: items({ op: 'firmware.file', path: 'src/a.cpp', text: 'int a;', replaces: null }, { op: 'firmware.file', path: 'src/b.cpp', text: 'int c;', replaces: null }) }, by);
    expect(e.preview(id, p.id).results.map((r) => r.ok)).toEqual([true, false]); expect(() => e.decide(id, p.id, v(), ['i1', 'i2'], [])).toThrow(/already exists/); expect(e.fwFiles(id).map((f) => f.path)).toEqual(['src/b.cpp']); e.decide(id, p.id, v(), ['i1'], []); expect(e.fwRead(id, 'src/a.cpp').text).toBe('int a;');
  });
  it.each([[{ op: 'shell.run', cmd: 'ls' }], [{ op: 'requirement.add', text: '' }], [{ op: 'step.add', step: { id: 'a', title: 'A', detail: '', done: true } }], [{ op: 'rail.add', id: 'x', name: 'X', volts: 230 }], [{ op: 'reference.add', title: 'x', url: 'javascript:alert(1)' }], [{ op: 'part.add', ref: 'U1', componentId: 'no-such-part' }]])('refuse %j', (op) => { const { s, id } = lab(); expect(() => s.addProposal(id, { title: 'T', items: [{ id: 'a', op }] }, by)).toThrow(); expect(s.proposals(id)).toHaveLength(0); });
  it('cannot write outside the firmware folder', () => { const { e, s, id, v } = lab(); for (const path of ['../x.c', '/etc/x.c', 'build/x.c', 'a.sh']) { const p = s.addProposal(id, { title: 'T', items: items(add, { op: 'firmware.file', path, text: 'x', replaces: null }) }, by); expect(() => e.decide(id, p.id, v(), ['i2'], [])).toThrow(); } expect(e.fwFiles(id)).toHaveLength(0); });
  it('cannot be edited afterwards, and refuse to pile up', () => { const { s, id } = lab(); for (let i = 0; i < 20; i++) s.addProposal(id, { title: `T${i}`, items: items(add) }, by); expect(() => s.addProposal(id, { title: 'one more', items: items(add) }, by)).toThrow(/waiting/); expect(() => s.db.run("UPDATE proposals SET items='[]'")).toThrow(); });
  it('refuse a decision made on an old preview', () => { const { e, s, id, v } = lab(); const p = s.addProposal(id, { title: 'T', items: items(add) }, by); const old = v(); s.updateDoc(id, null, (d) => ({ ...d, summary: 'x' })); expect(() => e.decide(id, p.id, old, ['i1'], [])).toThrow(/preview again/); });
  it('drop the claims of a source when text changes', () => { const d = { ...emptyDoc('x'), requirements: [{ id: 'r', text: 'Old', kind: 'electrical', priority: 'must', basis: 'verified', status: 'accepted', source: 'https://example.com/a' }] } as ProjectDoc; expect(applyItems(d, items({ op: 'requirement.edit', id: 'r', text: 'New' }), lookup, 'ai', '').doc.requirements[0]).toEqual({ id: 'r', text: 'New', kind: 'electrical', priority: 'must', basis: 'ai', status: 'accepted' }); });
});

describe('advice from rules', () => {
  const cat = engineParts(); function engineParts() { const e = engine(); const x = e.store.parts(); return (id: string | undefined) => x.find((p) => p.id === id) ?? lookup(id); }
  it('puts a missing resistor into the path of an LED, and the finding goes away', () => { const d = design({ parts: ['U1=mcu3@r3', 'D1=led'], wires: ['U1.IO1-D1.A:gpio', 'U1.GND-D1.K:ground'] }); const p = advise(d, cat, 'fixes')!; const r = applyItems(d, p.items, cat, 'calculated', ''); expect(r.results.every((x) => x.ok)).toBe(true); expect(r.doc.connections).toHaveLength(3); expect(advise(r.doc, cat, 'fixes')).toBeNull(); });
  it('moves a part to a rail inside its range', () => { const d = design({ parts: ['U1=mcu3@r5'] }); expect(advise(d, cat, 'fixes')!.items.map((i) => i.op)).toEqual([{ op: 'part.set', ref: 'U1', railId: 'r3' }]); });
  it('proposes stages once, and only the owner closes one', () => {
    const d = design({ parts: ['U1=mcu3@r3', 'U2=mcu5@r5'] }); const p = advise(d, lookup, 'stages')!; expect(p.items.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((x) => `stage-${x}`)); expect(advise(design({ parts: ['U1=mcu3@r3'] }), lookup, 'stages')!.items).toHaveLength(6);
    const r = applyItems(d, p.items, lookup, 'calculated', '2026-01-01T00:00:00.000Z').doc; expect(r.milestones.every((m) => m.status === 'open' && m.basis === 'calculated')).toBe(true); expect(advise(r, lookup, 'stages')).toBeNull();
    const sly = restrainAgent(r, { ...r, milestones: r.milestones.map((m) => ({ ...m, status: 'done' as const })) }); expect(sly.milestones.every((m) => m.status === 'open')).toBe(true);
  });
  it('plans an assembly in which ground comes before power and power before signals', () => { const d = design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3'], wires: ['U1.IO1-U2.SDA:i2c', 'U1.3V3-U2.VCC:power', 'U1.GND-U2.GND:ground'] }); const p = assemblyPlan(d, lookup)!; const t = p.items.map((i) => (i.op as Extract<Op, { op: 'step.add' }>).step.title); expect(t[0]).toMatch(/Disconnect/); expect(t.findIndex((x) => /grounds/.test(x))).toBeLessThan(t.findIndex((x) => /supply/.test(x))); expect(t.at(-1)).toBe('First power-up'); const r = applyItems(d, p.items, lookup, 'calculated', ''); expect(r.results.every((x) => x.ok)).toBe(true); expect(r.doc.steps.every((s) => !s.done)).toBe(true); expect(assemblyPlan(r.doc, lookup)).toBeNull(); });
  it('plans nothing above 24 V', () => expect(assemblyPlan(design({ parts: ['U1=mcu3@a'], rails: [{ id: 'a', name: 'A', volts: 48 }] }), lookup)).toBeNull());
  it('has nothing to say about an empty project', () => { for (const t of ['fixes', 'assembly', 'firmware'] as const) expect(advise(emptyDoc('x'), lookup, t)).toBeNull(); });
});

describe('assembly', () => {
  const plan = () => { const x = lab(); x.s.updateDoc(x.id, null, (d) => ({ ...d, steps: [step('a', { criteria: ['Off', 'Dark'] }), step('b', { needs: ['a'] })] })); return x; };
  it('needs every criterion, in order', () => { const { s, id, doc } = plan(); expect(() => s.assembly(id, 'b', 'done')).toThrow(/Finish "Step a" first/); expect(() => s.assembly(id, 'a', 'done', { confirmed: ['Off'] })).toThrow(/Dark/); s.assembly(id, 'a', 'done', { confirmed: ['Off', 'Dark'] }); s.assembly(id, 'b', 'done'); expect(doc().steps.map((x) => x.done)).toEqual([true, true]); expect(() => s.assembly(id, 'a', 'reopened')).toThrow(/builds on/); s.assembly(id, 'b', 'reopened'); s.assembly(id, 'a', 'reopened'); expect(s.assemblyLog(id)).toHaveLength(4); });
  it('is never completed by an AI or by a rule', () => { const { s, id, doc } = plan(); s.updateDoc(id, null, (d) => ({ ...d, steps: d.steps.map((x) => ({ ...x, done: true })) }), 'mcp'); expect(doc().steps.some((x) => x.done)).toBe(false); });
  it('keeps a log that cannot be rewritten, and wants words for a failure', () => { const { s, id } = plan(); expect(() => s.assembly(id, 'a', 'failed')).toThrow(/Describe/); s.assembly(id, 'a', 'failed', { note: 'Smoke' }); s.assembly(id, null, 'paused'); expect(() => s.db.run("UPDATE assembly_log SET note='fine'")).toThrow(); });
  it('refuses steps that wait for each other', () => { const { s, id } = lab(); expect(() => s.updateDoc(id, null, (d) => ({ ...d, steps: [step('a', { needs: ['b'] }), step('b', { needs: ['a'] })] }))).toThrow(/waits for itself/); });
});

describe('notebook', () => {
  it.each([[5.2, 5, 0.25, 0, 'pass'], [5.2, 5, 0.25, 0.1, 'unclear'], [5.4, 5, 0.25, 0.1, 'fail'], [5, 5, 0, 0, 'pass'], [0.3, 0.1, 0.2, 0, 'pass'], [5, 5, undefined, 0, 'recorded'], [5, undefined, 1, 0, 'recorded']])('judges %s against %s ± %s with uncertainty %s as %s', (v, e, t, u, r) => expect(judge(v!, e, t, u)).toBe(r));
  it('converts only within one quantity', () => { expect(convert(1500, 'mA', 'A')).toBe(1.5); expect(convert(4.7, 'kΩ', 'Ω')).toBe(4700); expect(convert(1, 'V', 'mA')).toBeNull(); });
  it('takes text, function tests and conditions, and wants what fits the unit', () => {
    const { s, id } = lab(() => design({ parts: ['U1=mcu3@r3'] })); const m = (x: object) => s.recordMeasurement(id, { name: 'N', instrument: 'I', ...x }, 'owner');
    expect(m({ unit: 'text', text: 'boot ok' }).verdict).toBe('recorded'); expect(m({ unit: 'pass/fail', passed: false }).verdict).toBe('fail'); expect(m({ unit: 'V', value: 3.31, expected: 3.3, tolerance: 0.1, expectedFrom: 'specification', component: 'U1', uncertainty: 0.02 })).toMatchObject({ verdict: 'pass', component: 'U1', expectedFrom: 'specification', docVersion: 1 });
    for (const x of [{ unit: 'V' }, { unit: 'text' }, { unit: 'pass/fail' }, { unit: 'V', value: 3, component: 'U7' }, { unit: 'V', value: NaN }, { unit: 'V', value: 1, passed: true }, { unit: 'V', value: 1, taken: '2999-01-01T00:00:00Z' }, { unit: 'furlong', value: 1 }]) expect(() => m(x)).toThrow();
  });
  it('strikes a wrong reading out and reopens the check that relied on it', () => { const { s, id, doc } = lab(); s.updateDoc(id, null, (d) => ({ ...d, checks: [{ id: 'k', text: 'Rail', method: 'measurement', status: 'pending' }] })); const m = s.recordMeasurement(id, { name: 'Rail', value: 5, unit: 'V', instrument: 'M', expected: 5, tolerance: 0.2 }, 'owner'); const pass = () => s.tickCheck(id, 'k', s.shown(s.project(id)).k!, m.evidenceId!); pass(); expect(() => s.withdrawMeasurement(id, m.id, ' ')).toThrow(); s.withdrawMeasurement(id, m.id, 'Probe on the wrong pin'); expect(doc().checks[0]).toEqual({ id: 'k', text: 'Rail', method: 'measurement', status: 'pending', lapsed: 'That reading was withdrawn, so it cannot pass this check.' }); expect(s.measurements(id)).toHaveLength(1); expect(s.evidence(m.evidenceId!).outcome).toBe('pass'); expect(pass).toThrow(/withdrawn/); });
  it('reads exported readings and refuses what is unclear', () => { expect(parseReadings('name,value,unit\nRail,3.31,V,0.01\nLoad,120,mA')).toEqual({ rows: [{ name: 'Rail', value: 3.31, unit: 'V', uncertainty: 0.01 }, { name: 'Load', value: 120, unit: 'mA' }], errors: [] }); expect(parseReadings('R;4.7;kOhm').rows[0]).toMatchObject({ value: 4.7, unit: 'kΩ' }); for (const t of ['a,b,V', 'a,1,parsec', ',1,V', 'a,1', 'a,,V', 'a,1,V,x']) expect(parseReadings(t).errors, t).toHaveLength(1); });
});

describe('circuits', () => {
  const R = (id: string, a: string, b: string, ohms: number): Element => ({ kind: 'resistor', id, a, b, ohms }); const V = (id: string, a: string, volts: number, step?: boolean): Element => ({ kind: 'voltage', id, a, b: '0', volts, ...(step ? { step } : {}) });
  const make = (elements: Element[], analysis: Circuit['analysis'] = { kind: 'dc' }): Circuit => ({ id: 'c', name: 'Test', elements, analysis, basis: 'user' });
  const solve = async (c: Circuit) => { const t = await engine().circuit(null, c); expect(t.status, t.summary ?? '').toBe('succeeded'); return t.result as { table: { label: string; value: string }[]; series: { name: string; points: [number, number][] }[]; second: { largestDifferenceV: number } | null }; };
  it('solves a divider like the hand calculation: 9 x 2000 / 3000 = 6 V, 3 mA, 18 mW', async () => { const r = await solve(make([V('V1', 'in', 9), R('R1', 'in', 'out', 1000), R('R2', 'out', '0', 2000)])); const t = Object.fromEntries(r.table.map((x) => [x.label, x.value])); expect(t).toMatchObject({ 'Voltage at out': '6 V', 'Current through R2': '3 mA', 'Heat in R2': '18 mW' }); expect(r.second!.largestDifferenceV).toBeLessThan(1e-6); });
  it('agrees with the built-in solver on a bridge with a load', async () => { const c = make([V('V1', 'a', 12), R('R1', 'a', 'b', 100), R('R2', 'a', 'c', 220), R('R3', 'b', 'c', 470), R('R4', 'b', '0', 330), R('R5', 'c', '0', 150), { kind: 'load', id: 'I1', a: 'c', b: '0', amps: 0.01 }]); expect((await solve(c)).second!.largestDifferenceV).toBeLessThan(1e-5); const v = solveLinear(c)!; /* Kirchhoff at c by hand */ expect((v.a! - v.c!) / 220 + (v.b! - v.c!) / 470 - v.c! / 150 - 0.01).toBeCloseTo(0, 12); });
  it('charges a capacitor to 63.2 % after one time constant', async () => { const r = await solve(make([V('V1', 'in', 5), R('R1', 'in', 'out', 1000), { kind: 'capacitor', id: 'C1', a: 'out', b: '0', farads: 1e-6 }], { kind: 'time', seconds: 5e-3 })); const p = r.series.find((s) => s.name === 'out')!.points; const at = p.reduce((a, b) => (Math.abs(b[0] - 1e-3) < Math.abs(a[0] - 1e-3) ? b : a)); expect(at[1]).toBeCloseTo(5 * (1 - Math.exp(-at[0] / 1e-3)), 1); });
  it('puts a red LED near 1.9 V, so 330 Ω at 5 V gives about 9 mA', async () => { const r = await solve(make([V('V1', 'in', 5), R('R1', 'in', 'a', 330), { kind: 'diode', id: 'D1', a: 'a', b: '0', model: 'red-led' }])); const v = parseFloat(r.table.find((t) => t.label === 'Voltage at a')!.value); expect(v).toBeGreaterThan(1.75); expect(v).toBeLessThan(2.05); });
  it('gives each diode model the voltage its name promises', async () => { const at = async (model: keyof typeof DIODES) => parseFloat((await solve(make([V('V1', 'in', 10), R('R1', 'in', 'a', 700), { kind: 'diode', id: 'D1', a: 'a', b: '0', model }]))).table[0]!.value); const [si, sk, blue] = [await at('silicon'), await at('schottky'), await at('blue-led')]; expect(si).toBeGreaterThan(0.6); expect(si).toBeLessThan(0.8); expect(sk).toBeLessThan(0.3); expect(blue).toBeGreaterThan(2.9); expect(blue).toBeLessThan(3.3); });
  it('sweeps a resistor and a source', async () => { const c = [V('V1', 'in', 10), R('R1', 'in', 'out', 1000), R('R2', 'out', '0', 1000)]; const a = await solve(make(c, { kind: 'sweep', element: 'R2', from: 1000, to: 9000, points: 5 })); for (const [r, v] of a.series.find((s) => s.name === 'out')!.points) expect(v).toBeCloseTo((10 * r) / (1000 + r), 4); const b = await solve(make(c, { kind: 'sweep', element: 'V1', from: 0, to: 8, points: 5 })); for (const [x, v] of b.series.find((s) => s.name === 'out')!.points) expect(v).toBeCloseTo(x / 2, 5); });
  it.each([[[R('R1', 'a', '0', 1)], /no source/], [[V('V1', 'a', 5), V('V2', 'a', 3)], /ring/], [[V('V1', 'a', 5), { kind: 'capacitor', id: 'C1', a: 'a', b: 'b', farads: 1e-6 }], /no path/], [[V('V1', 'a', 5), R('R1', 'a', 'a', 5)], /Both ends/], [[V('V1', 'a', 5), R('R1', 'a', '0', 5), R('R1', 'a', '0', 5)], /twice/], [[{ kind: 'voltage', id: 'V1', a: 'a', b: 'b', volts: 5 }], /ground/]] as [Element[], RegExp][])('explains why circuit %# cannot be solved', (els, why) => { const c = make(els); expect(circuitIssues(c).join(' ')).toMatch(why); expect(() => circuitNetlist(c)).toThrow(); });
  it('lets no text reach the simulator', () => { for (const bad of ['in\n.include /etc/passwd', 'a b', '.control', 'in;shell', 'A']) expect(Circuit.safeParse(make([V('V1', bad, 5)])).success).toBe(false); for (const id of ['R1\n.end', 'r1', 'R 1']) expect(Circuit.safeParse(make([R(id, 'a', '0', 1)])).success).toBe(false); const t = circuitNetlist({ ...make([V('V1', 'in', 5), R('R1', 'in', '0', 100)]), name: '.include x\n.system ls' }); expect(t).not.toContain('include'); });
  it('limits size, values and voltage', () => { const many = Array.from({ length: 31 }, (_, i) => R(`R${i + 1}`, 'a', '0', 1)); expect(Circuit.safeParse(make(many)).success).toBe(false); for (const e of [V('V1', 'a', 230), R('R1', 'a', '0', 0), R('R1', 'a', '0', -5), R('R1', 'a', '0', Infinity)]) expect(Circuit.safeParse(make([e])).success).toBe(false); });
});

describe('comparison', () => {
  it('names what changed and which findings are new or gone', () => { const { e, s, id } = lab(() => design({ parts: ['U1=ds18b20-to92@r3'], rails: [{ id: 'r3', name: '3.3 V', volts: 3.3, maxMa: 100 }, { id: 'r5', name: '9 V', volts: 9, maxMa: 100 }] })); s.createRevision(id, 'A'); insist(s, id, (d) => ({ ...d, parts: [{ ...d.parts[0]!, railId: 'r5' }] })); const c = e.compare(id, 1, 'now'); expect(c.changes).toEqual([{ area: 'parts', kind: 'changed', id: 'U1', title: 'U1, U1', fields: [{ name: 'rail', from: 'r3', to: 'r5' }] }]); expect(c.findings.added.map((f) => f.rule)).toContain('supply.range'); expect(e.compare(id, 'now', 1).findings.gone.map((f) => f.rule)).toContain('supply.range'); expect(e.compare(id, 1, 1).changes).toEqual([]); });
  it('notices a damaged artifact', async () => { const { writeFileSync } = await import('node:fs'); const { e, s, id } = lab(() => design({ parts: ['U1=mcu3@r3'] })); const f = e.exportDesign(id).files[0]!; expect(e.integrity(id).damaged).toBe(0); writeFileSync(join(s.projectDir(s.project(id)), f.path), 'x'); expect(e.integrity(id)).toMatchObject({ damaged: 1 }); });
});

describe('older data', () => {
  it.each(['0.9.0', '0.9.1'])('opens a database written by version %s and keeps everything', (v) => {
    const dir = tmp(); const old = new DatabaseSync(join(dir, 'alchemax.db')); old.exec(readFileSync(join(import.meta.dirname, 'fixtures', `data-${v}.sql`), 'utf8')); old.close(); const raw = openDb(dir); const m = raw.all<Record<string, unknown>>('SELECT * FROM measurements'); const n = (t: string) => raw.get<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)!.n; const counts = [n('projects'), n('revisions'), n('evidence'), n('measurements'), n('notes')]; expect(counts).toEqual([1, 2, 2, 1, 1]); expect(m[0]).toMatchObject({ name: 'Rail', value: 5.02, unit: 'V', quantity: 'voltage', source: 'reported', confirmed: 1, withdrawn: null }); expect(raw.get('PRAGMA integrity_check')).toEqual({ integrity_check: 'ok' }); raw.close();
    const e = engine({ dir }); const p = e.store.projects()[0]!; expect(p.doc.placement).toEqual([]); expect(e.store.updateDoc(p.id, p.version, (d) => ({ ...d, summary: 'still editable' })).doc.summary).toBe('still editable'); expect(e.compare(p.id, 1, 2).changes.length).toBeGreaterThan(0); e.store.restoreRevision(p.id, 1);
  });
});

describe('serial monitor, on a virtual port', () => {
  const kids: ChildProcess[] = []; const mons: SerialMonitor[] = []; afterEach(() => { for (const m of mons.splice(0)) m.close(); for (const k of kids.splice(0)) k.kill('SIGKILL'); });
  // A pseudo terminal made by Python. It is not a board, and the monitor reports it as a test port.
  const virtual = async (script: string) => { const k = spawn('python3', ['-I', '-u', '-c', `import os,pty,sys,time,select\nm,s=pty.openpty()\nprint(os.ttyname(s))\nsys.stdin.readline()\n${script}`]); kids.push(k); let out = ''; k.stdout.on('data', (b) => { out += String(b); }); await expect.poll(() => out).toContain('\n'); const dir = tmp(); symlinkSync(out.trim(), join(dir, process.platform === 'darwin' ? 'cu.usbmodemTEST' : 'ttyACM0')); const m = new SerialMonitor(dir); mons.push(m); return { m, go: () => k.stdin.write('go\n'), out: () => out }; };
  it.skipIf(process.platform === 'win32')('reads lines, sends nothing and notices when the device goes away', async () => {
    const { m, go, out } = await virtual('os.write(m,b"boot ok\\r\\nT=21.5\\r\\n\\x1b[31mred\\x1b[0m\\npart")\ntime.sleep(.3)\nr,_,_=select.select([m],[],[],0)\nprint("RECEIVED",len(os.read(m,99)) if r else 0)\nos.close(m)');
    expect(m.ports()).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{12}$/), label: 'USB modem port 1', board: true }]); const pid = m.ports()[0]!.id; expect(m.state()).toMatchObject({ open: false, test: true }); await m.open(pid, 115200); await expect(m.open(pid, 9600)).rejects.toThrow(/already open/); go(); await expect.poll(() => m.state().open, { timeout: 5000 }).toBe(false);
    expect(m.read().lines.map((l) => l.text)).toEqual(['boot ok', 'T=21.5', 'red', 'part']); expect(m.state().ended).toMatch(/closed|disappeared/); expect(out()).toContain('RECEIVED 0'); expect(m.text()).toMatch(/^\d{4}-.*\tboot ok\n/);
  });
  it('keeps a bounded buffer and says what it dropped', () => { const m = new SerialMonitor(tmp()); for (let i = 0; i < 60; i++) m.take(Buffer.from('x\n'.repeat(100))); expect(m.state()).toMatchObject({ total: 6000, dropped: 1000 }); m.take(Buffer.alloc(50_000, 65)); expect(Math.max(...m.read(0).lines.map((l) => l.text.length))).toBeLessThanOrEqual(2000); });
  it('never lets the id of one device come to mean another', async () => { const d = tmp(); const m = new SerialMonitor(d); writeFileSync(join(d, 'cu.usbmodem2'), ''); const two = m.ports()[0]!.id; writeFileSync(join(d, 'cu.usbmodem1'), ''); expect(m.ports().map((p) => p.id).indexOf(two)).toBe(1); rmSync(join(d, 'cu.usbmodem2')); await expect(m.open(two, 9600)).rejects.toThrow(/gone/); await expect(m.open('0', 9600)).rejects.toThrow(/gone/); });
  it('refuses unknown ports, speeds and files', async () => { const m = new SerialMonitor(tmp()); for (const p of ['0', '-1', '../x', '/dev/null']) await expect(m.open(p, 9600)).rejects.toThrow(/gone/); await expect(m.open('0', 12345)).rejects.toThrow(/speeds/); });
  it('strips control codes', () => expect(cleanLine('\u001b]0;evil\u0007\u001b[2Jok\u0000')).not.toMatch(/[\u0000-\u001f]/));
});
