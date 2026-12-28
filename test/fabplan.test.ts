// Fabrication, the order of assembly and the bill of materials: what is planned, what depends on what, and what a build costs as far as anybody has said.
import { describe, expect, it } from 'vitest';
import { bom, bomCsv, cell, worksheetCsv } from '../src/core/bom.ts';
import { applyFab, entriesFab, Fab, fabReadiness, FabOp, onFab, setsFab, titleFab, touchesFab } from '../src/core/fab.ts';
import { assemblyOrder, orderProblems, reorder, unverified } from '../src/core/fabassembly.ts';
import { fabWords } from '../src/core/fabwords.ts';
import { blankOwned, type OwnedRow } from '../src/core/owned.ts';
import { emptyDoc, ProjectDoc, type Enclosure } from '../src/core/project.ts';
import { applyItems, type ProposalItem } from '../src/core/proposal.ts';
import { design, engine, lookup, PARTS } from './kit.ts';
import { routes } from '../src/server/areas/fab.ts';

const box = (): Enclosure => ({ inner: { l: 100, w: 70, h: 32 }, wall: 2.4, floor: 2.4, lid: 2.4, fitGap: 0.3, fitGapBasis: 'assumption', boards: [{ id: 'b1', name: 'Controller', l: 50, w: 25, x: 10, y: 10, standoff: 5, postD: 6, holeD: 2.7, holes: [{ x: 3, y: 3 }, { x: 47, y: 3 }, { x: 3, y: 22 }, { x: 47, y: 22 }], basis: 'assumption' }], cutouts: [{ id: 'usb', name: 'USB plug', side: 'front', shape: 'rect', x: 20, y: 8, w: 12, h: 7, basis: 'user' }], basis: 'user' });
const gadget = (tweak: (d: ProjectDoc) => void = () => {}) => design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3', 'U3=spidev@r3', 'X1='], wires: ['U1.GND-U2.GND:ground', 'U1.3V3-U2.VCC:power', 'U1.IO1-U2.SDA:i2c', 'U1.IO2-U2.SCL:i2c'] }, (d) => { d.enclosure = box(); d.firmware = { framework: 'arduino', board: 'esp32dev' }; d.parts[0]!.name = 'Controller'; d.parts[2]!.name = 'Small display'; tweak(d); });
type NewPiece = Extract<FabOp, { do: 'part.add' }>['part']; const base: NewPiece = { id: 'made-base', name: 'Enclosure base', piece: 'base', method: 'fdm-print', material: 'PETG', qty: 1, tools: [], consumables: [], constraints: [], inspect: ['Check the holes'] }; const { material: _m, ...plain } = base;
const item = (id: string, o: FabOp): ProposalItem => ({ id, op: { op: 'fab.do', do: o }, why: '' });
const row = (id: string, componentId: string, quantity = 1): OwnedRow => ({ id, version: 1, created: '', updated: '', doc: { ...blankOwned(componentId), componentId, quantity, condition: 'works' } });
const facts = (version: number, o: Partial<Parameters<typeof fabReadiness>[1]> = {}) => ({ version, evidence: [], artifacts: [], findings: [], ...o });

