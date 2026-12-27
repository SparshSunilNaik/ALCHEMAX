import { describe, expect, it } from 'vitest';
import { changeWire, draftTitle, drawWire, dropWire, goals, saidOfMost, signalBetween } from '../src/core/connect.ts';
import { emptyDoc } from '../src/core/project.ts';
import { applyItems, FirstProposalInput, ProposalInput, type ProposalItem } from '../src/core/proposal.ts';
import { pinsOf } from '../src/core/wiring.ts';
import { design, engine, lookup } from './kit.ts';

const base = () => design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3', 'U3=mcu5@r5'], wires: ['U1.GND-U2.GND:ground', 'U2.GND-U3.GND:ground'] });
const names = (ref: string) => pinsOf(base().parts.find((p) => p.ref === ref)!, lookup).pins;

describe('the pins a wire could go to', () => {
  const list = (from: { ref: string; pin: string }, ref: string) => goals(base(), lookup, from, ref);
  it('every pin of the part is there once, and nothing is written into the design', () => { const d = base(); const n = JSON.stringify(d); const l = goals(d, lookup, { ref: 'U1', pin: 'IO1' }, 'U2'); expect(l.map((g) => g.pin.name).sort()).toEqual(names('U2').map((p) => p.name).sort()); expect(JSON.stringify(d)).toBe(n); });
  it('ground goes to ground first, and joined pins say so', () => { const l = list({ ref: 'U1', pin: 'GND' }, 'U2'); expect(l.at(-1)).toMatchObject({ joined: true, why: ['They are on the same net already.'] }); expect(l.at(-1)!.pin.name).toBe('GND'); });
  it('what does not belong together comes last, and a confirmed incompatibility never comes first', () => { const l = list({ ref: 'U1', pin: 'IO1' }, 'U3'); const five = l.find((g) => g.pin.name === '5V')!; expect(five.kind).toBe('incompatible'); expect(l[0]!.kind === 'incompatible' && l.some((g) => !g.joined && g.rank < 2 && g.kind !== 'incompatible')).toBe(false); expect(l.findIndex((g) => g.rank === 2)).toBeGreaterThan(l.findIndex((g) => g.rank < 2)); });
  it('a fact that is missing is named, and no pin is called safe', () => { const d = design({ parts: ['U1=mcu3@r3', 'U4=mystery'], wires: ['U1.GND-U4.GND:ground'] }); const g = goals(d, lookup, { ref: 'U1', pin: 'IO1' }, 'U4').find((x) => x.pin.name === 'OUT')!; expect(g.kind).toBe('missing'); expect(g.why.length).toBeGreaterThan(0); });
  it('a missing ground is said once for all signal pins', () => { const d = design({ parts: ['U1=mcu3@r3', 'U2=i2cdev@r3'] }); expect(saidOfMost(goals(d, lookup, { ref: 'U1', pin: 'IO1' }, 'U2')).join()).toMatch(/ground/); });
  it('an unknown part or pin gives no list and no crash', () => { expect(list({ ref: 'U9', pin: 'X' }, 'U2')).toEqual([]); expect(list({ ref: 'U1', pin: 'IO1' }, 'U9')).toEqual([]); expect(() => list({ ref: 'U1', pin: 'NOPE' }, 'U2')).not.toThrow(); });
  it('the name of the signal needs both pins, or one that can do nothing else', () => { const p = (fns: string[]) => ({ name: 'x', role: 'signal', fns }) as never; expect(signalBetween(p(['i2c-sda']), p(['gpio', 'adc', 'pwm']))).toBe('i2c'); expect(signalBetween(p(['gpio', 'spi-cs']), p(['gpio', 'pwm']))).toBe('gpio'); expect(signalBetween(p(['gpio', 'spi-cs']), p(['gpio', 'spi-cs']))).toBe('spi'); });
});

