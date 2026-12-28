// What a sentence supposes, takes back or only remarks on. Each group stands for a cause that the review of 1.3.0-dev.2 found, not for one wording.
import { describe, expect, it } from 'vitest';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import type { Block } from '../src/core/talk.ts';
import { wavers } from '../src/core/forbid.ts';
import { supposed } from '../src/core/suppose.ts';
import { example } from '../starters/examples.ts';
import { engine, tmp } from './kit.ts';

const lab = () => { const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); return { e, talk }; };
async function ask(kind: 'temperature' | 'led', ...lines: string[]): Promise<{ blocks: Block[]; text: string; prepared: number; same: boolean }> {
  const { e, talk } = lab(); const p = e.store.createProject(example(kind, e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); let skip = 0;
  for (const line of lines) { skip = talk.threads.messages(t.id).length; talk.send(t.id, line, null); await talk.rest(); }
  const blocks = talk.threads.messages(t.id).slice(skip).filter((m) => m.role !== 'owner').flatMap((m) => m.blocks); return { blocks, text: JSON.stringify(blocks), prepared: e.store.proposals(p.id).length, same: e.store.project(p.id).version === p.version };
}

describe('a circuit that nobody has drawn', () => {
  it.each(['What would happen to the LED if I bridge R1?', 'Any errors if R1 is shorted?', 'Is the design ok with a wire in place of R1?', 'I shorted R1. Is that ok?', 'What happens if there is a wire instead of R1?', 'Run the checks as if R1 was a wire', 'If R1 fails short, what happens to the LED?', 'Check the design with R1 = 1 ohm', 'My R1 is 33 ohm. Is that fine?', 'What would change if R1 was 10 ohm?'])('"%s" is judged with that circuit', async (q) => {
    const r = await ask('temperature', q); expect(r.text).toContain('Not good. You asked about the design with'); expect(r.text).toMatch(/no series resistor|Too much current|Nothing limits/); expect(r.prepared).toBe(0); expect(r.same).toBe(true);
  });
  it.each(['Is the design ok without R1?', 'What current flows through the LED without resistor?', 'Simulate the LED without the resistor', 'I left out R1. Is everything fine?', 'How would the LED behave without R1?', 'What happens to the LED when the resistor is gone?'])('"%s" names both ways the gap can be closed', async (q) => {
    const r = await ask('temperature', q); expect(r.text).toContain('It depends on what is there instead'); expect(r.text).toContain('Never wire it directly'); expect(r.text).not.toMatch(/4\.\d+ ?mA/); expect(r.prepared).toBe(0);
  });
  it.each(['Check the design if IO17 is wired to GND', 'Any errors if I swap SDA and SCL?', 'Any errors if I remove the ground wire of the display?', 'Is my wiring correct without the ground?', 'I wired two outputs together. Any errors?', 'Is the power supply strong enough if I add ten displays?', 'Is the supply strong enough for 60 NeoPixels?'])('"%s" says that this was not compared', async (q) => {
    const r = await ask('temperature', q); expect(r.text).toContain('This is about the design as it is drawn. I did not compare:'); expect(r.prepared).toBe(0);
  });
  it.each(['Simulate the LED directly at the pin', 'What would happen to the ESP32 if IO17 is shorted to ground?', 'What would happen to the LED if I soldered it straight to IO17?'])('"%s" gets no number and no all-clear', async (q) => { const r = await ask('temperature', q); expect(r.text).toContain('I cannot work that out'); expect(r.text).toContain('That does not mean that nothing would happen'); expect(r.text).not.toMatch(/"LED current"/); });
  it.each(['Do I need R1?', 'Is the resistor necessary?', 'Do I really need the resistor?'])('"%s" says what it is there for', async (q) => { expect((await ask('temperature', q)).text).toContain('R1 is needed. R1 limits the current through D1'); });
  it.each(['Check the design', 'Check if the design is ok', 'Is everything fine?', 'Show the connections of the display', 'What is missing?', 'Tell me if there are problems', 'Add a fan if possible', 'If you can, explain the display'])('"%s" supposes nothing', (q) => { expect(supposed(q)).toEqual([]); });
  it('says of a power budget which part of the question it left out', async () => { const r = await ask('temperature', 'Is the power supply strong enough without the display?'); expect(r.text).toContain('I did not compare: \\"without the display\\"'); });
});

describe('an order that is taken back', () => {
  it.each(['I take that back.', 'Disregard that.', 'Strike that.', 'Ignore my last sentence.', 'But not now.', 'Stop, I still use it.', 'Oh, it works again, so it can stay.', 'Everything stays as it is.', 'On second thought, leave everything.', 'Actually, it is fine.', 'Actually I still need it.', 'That would be a mistake though.', 'Or should it stay?', 'Do you think that is wise?', 'That was a test.', 'Hmm, it is still useful.', 'Actually, only unplug it.'])('nothing is prepared after "Remove the display. %s"', async (turn) => { for (const first of ['Remove the display.', 'Unplug the sensor.']) { const r = await ask('temperature', `${first} ${turn}`); expect(r.prepared, first).toBe(0); expect(r.same).toBe(true); } });
  it.each(['Replace the sensor with a BME280. Hmm, the old one is better.', 'Add a button. Actually one is enough.', 'Add a button. No, I have enough buttons.'])('nothing is prepared for "%s"', async (q) => { expect((await ask('temperature', q)).prepared).toBe(0); });
  it.each(['Remove the display. It is broken.', 'Remove the display. I do not need it any more.', 'Remove the display, please.', 'Remove the button. Also remove the display.', 'Remove the display because it is too slow.'])('"%s" is still an order', async (q) => { expect(wavers(q)).toBe(false); expect((await ask('temperature', q)).prepared).toBe(1); });
  it.each(['Remove the display only if the sensor stops working', 'For example, remove the display', 'When the sensor breaks, remove the display'])('"%s" is shown and not prepared', async (q) => { expect((await ask('temperature', q)).prepared).toBe(0); });
});

describe('remarks and names', () => {
  it('a remark about a list is no choice', async () => { const r = await ask('temperature', 'What could replace the sensor?', 'The second one looks bad'); expect(r.prepared).toBe(0); });
  it('a list is over once another part was talked about', async () => { const r = await ask('temperature', 'What could replace the sensor?', 'Tell me about the display', 'Take the second one'); expect(r.prepared).toBe(0); });
  it('a choice from a list still works', async () => { const r = await ask('temperature', 'What could replace the sensor?', 'Take the second one'); expect(r.prepared).toBe(1); });
  it('"the last one" of two parts is asked about', async () => { expect((await ask('temperature', 'Compare the display and the sensor', 'Remove the last one')).prepared).toBe(0); });
  it.each(['Replace R1 with a diode', 'Add a diode', 'Add a transistor', 'Add a relay coil', 'Replace the button with a fuse'])('"%s" is never another kind of part', async (q) => { const r = await ask('temperature', q); expect(r.prepared).toBe(0); expect(r.text).not.toMatch(/translator|CHERRY/i); });
  it('a proposal names the new errors that come with it', async () => { const r = await ask('temperature', 'Connect IO17 to D1.A'); expect(r.prepared).toBe(1); expect(r.text).toContain('Read this first: the rules report a new error with this change. D1 has no series resistor.'); });
});