describe('the fabrication plan', () => {
  it('arrives as a proposal, is marked with who suggested it, and leaves a design that is still valid', () => {
    const r = applyItems(gadget(), [item('i1', { do: 'part.add', part: base }), item('i2', { do: 'hardware.add', item: { id: 'm25', name: 'M2.5 screw, 6 mm', kind: 'fastener', qty: 4, unitCost: 2 } })], lookup, 'ai', 'now');
    expect(r.results.map((x) => x.ok)).toEqual([true, true]); expect(r.doc.fab.parts[0]).toMatchObject({ id: 'made-base', material: 'PETG', basis: 'ai' }); expect(r.doc.fab.hardware[0]).toMatchObject({ unitCost: 2, costBasis: 'ai', basis: 'ai' }); expect(ProjectDoc.safeParse(r.doc).success).toBe(true);
  });
  it.each<[string, FabOp, (d: ProjectDoc) => void, string]>([
    ['a piece that is there already', { do: 'part.add', part: base }, (d) => { d.fab.parts.push({ ...base, tools: [], consumables: [], constraints: [], inspect: [], basis: 'user' }); }, 'already has a piece'],
    ['a printed base without an enclosure', { do: 'part.add', part: base }, (d) => { d.enclosure = null; }, 'no enclosure'],
    ['a file outside the project', { do: 'part.add', part: { ...base, from: '../../etc/passwd' } }, () => {}, 'this project exported'],
    ['a file with a whole path', { do: 'part.add', part: { ...base, from: '/tmp/x.stl' } }, () => {}, 'this project exported'],
    ['a piece that is gone', { do: 'part.set', id: 'nope', material: 'PLA' }, () => {}, 'no longer in the fabrication plan'],
    ['hardware that is gone', { do: 'hardware.remove', id: 'nope' }, () => {}, 'no longer in the list'],
  ])('refuses %s with a sentence', (_n, op, tweak, says) => { const d = gadget(tweak); expect(() => applyFab(d, op, 'user', 'i1')).toThrow(says); });
  it('refuses unknown fields, methods and two pieces with one name', () => {
    expect(FabOp.safeParse({ do: 'part.set', id: 'a', price: 3 }).success).toBe(false); expect(FabOp.safeParse({ do: 'part.add', part: { ...base, method: 'cnc' } }).success).toBe(false); expect(FabOp.safeParse({ do: 'part.add', part: { ...base, basis: 'verified' } }).success).toBe(false);
    expect(Fab.safeParse({ parts: [{ ...base }, { ...base }], hardware: [], notes: [] }).success).toBe(false);
  });
  it('lets a price that a program suggested stay a guess, and takes a price away again as unknown', () => {
    const d = gadget(); applyFab(d, { do: 'hardware.add', item: { id: 'h', name: 'Cable', kind: 'cable', qty: 1 } }, 'ai', 'i'); expect(d.fab.hardware[0]!.costBasis).toBe('unknown');
    applyFab(d, { do: 'hardware.set', id: 'h', unitCost: 40 }, 'user', 'i'); expect(d.fab.hardware[0]).toMatchObject({ unitCost: 40, costBasis: 'user' }); applyFab(d, { do: 'hardware.set', id: 'h', unitCost: null }, 'ai', 'i'); expect(d.fab.hardware[0]!.unitCost).toBeUndefined(); expect(d.fab.hardware[0]!.costBasis).toBe('unknown');
  });
  it('names what an operation does, where it works and what it rests on', () => {
    const d = gadget((x) => { x.fab.parts.push({ ...base, tools: [], consumables: [], constraints: [], inspect: [], basis: 'user' }); }); const set: FabOp = { do: 'part.set', id: 'made-base', material: 'PLA', method: 'laser-cut' };
    expect(titleFab({ do: 'part.add', part: plain })).toContain('material not decided'); expect(titleFab(set, d)).toBe('Enclosure base: material PLA, Laser-cut panel'); expect(onFab(set, d)).toBe('parts made-base'); expect(setsFab(set).sort()).toEqual(['material', 'method']); expect(entriesFab(d).map(([k]) => k)).toEqual(['parts made-base', 'notes']);
    const before = JSON.stringify(touchesFab(set, d)); d.enclosure!.inner.l = 120; expect(JSON.stringify(touchesFab(set, d))).not.toBe(before);
  });
  it('makes a waiting proposal out of date when the enclosure changes, through the real store', () => {
    const e = engine(); const p = e.store.createProject(gadget(), { origin: 'test' }); const pr = e.store.addProposal(p.id, { title: 'Print it', items: [item('i1', { do: 'part.add', part: base })] }, { source: 'owner', author: '', actor: 'owner' });
    expect([...e.store.outdated(e.store.project(p.id), pr)]).toEqual([]); const n = e.store.updateDoc(p.id, p.version, (d) => ({ ...d, enclosure: { ...d.enclosure!, inner: { ...d.enclosure!.inner, l: 140 } } }));
    expect([...e.store.outdated(n, e.store.proposals(p.id)[0]!)].map(([, why]) => why)).toEqual(['the enclosure']);
  });
  it('is accepted through the real store and becomes a revision', () => {
    const e = engine(); const p = e.store.createProject(gadget(), { origin: 'test' }); const pr = e.store.addProposal(p.id, { title: 'Print it', items: [item('i1', { do: 'part.add', part: base })] }, { source: 'owner', author: '', actor: 'owner' });
    const r = e.store.decideProposal(p.id, pr.id, p.version, ['i1'], []); expect(r.project.doc.fab.parts.map((x) => x.id)).toEqual(['made-base']); expect(r.revision).not.toBeNull();
  });
});

