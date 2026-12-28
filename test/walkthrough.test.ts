// One test for each problem of the usability walkthrough of 1.1 that can be checked without a browser. The others are in e2e/walk.spec.ts.
import { describe, expect, it } from 'vitest';
import { budgetSays, peakText, railBudgets, railFit, typText } from '../src/core/budget.ts';
import { runChecks, type Finding } from '../src/core/checks.ts';
import { diffFindings, fieldsOf } from '../src/core/diff.ts';
import { ambiguity } from '../src/core/identity.ts';
import { draftInvention } from '../src/core/invention.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { applyItems, opTitle, type Op } from '../src/core/proposal.ts';
import { readiness } from '../src/core/readiness.ts';
import { replaceReport } from '../src/core/replace.ts';
import { shapeOf } from '../src/core/scene.ts';
import { engine } from './kit.ts';

const e = engine(); const s = e.store; const parts = s.parts(); const PART = { currentBasis: 'unknown', costBasis: 'unknown', basis: 'user', status: 'accepted', qty: 1, role: '', x: 0, y: 0 };
const doc = (o: object) => ProjectDoc.parse({ ...emptyDoc('Test'), ...o }); const rail = { id: 'v5', name: '5 V', volts: 5, source: 'external', conversion: 'none', basis: 'user' };
const load = (o: object, limit?: number) => railBudgets(doc({ rails: [{ ...rail, ...(limit ? { maxMa: limit } : {}) }], parts: [{ ...PART, ref: 'U1', name: 'Board', railId: 'v5', currentBasis: 'user', ...o }] }), s.lookup);

