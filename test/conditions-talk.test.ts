// Conditions on their way through a conversation, without any model: they stay with the wish, stop what breaks them, and are always answered.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { climateDial } from '../starters/samples.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { TERMS, termsFirst } from '../src/core/talk.ts';
import { engine, tmp } from './kit.ts';

function open(kind: 'dial' | 'led' = 'dial') {
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const orch = new Orchestrator(e, labRegistry(minds)); const talk = new Talk(e, minds, orch, new Desk(e, dir)); const p = e.store.createProject(kind === 'led' ? example('led', e.store.parts()) : climateDial(e.store.parts()), { origin: 'test' }); const id = talk.threads.create(p.id).id;
  const say = async (t: string) => { const n = talk.threads.messages(id).length; talk.send(id, t, null); await talk.rest(); const l = talk.threads.messages(id).slice(n + 1); const blocks = l.flatMap((m) => m.blocks); const terms = blocks.flatMap((b) => (b.t === 'list' && b.title === 'Your conditions' ? b.items.map((i) => [i.text, i.tone]) : [])); return { text: JSON.stringify(l), terms, open: e.store.proposals(p.id, true) }; };
  return { e, p, say };
}
describe('A condition in a conversation', () => {
  it('stays with the wish, and is in the proposal as well', async () => { const l = open(); const r = await l.say('Add another button, but do not increase the enclosure size.'); expect(r.open).toHaveLength(1); expect(r.open[0]!.reason).toContain('do not increase the enclosure size'); expect(r.terms).toEqual([['"do not increase the enclosure size"', 'open']]); expect(r.text).toContain('has not been worked out'); expect(r.text).not.toContain('Look at the sizes'); });
  it('stops a change that breaks it', async () => { const l = open(); const r = await l.say('Remove the display without touching the wiring'); expect(r.open).toEqual([]); expect(r.terms).toEqual([['"without touching the wiring"', 'bad']]); });
  it('is called kept only when a record shows it', async () => { const l = open(); expect((await l.say('Add a second sensor but keep it under 1 mA')).terms).toEqual([['"keep it under 1 mA"', 'good']]); const m = open(); const r = await m.say('Add a second sensor but keep it under 0.5 mA'); expect(r.terms[0]![1]).toBe('bad'); expect(r.open).toEqual([]); expect((await m.say('Add a button and it must be waterproof')).terms[0]![1]).toBe('open'); });
  it('still counts after a question', async () => { const l = open(); const a = await l.say('Replace the controller with an ESP32-C3 without touching the wiring'); expect(a.text).toContain('answered the question'); expect(a.open).toEqual([]); const b = await l.say('The first one'); expect(b.terms).toHaveLength(1); if (b.open.length) expect(b.open[0]!.reason).toContain('without touching the wiring'); else expect(b.terms[0]![1]).not.toBe('good'); });
  it('the answer to it is read before everything else, and stays with its own message', () => { const m = (id: string, role: string, title?: string) => ({ id, role, blocks: title ? [{ t: 'list' as const, title, items: [] }] : [] }); const l = [m('1', 'owner'), m('2', 'lab', 'The design'), m('3', 'lab', TERMS), m('4', 'owner'), m('5', 'lab', 'Other'), m('6', 'lab', TERMS)]; expect(termsFirst(l).map((x) => x.id).join('')).toBe('132465'); expect(termsFirst(l.slice(0, 2)).map((x) => x.id).join('')).toBe('12'); });
  it('names every thing that a condition is about', async () => { const l = open(); const r = await l.say('Add another button, but do not make the enclosure larger and do not touch the display.'); expect(r.terms.map((x) => x[1])).toEqual(['open', 'good']); expect(r.text).toContain('its wires stay as they are'); const m = await open().say('Remove the display without touching the sensor or the wiring'); expect(m.terms.map((x) => x[1])).toEqual(['good', 'bad']); expect(m.open).toEqual([]); });
  it('a condition without a wish is read as before', async () => { const l = open(); const r = await l.say('Do not increase the enclosure size'); expect(r.terms).toEqual([]); });
  it('"put it back" in the same message prepares nothing', async () => { const l = open(); const r = await l.say('Remove the display and the encoder. Put the encoder back.'); expect(r.open).toEqual([]); expect(r.text).toContain('nothing was prepared'); });
  it('a wire in place of the resistor is answered from the circuit', async () => { const l = open('led'); const r = await l.say('Can I replace R1 with a wire?'); expect(r.text).toContain('No. With a wire'); expect(r.open).toEqual([]); });
});