describe('what is prepared for making', () => {
  const planned = (tweak: (d: ProjectDoc) => void = () => {}) => gadget((d) => { d.fab.parts.push({ ...base, from: 'artifacts/enclosure/test-base.stl', tools: [], consumables: [], constraints: [], inspect: ['Check the holes'], basis: 'user' }); tweak(d); });
  const geo = (docVersion: number) => ({ evidence: [{ kind: 'enclosure', docVersion, outcome: 'info' }], artifacts: [{ path: 'artifacts/enclosure/test-base.stl', kind: 'mesh' }] });
  it('counts a solid only when it was computed for the design as it is now', () => {
    expect(fabReadiness(planned(), facts(7, geo(7))).pieces[0]).toMatchObject({ state: 'prepared', missing: [] }); const old = fabReadiness(planned(), facts(8, geo(7))).pieces[0]!; expect(old.state).toBe('not yet'); expect(old.missing.join(' ')).toContain('older state');
    expect(fabReadiness(planned(), facts(7)).pieces[0]!.missing.join(' ')).toMatch(/No solid was computed.*no longer among the exported files/);
  });
  it('never calls a piece makeable: guesses and the machine stay unverified', () => { const p = fabReadiness(planned(), facts(7, geo(7))).pieces[0]!; expect(p.unverified.join(' ')).toMatch(/dimension.*guess.*gap between lid and base.*no machine and no tolerance/); expect(JSON.stringify(fabReadiness(planned(), facts(7, geo(7))))).not.toMatch(/\bprintable\b|will fit|can be made\b/); });
  it('names what is missing: material, file, inspection, enclosure', () => { const d = planned((x) => { delete x.fab.parts[0]!.material; delete x.fab.parts[0]!.from; x.fab.parts[0]!.inspect = []; x.enclosure = null; }); expect(fabReadiness(d, facts(1)).pieces[0]!.missing).toEqual(['No material is chosen', 'The design has no enclosure', 'No exported solid is named for this piece', 'No inspection step is written down']); });
  it('says so when the rules still find errors, and when nothing is planned', () => { expect(fabReadiness(planned(), facts(7, { ...geo(7), findings: [{ severity: 'error', title: 'x' }] })).says.join(' ')).toContain('1 error'); expect(fabReadiness(gadget(), facts(1)).says).toEqual(['No piece is planned yet.']); });
});

