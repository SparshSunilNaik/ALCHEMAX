// What a proposal does to the circuit, and why half of one is refused when it only works as a whole.
import { describe, expect, it } from 'vitest';
import { impact, torn } from '../src/core/impact.ts';
import { talk, talkItems } from '../src/core/interfaces.ts';
import { asCircuit, lift } from '../src/core/lift.ts';
import type { ProjectDoc } from '../src/core/project.ts';
import { applyItems, type ProposalItem } from '../src/core/proposal.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { plantWatch } from '../starters/samples.ts';
import { design, engine, lookup as made } from './kit.ts';

const AT = '2026-12-27T00:00:00Z'; const E = engine(); const parts = E.store.parts(); const real = (id: string | undefined) => parts.find((p) => p.id === id); const deck = () => cyberdeck(parts);
const it0 = (id: string, op: object, needs?: string[]) => ({ id, why: 'For the test', op, ...(needs ? { needs } : {}) }) as ProposalItem; const pt = (s: string) => { const i = s.indexOf('.'); return { ref: s.slice(0, i), pin: s.slice(i + 1) }; }; const wire = (id: string, a: string, b: string, signal = 'i2c', net?: string) => it0(id, { op: 'connection.add', from: pt(a), to: pt(b), signal, ...(net ? { net } : {}) });
const see = (d: ProjectDoc, items: ProposalItem[], look = real) => { const r = applyItems(d, items, look, 'user', AT); expect(r.results.filter((x) => !x.ok)).toEqual([]); return impact(d, r.doc, look); }; const half = (d: ProjectDoc, items: ProposalItem[], pick: string[], decisions: Record<string, unknown> = {}, look = real) => torn(d, { source: 'client', items, decisions }, pick, look, 'user', AT);
const bus = () => talkItems(talk(deck(), real, 'U1', 'DS2', 'i2c'));

describe('the effect of a proposal on the circuit', () => {
  it('says which pins, nets and interfaces a wire touches, and that two grounds become one', () => {
    const x = see(deck(), bus()); expect(x.wires.map((w) => [w.how, w.title])).toEqual([['new', 'U1 GND.1 to DS2 GND'], ['new', 'U1 GP2 to DS2 Data'], ['new', 'U1 GP3 to DS2 Clk']]); expect(x.pins).toContainEqual({ pin: 'U1 GP2', was: 'no wire', now: 'on SDA' }); expect(x.nets.find((n) => n.how === 'joined')!.says).toBe('GND_AUX and GND_PI become one net'); expect(x.nets.filter((n) => n.how === 'grows').map((n) => n.name)).toEqual(['SCL', 'SDA']);
    expect(x.interfaces).toHaveLength(1); expect(x.interfaces[0]!.title).toBe('I2C: DS2, U1, U2'); expect(x.parts.map((p) => [p.ref, p.how, p.says])).toEqual([['U1', 'wires only', '3 wires change'], ['DS2', 'wires only', '3 wires change']]); expect(x.supplies).toEqual([]);
  });
  it('lists what is still unknown about the touched parts, and marks what is new', () => { const x = see(deck(), bus()); expect(x.unknowns.length).toBeGreaterThan(2); expect(x.unknowns.every((u) => !u.fresh)).toBe(true); });
  it('names the missing ground as something that has to be added', () => { const d = deck(); const x = see(d, [it0('a', { op: 'connection.remove', id: 'w2' })]); expect(x.nets).toEqual([{ name: 'GND_PI', how: 'gone', says: 'Joined DS1 GND (black), U1 GND.1 before', plus: [], minus: ['DS1 GND (black)', 'U1 GND.1'] }]); expect(x.asks[0]).toMatchObject({ title: 'DS1 has no ground connection', fresh: true }); expect(x.asks[0]!.action).toContain('ground'); });
  it('a wire in the middle of a net splits it', () => { const d = design({ parts: ['U1=mcu3@r3', 'U2=mcu3@r3', 'U3=mcu3@r3', 'U4=mcu3@r3'], wires: ['U1.GND-U2.GND:ground/G', 'U2.GND-U3.GND:ground/G', 'U3.GND-U4.GND:ground/G'] }); const x = see(d, [it0('a', { op: 'connection.remove', id: d.connections[1]!.id })], made); expect(x.nets.map((n) => n.how)).toEqual(['shrinks', 'split']); });
  it('one pin that moves to another ground does not join the two grounds', () => { const d = deck(); const old = d.connections.find((c) => c.from.pin === 'GND.1' && c.to.ref === 'DS2')!; const x = see(d, [it0('a', { op: 'connection.remove', id: old.id }), wire('b', 'U1.GND.1', 'DS2.GND', 'ground')]); expect(x.nets.map((n) => [n.name, n.how, n.says])).toEqual([['GND_AUX', 'shrinks', 'DS2 GND left'], ['GND_PI', 'grows', 'DS2 GND joined']]); });
  it('shows a supply before and after, with the gap still in it', () => { const d = deck(); const x = see(d, [it0('a', { op: 'part.reject', ref: 'DS1' })]); expect(x.parts.find((p) => p.ref === 'DS1')).toMatchObject({ how: 'gone' }); expect(x.supplies.length).toBeGreaterThan(0); expect(x.supplies.map((s) => `${s.was} ${s.now}`).join()).toMatch(/without|unknown/); });
  it('says so when a proposal has nothing to do with electronics', () => { const x = see(deck(), [it0('a', { op: 'question.add', text: 'How long is the cable?' })]); expect(x.electrical).toBe(false); });
  it('works out the same for the same input, and changes neither side', () => { const d = deck(); const b = applyItems(d, bus(), real, 'user', AT).doc; const s = JSON.stringify([d, b]); expect(impact(d, b, real)).toEqual(impact(d, b, real)); expect(JSON.stringify([d, b])).toBe(s); });
});

