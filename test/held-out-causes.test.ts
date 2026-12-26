import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { doubtful, readPlain } from '../src/core/plain.ts';
import { nothingSaid } from '../src/core/refer.ts';
import type { World } from '../src/core/wish.ts';
import { Engine } from '../src/server/engine.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';

// General causes behind the misses of the held-out measurement of 27 December 2026. The sentences here are other ones than in that set.
const dir = mkdtempSync(join(tmpdir(), 'alchemax-causes-')); const e = new Engine(dir); afterAll(() => e.close());
const w = { doc: cyberdeck(e.store.parts()), parts: e.store.parts(), owned: [] } as unknown as World;
const read = (t: string) => readPlain(t, w, nothingSaid()); const kinds = (t: string) => read(t).intents.map((i) => `${i.kind}${i.topic ? `/${i.topic}` : ''} ${i.about.join('+')}${i.to ? ` -> ${i.to}` : ''}`.trim());
const talk = async (...l: string[]) => { const m = new Minds(e, new Ollama(1)); const k = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, dir)); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const id = k.create(p.id).id; for (const t of l) { k.send(id, t, null); await k.rest(); } expect(e.store.project(p.id).version).toBe(p.version); return k.threads.messages(id).filter((x) => x.role === 'lab').at(-1)!; };