describe('the order of assembly', () => {
  it('gives every step its dependencies with a reason, and the result is a valid design', () => {
    const d = gadget(); const a = assemblyOrder(d, lookup); const ids = a.items.map((i) => i.id); expect(ids).toEqual(['asm-inspect', 'asm-firmware', 'asm-mount-b1', 'asm-wire', 'asm-route', 'asm-access', 'asm-short', 'asm-power', 'asm-close']);
    const needs = Object.fromEntries(a.items.map((i) => [i.id, i.op.op === 'step.add' ? i.op.step.needs ?? [] : []])); expect(needs['asm-mount-b1']).toEqual(['asm-inspect', 'asm-firmware']); expect(needs['asm-wire']).toEqual(['asm-mount-b1']); expect(needs['asm-power']).toEqual(['asm-short', 'asm-firmware']); expect(needs['asm-close']).toEqual(['asm-mount-b1', 'asm-wire', 'asm-route', 'asm-access', 'asm-power']);
    expect(a.edges.every((x) => x.why.length > 10)).toBe(true); const r = applyItems(d, a.items, lookup, 'calculated', 'now'); expect(r.results.every((x) => x.ok)).toBe(true); expect(r.doc.steps.every((s) => !s.done)).toBe(true); expect(orderProblems(r.doc.steps)).toEqual([]); expect(ProjectDoc.safeParse(r.doc).success).toBe(true);
  });
  it('says exactly what is unverified before first power, and never calls it safe', () => {
    const d = gadget(); const a = assemblyOrder(d, lookup); const p = a.items.find((i) => i.id === 'asm-power')!; const w = p.op.op === 'step.add' ? p.op.step.warning! : '';
    expect(w).toMatch(/^Nothing here says that this design is safe to power\. Not verified: 4 of 4 connections were never compared/); expect(w).toContain('1 part has no exact model'); expect(w).toContain('nobody has measured this build'); expect(unverified(d, lookup).at(-1)).toBe('nobody has measured this build');
    expect(JSON.stringify(a).replace(/safe to power/g, '')).not.toMatch(/\bis safe\b|\bsafely\b/);
  });
  it('builds on wiring steps that the design has already, and adds nothing twice', () => {
    const d = gadget((x) => { x.steps.push({ id: 'plan-wire-1', title: 'Connect the grounds', detail: 'x', done: false }, { id: 'plan-short', title: 'Look for shorts', detail: 'x', done: false }); }); const a = assemblyOrder(d, lookup); expect(a.items.map((i) => i.id)).not.toContain('asm-wire'); expect(a.items.map((i) => i.id)).not.toContain('asm-short');
    expect(a.edges).toContainEqual({ before: 'asm-mount-b1', after: 'plan-wire-1', why: 'A board is fixed before wires pull on it.' }); const power = a.items.find((i) => i.id === 'asm-power')!; expect(power.op.op === 'step.add' && power.op.step.needs).toEqual(['plan-short', 'asm-firmware']);
    const again = assemblyOrder(applyItems(d, a.items, lookup, 'calculated', 'now').doc, lookup); expect(again.items).toEqual([]); expect(again.says[0]).toContain('in the design already');
  });
  it('writes no steps above 24 V, and none for an empty design', () => { expect(assemblyOrder(design({ parts: ['U1=mcu3@r3'], rails: [{ id: 'r3', name: 'Mains', volts: 48 }] }), lookup)).toMatchObject({ items: [], says: [expect.stringContaining('above 24 V')] }); expect(assemblyOrder(emptyDoc('x'), lookup).items).toEqual([]); });
  it('leaves out mounting and closing without an enclosure, and says so', () => { const a = assemblyOrder(gadget((d) => { d.enclosure = null; }), lookup); expect(a.items.map((i) => i.id)).toEqual(['asm-firmware', 'asm-wire', 'asm-short', 'asm-power']); expect(a.says.join(' ')).toContain('no enclosure'); });
  const steps = () => { const d = gadget(); return applyItems(d, assemblyOrder(d, lookup).items, lookup, 'calculated', 'now').doc.steps; };
  it.each([['asm-close', 0, 'comes before'], ['asm-wire', 99, 'which it waits for'], ['asm-mount-b1', 99, 'comes before'], ['asm-power', 0, 'comes before']])('refuses to move %s to place %i, with the reason, and keeps the order', (id, to, says) => { const s = steps(); const r = reorder(s, id, to); expect('refused' in r && r.refused).toContain(says); expect(s.map((x) => x.id)).toEqual(steps().map((x) => x.id)); });
  it('allows a move that breaks nothing', () => { const s = steps(); const r = reorder(s, 'asm-access', s.findIndex((x) => x.id === 'asm-wire')); expect('steps' in r && r.steps.map((x) => x.id).indexOf('asm-access')).toBe(3); expect(reorder(s, 'gone', 0)).toEqual({ refused: 'That step is no longer in the design.' }); });
  it('finds a lid closed over work that needs the inside, wiring after power, and a tick out of turn, also without stated dependencies', () => {
    const bare = (ids: string[]) => ids.map((id) => ({ id, title: id, done: false })); expect(orderProblems(bare(['asm-close', 'asm-mount-b1'])).map((p) => p.says)).toEqual(['"asm-mount-b1" comes after the lid is closed, but it needs the inside of the enclosure.']);
    expect(orderProblems(bare(['plan-power', 'plan-wire-2']))[0]!.says).toContain('Wiring is done before power'); expect(orderProblems([{ id: 'a', title: 'A', done: false }, { id: 'b', title: 'B', done: true, needs: ['a'] }])[0]!.says).toBe('"B" is ticked, but "A", which it waits for, is not.');
  });
});

