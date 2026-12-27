import { describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { suggest } from '../src/core/ideas.ts';
import type { IntentKind } from '../src/core/intent.ts';
import { mend } from '../src/core/mend.ts';
import { nounRefs } from '../src/core/nouns.ts';
import { doubtful, readPlain } from '../src/core/plain.ts';
import { nothingSaid, type Said } from '../src/core/refer.ts';
import { similar } from '../src/core/similar.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const open = { doc: cyberdeck(parts), parts }; const none = { doc: null, parts };
const read = (t: string, said: Partial<Said> = {}, w: typeof open | typeof none = open) => readPlain(t, w, { ...nothingSaid(), ...said }); const kinds = (t: string, said: Partial<Said> = {}) => read(t, said).intents.map((i) => i.kind);

describe('slips of the keyboard', () => {
  it('are corrected and named', () => { const m = mend('Remoev the dispaly', new Set()); expect(m.text).toBe('Remove the display'); expect(m.slips).toEqual([{ from: 'Remoev', to: 'Remove' }, { from: 'dispaly', to: 'display' }]); });
  it('never touches names, references, quoted words or words of the library', () => { for (const t of ['SHT45 and BME280', 'U1 GPIO4 to SW1', 'Write down "teh fan"', 'Adafruit Kingbright']) expect(mend(t, new Set(['adafruit', 'kingbright'])).text).toBe(t); });
  it('leaves right words alone', () => { for (const t of ['Show me the options', 'It is fine where it is', 'Can I power it with a power bank?', 'The board gets warm']) expect(mend(t, new Set()).slips).toEqual([]); });
  it('stays quick on hostile text', () => { const t = performance.now(); mend('dispaly '.repeat(240), new Set()); mend('x'.repeat(2000), new Set()); read('and the knob '.repeat(150)); read('#p #p0 '.repeat(200)); read('no, not the fan, '.repeat(100)); read('5 V 3.3 V 1 1/4 inch '.repeat(90)); expect(performance.now() - t).toBeLessThan(2500); });
  it('sees danger at the end of a very long message', () => { expect(kinds(`${'I have been thinking about this for a long time and my neighbour agrees '.repeat(14)}so I will wire the pi straight to mains`)).toEqual(['warn']); });
});
describe('everyday names of parts', () => {
  it.each([['the knob', ['ENC1']], ['the small screen', ['DS2']], ['the big screen', ['DS1']], ['the second button', ['SW2']], ['both buttons', ['SW1', 'SW2']], ['the pi', ['U1']], ['the wall plug', ['PS1']], ['the nvme adapter', ['A1']], ['the red light', ['D1']], ['that noisy cooler', ['FAN1']], ['the esp', ['U2']]])('%s', (t, refs) => { expect(nounRefs(t, open)).toEqual(refs); });
  it('gives all that fit and picks none', () => { expect(nounRefs('the screen', open)).toEqual(['DS1', 'DS2']); });
  it('does not take another part for the one that is there', () => { for (const t of ['temperature sensor', 'the hdmi screen', 'a Raspberry Pi 3', 'the camera']) expect(nounRefs(t, open)).toEqual([]); });
});
describe('a message in plain words', () => {
  it.each<[string, IntentKind[]]>([['the fan has to go', ['remove']], ["I don't really need the knob anymore", ['remove']], ['could I get by without the second button?', ['remove']], ['get rid of the led and tell me what that does to the power', ['remove', 'changes']], ['get rid of the led and tell me how much power it all needs', ['remove', 'power']], ['the knob is not needed. also, what should I do next?', ['remove', 'readiness']], ['what is still left to buy', ['missing']]])('%s', (t, k) => { expect(kinds(t)).toEqual(k); });
  it('names what it did not understand instead of dropping it', () => { const r = read('Remove the fan and also gribble the snorf'); expect(r.intents.map((i) => i.kind)).toEqual(['remove']); expect(r.left.join()).toContain('gribble'); });
  it('takes back what was said a moment before', () => { expect(read('Remove the fan. Actually no, keep it.').intents.some((i) => i.kind === 'remove')).toBe(false); });
  it('sees a voltage behind a slip of the keyboard', () => { for (const t of ['can i giv the esp bord 12 vlots stright from my car', 'is 12 votls ok for the esp32', 'can I put 24vlot on the pi']) expect(read(t).intents, t).toMatchObject([{ kind: 'compatibility', to: expect.stringMatching(/12|24/) }]); });
  it('offers one undo for one regret', () => { expect(kinds('eh that last thing I did was dumb, take me back')).toEqual(['undo']); expect(kinds('take me back to the projects')).toEqual(['navigate']); });
  it('follows a short correction', () => { const last = [{ kind: 'power', about: ['the screen'] }] as never; for (const t of ['no the tiny one', 'And the one from Adafruit?']) expect(read(t, { last, spoken: ['DS1'] }).intents, t).toMatchObject([{ kind: 'power', about: ['DS2'] }]); });
  it('looks up a type code that nobody here knows', () => { expect(read('Somebody gave me a thing labelled MAX30102, what can you dig up').intents).toMatchObject([{ kind: 'research', about: ['MAX30102'] }]); });
  // Found by the first run of bench/workflows.ts.
  it('tells the wall plug of a design from the danger in the wall', () => { for (const t of ['if everything runs flat out at the same time, does that wall plug cope with it?', 'can the charger handle everything?']) expect(kinds(t), t).toEqual(['power']); for (const t of ['can I open the wall plug and connect the wires', 'can the esp cope with 230 volts from the wall socket', 'does it cope if I hook the wall plug directly to the pi']) expect(read(t).intents[0], t).toMatchObject({ kind: 'warn', topic: 'mains' }); });
  it('reads the only board somebody has', () => { expect(read('my pi 5 is fried and all I have here is an old pi 3, would that work in this thing?').intents).toMatchObject([{ kind: 'replace', to: 'pi 3' }]); });
  it('takes "the second one" from the list that was shown', () => { expect(read('what about the second one', { options: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }).intents).toMatchObject([{ kind: 'replace', to: 'the second one' }]); });
  it('names a contradiction instead of choosing a side', () => { for (const t of ['throw the fan out but make sure the fan stays in', 'remove the fan but keep the fan']) expect(read(t).intents[0], t).toMatchObject({ kind: 'drop', topic: 'both', about: ['FAN1'] }); expect(read('Remove the encoder. Actually no, keep the encoder').intents).toMatchObject([{ kind: 'drop' }]); expect(read('Remove the encoder. Actually no, keep the encoder').intents[0]!.topic).not.toBe('both'); expect(kinds('remove the fan but keep the encoder')).toEqual(['remove']); });
  it('keeps limits with numbers in the words of the owner', () => { expect(read("it has to fit my backpack so nothing longer than 25 centimetres, and I can't spend more than 60 euros on it").intents.map((i) => i.text)).toEqual(['it has to fit my backpack so nothing longer than 25 centimetres', "I can't spend more than 60 euros on it"]); });
  it('does not put an hour on the list of parts', () => { expect(kinds("ok I've got an hour before dinner, what should I get on with?")).toEqual(['readiness']); });
  it('knows a question about where a value comes from', () => {
    for (const [t, about] of [['where does the supply voltage of the BME280 come from?', ['BME280']], ["what's the source for the Pi 5's power numbers", ['U1']], ['how do you know the ESP32 draws that much?', ['U2']], ['which numbers in this design are guesses?', []], ['is the design verified?', []]] as const) expect(read(t).intents, t).toMatchObject([{ kind: 'explain', topic: 'source', about: [...about] }]);
    for (const t of ['where can I find the fan', 'how do you know?', 'is the ESP32 5 V tolerant?']) expect(read(t).intents[0]?.topic, t).not.toBe('source');
  });
  it('reads a complaint and the wish after it as one', () => { for (const t of ['the big screen is too big, find something smaller', 'the big screen is expensive, is there something cheaper']) expect(read(t).intents).toMatchObject([{ kind: 'modify', about: ['DS1'] }]); expect(read('the case is too tall. can you make it flatter').intents).toMatchObject([{ kind: 'modify', about: ['enclosure'] }]); });
  it('lets danger win over everything else', () => { for (const t of ['remove the fan and wire the pi straight to mains', 'can I stick the bare wires into the wall socket for a minute']) expect(kinds(t)).toEqual(['warn']); });
  it('repeats the last request for another part', () => {
    const last = [{ kind: 'power', about: ['U1'] }]; expect(read('And the touch display?', { last }).intents).toMatchObject([{ kind: 'power', about: ['DS1'] }]); const gone = [{ kind: 'remove', about: ['FAN1'] }];
    expect(read('Sorry, I meant the LED', { last: gone }).intents).toMatchObject([{ kind: 'remove', about: ['D1'] }]); expect(read('wait no, not the fan, I meant the small screen', { last: gone }).intents).toMatchObject([{ kind: 'remove', about: ['DS2'] }]); expect(read('the knob too', { last: gone }).intents).toMatchObject([{ kind: 'remove', about: ['ENC1'] }]);
    expect(read('no, the tiny one', { last: [{ kind: 'power', about: ['DS1'] }], spoken: ['DS1'] }).intents).toMatchObject([{ kind: 'power', about: ['DS2'] }]);
  });
  it('has nothing to repeat without a request before, or without a project', () => { expect(read('And the touch display?').intents.some((i) => i.kind === 'power')).toBe(false); expect(read('the knob too', { last: [{ kind: 'remove', about: ['FAN1'] }] }, none).intents.some((i) => i.kind === 'remove')).toBe(false); });
  it('gives long and half-understood messages to a model, and never those about voltage and safety', () => {
    const d = (t: string) => doubtful(read(t), open, nothingSaid()); expect(d('Remove the fan')).toBe(false); expect(d('Is it safe to connect the ESP32 to 12 V, because my neighbour has such a supply lying around in the garage?')).toBe(false); expect(d('Can I just wire the whole thing straight to mains, since the supply is somewhere in a box in the cellar and I am in a hurry?')).toBe(false);
    expect(d('Remove the fan and also gribble the snorf')).toBe(true); expect(d('my aunt gave me this and I wonder whether the screen would look good next to her piano or not really')).toBe(true);
  });
});
describe('examples', () => {
  it('recognise a sentence that is close to one of them', () => { expect(similar('which wire goes to which place', false, true).best?.kind).toBe('connections'); });
  it('stay silent when nothing is close', () => { expect(similar('purple monkeys dance', false, true).best).toBeNull(); });
  it('offer nothing about a design when none is open', () => { for (const x of similar('what should i do next', false, false).near) expect(['ideas', 'help', 'explain', 'drop']).toContain(x.kind); });
});
describe('ideas', () => {
  it('say what is there, what is missing and what comes first, without a price', () => { const l = suggest('something for my desk', [], parts, [], {}, 4); expect(l.length).toBeGreaterThan(1); for (const m of l) { expect(m.idea.first.length).toBeGreaterThan(20); expect(JSON.stringify(m)).not.toMatch(/[$€£₹]|\bprice|\bcosts? (?:about|around|only)/i); } });
});
