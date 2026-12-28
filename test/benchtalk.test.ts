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
  return { ops: pr ? pr.items.map((i) => (i.op.op === 'lab.do' || i.op.op === 'fab.do' || i.op.op === 'mech.do' ? `${i.op.op}:${i.op.do.do}` : i.op.op)) : [], status: pr?.status ?? null, text: blocks.map((x) => x.text ?? '').join(' '), same: JSON.stringify(e.store.project(p.id).doc) === before };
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
    ['Generate firmware for the design.', /The firmware is not set up yet/],
    ['Print the enclosure in PETG', /no enclosure yet/],
    ['Make the enclosure 20 millimetres wider', /no enclosure yet/],
  ])('%s: an answer from the records, and nothing prepared', async (s, re) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(re); expect(r.same).toBe(true); });
  it('a program from the wiring arrives as files to review, once the firmware is set up', async () => { const r = await say('Generate firmware for the design.', async (e, id) => { await e.fwCreate(id, 'pio-arduino'); }); expect([...new Set(r.ops)]).toEqual(['firmware.file']); expect(r.status).toBe('open'); expect(r.same).toBe(true); });
  it.each(['Never ever make this case tinier, please', 'Do not make the lid removable', "Don't generate firmware for the design", 'Do not plan a test of the 3.3 V rail'])('%s: a refusal is no order for a workbench', async (s) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.same).toBe(true); });
  it('an enclosure around the parts whose size is on record, with what is unknown said', async () => { const r = await say('Create an enclosure with a removable lid.'); expect(r.ops).toContain('mech.do:lid.set'); expect(r.ops.filter((o) => o === 'mech.do:body.add').length).toBeGreaterThan(3); expect(r.text).toMatch(/Nothing says that the real parts fit/); expect(r.text).toMatch(/height is not on record for U1/); expect(r.same).toBe(true); });
  it.each([['Tell me which parts of this invention are not yet verified.', /never compared with the data sheets|not verified|unverified/i], ['How ready is this invention?', /It does not say that the invention is safe/], ['Where is the display used?', /DS1.*appears on \d+ workbenches/], ['Export the complete invention.', /Nothing is sent anywhere/]])('%s: answered from all workbenches, and nothing prepared', async (s, re) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(re); expect(r.same).toBe(true); });
  it('a sentence that names another project prepares nothing here', async () => { const r = await say('Make the cyberdeck prototype zero enclosure 10 mm longer', (e) => { e.store.createProject({ ...example('led', e.store.parts()), name: 'Cyberdeck Prototype Zero' }, { origin: 'test' }); }); expect(r.ops).toEqual([]); expect(r.text).toMatch(/That names another project/); expect(r.same).toBe(true); });
  it('several wishes for the workbenches become one proposal, and none is dropped', async () => { const r = await say('Make the lid removable and keep the enclosure below 250 millimetres wide', null, true); expect(r.ops.sort()).toEqual(['mech.do:lid.set', 'mech.do:limit.set']); expect(r.text).toMatch(/1\. "Make the lid removable"/); expect(r.text).toMatch(/2\. "keep the enclosure below 250 millimetres wide"/); expect(r.same).toBe(true); });
  it('when one of several wishes is not for a workbench, no workbench takes the message and drops the rest', async () => { const r = await say('Keep the enclosure below 250 millimetres wide and make it waterproof'); expect(r.ops).not.toContain('mech.do:limit.set'); });
  it.each(['Flash the firmware to the board', 'Upload the program to my ESP32 now'])('%s: nothing is ever put on a board', async (s) => { const r = await say(s); expect(r.ops).toEqual([]); expect(r.text).toMatch(/never|by hand|yourself/i); });
});
