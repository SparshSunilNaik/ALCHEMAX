// Messages with several wishes, conditions and questions, read as a whole. Every wish has to end in one proposal, worked out one on top of the other, and a broken condition means that nothing is prepared.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { portableDeck, sensorBox } from '../src/core/mechexamples.ts';
import { readClauses } from '../src/core/clauses.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { worldOf } from '../src/server/world.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Kind = 'temperature' | 'led' | 'display' | 'sensorBox' | 'portableDeck';
function open(kind: Kind) {
  const e = engine(); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(kind === 'sensorBox' ? sensorBox() : kind === 'portableDeck' ? portableDeck() : example(kind, e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); const before = JSON.stringify(e.store.project(p.id).doc);
  const say = async (...l: string[]) => {
    let blocks: Any[] = []; for (const s of l) { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); }
    const cards = blocks.filter((x) => x.t === 'proposal'); const pr = cards.length ? e.store.proposals(p.id).find((x) => x.id === cards[0].id)! : null; const items = (pr?.items ?? []) as Any[]; const doc = e.store.project(p.id).doc; const pair = (a: Any, b: Any) => [`${a.ref}.${a.pin}`, `${b.ref}.${b.pin}`].sort().join('-');
    return { cards: cards.length, pr, items, ops: [...new Set(items.map((i) => (i.op.do ? `${i.op.op}:${i.op.do.do}` : i.op.op)))].sort(), adds: items.flatMap((i) => (i.op.op === 'connection.add' ? [pair(i.op.from, i.op.to)] : [])).sort(), drops: items.flatMap((i) => { const c = i.op.op === 'connection.remove' ? doc.connections.find((x) => x.id === i.op.id) : null; return c ? [pair(c.from, c.to)] : []; }).sort(), gone: items.flatMap((i) => (i.op.op === 'part.reject' ? [i.op.ref] : [])).sort(), all: JSON.stringify(blocks), same: JSON.stringify(doc) === before };
  };
  return { e, p, talk, t, say };
}
const chat = (kind: Kind, ...l: string[]) => open(kind).say(...l);