describe('a choice from a proposal', () => {
  it('without its ground is refused, and names what belongs to it', () => { const t = half(deck(), bus(), ['d2', 'd3'])!; expect(t.missing).toEqual(['d1']); expect(t.lost).toBe(false); expect(t.says).toMatch(/half finished: .*ground.*One more change belongs to it: new connection/i); });
  it('with everything that belongs to it is accepted', () => { expect(half(deck(), bus(), ['d1', 'd2', 'd3'])).toBeNull(); expect(half(deck(), bus(), ['d1'])).toBeNull(); });
  it('cannot be finished any more when the rest was rejected', () => { const t = half(deck(), bus(), ['d2', 'd3'], { d1: 'rejected' })!; expect(t.lost).toBe(true); expect(t.says).toContain('ask for the change again'); });
  it('is not refused for a problem that the whole proposal has as well, or that was there before', () => { const items = [wire('a', 'U2.IO25', 'U1.GP17', 'gpio'), it0('b', { op: 'question.add', text: 'Is this right?' })]; expect(half(deck(), items, ['a'])).toBeNull(); const two = [...items.slice(0, 1), wire('c', 'U2.IO26', 'U1.GP27', 'gpio')]; expect(half(deck(), two, ['a'])).toBeNull(); });
  it('of removals may not leave a part without its ground', () => { const d = deck(); const items = [it0('a', { op: 'connection.remove', id: 'w2' }), it0('b', { op: 'part.reject', ref: 'DS1' })]; const t = half(d, items, ['a']); expect(t?.missing).toContain('b'); });
  it('is decided quickly, also with many items', () => { const items = Array.from({ length: 40 }, (_, i) => it0(`q${i}`, { op: 'rail.add', id: `x${i}`, name: `Rail ${i}`, volts: 3.3, sourceRef: 'U1' })); const l = [...bus(), ...items]; const t0 = performance.now(); expect(half(deck(), l, ['d2', 'd3'])).not.toBeNull(); expect(performance.now() - t0).toBeLessThan(3000); });
});

describe('proposals in the store', () => {
  const lab = (doc: ProjectDoc) => { const e = engine(); const p = e.store.createProject(doc, { origin: 'test' }); const make = (items: ProposalItem[]) => e.store.addProposal(p.id, { title: 'Wires', reason: 'Asked for', items }, { source: 'client', author: 'codex', actor: 'codex' as never }); return { e, p, make }; };
  it('refuses half of one, changes nothing, and takes all of it as one step that can be undone', () => {
    const { e, p, make } = lab(deck()); const pr = make(bus()); const v = e.store.project(p.id); expect(e.preview(p.id, pr.id, ['d2', 'd3']).torn!.missing).toEqual(['d1']); expect(() => e.decide(p.id, pr.id, v.version, ['d2', 'd3'], [])).toThrow(/half finished.*Nothing was changed/); expect(e.store.project(p.id)).toEqual(v); expect(e.store.proposal(p.id, pr.id).decisions).toEqual({});
    const look = e.preview(p.id, pr.id); expect(look.torn).toBeNull(); expect(look.impact!.electrical).toBe(true); expect(look.then!.connections).toHaveLength(21); expect(() => e.decide(p.id, pr.id, v.version, ['d1', 'd2', 'd3'], [], look.stops.map((s) => s.key))).not.toThrow(); expect(e.store.project(p.id).doc.connections).toHaveLength(21); e.store.undo(p.id, e.store.project(p.id).version); expect(e.store.project(p.id).doc.connections).toHaveLength(18);
  });
  it('rejecting a part is always possible, and then the rest cannot be accepted by itself', () => { const { e, p, make } = lab(deck()); const pr = make(bus()); const v = e.store.project(p.id).version; e.decide(p.id, pr.id, v, [], ['d1']); expect(() => e.decide(p.id, pr.id, v, ['d2', 'd3'], [])).toThrow(/ask for the change again/); });
  it('names the results that would be out of date, and marks them afterwards', async () => {
    const { e, p, make } = lab(plantWatch(parts)); const v = e.store.project(p.id); await e.validate(p.id); const l = lift(v.doc, e.store.lookup, {}); expect(l.missing).toEqual([]); await e.circuit(p.id, asCircuit(l, { id: 'c1', name: 'The wiring', version: v.version }));
    const r1 = v.doc.connections.find((c) => [c.from.ref, c.to.ref].includes('R1'))!; const pr = make([it0('a', { op: 'connection.remove', id: r1.id })]); const look = e.preview(p.id, pr.id); expect(look.lapses.map((x) => x.why).join()).toContain('wiring it was taken from'); expect(look.lapses.map((x) => x.title)).toContain('The wiring');
    e.decide(p.id, pr.id, v.version, ['a'], [], look.stops.map((s) => s.key)); expect(e.evidenceRows(e.store.project(p.id)).find((x) => x.title === 'The wiring')!.now).toBe('changed');
  });
  it('leaves results alone that the change does not touch', async () => { const { e, p, make } = lab(plantWatch(parts)); await e.validate(p.id); const pr = make([it0('a', { op: 'question.add', text: 'How long is the cable?' })]); const look = e.preview(p.id, pr.id); expect(look.lapses).toEqual([]); expect(look.impact).toBeNull(); expect(look.then).toBeNull(); });
});