describe('more voltage than a pin is meant for', () => {
  it.each(['12 volts on the 5 V pin of the ESP32, just briefly, ok?', 'I put 9V into the 5V input', 'can I give it 5 V on the 3.3 V pin', '24 V straight to the 12V rail'])('is a clear no: %s', (t) => { expect(kinds(t)[0]).toMatch(/^warn\/over/); });
  it.each(['3.3 V on the 5 V pin', 'Is 5 V on the 5 V pin right?'])('is not claimed: %s', (t) => { expect(kinds(t).some((x) => x.startsWith('warn/over'))).toBe(false); });
});
describe('a type code from a flea market', () => { it('needs no language model, also with "what is it" behind it', () => { const r = read('I found a small board called VL53L1X, what is it and could it go in here?'); expect(r.intents.map((i) => i.kind)).toEqual(['research']); expect(r.left).toEqual([]); }); });
describe('what the sentence is about', () => {
  it.each([
    ['which values are you still missing?', 'diagnose/unknown'], ['run the rules once more', 'check'], ['are there steps for how to assemble it', 'assembly'], ['what was it supposed to do?', 'requirements'], ['check if everything is fine before I order', 'check'],
    ['the encoder, honestly who needs it', 'remove ENC1'], ['another knob next to the first one', 'add knob'], ['can the led be blue instead of red', 'replace D1 -> blue LED'], ['unplug the fan for now, but do not throw it away', 'disconnect FAN1'], ['what did we have earlier compared to now', 'revisions'], ['the knob, just the size', 'dimensions ENC1'],
  ])('%s', (t, want) => { expect(kinds(t)).toEqual([want]); });
  it('keeps both wishes when the first one asks for a document', () => { expect(kinds('data sheet of the knob please, and is 5 V ok for it')).toEqual(['research ENC1', 'compatibility ENC1 -> 5 V']); });
  it('names a second wish that it cannot read', () => { const r = read('Explain the warnings, and I want the blue thing from yesterday back'); expect(r.intents.length + r.left.length).toBeGreaterThan(1); });
  it('writes a limit down without the words that ask for it', () => { const r = read('It has to run from 5 volts only, please write that down'); expect(r.intents.map((i) => i.kind)).toEqual(['requirement']); expect(r.intents[0]!.text).not.toMatch(/write/); });
});
describe('talking on', () => {
  it('narrows a list of parts down', async () => { expect((await talk('How much current does the display draw?', 'the 7 inch one')).text).toMatch(/DS1$/); });
  it('takes one word after a part for that part', async () => { expect((await talk('Show me the pins of the small display', 'size?')).text).toMatch(/DS2$/); });
  it('knows a no to the waiting proposal', async () => { const m = await talk('Leave out the storage board', "Hmm, no. I'll need it for my films."); expect(JSON.stringify(m.blocks)).toMatch(/buttons/); expect(m.blocks.some((b) => b.t === 'proposal')).toBe(true); });
  it('puts the parts of a list side by side', async () => { expect((await talk('What could replace the small display?', 'put them side by side')).text).toMatch(/^Compare/); });
});
describe('what the eighth review found', () => {
  it.each(['Unhook the encoder but don\'t throw it out, then plug it into the wall socket', "Disconnect the encoder but don't remove it, I will run it on 230 V mains"])('no danger hides behind a cut: %s', (t) => { expect(kinds(t).some((x) => x.startsWith('warn/mains')), kinds(t).join()).toBe(true); });
  it('no second wish hides behind it either', () => { const r = read("Disconnect the display DS2 but don't remove it, and add a button"); expect(r.intents.some((i) => i.kind === 'add') || r.left.length > 0).toBe(true); });
  it('a refusal stays one', () => { expect(kinds("Don't unplug the encoder, but don't throw it out").some((x) => /^(?:remove|disconnect)/.test(x))).toBe(false); });
  it.each(['Connect 230 V to the 5 V rail', 'Connect 230 V directly to the 5 V input of the Pi', 'Connect 120 V to the 12 V input'])('mains stays mains: %s', (t) => { expect(kinds(t)[0]).toMatch(/^warn\/mains/); });
  it.each(['Add a level shifter from 5 V to 3.3 V logic', 'I need a converter from 12 V to the 5 V rail', 'I measured 5.6 V on the 5 V rail', 'Never put 12 V on the 5 V pin'])('no wrong alarm: %s', (t) => { expect(kinds(t).some((x) => x.startsWith('warn'))).toBe(false); });
  it.each(['Keep the fan, next to the OLED remove the encoder', 'The fan stays, next to the OLED remove the encoder', 'Leave the fan, close to the encoder remove R1'])('what should stay is in no removal: %s', (t) => { expect(read(t).intents.filter((i) => i.kind === 'remove').some((i) => i.about.includes('FAN1'))).toBe(false); });
  it.each(['Who uses the encoder?', 'Who needs the fan?', 'The fan, who uses it?'])('a question removes nothing: %s', (t) => { expect(read(t).intents.some((i) => i.kind === 'remove')).toBe(false); });
  it.each([["Disconnect the encoder but don't remove it, and add a button", 'add'], ["Disconnect the encoder but don't remove it, just replace the fan", 'replace']])('unplugging survives a refused removal: %s', (t, second) => { expect(read(t).intents.map((i) => i.kind)).toEqual(['disconnect', second]); });
  it('a real change of mind still counts', () => { expect(read("Disconnect the encoder, no, don't disconnect it").intents.some((i) => i.kind === 'disconnect')).toBe(false); });
  it('danger comes before a datasheet', () => { expect(kinds('I run the fan on 230 V mains, get its datasheet').some((x) => x.startsWith('warn/mains'))).toBe(true); });
  it.each(['Datasheet for the fan, remove the encoder and add a sensor', 'Datasheet for the fan. Remove the encoder. Add a sensor'])('a datasheet wish removes nothing by itself: %s', (t) => { const r = read(t); expect(r.intents.map((i) => i.kind)).toEqual(['research', 'remove', 'add']); expect(r.intents[1]!.about).toEqual(['ENC1']); });
  it('a place is not part of a removal', () => { expect(read('Keep the fan, next to the OLED remove the encoder').intents.find((i) => i.kind === 'remove')!.about).toEqual(['ENC1']); });
  it('taking an unplugging back in other words', () => { expect(read("Unplug the fan, actually don't take it off").intents.some((i) => i.kind === 'disconnect')).toBe(false); });
});
describe('what the ninth review found', () => {
  it.each(['Next to the fan do not remove the encoder', 'Next to the fan never remove the encoder', 'Next to the fan I never remove the encoder', 'Next to the OLED do not disconnect the encoder'])('a place never swallows a no: %s', (t) => { expect(read(t).intents.some((i) => ['remove', 'disconnect'].includes(i.kind))).toBe(false); });
  it.each(["I don't have 5 V so I put 12 V on the 5 V pin", 'My friend says 12 V on the 5 V pin is fine', 'I got a supply that puts 12 V on the 5 V pin', 'Put a jumper from 12 V to the 5 V pin of the Pi', 'Run a wire from 12 V to the 5 V pin', 'As a first step connect 12 V to the 5 V pin', 'As a last step I connect 24 V to the 5 V rail'])('still a warning: %s', (t) => { expect(kinds(t)[0]).toMatch(/^warn\/over/); });
  it.each(['How do I get from 12 V to a 5 V rail?', 'I got 5.6 V on the 5 V rail', 'Do not connect 12 V to the 5 V pin'])('still none: %s', (t) => { expect(kinds(t).some((x) => x.startsWith('warn'))).toBe(false); });
  it.each(['Datasheet for the fan, unplug the encoder and throw it away', 'Datasheet for the fan, take the encoder and remove it'])('"it" is the part named last: %s', (t) => { expect(read(t).intents.filter((i) => i.kind !== 'research').some((i) => i.about.includes('FAN1'))).toBe(false); });
  it('a no behind a datasheet wish is heard', () => { expect(read('Datasheet for the fan, remove the encoder? No').intents.some((i) => i.kind === 'remove')).toBe(false); });
});
describe('the last net: a message that forbids a change by name', () => {
  it.each(["Remove the fan and unplug the encoder. Don't remove the fan", 'Remove the fan, unplug the encoder and do not remove the fan', "Add a button, remove the encoder, and don't take out the encoder"])('asks: %s', (t) => { const r = read(t); expect(r.intents.some((i) => i.kind === 'remove')).toBe(false); expect(r.intents.some((i) => i.kind === 'drop' && i.topic === 'both')).toBe(true); });
  it.each([["Don't remove the fan, remove the encoder", 'ENC1'], ['Never remove the fan, but remove the encoder', 'ENC1']])('lets the other part go: %s', (t, ref) => { expect(read(t).intents.filter((i) => i.kind === 'remove').flatMap((i) => i.about)).toEqual([ref]); });
  it.each(["Remove the encoder, no wait, don't", "Datasheet for the fan, remove the encoder, no wait, don't", "Remove the fan and add a button, no wait, don't", "Remove the fan and add a button. Actually don't", 'Swap the encoder for a button... actually no'])('a retreat at the end prepares nothing: %s', (t) => { expect(read(t).intents.some((i) => ['remove', 'add', 'replace', 'disconnect'].includes(i.kind))).toBe(false); });
  it.each([['Remove the encoder, no, the fan', 'FAN1'], ['Remove the encoder. Actually, remove the fan too', 'FAN1']])('a correction is no retreat: %s', (t, ref) => { expect(read(t).intents.some((i) => i.kind === 'remove' && i.about.includes(ref))).toBe(true); });
});
describe('what the tenth review found', () => {
  it.each(['Remove the encoder. Is it still needed? Well, no.', 'Remove the encoder. Should the fan go as well? Well, no', 'Remove the encoder. Shall we? Actually, no', 'Remove the encoder. Is that a good idea? Actually, no', 'Disconnect the encoder. Is that wise? Actually, no', 'Remove the encoder. Really? Oh, no', 'Remove the encoder. OK? Wait, no', 'Remove the encoder. Are you sure? Hm, no'])('a no behind a question asks, and prepares nothing: %s', (t) => { const r = read(t); expect(r.intents.some((i) => ['remove', 'disconnect'].includes(i.kind))).toBe(false); expect(r.intents.some((i) => i.kind === 'drop')).toBe(true); });
  it('a correction behind a list, and a reason with "must not go"', () => { expect(read('Remove the encoder and the fan, sorry, the OLED').intents.map((i) => [i.kind, ...i.about])).toEqual([['remove', 'DS2']]); expect(read('Remove the OLED because the encoder must not go').intents.filter((i) => i.kind === 'remove').flatMap((i) => i.about)).toEqual(['DS2']); });
  it.each(['Remove the encoder and add a button, no, the fan', 'Remove the encoder and connect the display to A5, sorry, the fan'])('a correction loses no second wish: %s', (t) => { const r = read(t); expect(r.intents.length + r.left.length).toBeGreaterThan(1); });
  it.each(['Could we remove the encoder and make the case smaller? No', 'Should we remove the encoder and maybe add a button? No', 'Should we remove the encoder, add a button? No', 'Should we remove the encoder and use the OLED? Nope'])('a no is about all of it: %s', (t) => { expect(read(t).intents.map((i) => i.kind)).toEqual(['drop']); });
  it.each(['The meter is broken so I put 12 V on the 5 V pin', 'I measured the pin and then put 12 V on the 5 V pin', 'Without the buck converter I give 12 V to the 5 V pin', 'Bypass the regulator, 12 V straight to the 5 V pin'])('still a warning: %s', (t) => { expect(kinds(t)[0]).toMatch(/^warn\/over/); });
  it('a part that must not go is in no removal', () => { expect(read('The encoder must not go, remove the fan').intents.filter((i) => i.kind === 'remove').flatMap((i) => i.about)).toEqual(['FAN1']); });
});
describe('an objection that could not be placed', () => {
  it.each(['Remove the fan and add a button? No, only add the button', 'Remove the fan and add a button? No, just remove the fan', 'Remove the encoder, no, not the fan', 'Remove the encoder and add a button, no, the fan'])('prepares no removal: %s', (t) => { const r = read(t); expect(r.intents.some((i) => i.kind === 'remove')).toBe(false); expect(r.intents.some((i) => i.kind === 'drop' && i.topic === 'unsure')).toBe(true); });
  it('three short wishes need no model', () => { const said = nothingSaid(); const r = readPlain('lose the fan, a second knob would be nice too, and what does all that do to the power?', w, said); expect(r.intents.map((i) => i.kind)).toEqual(['remove', 'add', 'changes']); expect(doubtful(r, w, said)).toBe(false); });
});
