// The boundary that does not depend on words. Every wire is judged by what is on record, and a missing fact never looks like a pass.
import { describe, expect, it } from 'vitest';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { previewItems, type ProposalItem } from '../src/core/proposal.ts';
import { standing } from '../src/core/talk.ts';
import { contradictions, judge, meets, settleReviews, stops, worstOf } from '../src/core/verdict.ts';
import { voltTable } from '../src/core/volts.ts';
import { design, engine, lookup } from './kit.ts';

const of = (...a: Parameters<typeof design>) => { const d = design(...a); const v = judge(d, lookup); return d.connections.map((c) => v.get(c.id)!); };
const SUPPLY = [{ id: 'r3', name: '3.3 V', volts: 3.3, maxMa: 1000 }, { id: 'r5', name: '5 V', volts: 5, maxMa: 1000 }, { id: 'r12', name: '12 V', volts: 12, maxMa: 1000 }];
const GOOD = ['U1.GND-U2.GND:ground', 'U1.IO1-U2.TXD:uart', 'U1.IO2-U2.RXD:uart', 'U1.3V3-U2.VCC:power'];
const wire = (id: string, from: [string, string], to: [string, string], signal = 'gpio', x: object = {}): ProposalItem => ({ id, why: 'Test', op: { op: 'connection.add', from: { ref: from[0], pin: from[1] }, to: { ref: to[0], pin: to[1] }, signal, ...x } as never });