describe('a drawing', () => {
  const a = { ref: 'U1', pin: 'IO1' }; const b = { ref: 'U2', pin: 'SDA' };
  it('steps that take each other back leave nothing', () => { const d = base(); const w = d.connections[0]!; let l = drawWire([], d, lookup, a, b).items; expect(l).toHaveLength(1); expect(drawWire(l, d, lookup, b, a).note).toMatch(/already/); l = dropWire(l, l[0]!.id); expect(l).toEqual([]); l = dropWire([], w.id); expect(dropWire(l, w.id)).toHaveLength(1); expect(drawWire(l, d, lookup, w.from, w.to)).toMatchObject({ items: [], note: 'The wire stays after all.' }); expect(drawWire([], d, lookup, w.from, w.to).items).toEqual([]); expect(drawWire([], d, lookup, a, a).items).toEqual([]); });
  it('a change that is taken back is no change, and removing a wire drops its change', () => { const d = base(); const w = d.connections[0]!; let l = changeWire([], d, w.id, { net: 'COMMON' }); expect(l).toMatchObject([{ op: { op: 'connection.set', net: 'COMMON' } }]); l = changeWire(l, d, w.id, { note: 'black' }); expect(l).toHaveLength(1); expect(draftTitle(l)).toBe('1 changed wire'); expect(dropWire(l, w.id).map((i) => i.op.op)).toEqual(['connection.remove']); l = changeWire(l, d, w.id, { net: w.net ?? '' }); expect(changeWire(l, d, w.id, { note: '' })).toEqual([]); });
  it('a drawn wire is changed in place', () => { const d = base(); const l = drawWire([], d, lookup, a, b).items; expect(changeWire(l, d, l[0]!.id, { net: 'SDA', signal: 'i2c' })).toMatchObject([{ op: { op: 'connection.add', net: 'SDA', signal: 'i2c' } }]); });
  it('changing a wire takes its reviewed mark away', () => { const d = base(); d.connections[0]!.status = 'reviewed'; const r = applyItems(d, changeWire([], d, d.connections[0]!.id, { signal: 'other' }), lookup, 'user', ''); expect(r.results[0]!.ok).toBe(true); expect(r.doc.connections[0]).toMatchObject({ signal: 'other', status: 'provisional' }); });
});

describe('from the drawing into the design', () => {
  let e: ReturnType<typeof engine>;
  const make = () => { e = engine(); const p = e.store.createProject(emptyDoc('Drawn'), { origin: 'test' }); const d = base(); for (const id of ['mcu3', 'i2cdev', 'mcu5']) e.store.saveUserPart({ ...lookup(id)!, id: `own-${id}` }); e.store.updateDoc(p.id, null, (x) => ({ ...x, rails: d.rails, parts: d.parts.map((q) => ({ ...q, componentId: `own-${q.componentId}` })), connections: d.connections })); return p.id; };
  const propose = (id: string, items: ProposalItem[]) => e.store.addProposal(id, { title: 'Wiring', items }, { source: 'owner', author: '', actor: 'owner' });
  it('proposing changes nothing, accepting makes a revision, and undo takes it back', () => { const id = make(); const d = e.store.project(id).doc; const p = propose(id, drawWire([], d, e.store.lookup, { ref: 'U1', pin: 'IO1' }, { ref: 'U2', pin: 'SDA' }).items); expect(e.store.project(id).doc.connections).toHaveLength(2); const before = e.store.revisions(id).length; e.decide(id, p.id, e.store.project(id).version, p.items.map((i) => i.id), []); expect(e.store.project(id).doc.connections).toHaveLength(3); expect(e.store.revisions(id).length).toBe(before + 1); expect(e.store.project(id).doc.connections[2]).toMatchObject({ status: 'provisional', basis: 'user' }); e.store.undo(id, e.store.project(id).version, false); expect(e.store.project(id).doc.connections).toHaveLength(2); });
  it('a drawing against an older design is noticed', () => { const id = make(); const d = e.store.project(id).doc; const w = d.connections[0]!; const p = propose(id, changeWire([], d, w.id, { net: 'BLACK' })); e.store.updateDoc(id, null, (x) => ({ ...x, connections: x.connections.map((c) => (c.id === w.id ? { ...c, signal: 'other' as const } : c)) })); expect(e.store.outdated(e.store.project(id), e.store.proposal(id, p.id)).size).toBe(1); });
  it('removing and changing the same wire is refused', () => { const id = make(); const w = e.store.project(id).doc.connections[0]!; expect(() => propose(id, [{ id: 'a', why: '', op: { op: 'connection.remove', id: w.id } }, { id: 'b', why: '', op: { op: 'connection.set', id: w.id, net: 'X' } }])).toThrow(/contradicts/); });
  it('the first tool for AI clients does not know the new operation', () => { const x = { title: 't', items: [{ id: 'a', op: { op: 'connection.set', id: 'w1', net: 'X' } }] }; expect(ProposalInput.safeParse(x).success).toBe(true); expect(FirstProposalInput.safeParse(x).success).toBe(false); });
});