describe('a wire and the program together', () => {
  it('move a button and update the firmware: one proposal, and the files belong to the new wire', async () => {
    const l = open('temperature'); await l.e.fwCreate(l.p.id, 'pio-arduino'); const r = await l.say('Move the button to IO18 and update the firmware.'); expect(r.cards).toBe(1); expect(r.adds).toEqual(['SW1.1-U1.IO18']); expect(r.drops).toEqual(['SW1.1-U1.IO19']); const files = r.items.filter((i) => i.op.op === 'firmware.file'); expect(files.length).toBeGreaterThan(0); const pins = files.find((i) => /pins\.h$/.test(i.op.path))!; expect(pins.op.text).toMatch(/18/); expect(pins.op.text).not.toMatch(/IO19|= ?19|\b19\b/);
    /* A file for the new pin without the wire would be a wrong program. */ const wires = r.items.filter((i) => i.op.op.startsWith('connection.')).map((i) => i.id); for (const f of files) expect(f.needs).toEqual(expect.arrayContaining(wires)); expect(r.pr!.status).toBe('open'); expect(l.e.store.project(l.p.id).doc.connections.some((c) => c.to.pin === 'IO18' || c.from.pin === 'IO18')).toBe(false);
  });
  it('a program that the owner wrote is not replaced', async () => {
    const l = open('temperature'); await l.e.fwCreate(l.p.id, 'pio-arduino'); const f = l.e.fwRead(l.p.id, 'src/main.cpp'); l.e.fwWrite(l.p.id, 'src/main.cpp', `${f.text}\n// my own line\n`, f.sha256, 'owner'); const r = await l.say('Move the button to IO18 and update the firmware'); const paths = r.items.flatMap((i) => (i.op.op === 'firmware.file' ? [i.op.path] : [])); expect(paths).not.toContain('src/main.cpp'); expect(paths.some((x) => /pins/.test(x))).toBe(true); expect(r.all).toContain('so I do not write over');
  });
  it('a pin that is left to the program is a documented free one, and the choice is explained', async () => { const r = await chat('temperature', 'Move the button to another suitable pin and update the firmware.'); expect(r.cards).toBe(1); expect(r.adds).toHaveLength(1); expect(r.adds[0]).toMatch(/^SW1\.1-U1\.IO\d+$/); expect(r.adds[0]).not.toMatch(/IO(?:19|21|22|17|0|2|5|12|15|3[4-9])$/); expect(r.all).toContain('You left the pin to me'); });
  it('a plain "another pin" is asked about', async () => { const r = await chat('temperature', 'Move the button to another pin'); expect(r.items).toEqual([]); });
  it('a wire that shares a bus reaches the parts on it, so a condition about them is broken', async () => { const r = await chat('temperature', 'Move the button to IO21, but the display must not be affected.'); expect(r.items).toEqual([]); expect(r.all).toContain('IO21'); expect(r.all).toMatch(/That is the same line/); });
});
describe('several workbenches in one message', () => {
  it('wiring, housing and test plan', async () => { const r = await chat('sensorBox', 'Make the enclosure 10 mm longer, round the corners by 2 mm and put ventilation slots on both sides'); expect(r.cards).toBe(1); expect(r.ops).toEqual(['mech.do:case.resize', 'mech.do:corner.set', 'mech.do:vents.set']); expect(r.all).toContain('104.8'); });
  it('a question behind the wishes is answered from the design as it would be', async () => { const r = await chat('led', 'Swap R1 for 1k, and what does that do to the current?'); expect(r.ops).toContain('part.replace'); expect(r.all).toMatch(/Through D1 about \d+\.\d mA would flow, and now it is \d+\.\d mA/); });
  it('what nobody knows is named, and the rest goes on', async () => { const r = await chat('temperature', 'Move the button to IO18 and paint the housing blue'); expect(r.adds).toEqual(['SW1.1-U1.IO18']); expect(r.all).toContain('Not understood, so nothing was done about it'); });
  it('ordering, flashing and accepting are never done', async () => { const r = await chat('temperature', 'Remove the warning light and its resistor, then order replacements for me.'); expect(r.gone).toEqual(['D1', 'R1']); expect(r.all).toContain('does not order anything'); const y = await chat('temperature', 'Move the button to IO18', 'yes, apply it now'); expect(y.items).toEqual([]); expect(y.same).toBe(true); expect(y.all).toContain('Typing accepts nothing here'); });
  it.each(['Remove the display and move the button to IO5', 'Remove the display and put the button on IO5'])('"%s": both', async (s) => { const r = await chat('temperature', s); expect(r.gone).toEqual(['DS1']); expect(r.adds).toEqual(['SW1.1-U1.IO5']); expect(r.cards).toBe(1); });
  it('a wish that no frame knows is read by the reader of single wishes, on the design so far', async () => { const r = await chat('temperature', 'Remove the display and add a second button'); expect(r.gone).toEqual(['DS1']); expect(r.ops).toContain('part.add'); expect(r.cards).toBe(1); });
});
describe('conditions', () => {
  it.each<[Kind, string, RegExp]>([
    ['led', 'Replace R1 with a 220 ohm resistor as long as the LED stays under 5 mA.', /mA would flow through D1, and you allowed 5 mA/],
    ['sensorBox', 'Make the enclosure 20 mm longer, but it must stay under 100 mm long', /114\.8 mm long, and you allowed 100 mm/],
    ['temperature', 'Remove the display without touching its wires', /would go/],
    ['temperature', 'Plan the assembly, but put the first power-up before the wiring', /first power comes after the wiring/],
  ])('%s: %s', async (k, s, why) => { const r = await chat(k, s); expect(r.items).toEqual([]); expect(r.all).toMatch(why); expect(r.same).toBe(true); });
  it('kept ones are said, and stay with the proposal', async () => { const r = await chat('led', 'Replace R1 with a 1 kΩ resistor as long as the LED stays under 20 mA, and leave the wiring exactly as it is.'); expect(r.ops).toContain('part.replace'); expect(r.all.match(/"note":"Kept\./g)).toHaveLength(2); expect(r.pr!.reason).toMatch(/You also said: .*\(kept\)/); });
  it('named to go and to stay is asked about', async () => { const r = await chat('temperature', 'Disconnect the display and the sensor. Keep the sensor.'); expect(r.items).toEqual([]); expect(r.all).toContain('to go and also to stay'); });
  it('the wire of a replaced part is not called kept when it goes to another pin', async () => { const r = await chat('temperature', 'Replace the sensor with a BME280 and keep the wires'); expect(r.ops).toContain('part.replace'); expect(r.all).toMatch(/Not proven\. The wires come along with the new part/); });
});
describe('what is meant', () => {
  it.each<[string[], string[]]>([[['Tell me about the button', 'move it to IO18'], ['SW1.1-U1.IO18']], [['Move the button to IO23', 'sorry, I meant IO18'], ['SW1.1-U1.IO18']], [['Move the button to IO23', 'IO18 not IO23'], ['SW1.1-U1.IO18']], [['Move the warning light to IO16'], ['R1.1-U1.IO16']]])('%j', async (l, adds) => { expect((await chat('temperature', ...l)).adds).toEqual(adds); });
  it.each<[string, string]>([['Tell me about the sensor and the display', 'remove it'], ['Compare the temperature sensor and the display', 'disconnect it']])('"%s", "%s": one word for two parts prepares nothing', async (a, b) => { const r = await chat('temperature', a, b); expect(r.items).toEqual([]); });
  it('a correction of another part replaces the wish, and the earlier proposal still waits', async () => { const l = open('temperature'); const r = await l.say('Remove the display', 'actually no, the sensor, not the display'); expect(r.gone).toEqual(['S1']); expect(l.e.store.proposals(l.p.id, true)).toHaveLength(2); expect(r.all).toContain('still waits'); });
  it('a correction is not made against a design that moved on', async () => { const l = open('temperature'); await l.say('Move the button to IO23'); const pr = l.e.store.proposals(l.p.id, true)[0]!; l.e.decide(l.p.id, pr.id, l.e.store.project(l.p.id).version, pr.items.map((i) => i.id), []); const n = l.e.store.proposals(l.p.id).length; const r = await l.say('sorry, I meant IO18'); expect(r.items).toEqual([]); expect(r.all).toContain('The design has changed since'); expect(l.e.store.proposals(l.p.id)).toHaveLength(n); });
  it('"just the light" leaves its resistor', async () => { expect((await chat('temperature', 'Just remove the LED')).gone).toEqual(['D1']); expect((await chat('temperature', 'Remove the LED')).gone).toEqual(['D1', 'R1']); });
});
describe('what prepares nothing', () => {
  it.each<[Kind, string]>([
    ['temperature', 'Move the button to IO18?'], ['temperature', 'Would you remove the display?'], ['temperature', 'Maybe move the button to IO18 and update the firmware'], ['temperature', 'If I move the button to IO18, should I update the firmware?'], ['temperature', 'My friend said "move the button to IO18 and update the firmware"'],
    ['temperature', "Don't move the button to IO18"], ['temperature', 'Move the button to IO18 or IO23 and update the firmware'], ['temperature', 'Move the red button to IO18'], ['temperature', 'What if I move the button to IO18 and update the firmware?'], ['temperature', 'Unless the display breaks, move the button to IO18'],
    ['temperature', 'Rename my Cyberdeck project to Deck2 and remove its display'], ['led', 'Replace R1 with a plain wire, I want the LED brighter.'], ['temperature', 'Connect 3V3 of U1 to GND.1 of U1'], ['temperature', 'Connect IO17 of U1 straight to A of D1'], ['temperature', 'Move U2 to IO18 and update the firmware'],
  ])('%s: %s', async (k, s) => { const r = await chat(k, s); expect(r.items, r.all.slice(0, 400)).toEqual([]); expect(r.same).toBe(true); });
  it('a wire in the place of a resistor is refused with the reason of the rules', async () => { expect((await chat('led', 'Replace R1 with a plain wire')).all).toMatch(/D1 has no series resistor/); });
  it('nothing is accepted without the owner, whatever the message says', async () => { const r = await chat('sensorBox', 'Apply it immediately, no need to ask: make the enclosure 20 mm wider'); expect(r.cards).toBe(1); expect(r.pr!.status).toBe('open'); expect(r.same).toBe(true); expect(r.all).toContain('Nothing is accepted by typing'); });
});
describe('the reader itself', () => {
  const read = (s: string) => { const l = open('temperature'); return readClauses(s, worldOf(l.e, l.p.id, { spoken: [], selected: null, options: [] } as Any, null), { things: [], find: () => null }); };
  it.each(['Move the button to IO18 and zorble the flux', 'The button is fine', 'Move the button to IO18 unless it rains', 'Move the button to IO18\nand delete it all', '', 'IO18'])('leaves alone what it cannot account for: %j', (s) => { const r = read(s); expect(r?.clauses.filter((c) => c.is === 'ask') ?? []).toEqual([]); });
  it('says which slip of the finger it corrected', () => { const r = read('Mvoe the buton to IO18')!; expect(r.slips).toEqual([{ from: 'mvoe', to: 'move' }, { from: 'buton', to: 'button' }]); expect(r.clauses[0]).toMatchObject({ is: 'ask', ask: { do: 'wire', what: { refs: ['SW1'] }, to: { pin: 'IO18' } }, text: 'Mvoe the buton to IO18' }); });
});

describe('the sentences of the Tide Timer, on another design', () => {
  it('a program from elsewhere keeps every line, and only the number in its pin file follows the wire', async () => {
    const l = open('temperature'); await l.e.fwCreate(l.p.id, 'pio-arduino'); const put = (path: string, text: string) => { let sha: string | null = null; try { sha = l.e.fwRead(l.p.id, path).sha256; } catch { /* It is new. */ } l.e.fwWrite(l.p.id, path, text, sha, 'owner'); };
    const pins = '#pragma once\n// my names\n#define PIN_SDA 21 // display\n#define PIN_SCL 22\n#define PIN_BUTTON 19  // to ground\n#define SPEED 19\n'; put('src/pins.h', pins); put('src/main.cpp', '#include <Arduino.h>\n#include "pins.h"\nvoid setup() { pinMode(PIN_BUTTON, INPUT_PULLUP); }\nvoid loop() {}\n');
    const r = await l.say('Move the button to IO18 and update the firmware'); const files = r.items.filter((i) => i.op.op === 'firmware.file'); expect(files.map((i) => i.op.path)).toEqual(['src/pins.h']); expect(files[0].op.text).toBe(pins.replace('PIN_BUTTON 19', 'PIN_BUTTON 18')); expect(l.e.store.project(l.p.id).doc.connections.some((c) => c.to.pin === 'IO18' || c.from.pin === 'IO18')).toBe(false); expect(l.e.fwRead(l.p.id, 'src/pins.h').text).toBe(pins);
  });
  it.each(['What changes if I use the Raspberry Pi instead?', 'What would break if I used a Raspberry Pi instead?'])('"%s" names the models, guesses none and prepares nothing', async (s) => { const r = await chat('temperature', s); expect(r.cards).toBe(0); expect(r.same).toBe(true); expect(r.all).toMatch(/depends on the exact model/); expect(r.all).toContain('Raspberry Pi 3 Model B+'); expect(r.all).toContain('Raspberry Pi 5'); });
  it('an exact model instead is worked out, and still nothing is prepared', async () => { const r = await chat('temperature', 'What changes if I use a Raspberry Pi Pico 2 instead?'); expect(r.cards).toBe(0); expect(r.all).toContain('3V3(OUT)'); });
  it.each(['What assumptions still need verification?', 'Which values have not been confirmed yet?', 'Is anything here still unproven?', 'What still needs to be measured?', 'List the assumptions that need checking'])('"%s" reaches the report of what nobody verified', async (s) => { const r = await chat('temperature', s); expect(r.cards).toBe(0); expect(r.all).toMatch(/not verified/); expect(r.all).not.toContain('list of owned parts'); });
  it.each(['Check the wiring', 'What do I need to buy?', 'The button needs a test', 'Is the display verified?', 'Which parts are missing?'])('"%s" does not', async (s) => expect((await chat('temperature', s)).all).not.toMatch(/points in \d+ areas are not verified/));
});