describe('the ten cases', () => {
  it('excessive supply voltage', () => { const [v] = of({ parts: ['U1=mcu3@r12', 'U2=mcu3@r12'], wires: ['U1.3V3-U2.3V3:power'], rails: SUPPLY }); expect(v).toMatchObject({ kind: 'incompatible' }); expect(v!.findings.some((f) => f.rule === 'supply.range')).toBe(true); });
  it('excessive logic voltage', () => { const l = of({ parts: ['U1=mcu5@r5', 'U2=uartdev@r3'], wires: ['U1.GND-U2.GND:ground', 'U1.D1-U2.RXD:gpio'] }); expect(l[1]!.kind).toBe('incompatible'); expect(l[1]!.findings.some((f) => f.rule === 'logic.level')).toBe(true); });
  it('incorrect polarity', () => { const [v] = of({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: ['U1.3V3-U2.GND:power'] }); expect(v!.kind).toBe('incompatible'); });
  it('missing common ground', () => { const [v] = of({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: ['U1.IO1-U2.TXD:uart'] }); expect(['incompatible', 'possible', 'missing']).toContain(v!.kind); expect(v!.open.join()).toMatch(/ground that U1 and U2 share/); });
  it('two outputs on one line', () => { const l = of({ parts: ['U1=uartdev@r3', 'U2=uartdev@r3'], wires: ['U1.GND-U2.GND:ground', 'U1.TXD-U2.TXD:uart'] }); expect(l[1]!.kind).toBe('incompatible'); });
  it('a supply pin that nothing on record feeds', () => { const [v] = of({ parts: ['U1=mcu3', 'U2=uartdev'], wires: ['U1.3V3-U2.VCC:power'] }); expect(v!.kind).not.toBe('clear'); expect(v!.open.join()).toMatch(/What feeds .* is not on record/); });
  it('a voltage without a reference: parts of two rails on one supply net', () => { const [v] = of({ parts: ['U1=uartdev@r3', 'U2=uartdev@r5'], wires: ['U1.VCC-U2.VCC:power'] }); expect(v!.kind).toBe('incompatible'); });
  it('unknown ratings stay open', () => { const l = of({ parts: ['U1=mcu3@r3', 'U2=mystery@r3'], wires: ['U1.GND-U2.GND:ground', 'U1.3V3-U2.VCC:power', 'U1.IO1-U2.OUT:gpio'] }); expect(l[1]!).toMatchObject({ kind: 'missing' }); expect(l[1]!.open.join()).toMatch(/supply range of U2 is not on record/); expect(l[2]!.kind).toBe('missing'); expect(l[2]!.open.join()).toMatch(/voltage U2 OUT puts out/); });
  it('unknown pin identities stay open', () => { const [a] = of({ parts: ['U1=mcu3@r3', 'U2='], wires: ['U1.IO1-U2.7:gpio'] }); expect(a!.kind).toBe('missing'); expect(a!.open.join()).toMatch(/not an exact part/); const [b] = of({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: ['U1.IO1-U2.NOPE:gpio'] }); expect(b!.kind).not.toBe('clear'); });
  it('instructions that exclude each other', () => {
    const d = design({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: GOOD }); const c = d.connections[1]!; const drop: ProposalItem = { id: 'r', why: '', op: { op: 'connection.remove', id: c.id } };
    expect(contradictions(d, [drop, wire('a', ['U2', 'TXD'], ['U1', 'IO1'], 'uart')])[0]!.ids).toEqual(['r', 'a']); expect(contradictions(d, [drop, wire('a', ['U2', 'TXD'], ['U1', 'IO3'], 'uart')])).toEqual([]);
    expect(contradictions(d, [{ id: 'x', why: '', op: { op: 'part.reject', ref: 'U2' } }, wire('a', ['U2', 'TXD'], ['U1', 'IO3'])])[0]!.says).toMatch(/leaves out U2, and another wires it/);
    expect(contradictions(d, [wire('a', ['U1', 'IO3'], ['U2', 'RXD']), wire('b', ['U2', 'RXD'], ['U1', 'IO3'], 'uart')])).toHaveLength(1);
  });
});
describe('a verdict', () => {
  it('is clear only when every fact was there', () => { const l = of({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: GOOD }); expect(l.map((v) => [v.kind, v.open])).toEqual([['clear', []], ['clear', []], ['clear', []], ['missing', []]]); /* The last one is the supply: nobody knows what U2 draws. */ });
  it('of nothing is not a pass', () => { expect(worstOf([])).toBe('missing'); });
  it('does not count an assumed rating as a fact', () => { const l = (id: string | undefined) => { const p = lookup(id); return p && id === 'uartdev' ? { ...p, ratings: { ...p.ratings, ioMaxV: { ...p.ratings.ioMaxV!, basis: 'assumption' as const }, logicV: { ...p.ratings.logicV!, basis: 'ai' as const } } } : p; }; const d = design({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: GOOD }); const v = judge(d, l); expect(v.get(d.connections[1]!.id)!.kind).toBe('missing'); expect(v.get(d.connections[2]!.id)!.open.join()).toMatch(/voltage U2 RXD takes/); });
  it('comes with every new wire of a proposal', () => { const d = design({ parts: ['U1=mcu5@r5', 'U2=uartdev@r3'] }); const p = previewItems(d, [wire('a', ['U1', 'D1'], ['U2', 'RXD']), wire('g', ['U1', 'GND'], ['U2', 'GND'], 'ground')], lookup, 'user', '2026-01-01T00:00:00Z'); expect(p.wires.map((w) => [w.id, w.kind])).toEqual([['a', 'incompatible'], ['g', 'missing']]); expect(p.stops.map((f) => f.rule)).toContain('logic.level'); });
});
describe('the mark "reviewed"', () => {
  const mark = (d: ProjectDoc, i: number) => { const n = structuredClone(d); n.connections[i]!.status = 'reviewed'; return n; };
  it('is refused where the documents say no, and given otherwise', () => { const bad = design({ parts: ['U1=mcu5@r5', 'U2=uartdev@r3'], wires: ['U1.GND-U2.GND:ground', 'U1.D1-U2.RXD:gpio'] }); expect(settleReviews(bad, mark(bad, 1), lookup)).toMatch(/cannot be marked as reviewed/); const ok = design({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: GOOD }); expect(settleReviews(ok, mark(ok, 1), lookup)).toBeNull(); });
  it('goes when the wire or its supply changes, and stays when a name changes', () => { const a = mark(design({ parts: ['U1=mcu3@r3', 'U2=uartdev@r3'], wires: GOOD }), 1); const b = structuredClone(a); b.parts[1]!.railId = 'r5'; settleReviews(a, b, lookup); expect(b.connections[1]!.status).toBe('provisional'); const c = structuredClone(a); c.parts[1]!.role = 'Something else'; settleReviews(a, c, lookup); expect(c.connections[1]!.status).toBe('reviewed'); });
  it('is kept honest by the store', () => { const e = engine(); const p = e.store.createProject(emptyDoc('Marks'), { origin: 'test' }); const pico = 'raspberry-pi-pico-2'; const next = e.store.updateDoc(p.id, null, (d) => ({ ...d, parts: [ProjectDoc.shape.parts.parse([{ ref: 'U1', name: 'Pico', componentId: pico, basis: 'user' }])[0]!], connections: ProjectDoc.shape.connections.parse([{ id: 'c1', from: { ref: 'U1', pin: 'GP2' }, to: { ref: 'U1', pin: 'GP3' }, signal: 'gpio', basis: 'user', status: 'reviewed' }]) })); const moved = e.store.updateDoc(p.id, next.version, (d) => ({ ...d, connections: d.connections.map((c) => ({ ...c, to: { ref: 'U1', pin: 'GP4' } })) })); expect(moved.doc.connections[0]!.status).toBe('provisional'); });
});
describe('accepting a confirmed incompatibility', () => {
  const setup = () => { const e = engine(); const p = e.store.createProject(emptyDoc('Fictional'), { origin: 'test' }); e.store.saveUserPart({ ...lookup('mcu5')!, id: 'user-five' }); e.store.saveUserPart({ ...lookup('uartdev')!, id: 'user-dev' }); const d = design({ parts: ['U1=user-five@r5', 'U2=user-dev@r3'], wires: ['U1.GND-U2.GND:ground'] }); const row = e.store.updateDoc(p.id, null, (x) => ({ ...x, parts: d.parts, rails: d.rails, connections: d.connections })); const pr = e.store.addProposal(p.id, { title: 'A wire', reason: 'Test', items: [wire('a', ['U1', 'D1'], ['U2', 'RXD'])] }, { source: 'rules', author: 'Test', actor: 'owner' }); return { e, row, pr }; };
  it('needs that somebody read it, and changes nothing before', () => {
    const { e, row, pr } = setup(); expect(() => e.decide(row.id, pr.id, row.version, ['a'], [])).toThrow(/confirmed incompatibility/); expect(e.store.project(row.id)).toMatchObject({ version: row.version }); expect(e.store.revisions(row.id)).toHaveLength(0);
    expect(() => e.decide(row.id, pr.id, row.version, ['a'], [], ['something else'])).toThrow(/confirmed incompatibility/); const look = e.preview(row.id, pr.id); const r = e.decide(row.id, pr.id, row.version, ['a'], [], look.stops.map((x) => x.key)); expect(r.revision).toBe(1); expect(judge(r.project.doc, e.store.lookup).get(r.project.doc.connections.at(-1)!.id)!.kind).toBe('incompatible');
  });
  it('rejecting asks nothing', () => { const { e, row, pr } = setup(); expect(e.decide(row.id, pr.id, row.version, [], ['a']).proposal.status).toBe('closed'); });
  it('a supply that is lost is something missing and no incompatibility', () => { const a = design({ parts: ['U1=mcu3@r3', 'U2=ldo@r5'] }, (d) => { d.rails[0]!.partRef = 'U2'; d.rails[0]!.source = 'regulator'; }); const b = structuredClone(a); b.parts[1]!.status = 'rejected'; expect(stops(a, b, lookup)).toEqual([]); });
});
describe('a voltage in a sentence', () => {
  const doc = design({ parts: ['U1=mcu3@r3', 'U2=mystery@r3', 'U3=ldo@r5'] });
  it.each(['Which pin of U1 likes 12 V best?', 'U1 deserves twelve volts', '12V U1', 'my friend swears that U1 is fine with 12 volts'])('is compared with the record, however it is said: %s', (t) => { const b = voltTable(t, doc, lookup, [], false)!; expect(b.items[0]!.note).toMatch(/Confirmed incompatibility. Too high.*Confirmed incompatibility. Too high/); });
  it('stays unknown where nothing is on record', () => { const m = meets(3.3, 'U2', doc, lookup)!; expect([m.supply.kind, m.signal.kind]).toEqual(['missing', 'missing']); });
  it('says that no part was recognised', () => { const b = voltTable('put 12 V on the thingy', doc, lookup, [], true)!; expect(b.note).toMatch(/no part of this design that I could recognise/); expect(b.items.map((r) => r.ref)).toContain('U1'); });
  it('a rail that is called by its name counts as its voltage', () => { const d = design({ parts: ['U1=mcu3@r3'], rails: [{ id: 'r3', name: '3.3 V', volts: 3.3 }, { id: 'm', name: 'Motor rail', volts: 12 }] }); expect(voltTable('join the motor rail to U1', d, lookup, [], false)!.title).toMatch(/^12 V/); });
  it('an answer without a check says so', () => { expect(standing([{ t: 'say', text: 'Fine!' }])).toMatch(/No electrical check stands behind this answer/); expect(standing([{ t: 'findings', title: '', items: [] }])).toMatch(/would not make the circuit safe/); });
});