describe('the power budget', () => {
  it('says "fits" only when the limit and every peak are known', () => {
    const [full] = load({ typMa: 300, peakMa: 500 }, 2000); expect([railFit(full!), typText(full!), peakText(full!), budgetSays([full!])]).toEqual(['fits', '300 mA', '500 mA', 'By these figures, every rail stays within its limit.']);
    const [half] = load({ typMa: 420 }, 2000); expect([railFit(half!), typText(half!), peakText(half!)]).toEqual(['open', '420 mA', 'at least 420 mA']); expect(budgetSays([half!])).toBe('Cannot be judged yet. The peak current of U1 is unknown.');
    const [none] = load({}, 2000); expect([railFit(none!), typText(none!), peakText(none!)]).toEqual(['open', 'unknown', 'unknown']);
    const [free] = load({ typMa: 300, peakMa: 500 }); expect(railFit(free!)).toBe('open'); expect(budgetSays([free!])).toBe('Cannot be judged yet. The limit of 5 V is unknown.');
    const [much] = load({ typMa: 300, peakMa: 3000 }, 2000); expect(railFit(much!)).toBe('over'); expect(budgetSays([much!])).toBe('Overloaded: 5 V.'); expect(budgetSays([])).toBe('Nothing draws current yet.');
  });
  it('is never "done" in the project while a peak is unknown', () => {
    const d = doc({ rails: [{ ...rail, maxMa: 2000 }], parts: [{ ...PART, ref: 'U1', name: 'Board', railId: 'v5', typMa: 420 }] }); const r = readiness({ doc: d, lookup: s.lookup, rails: railBudgets(d, s.lookup), findings: runChecks(d, s.lookup).findings, evidence: [], needs: [], owns: false, waiting: 0 } as never); expect(r.areas.find((a) => a.id === 'power')).toMatchObject({ state: 'open', says: 'The peak current of U1 is unknown.' });
  });
});
describe('what became of a finding', () => {
  const f = (id: string, rule: string, title: string, refs: string[], severity = 'unknown') => ({ id, rule, title, refs, severity, connections: [], inputs: [], assumptions: [], explain: '', action: '' }) as unknown as Finding;
  it('does not call something settled that is still open with other parts', () => {
    const d = diffFindings([f('1', 'power.budget', '5 V total is incomplete', ['U1', 'KB1']), f('2', 'logic.level', 'U1 is too high', ['U1', 'U2'], 'warning')], [f('9', 'power.budget', '5 V total is incomplete', ['KB1'])]);
    expect(d.still.map((x) => [x.was.id, x.now.id])).toEqual([['1', '9']]); expect(d.gone.map((x) => x.id)).toEqual(['2']); expect(d.added).toEqual([]); expect(d.kept).toBe(0);
    expect(diffFindings([f('1', 'a', 'x', ['U1'])], [f('2', 'b', 'x', ['U1'])])).toMatchObject({ still: [], gone: [{ id: '1' }], added: [{ id: '2' }] });
  });
});
describe('a proposal that was undone', () => {
  const start = () => { const k = engine(); const p = k.store.createProject(doc({ requirements: [] }), { origin: 'test' }); const pr = k.store.addProposal(p.id, { title: 'Two needs', reason: '', items: [{ id: 'a', op: { op: 'requirement.add', text: 'One' }, why: '' }, { id: 'b', op: { op: 'requirement.add', text: 'Two' }, why: '' }] }, { source: 'owner', author: '', actor: 'owner' }); const v = () => k.store.project(p.id).version; const now = () => k.store.proposal(p.id, pr.id); return { k, id: p.id, pid: pr.id, v, now }; };
  it('waits for a decision again, and is accepted again when the undo is taken back', () => {
    const { k, id, pid, v, now } = start(); k.store.decideProposal(id, pid, v(), ['a'], ['b']); expect(now()).toMatchObject({ status: 'closed', decisions: { a: 'accepted', b: 'rejected' } });
    k.store.undo(id, v()); expect(now()).toMatchObject({ status: 'open', closed: null, decisions: { b: 'rejected' } }); expect(now().decisions).not.toHaveProperty('a'); k.store.undo(id, v(), true); expect(now()).toMatchObject({ status: 'closed', decisions: { a: 'accepted' } });
    k.store.undo(id, v()); k.store.decideProposal(id, pid, v(), ['a'], []); expect(k.store.project(id).doc.requirements.map((r) => r.text)).toEqual(['One']); k.close();
  });
});
describe('a replacement', () => {
  it('brings nothing along without the replacement itself', () => {
    const k = engine(); const p = k.store.projects().length ? k.store.projects()[0]! : k.store.createProject(doc({ parts: [{ ...PART, ref: 'U1', name: 'Raspberry Pi 5 (8GB)', componentId: 'raspberry-pi-5-8gb' }] }), { origin: 'test' });
    const pr = k.store.addProposal(p.id, { title: 'Replace U1', reason: '', items: [{ id: 'swap', op: { op: 'part.replace', ref: 'U1', componentId: 'raspberry-pi-zero-2-w', keep: [], drop: [] }, why: '' }, { id: 'q', op: { op: 'question.add', text: 'What now?' }, why: '' }] }, { source: 'rules', author: '', actor: 'owner' }); const v = () => k.store.project(p.id).version;
    expect(() => k.store.decideProposal(p.id, pr.id, v(), ['q'], [])).toThrow(/together with the replacement/); expect(() => k.store.decideProposal(p.id, pr.id, v(), ['q'], ['swap'])).toThrow(/together with the replacement/); k.store.decideProposal(p.id, pr.id, v(), ['swap'], []); expect(() => k.store.decideProposal(p.id, pr.id, v(), ['q'], [])).not.toThrow(); k.close();
  });
  it('answers the question which board it is', () => {
    const d = doc({ parts: [{ ...PART, ref: 'U1', name: 'Raspberry Pi 3' }], unknowns: [{ id: 'c1', text: 'Which Raspberry Pi 3 it is: A, B.', basis: 'unknown', status: 'proposed' }, { id: 'c2', text: 'What it may cost.', basis: 'unknown', status: 'proposed' }] }); const r = applyItems(d, [{ id: 'x', why: '', op: { op: 'part.replace', ref: 'U1', componentId: 'raspberry-pi-zero-2-w', keep: [], drop: [] } }], s.lookup, 'calculated', '2026-12-26T00:00:00.000Z');
    expect(r.results[0]!.error).toBeNull(); expect(r.doc.unknowns[0]).toMatchObject({ basis: 'calculated', note: expect.stringMatching(/^Settled\. It is .*Zero 2 W/) }); expect(r.doc.unknowns[1]!.basis).toBe('unknown');
  });
  it('finds the socket in the sentence about the supply', () => {
    const ps = parts.find((p) => p.family === 'power' && /27 ?w/i.test(p.name))!; const zero = parts.find((p) => p.id === 'raspberry-pi-zero-2-w')!; const { powerInput: _p, ...traits } = zero.traits ?? {}; const next = { ...zero, id: 'x', traits, ratings: { ...zero.ratings, recommendedSupplyMa: { typ: 2500, basis: 'verified' as const, src: 'https://www.raspberrypi.com/x', from: { quote: 'A high-quality 2.5A micro USB power supply', where: '', title: '', origin: 'maker' as const, method: 'text' as const, retrieved: '' } } } };
    const d = doc({ rails: [{ ...rail, maxMa: 5000 }], parts: [{ ...PART, ref: 'U1', name: 'Raspberry Pi 5 (8GB)', componentId: 'raspberry-pi-5-8gb', railId: 'v5' }, { ...PART, ref: 'PS1', name: ps.name, componentId: ps.id }] }); const r = replaceReport(d, 'U1', 'x', (id) => (id === 'x' ? next : s.lookup(id))); expect(r.rows.find((x) => /^Plug of PS1/.test(x.title))).toMatchObject({ verdict: 'modify', now: 'needs micro USB' });
  });
});
describe('names and words', () => {
  it('calls an item after what it changes', () => {
    const d = doc({ steps: [{ id: 's2', title: 'Fit the board', detail: '', done: false }], blocks: [{ id: 'b1', label: 'Fan', kind: 'cooling', x: 0, y: 0 }, { id: 'b2', label: 'Computer', kind: 'compute', x: 0, y: 0 }], links: [{ id: 'l3', from: 'b1', to: 'b2', kind: 'power', label: '' }], rails: [rail] }); const name = (o: Op) => opTitle(o, (x) => x, d);
    expect(name({ op: 'step.reopen', id: 's2', note: '', without: [] })).toBe('Fit the board'); expect(name({ op: 'link.remove', id: 'l3' })).toBe('Fan to Computer'); expect(name({ op: 'rail.set', id: 'v5', maxMa: 800 })).toBe('5 V: limit 800 mA');
    expect(fieldsOf({ dims: { l: 85, w: 56 } }, { dims: {} })).toEqual([{ name: 'size', from: '85 × 56 mm', to: 'not set' }]);
  });
  it('asks which ESP32 board is meant, and only then', () => { for (const t of ['ESP32', 'esp32 dev board', 'my ESP-32', 'ESP32 DevKit']) expect(ambiguity(t)?.id, t).toBe('esp32-board'); for (const t of ['ESP32-DevKitC V4', 'LILYGO ESP32 T-Display', 'ESP32-WROOM-32E', 'ESP32-C3-DevKitM-1']) expect(ambiguity(t), t).toBeNull(); expect(ambiguity('ESP32-S3')?.id).toBe('esp32-s3-board'); });
  it('keeps the purpose of an idea and the board its owner has', () => {
    const d = draftInvention('I want to use my old Raspberry Pi to measure how damp the soil of my plants is', parts, { own: [{ name: 'Raspberry Pi 3' }] }); expect(d.doc.name).toBe('Measure how damp the soil'); expect(d.doc.parts.map((p) => p.name)).toEqual(['Raspberry Pi 3', 'Soil moisture sensor, not chosen']); expect(d.boards.some((b) => b.chosen)).toBe(false); expect(JSON.stringify(d.boards)).not.toContain('which this needs');
    const mine = draftInvention('I want to use my old Raspberry Pi to water plants', parts); expect(mine.doc.parts[0]).toMatchObject({ name: 'Raspberry Pi' }); expect(mine.doc.parts[0]!.componentId).toBeUndefined(); expect(mine.doc.unknowns.some((u) => /^Which Raspberry Pi it is/.test(u.text))).toBe(true);
    const gas = draftInvention('Use an ESP32 to detect gas leaks', parts); expect(gas.doc.unknowns.map((u) => u.text).join(' ')).toMatch(/What exactly it should measure, and with which sensor/); expect(draftInvention('A Raspberry Pi media player', parts).doc.parts[0]!.name).toMatch(/Raspberry Pi 5/);
  });
  it('draws a computer as a computer before its pins are known', () => { const spec = { ...parts.find((p) => p.id === 'raspberry-pi-zero-2-w')!, pins: [] }; const p = doc({ parts: [{ ...PART, ref: 'U1', name: 'x' }] }).parts[0]!; for (const n of ['Raspberry Pi 3 Model B', 'Raspberry Pi 400', 'Raspberry Pi Zero W']) expect(shapeOf(p, { ...spec, name: n }), n).toBe('sbc'); expect(shapeOf(p, { ...spec, name: 'Raspberry Pi M.2 HAT+' })).toBe('storage'); });
});
