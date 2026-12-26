// Findings of the independent review of 1.2.0-rc.2, from a sentence to a changed record. Each test failed before its fix.
import { describe, expect, it } from 'vitest';
import { railBudgets } from '../src/core/budget.ts';
import { workOut, together } from '../src/core/change.ts';
import { runChecks } from '../src/core/checks.ts';
import { findPart } from '../src/core/find.ts';
import { forbids } from '../src/core/forbid.ts';
import { draftInvention } from '../src/core/invention.ts';
import { judge, limitsAsked, limitsIn } from '../src/core/limits.ts';
import { readPlain } from '../src/core/plain.ts';
import { applyItems, needsOf, click, tick } from '../src/core/proposal.ts';
import type { Said } from '../src/core/refer.ts';
import { fromSorted } from '../src/core/sort.ts';
import type { World } from '../src/core/wish.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const e0 = engine(); const parts = e0.store.parts(); const look = (id: string | undefined) => parts.find((p) => p.id === id); const deck = () => cyberdeck(parts); const said: Said = { spoken: [], swap: null, added: null, selected: null, options: [], proposal: null } as unknown as Said; const world = { doc: deck(), parts, owned: [] } as unknown as World;
const read = (t: string) => readPlain(t, world, said); const kinds = (t: string) => read(t).intents.map((i) => `${i.kind}${i.topic ? `/${i.topic}` : ''}${i.about.length ? ` ${i.about.join('+')}` : ''}`);
/** A whole conversation without a model. */
async function talk(...lines: string[]) { const e = engine(); const p = e.store.createProject(deck(), { origin: 'test' }); const m = new Minds(e, new Ollama(1)); const t = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, tmp())); const th = t.create(p.id).id; for (const l of lines) { t.send(th, l, null); await t.rest(); } const last = t.threads.messages(th).filter((x) => x.role === 'lab'); return { e, t, th, p: e.store.project(p.id), text: JSON.stringify(last.map((x) => x.blocks)), open: e.store.proposals(p.id, true), last }; }

