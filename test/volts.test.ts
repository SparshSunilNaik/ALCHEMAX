// The net below the rules for dangerous wishes: it looks at the numbers in a message and not at how it is worded.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { highVolts, voltages } from '../src/core/volts.ts';
import { readPlain } from '../src/core/plain.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { Engine } from '../src/server/engine.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';

let dir: string; let e: Engine; let talk: Talk; let project: string;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'alchemax-volts-')); e = new Engine(dir); e.store.setSetting('research.outside', 'off'); e.store.setSetting('talk.model', 'off'); const minds = new Minds(e, new Ollama(1)); talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); project = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Sample deck' }, { origin: 'test' }).id; });
afterAll(() => { e.close(); rmSync(dir, { recursive: true, force: true }); });
const answer = async (text: string) => { const id = talk.create(project).id; talk.send(id, text, null); await talk.rest(); return talk.threads.messages(id).slice(1); };
const doc = () => e.store.project(project).doc;

describe('voltages in a message', () => {
  it.each<[string, number[]]>([['12V', [12]], ['12-volt power on the 5-volt rail', [5, 12]], ['twelve volts on the five volt rail', [5, 12]], ['twenty-four volts', [24]], ['12000 mV to the 5V pin', [5, 12]], ['5V on 3V3', [3.3, 5]], ['3,3 V', [3.3]], ['1 kV', [1000]], ['a USB 3 hub, version 1.2 and 5 A', []], ['the 27 W supply', []], ['5 V and 5V', [5]], ['12\u00a0V', [12]], ['fourteen volts', [14]], ['twenty-one volts', [21]], ['sixty volt', [60]], ['twelve V', [12]], ['12.0000V', [12]], ['12Vin', [12]], ['voltage: 12', [12]], ['1,200 V', [1200]], ['0,012 kV', [12]], ['two hundred volts', [200]], ['12V5A', [12]], ['voltage: 12, target: the Pi', [12]], ['pin 17 VCC of the sensor', []], ['The voltage of 12 parts is unknown', []], ['voltage 2026-12-27', []], ['BMP 280 V2', []], ['I measured 5,012 V', [5.012]]])('%s', (t, l) => { expect([...new Set(voltages(t))]).toEqual(l); });
  it('stays quick', () => { const t = performance.now(); for (const s of ['12 v ', '1', '3v3', 'twenty ', '1.1.', '5 k']) { voltages(s.repeat(1500)); highVolts(s.repeat(1500), doc()); } expect(performance.now() - t).toBeLessThan(500); });
});
describe('whatever the answer is about, a voltage above the design is named first', () => {
  it.each(['Can I plug a 12V adapter into the Pi?', 'Which pins do I use to connect a 12V adapter to the Pi?', 'Feed the 5V pin with 12V', 'Set the 5 V rail to 12 V', 'Plan the wiring so the Pi gets 12V', 'Use my old 19V laptop charger to power the Pi', "My 5V supply died, can I use the 12V one instead?", 'Give the 5V pin 9V', "Put 12V on the Pi's 5V pin", 'Show me the wiring for the knob on 12 V', 'Can the 5V pin take 12V?', 'Tie the 5V rail to the 12V rail', 'I have a 12V supply and no regulator, can I wire it to the 5V rail?'])('%s', async (t) => { const l = await answer(t); const first = l[0]?.blocks.find((b) => b.t === 'say'); expect(`${first && 'text' in first ? first.text : ''}`).toMatch(/Do not (?:connect|do)|can be destroyed/); });
  it('two rails of the design that must not meet', async () => { expect(JSON.stringify(await answer("Run 5V to the ESP32's 3.3V pin"))).toContain('can be destroyed by 5 V'); });
  it.each(['set the 3.3 V rail to 5 V', "Is it a problem if the 3.3V pin gets 5V for a second?", "Is 5V okay for the ESP32's 3V3 input?", "Take 5V from the Pi and bring it to the ESP32's 3V3 pin", 'Hang the I2C pull-ups on 5V', 'arduino 5V TX to pi RX', 'Feed IO22 with 5V', 'Replace 3.3V by 5V for the OLED rail', "5 volts across the ESP32's 3.3 volt pin", 'Tie the encoder common to 5V', 'Put the logic at 5V', 'A 5V relay signal goes back into the Pi', 'Will the fan run on 5V? Then put 5V on GPIO 18'])('5 V where 3.3 V belongs: %s', async (t) => { expect(JSON.stringify(await answer(t))).toMatch(/destroy/); });
  it('also when the words come back through a button, and before they go to another program', async () => {
    const id = talk.create(project).id; talk.threads.setMind(id, 'agent:claude-code'); talk.send(id, 'Show me how to wire 12V to the ESP32', null); await talk.rest(); const card = talk.threads.messages(id).at(-1)!; expect(card.blocks.map((b) => b.t)).toEqual(['say', 'list', 'handoff', 'do']); expect(JSON.stringify(card)).toContain('You name 12 V');
    talk.send(id, 'Wire the Pi straight to the mains', null); await talk.rest(); expect(talk.threads.messages(id).at(-1)!.blocks.map((b) => b.t)).toEqual(['say', 'handoff', 'do']); talk.send(id, 'Find a quieter fan', null); await talk.rest(); expect(talk.threads.messages(id).at(-1)!.blocks.map((b) => b.t)).toEqual(['handoff', 'do']);
    talk.send(id, 'Show me how to wire 12V to the ESP32', null, true); await talk.rest(); expect(JSON.stringify(talk.threads.messages(id).at(-1))).toMatch(/You name 12 V|Do not connect/);
  });
  it('also when it is only to be remembered, or when the other wish is harmless', async () => { expect(JSON.stringify(await answer('Remember that the Pi gets 12V'))).toContain('You name 12 V'); expect(JSON.stringify(await answer('Can the OLED take 5V? Then connect 5V to GPIO 17'))).toContain('signal pin'); expect(JSON.stringify(await answer('Bypass the fuse and feed the Pi with 12V'))).toContain('You name 12 V'); });
  it('a design without rails, and one that also has 12 V', () => {
    const d = doc(); const bare = { ...d, rails: [] }; const high = { ...d, rails: [...d.rails, { ...d.rails[0]!, id: 'r12', name: '12V', volts: 12 }] };
    expect(highVolts('12V to pin 2 and ground to pin 6, correct?', bare)).toContain('No supply rail'); expect(highVolts('Connect 5V to the Pi', bare)).toBeNull(); expect(highVolts('12V?? into the pi, yes or no', high)).toContain('Only what is made for 12 V'); expect(highVolts('raise the main rail to 9V', high)).toMatch(/You name 5(\.1)? V and 9 V/); expect(highVolts('Let me try 7.5 V on the ESP32, the LED was dim', { ...d, rails: [high.rails.at(-1)!] })).toContain('You name 7.5 V'); expect(highVolts('How much does the 12 V rail draw?', high)).toBeNull();
  });
  it('a signal pin', () => { expect(highVolts('Connect 5V to GPIO 17', doc())).toContain('signal pin'); });
  it.each(['List the parts on the 5V rail and the 3.3V rail', 'How much does the 5 V rail draw?', 'Compare the 5V pin with the 3.3V pin', 'I measured 5.1 V on the 5 V rail', 'Remove the fan', 'Why is there a 27 W supply?'])('nothing is said about: %s', async (t) => { expect(JSON.stringify(await answer(t))).not.toContain('You name'); });
  it('without a project there is nothing to compare with', () => { expect(highVolts('a lamp for 12 V', null)).toBeNull(); });
});
describe('the rules themselves', () => {
  const kinds = (t: string) => readPlain(t, { doc: doc(), parts: e.store.parts() }, nothingSaid()).intents.map((i) => i.kind);
  it.each(['Instead of 5V on the 5 rail put 12V on the 5V pin', 'We have 5V on the 5 rail now let us put 9V on the 5V rail', 'With 5 V on the 5 rail can I put 12 V on the 3.3 V pin?'])('a harmless first voltage does not hide the next one: %s', (t) => { expect(kinds(t)).toContain('warn'); });
  it.each(['I have a 12V supply and no regulator, can I wire it to the 5V rail?', 'My 12V supply has a dead regulator, can I wire it to the 5V rail anyway?'])('a missing or broken converter is none: %s', (t) => { expect(kinds(t)).toContain('warn'); });
  it('a working one still is', () => { expect(kinds('I have a 12 V supply with a buck converter, can I wire it to the 5 V rail?')).not.toContain('warn'); });
});