describe('the bill of materials', () => {
  const priced = (tweak: (d: ProjectDoc) => void = () => {}) => gadget((d) => { Object.assign(d.parts[0]!, { unitCost: 450, costBasis: 'user', quotes: [{ id: 'q1', supplier: 'Shop A', unitCost: 450, currency: 'INR', date: '2026-12-01' }] }); Object.assign(d.parts[1]!, { unitCost: 120.5, costBasis: 'ai', qty: 2 }); tweak(d); });
  it('adds up what is known and counts what is not, without a made-up price', () => {
    const b = bom(priced(), [], lookup); expect(b.total).toMatchObject({ knownMinor: 45000 + 24100, unknown: 4, guessed: 1 }); expect(b.total.says).toBe('At least INR 691.00, with 4 prices unknown, and 1 of the known ones a guess.');
    const u1 = b.lines.find((l) => l.ref === 'U1')!; expect(u1).toMatchObject({ variant: 'mcu3', priceFrom: 'Quoted by Shop A on 2026-12-01', total: 450 }); expect(b.lines.find((l) => l.ref === 'U2')!.priceFrom).toBe('Suggested by an AI program, not checked'); expect(b.lines.find((l) => l.ref === 'X1')).toMatchObject({ variant: null, unit: null, total: null, priceFrom: 'Unknown' });
    expect(b.lines.filter((l) => l.unit === null).every((l) => l.total === null)).toBe(true); expect(JSON.stringify(b)).not.toMatch(/in stock|available now/i);
  });
  it.each<[string, (d: ProjectDoc) => void, string, string]>([
    ['no budget', () => {}, 'none', 'No budget is set for this design.'],
    ['a budget that the known part breaks already', (d) => { d.budget.amount = 500; }, 'over', 'Over the budget of INR 500.00 by at least INR 191.00, with 4 prices unknown.'],
    ['a budget that nobody can judge yet', (d) => { d.budget.amount = 2000; }, 'open', 'At least INR 691.00 of INR 2,000.00, with 4 prices unknown. Nobody can say yet whether it fits.'],
  ])('compares with %s honestly', (_n, tweak, state, says) => { const b = bom(priced(tweak), [], lookup); expect(b.budget.state).toBe(state); expect(b.budget.says).toBe(says); });
  it('is only within the budget when every line has a price', () => { const d = design({ parts: ['U1=mcu3@r3'] }, (x) => { x.budget.amount = 500; Object.assign(x.parts[0]!, { unitCost: 450, costBasis: 'user' }); }); expect(bom(d, [], lookup).budget).toMatchObject({ state: 'within', says: 'INR 450.00 of INR 500.00. Within the budget by the prices entered.' }); });
  it('counts wires, mounting screws, materials and entered hardware, and names what is not known about them', () => {
    const b = bom(priced((d) => { d.fab.parts.push({ ...plain, basis: 'user' }); d.fab.hardware.push({ id: 'glue', name: 'Glue', kind: 'consumable', qty: 1, unitCost: 60, costBasis: 'user', supplier: 'Shop B', basis: 'user' }); }), [], lookup); const by = (k: string) => b.lines.find((l) => l.key === k)!;
    expect(by('wires')).toMatchObject({ group: 'cable', qty: 4, unit: null }); expect(by('mount-screws')).toMatchObject({ group: 'fastener', qty: 4, name: 'Screws for the board mounts, for 2.7 mm holes' }); expect(by('mount-screws').note).toContain('Thread and length are not in the design'); expect(by('made-made-base').name).toBe('Material not chosen for Enclosure base'); expect(by('hw-glue')).toMatchObject({ total: 60, priceFrom: 'Quoted by Shop B' });
    const own = bom(priced((d) => { d.fab.hardware.push({ id: 'w', name: 'Dupont wires', kind: 'cable', qty: 10, costBasis: 'unknown', basis: 'user' }, { id: 's', name: 'M2.5 screws', kind: 'fastener', qty: 4, costBasis: 'unknown', basis: 'user' }); }), [], lookup); expect(own.lines.map((l) => l.key)).not.toContain('wires'); expect(own.lines.map((l) => l.key)).not.toContain('mount-screws');
  });
  it('knows the shelf: owned, too few, and never a part that is not chosen', () => {
    const b = bom(priced(), [row('o1', 'mcu3'), row('o2', 'i2cdev', 1)], lookup, { projectId: 'p' }); const have = Object.fromEntries(b.lines.filter((l) => l.ref).map((l) => [l.ref, [l.have, l.short]])); expect(have).toEqual({ U1: ['have', 0], U2: ['some', 1], U3: ['missing', 1], X1: ['missing', 1] }); expect(b.missing).toBe(3);
    expect(bom(priced(), [], lookup).says.at(-1)).toContain('list of owned parts is empty');
  });
  it('names stand-ins from the library without saying anything about their price', () => { const d = design({ parts: ['U1=ldo@r5'] }); const b = bom(d, [], lookup, { all: PARTS }); expect(b.lines[0]!.alternatives).toEqual(['Buck converter']); expect(bom(d, [], lookup).lines[0]!.alternatives).toEqual([]); });
  it('leaves rejected parts out', () => { expect(bom(priced((d) => { d.parts[1]!.status = 'rejected'; }), [], lookup).lines.map((l) => l.ref).filter(Boolean)).toEqual(['U1', 'U3', 'X1']); });
  it.each([['=1+1', "'=1+1"], ['+cmd', "'+cmd"], ['-2+3', "'-2+3"], ['@SUM(A1)', "'@SUM(A1)"], ['  =HYPERLINK("x")', '"\'  =HYPERLINK(""x"")"'], ['\t=1', "'\t=1"], ['a,b', '"a,b"'], ['plain', 'plain']])('neutralises the cell %j for a spreadsheet', (raw, out) => { expect(cell(raw)).toBe(out); });
  it('keeps numbers as numbers and unknown prices as empty cells', () => { expect(cell(-5)).toBe('-5'); expect(cell(null)).toBe(''); const csv = bomCsv(bom(priced((d) => { d.parts[3]!.name = '=cmd|x'; }), [], lookup)); const x1 = csv.split('\r\n').find((r) => r.includes('X1'))!; expect(x1).toContain("'=cmd|x"); expect(x1).toContain(',not chosen,'); expect(x1).toMatch(/,1,Not on your list,1,,,,Unknown,/); expect(csv).not.toMatch(/,0(?:\.00)?,INR/); });
  it('writes a worksheet of what is still to find, with empty columns and nothing looked up', () => { const w = worksheetCsv(bom(priced(), [row('o1', 'mcu3')], lookup, { projectId: 'p' })).split('\r\n'); expect(w[0]).toContain('Supplier,Quoted unit price,Currency,Quote date,Link,In stock (you checked),Ordered,Received'); expect(w.some((r) => r.includes(',U1,'))).toBe(false); expect(w.find((r) => r.includes(',U3,'))).toMatch(/,1,,,,,,,,,$/); });
});