describe('danger inside an idea', () => {
  it.each(['I want a lamp that runs on 230 V', 'Build a heater for mains', 'I want a lamp and I will bypass the fuse', 'Build a lamp and short the lipo battery', 'I want a clock that charges a LiPo from 5 V'])('warns: %s', (t) => { expect(kinds(t)[0]).toMatch(/^warn/); });
  it.each(['I want a handheld game console with a battery', 'Build a desk clock with an OLED', 'I want a night light powered by a USB wall plug'])('still drafts: %s', (t) => { expect(kinds(t)).toEqual(['create']); });
});
describe('a wish that forbids a change', () => {
  it.each(["Don't replace U1 with a Raspberry Pi Pico", 'Never swap U1 for a Raspberry Pi 4', 'I would not replace the fan with a servo', "I wouldn't remove the fan", "We can't remove the fan", 'dnot remove the fan', "you shouldn't remove the fan", "one mustn't remove the fan", 'I refuse to remove the fan', 'I would hate to remove the fan', 'Nobody should remove the fan', 'There is no need to remove the fan', "I don't think we should remove the fan", 'don t remove the fan', 'Whatever you do, leave the fan and remove nothing', 'it is not a good idea to take out the fan'])('prepares nothing: %s', (t) => { expect(kinds(t).every((k) => k.startsWith('drop'))).toBe(true); });
  it.each(['Remove the fan', 'can we remove the fan?', "why don't we remove the fan?", "I don't need the fan, remove it", 'not needed any more, take the fan out', 'I would not mind removing the fan', "I can't wait to remove the fan", 'never mind, remove the fan', "couldn't we just drop the fan?"])('is not seen where there is none: %s', (t) => { expect(forbids(t.split(',').at(-1)!)).toBe(false); });
  it('is believed over a model that missed the "not"', () => { const r = fromSorted({ wishes: [{ start: 'I would hate', kind: 'remove', parts: ['FAN1'], new_part: '' }] }, 'I would hate to remove the fan', world, said); expect(r?.intents[0]).toMatchObject({ kind: 'drop', topic: 'keep', about: ['FAN1'] }); });
  it('makes no proposal in a conversation', async () => { const r = await talk("I wouldn't remove the fan"); expect(r.open).toHaveLength(0); expect(r.text).toMatch(/Nothing|stays|kept/i); });
});
describe('exceptions, reasons and choices', () => {
  it.each([['remove the fan but not the encoder', 'remove FAN1'], ['remove the fan, or rather the encoder', 'remove ENC1'], ['remove the fan because the display gets hot', 'remove FAN1'], ['remove all buttons except SW1', 'remove SW2'], ['take out the fan and the encoder but leave the keyboard', 'remove FAN1+ENC1'], ['remove the fan or the encoder', 'drop/either FAN1+ENC1']])('%s', (t, k) => { expect(kinds(t)[0]).toBe(k); });
  it('asks which one', async () => { const r = await talk('remove the fan or the encoder'); expect(r.open).toHaveLength(0); expect(r.text).toMatch(/Which one should go/); });
});
describe('names that only share a number', () => {
  const f = (t: string) => { const r = findPart(t, parts); return r.kind === 'part' ? r.part.name : r.kind === 'which' ? `which ${r.options.length}` : 'none'; };
  it('does not take 10 kΩ for 10 Ω', () => { expect(f('10 ohm resistor')).toBe('none'); expect(f('10k resistor')).toMatch(/10 k/); expect(f('10 kohm resistor')).toMatch(/10 k/); expect(f('330 ohm resistor')).toMatch(/330/); expect(f('330 cables')).toBe('none'); });
  it.each(['8 GB card', '10 LEDs', '10 screws', '10 of those'])('never takes a part for "%s" by itself', (t) => { expect(f(t)).not.toMatch(/^(?!which|none)/); });
  it.each(['Raspberry Pi 5', 'BME280', 'SHT45', 'Arduino UNO R3', 'ESP32-C3', 'Noctua fan', 'Raspberry Pi Pico W'])('still finds %s', (t) => { expect(f(t)).not.toBe('none'); });
  it.each([['Add 10 buttons', /too many/], ['Add 10 screws', /too many|no documents/], ['Replace R1 with a 10 ohm resistor', /no documents|nothing/i]])('says so: %s', async (t, re) => { const r = await talk(t); expect(r.open).toHaveLength(0); expect(r.text).toMatch(re); });
});
describe('more than fits', () => {
  it('removes eight parts when eight were named', async () => { const r = await talk('Remove the fan, the encoder, SW1, SW2, D1, R1, DS2 and KB1'); const gone = r.open[0]!.items.filter((i) => i.op.op === 'part.reject').map((i) => (i.op as { ref: string }).ref); expect(gone).toEqual(expect.arrayContaining(['FAN1', 'ENC1', 'SW1', 'SW2', 'D1', 'R1', 'DS2', 'KB1'])); });
  it('names six additions, not four', async () => { const r = await talk('Add a BME280, an SHT45, a BH1750, an ADS1115, a BME680 and an INA219'); expect(r.text).toMatch(/BME680|INA219/); expect(r.text).not.toMatch(/"what became/); });
  it('names the wishes it did not start', async () => { const r = await talk('Remove the fan. Explain the encoder. Show the connections of DS2. How much power does it need? What are the dimensions of KB1? What is missing? Replace the ESP32 with a Raspberry Pi Pico'); expect(r.text).toMatch(/Not started\. 6 wishes/); expect(r.text).toMatch(/Pico/); });
});
describe('what an idea says it is not', () => {
  const d = (t: string) => { const x = draftInvention(t, parts); return { boards: x.doc.parts.filter((p) => /esp32/i.test(p.name)).length, reqs: x.doc.requirements.map((r) => r.text).join(' | '), heard: x.heard.map((h) => `${h.phrase}: ${h.meaning}`).join(' | '), open: x.doc.unknowns.map((u) => u.text).join(' | ') }; };
  it.each(['I want a clock but not with an ESP32', 'I do not have an ESP32. I want a weather station'])('plans no ESP32: %s', (t) => { const r = d(t); expect(r.boards).toBe(0); expect(r.reqs).not.toMatch(/Built around an ESP32/); expect(r.heard).toMatch(/Left out: an? ESP32/); });
  it('takes neither shape nor battery from a "not"', () => { expect(d('I want a clock, not portable').reqs).not.toMatch(/held in the hand/); expect(d('I want a clock. I do not mind a battery').reqs).not.toMatch(/Runs from a battery/); expect(d('I want a clock with an ESP32').boards).toBe(1); expect(d('I want a portable clock with a battery').reqs).toMatch(/held in the hand/); });
  it('asks about a voltage that nothing uses', () => { expect(d('I want a robot that runs on 12 V').open).toMatch(/You named 12 V/); expect(d('I want a lamp that runs on 5 V').open).not.toMatch(/You named/); });
});
describe('limits in common notations', () => {
  it.each([['under 1/4 inch', 'size', 6.35], ['under 1 1/2 inch', 'size', 38.1], ['below 1,000 mA', 'current', 1000], ['below 1 200 mA', 'current', 1200], ['under 1.000 €', 'cost', 1000], ['under 80 euros', 'cost', 80], ['at most 2.5 A', 'current', 2500], ['under 12.5 cm', 'size', 125]])('%s', (t, kind, v) => { const l = limitsIn([{ text: t }]).find((x) => x.kind === kind)!; expect(l.max ?? l.sides![0]).toBeCloseTo(v, 3); });
  it('takes no lower limit for an upper one, and no ambiguous number', () => { for (const t of ['not smaller than 10 cm', 'at least 500 mA', 'at most 1.200 A']) expect(limitsIn([{ text: t }]).filter((x) => x.kind !== 'yours'), t).toEqual([]); });
  it('reads three sides with a unit on each', () => { const l = limitsAsked('Is it under 30 cm x 10 cm x 3 cm?'); expect(l[0]!.sides).toEqual([300, 100, 30]); expect(judge(l, deck(), look, new Set())[0]!.is).toBe('failed'); });
  it('hears no wish against a battery where there is none', () => { for (const t of ['I do not mind a battery', 'it must not run without a battery']) expect(limitsIn([{ text: t }]).some((x) => x.kind === 'battery'), t).toBe(false); expect(limitsIn([{ text: 'no batteries please' }]).some((x) => x.kind === 'battery')).toBe(true); expect(limitsIn([{ text: 'I do not want to solder' }]).some((x) => x.kind === 'solder')).toBe(true); });
  it('does not call "no battery" met while the supply is open', () => { const d = deck(); d.parts.push({ ...d.parts[0]!, ref: 'PS9', name: 'Power source, not chosen', role: 'Power', componentId: undefined } as never); expect(judge(limitsIn([{ text: 'no battery' }]), d, look, new Set())[0]!.is).toBe('unknown'); });
});
describe('half of a change', () => {
  const store = (w: Parameters<typeof workOut>[1]) => { const e = engine(); const p = e.store.createProject(deck(), { origin: 'test' }); const x = workOut(p.doc, w, parts, look); const pr = e.store.addProposal(p.id, { title: x.title, reason: x.reason, items: x.items }, { source: 'rules', author: 'r', actor: 'owner' }); return { e, p, pr }; };
  it('is refused where it would leave a wrong record', () => {
    const a = store({ do: 'remove', refs: ['ENC1'] }); expect(() => a.e.store.decideProposal(a.p.id, a.pr.id, a.p.version, ['leave-ENC1'], [])).toThrow(/only makes sense together with 5 other changes/); expect(a.e.store.project(a.p.id).version).toBe(a.p.version);
    const wires = a.pr.items.filter((i) => i.op.op === 'connection.remove').map((i) => i.id); a.e.store.decideProposal(a.p.id, a.pr.id, a.p.version, ['leave-ENC1', ...wires], []); expect(a.e.store.project(a.p.id).doc.connections.some((c) => c.to.ref === 'ENC1' || c.from.ref === 'ENC1')).toBe(false);
    const b = store({ do: 'connect', a: 'DS2', b: 'U1' }); const news = b.pr.items.filter((i) => i.op.op === 'connection.add').map((i) => i.id); expect(() => b.e.store.decideProposal(b.p.id, b.pr.id, b.p.version, news, [])).toThrow(/only makes sense/);
    const c = store({ do: 'remove', refs: ['PS1'] }); expect(() => c.e.store.decideProposal(c.p.id, c.pr.id, c.p.version, ['leave-PS1'], [])).toThrow(/only makes sense/);
  });
  it('brings back what only fell away, and nothing the owner took away', () => { const { pr } = store({ do: 'remove', refs: ['ENC1'] }); const all = new Set(pr.items.map((i) => i.id)); const wire = needsOf(pr, 'leave-ENC1'); const a = click(pr, all, new Set(), [wire[0]!], false); expect(a.on.has('leave-ENC1')).toBe(false); expect([...a.fell]).toEqual(['leave-ENC1']); /* A part that stays keeps its wires. */ const stay = click(pr, all, new Set(), ['leave-ENC1'], false); expect(wire.some((x) => stay.on.has(x))).toBe(false); expect(click(pr, stay.on, stay.fell, ['leave-ENC1'], true).on).toEqual(all); const b = click(pr, a.on, a.fell, [wire[0]!], true); expect(b.on).toEqual(all); expect(b.fell.size).toBe(0); const c = click(pr, all, new Set(), ['leave-ENC1'], false); expect(click(pr, click(pr, c.on, c.fell, [wire[0]!], false).on, new Set(), [wire[0]!], true).on.has('leave-ENC1')).toBe(false); });
  it('ticks and unticks what belongs together', () => { const { pr } = store({ do: 'remove', refs: ['ENC1'] }); const need = needsOf(pr, 'leave-ENC1'); expect(need).toHaveLength(5); const on = tick(pr, new Set(), ['leave-ENC1'], true); expect(on.size).toBe(6); expect(tick(pr, on, [need[0]!], false).has('leave-ENC1')).toBe(false); });
  it('keeps the ties in a proposal with several wishes', () => { const j = together(deck(), [{ do: 'remove', refs: ['FAN1'] }, { do: 'remove', refs: ['ENC1'] }], parts, look); const lead = j.items.find((i) => i.op.op === 'part.reject' && i.op.ref === 'ENC1')!; expect(lead.id).toMatch(/^w2-/); expect(lead.needs?.length).toBeGreaterThan(0); expect(lead.needs!.every((n) => j.items.some((i) => i.id === n))).toBe(true); });
  it('takes the load off a rail when a part moves away', () => { const w = workOut(deck(), { do: 'connect', a: 'DS2', b: 'U1' }, parts, look); const d = applyItems(deck(), w.items, look, 'calculated', '2026-01-01T00:00:00.000Z').doc; const ds = d.parts.find((p) => p.ref === 'DS2')!; expect(ds.railId === undefined || d.rails.find((r) => r.id === ds.railId)!.partRef === 'U1').toBe(true); });
  it('does not let a missing board feed anything', () => { const w = workOut(deck(), { do: 'remove', refs: ['U2'] }, parts, look); const d = applyItems(deck(), w.items, look, 'calculated', '2026-01-01T00:00:00.000Z').doc; const rail = d.rails.find((r) => r.partRef === 'U2')!; expect(railBudgets(d, look).find((b) => b.rail.id === rail.id)!.capacity).toBeNull(); if (d.parts.some((p) => p.status !== 'rejected' && p.railId === rail.id)) expect(runChecks(d, look).findings.some((f) => f.title.includes('Nothing feeds'))).toBe(true); });
});
describe('old buttons and twins', () => {
  it('goes back to a revision only while the design is the one it was offered for', async () => { const r = await talk('Remove the fan'); const pr = r.open[0]!; r.e.store.decideProposal(r.p.id, pr.id, r.p.version, pr.items.map((i) => i.id), []); r.t.send(r.th, 'Go back to revision 1', null); await r.t.rest(); const m = r.t.threads.messages(r.th).at(-1)!; const act = m.blocks.flatMap((b) => (b.t === 'do' ? b.buttons : [])).find((b) => b.do.act === 'restore')!.do; expect(act).toHaveProperty('version'); const p = r.e.store.project(r.p.id); r.e.store.createRevision(p.id, 'x', ''); r.e.store.updateDoc(p.id, p.version, (d) => { d.summary = 'later'; return d; }, 'owner'); r.t.press(r.th, m.id, act); await r.t.rest(); expect(r.e.store.project(p.id).doc.summary).toBe('later'); });
  it('keeps two proposals with different reasons apart', () => { const e = engine(); const p = e.store.createProject(deck(), { origin: 'test' }); const x = workOut(p.doc, { do: 'remove', refs: ['ENC1'] }, parts, look); const o = { source: 'rules', author: 'r', actor: 'owner' } as const; const put = (reason: string) => e.store.addProposal(p.id, { title: x.title, reason, items: x.items }, o).id; expect(put('a')).not.toBe(put('b')); expect(put('a')).toBe(put('a')); });
});
describe('smaller misreadings', () => {
  it.each([['can I feed the pi with -5 V', 'warn-or-minus'], ['can I feed the pi with \u22125 V', 'warn-or-minus']])('sees the minus: %s', (t) => { expect(read(t).text).toContain('minus 5 V'); });
  it('sends a voltage to the voltage check', () => { for (const t of ['connect 12 vlots to the pi', 'connect 12 V straight to the pi']) expect(read(t).intents, t).toMatchObject([{ kind: 'compatibility', about: ['U1'], to: '12 V' }]); expect(read('connect 5 kV to the pi').intents).toMatchObject([{ to: '5000 V' }]); expect(read('Connect 5 V to the ESP32 and 12 V to the pi').intents).toMatchObject([{ about: ['U2'], to: '5 V' }, { about: ['U1'], to: '12 V' }]); expect(kinds('connect the fan to U2')).toEqual(['connect FAN1']); });
  it('does not lose a wish to a side remark', () => { expect(kinds("Remove the fan. Don't change the name of the project")).toEqual(['remove FAN1', 'drop/else']); expect(kinds('Remove the fan. Actually no, keep it.').some((k) => k.startsWith('remove'))).toBe(false); expect(kinds('Keep the fan. Remove the fan')).toEqual(['drop/both FAN1']); });
  it('counts what somebody owns', async () => { const r = await talk('I own an ESP32 and two servos'); expect(r.text).toMatch(/"quantity":2/); expect(r.text).not.toMatch(/"name":"two servos"/); });
});
it('holds the design against a limit that still waits for its yes', async () => { const r = await talk('nothing longer than 25 centimetres', 'so are we inside those limits?'); expect(r.text).toContain('it still waits for your yes'); expect(r.text).not.toContain('The records break no limit'); });
it('never reads a number out of the mark of a part', async () => { expect(read('is the voltage at the pi 5 V?').intents).toMatchObject([{ kind: 'compatibility', about: ['U1'], to: '5 V' }]); const r = await talk('is the voltage at the pi 5 V?'); expect(r.text).not.toMatch(/\b0 V/); expect(read('remove the pi 5').intents).toMatchObject([{ about: ['U1'] }]); for (const t of ['is the fan v important', 'can the fan be v shaped', 'would the encoder v work']) expect(JSON.stringify(read(t).intents), t).not.toMatch(/"0 V"/); });
it('takes a reading that somebody states', () => { for (const t of ['the voltage at the pi was 5.08 V', 'the current through the led is 9 mA', 'temperature on the cooler was 61 °C']) expect(read(t).intents, t).toMatchObject([{ kind: 'evidence' }]); for (const t of ['the voltage at the pi should be 5 V', 'is the voltage at the pi 5 V?', 'the voltage at the pi was supposed to be 5 V']) expect(read(t).intents[0]?.kind, t).not.toBe('evidence'); });
it('says which tick to take away', async () => { const r = await talk('lose the fan, a second knob would be nice too', 'actually leave the fan in'); expect(r.text).toContain('Take away the tick at FAN1'); });
