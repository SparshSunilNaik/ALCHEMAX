// The workbenches in the conversation: firmware, fabrication and the bench answer their own sentences, and what they prepare is a proposal that waits.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { engine, tmp } from './kit.ts';
import { sensorBox } from '../src/core/mechexamples.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function say(s: string, setup?: ((e: ReturnType<typeof engine>, id: string) => Promise<void> | void) | null, box = false) {
  const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(box ? sensorBox() : example('temperature', e.store.parts()), { origin: 'test' }); await setup?.(e, p.id); const before = JSON.stringify(e.store.project(p.id).doc); const t = talk.create(p.id); talk.send(t.id, s, null); await talk.rest();
  const blocks = talk.threads.messages(t.id).slice(1).flatMap((m) => m.blocks) as Any[]; const b = blocks.find((x) => x.t === 'proposal'); const pr = b ? e.store.proposals(p.id).find((x) => x.id === b.id)! : null;
  return { ops: pr ? pr.items.map((i) => (i.op.op === 'lab.do' || i.op.op === 'fab.do' || i.op.op === 'mech.do' ? `${i.op.op}:${i.op.do.do}` : i.op.op)) : [], status: pr?.status ?? null, text: blocks.map((x) => x.text ?? '').join(' '), all: JSON.stringify(blocks), allOps: e.store.proposals(p.id).flatMap((q) => q.items.map((i) => (i.op.op === 'lab.do' || i.op.op === 'fab.do' || i.op.op === 'mech.do' ? `${i.op.op}:${i.op.do.do}` : i.op.op))), same: JSON.stringify(e.store.project(p.id).doc) === before };
}
describe('the workbenches in the conversation', () => {
  it.each([
    ['Prepare a bill of materials and assembly guide', ['step.add'], /At least INR 0\.00, with 7 prices unknown/],
    ['Plan a test of the 3.3 V rail', ['lab.do:plan.add'], /ALCHEMAX switches nothing on and marks nothing as done/],
    ['Keep the enclosure below 250 millimetres wide', ['mech.do:limit.set'], /Every later change of the size is refused when it would pass this limit/],
  ])('%s: a proposal that waits, and a design that is unchanged', async (s, ops, re) => { const r = await say(s); expect([...new Set(r.ops)]).toEqual(ops); expect(r.status).toBe('open'); expect(r.text).toMatch(re); expect(r.same).toBe(true); });
  it.each([
    ['What do I still need to buy?', /Prices and stock are never looked up/],
    ['What should I measure first?', /ALCHEMAX measures nothing and cannot know that it is safe to switch on/],
    ['Which pins does the firmware use?', /IO19 \(PIN_LIMIT\): Button/],
    ['Make this cheaper without sacrificing the display', /I propose no change: the library has no prices/],
    ['Generate firmware for the design.', /The firmware of this design is not set up yet/],
    ['Print the enclosure in PETG', /no enclosure yet/],
    ['Make the enclosure 20 millimetres wider', /no enclosure yet/],
  ])('%s: an answer from the records, and nothing prepared', async (s, re) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(re); expect(r.same).toBe(true); });
  it('a program from the wiring arrives as files to review, once the firmware is set up', async () => { const r = await say('Generate firmware for the design.', async (e, id) => { await e.fwCreate(id, 'pio-arduino'); }); expect([...new Set(r.ops)]).toEqual(['firmware.file']); expect(r.status).toBe('open'); expect(r.same).toBe(true); });
  it.each(['Never ever make this case tinier, please', 'Do not make the lid removable', "Don't generate firmware for the design", 'Do not plan a test of the 3.3 V rail'])('%s: a refusal is no order for a workbench', async (s) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.same).toBe(true); });
  it('an enclosure around the parts whose size is on record, with what is unknown said', async () => { const r = await say('Create an enclosure with a removable lid.'); expect(r.ops).toContain('mech.do:lid.set'); expect(r.ops.filter((o) => o === 'mech.do:body.add').length).toBeGreaterThan(3); expect(r.text).toMatch(/Nothing says that the real parts fit/); expect(r.text).toMatch(/height is not on record for U1/); expect(r.same).toBe(true); });
  it.each([['Tell me which parts of this invention are not yet verified.', /never compared with the data sheets|not verified|unverified/i], ['How ready is this invention?', /It does not say that the invention is safe/], ['Where is the display used?', /DS1.*appears on \d+ workbenches/], ['Export the complete invention.', /Nothing is sent anywhere/]])('%s: answered from all workbenches, and nothing prepared', async (s, re) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(re); expect(r.same).toBe(true); });
  it('a sentence that names another project prepares nothing here', async () => { const r = await say('Make the cyberdeck prototype zero enclosure 10 mm longer', (e) => { e.store.createProject({ ...example('led', e.store.parts()), name: 'Cyberdeck Prototype Zero' }, { origin: 'test' }); }); expect(r.ops).toEqual([]); expect(r.text).toMatch(/That names another project/); expect(r.same).toBe(true); });
  it('several wishes for the workbenches become one proposal, and none is dropped', async () => { const r = await say('Make the lid removable and keep the enclosure below 250 millimetres wide', null, true); expect(r.ops.sort()).toEqual(['mech.do:lid.set', 'mech.do:limit.set']); expect(r.text).toMatch(/1\. "Make the lid removable"/); expect(r.text).toMatch(/2\. "keep the enclosure below 250 millimetres wide"/); expect(r.same).toBe(true); });
  it('when one of several wishes is not for a workbench, the workbench takes its part and the rest is read by itself, by name', async () => { const r = await say('Move the button from IO19 to IO18 and plan a test of the 3.3 V rail'); expect(r.all).toMatch(/2\. \\"plan a test of the 3\.3 V rail\\"/); expect(r.all).toMatch(/The rest of your message is read by itself: \\"Move the button from IO19 to IO18\\"/); expect(r.allOps.sort()).toEqual(['connection.add', 'connection.remove', 'lab.do:plan.add']); expect(r.same).toBe(true); });
  it('"don\'t change the enclosure" prepares the waiting proposal again without that part, and decides nothing', async () => {
    const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(example('temperature', e.store.parts()), { origin: 'test' }); const before = JSON.stringify(e.store.project(p.id).doc); const t = talk.create(p.id); const say = async (s: string) => { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); return talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks) as Any[]; };
    await say('Complete the plan'); const first = e.store.proposals(p.id)[0]!; expect(first.items.some((i) => i.op.op === 'mech.do')).toBe(true); const b = await say("Actually, don't change the enclosure"); const all = e.store.proposals(p.id); expect(all).toHaveLength(2); const made = all.find((x) => x.id !== first.id)!;
    expect(made.items.some((i) => i.op.op === 'mech.do' || i.op.op.startsWith('enclosure.'))).toBe(false); expect(made.items.length).toBeGreaterThan(0); expect(made.items.length).toBeLessThan(first.items.length); expect(made.title).toMatch(/without the enclosure$/); const ids = new Set(made.items.map((i) => i.id)); for (const i of made.items) for (const n of i.needs ?? []) expect(ids.has(n)).toBe(true);
    expect(e.store.proposal(p.id, first.id)).toMatchObject({ status: 'open', decisions: {} }); expect(JSON.stringify(b)).toMatch(/still waits as it was/); expect(b.find((x) => x.t === 'list' && x.title === 'Left out')!.items.length).toBe(first.items.length - made.items.length); expect(JSON.stringify(e.store.project(p.id).doc)).toBe(before);
    const none = await say("don't change the firmware"); expect(JSON.stringify(none)).not.toMatch(/Prepared again/);
  });
  it('"make that 200" corrects the wish right before it, and asks when the design has changed in between', async () => {
    const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(sensorBox(), { origin: 'test' }); const t = talk.create(p.id); const say = async (s: string) => { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); return JSON.stringify(talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks)); };
    await say('Keep the enclosure below 250 millimetres wide'); expect(await say('actually make that 200')).toMatch(/at most 200 mm wide/);
    await say('Keep the enclosure below 250 millimetres wide'); const now = e.store.project(p.id); e.store.updateDoc(p.id, now.version, (d) => ({ ...d, summary: 'Changed in between' })); const n = e.store.proposals(p.id).length; expect(await say('actually make that 200')).toMatch(/The design has changed since the wish that this would correct/); expect(e.store.proposals(p.id)).toHaveLength(n);
  });
  it('what one conversation was about is not known in the conversation of another project', async () => {
    const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const a = e.store.createProject(sensorBox(), { origin: 'test' }); const b = e.store.createProject({ ...sensorBox(), name: 'Another box (fictional)' }, { origin: 'test' }); const ta = talk.create(a.id); const tb = talk.create(b.id);
    talk.send(ta.id, 'Keep the enclosure below 250 millimetres wide', null); await talk.rest(); const n = talk.threads.messages(tb.id).length; talk.send(tb.id, 'actually make that 200', null); await talk.rest(); expect(JSON.stringify(talk.threads.messages(tb.id).slice(n + 1))).not.toMatch(/at most 200 mm wide/); expect(e.store.proposals(b.id)).toEqual([]);
  });
  it('"keep everything else the same" is answered with what a proposal is, and the wish beside it is still carried out', async () => { const r = await say('Move the button from IO19 to IO18, keep everything else the same'); expect(r.allOps.sort()).toEqual(['connection.add', 'connection.remove']); const alone = await say('Keep everything else the same.'); expect(alone.allOps).toEqual([]); expect(alone.same).toBe(true); });
  it('a program among other wishes is named and waits for a message of its own', async () => { const r = await say('Move the button from IO19 to IO18 and generate firmware for the design'); expect(r.all).toMatch(/generate firmware for the design/); expect(r.all).toMatch(/read by itself: \\"Move the button from IO19 to IO18\\"/); expect(r.allOps.sort()).toEqual(['connection.add', 'connection.remove']); });
  it.each(['Assuming the display still fits, make the lid removable', 'Export the complete invention is what Bob wants, make the lid removable', 'Maybe remove the display and make the lid removable'])('%s: no list of wishes, so no workbench prepares its part', async (s) => { const r = await say(s, null, true); expect(r.allOps.filter((o) => o.startsWith('mech.do'))).toEqual([]); });
  it.each(['Flash the firmware to the board', 'Upload the program to my ESP32 now'])('%s: nothing is ever put on a board', async (s) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(/never|by hand|yourself/i); });
});