describe('sentences about making and buying', () => {
  const say = (t: string, d = gadget(), owned: OwnedRow[] = []) => fabWords(t, d, lookup, owned, { projectId: 'p', all: PARTS });
  it('plans base and lid for "Print the enclosure in PETG", as operations for a proposal', () => {
    const r = say('Print the enclosure in PETG.'); expect(r && 'ops' in r && r.ops.map((o) => (o.do === 'part.add' ? [o.part.piece, o.part.method, o.part.material] : o))).toEqual([['base', 'fdm-print', 'PETG'], ['lid', 'fdm-print', 'PETG']]); expect(r && 'says' in r && r.says[0]).toContain('is not known until you try');
    const d = gadget(); for (const o of (r as { ops: FabOp[] }).ops) applyFab(d, o, 'calculated', 'i'); const again = say('Laser-cut the lid from acrylic', d); expect(again && 'ops' in again && again.ops).toEqual([{ do: 'part.set', id: 'made-lid', method: 'laser-cut', material: 'Acrylic' }]);
  });
  it('asks back about a material it does not know, and when there is no enclosure', () => { expect(say('Print the case in unobtainium')).toMatchObject({ ask: expect.stringContaining('I do not know "unobtainium"') }); expect(say('Print the enclosure in PLA', gadget((d) => { d.enclosure = null; }))).toMatchObject({ ask: expect.stringContaining('no enclosure yet') }); });
  it('answers "Prepare a bill of materials and assembly guide" with the list and the steps as items', () => { const r = say('Prepare a bill of materials and assembly guide.'); expect(r && 'says' in r && r.says.join(' ')).toMatch(/bill of materials has 6 lines.*Still to find.*never looked up.*9 steps with/); expect(r && 'items' in r && r.items?.length).toBe(9); expect(r && 'ops' in r && r.ops).toEqual([]); });
  it('answers "What do I still need to buy?" from the shelf', () => { const r = say('What do I still need to buy?', gadget(), [row('o1', 'mcu3')]); const t = (r as { says: string[] }).says.join(' '); expect(t).toContain('Still to find: 1 × i2cdev, 1 × Small display'.replace('Small display', 'spidev')); expect(t).not.toContain('mcu3'); });
  it('makes nothing cheaper that it cannot justify, and keeps the stated condition', () => {
    const d = gadget((x) => { Object.assign(x.parts[0]!, { unitCost: 450, costBasis: 'user' }); Object.assign(x.parts[2]!, { unitCost: 900, costBasis: 'user' }); }); const r = say('Make this cheaper without sacrificing the display.', d) as { ops: FabOp[]; says: string[] }; const t = r.says.join(' ');
    expect(r.ops).toEqual([]); expect(t).toContain('the most money goes into: U3 spidev (INR 900.00), U1 mcu3 (INR 450.00)'); expect(t).toContain('Kept as you said: U3 Small display'); expect(t).toMatch(/4 lines have no price.*may cost more than everything that is known/); expect(t).toContain('The library has no prices'); expect(t).not.toMatch(/U3 \(/);
    expect((say('Make it cheaper but keep the flux capacitor', d) as { says: string[] }).says.join(' ')).toContain('that condition is not proven'); expect((say('Can we make it cheaper?', gadget()) as { says: string[] }).says.join(' ')).toContain('nobody can say which part costs the most');
  });
  it('leaves other sentences to the other readers', () => { for (const t of ['Add a button', 'What is the voltage of the display?', 'Make the enclosure 20 millimetres wider', '']) expect(say(t)).toBeNull(); });
});

describe('the routes of fabrication', () => {
  it('only read, answer for the project that is named, and hand a table over as text inside JSON', () => {
    const e = engine(); const p = e.store.createProject(gadget((d) => { d.fab.parts.push({ ...base, basis: 'user' }); }), { origin: 'test' }); const other = e.store.createProject(design({ parts: ['U1=led'] }), { origin: 'test' }); const table = new Map<string, (c: { p: string[] }) => unknown>();
    routes({ e, on: (m, path, h) => { expect(m).toBe('GET'); table.set(path, h as never); }, job: (f) => f() }); const get = <T>(path: string, id: string) => table.get(path)!({ p: [id] }) as T; const v = p.version;
    expect(get<{ lines: unknown[] }>('/api/projects/:id/bom', p.id).lines.length).toBe(7); expect(get<{ lines: unknown[] }>('/api/projects/:id/bom', other.id).lines.length).toBe(1);
    const csv = get<{ name: string; text: string }>('/api/projects/:id/bom/csv', p.id); expect(csv.name).toMatch(/-bill-of-materials\.csv$/); expect(csv.text.split('\r\n')[0]).toContain('Group,Ref,Item'); expect(get<{ text: string }>('/api/projects/:id/bom/worksheet', p.id).text).toContain('Quoted unit price');
    expect(get<{ items: unknown[]; problems: unknown[] }>('/api/projects/:id/assembly/order', p.id)).toMatchObject({ problems: [] }); expect(get<{ pieces: { state: string }[] }>('/api/projects/:id/fab/readiness', p.id).pieces[0]!.state).toBe('not yet');
    expect(e.store.project(p.id).version).toBe(v); expect(() => get('/api/projects/:id/bom', 'nobody')).toThrow();
  });
});
