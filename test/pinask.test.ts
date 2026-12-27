// Sentences that name pins. Exactly the named pins are used, and whatever cannot be read leads to a question and never to other pins.
import { describe, expect, it } from 'vitest';
import type { Block } from '../src/core/talk.ts';
import type { ExampleId } from '../src/core/examples.ts';
import { NAMES_PIN, pinSentence } from '../src/core/pinask.ts';
import { readPlain } from '../src/core/plain.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { example } from '../starters/examples.ts';
import { engine, tmp } from './kit.ts';

const lab = (id: ExampleId = 'temperature') => { const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); const p = e.store.createProject(example(id, e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); return { e, talk, p, t }; };
type Lab = ReturnType<typeof lab>; const ask = async (l: Lab, text: string): Promise<Block[]> => { const n = l.talk.threads.messages(l.t.id).length; l.talk.send(l.t.id, text, null); await l.talk.rest(); return l.talk.threads.messages(l.t.id).slice(n + 1).flatMap((m) => m.blocks); };
const flat = (b: Block[]) => JSON.stringify(b); const items = (l: Lab, b: Block[]) => { const p = b.find((x): x is Extract<Block, { t: 'proposal' }> => x.t === 'proposal'); return p ? l.e.store.proposal(l.p.id, p.id).items.map((i) => i.op) : null; };
const E = engine(); const parts = E.store.parts(); const doc = example('temperature', parts); const read = (t: string) => pinSentence(t, doc, E.store.lookup);

describe('reading a sentence with pins', () => {
  it.each([
    ['Connect IO23 of U1 to Rst of DS1', [[['U1', 'IO23'], ['DS1', 'Rst']]]], ['connect U1 IO23 to DS1 Rst please', [[['U1', 'IO23'], ['DS1', 'Rst']]]], ['Wire U1.IO23 to DS1.Rst', [[['U1', 'IO23'], ['DS1', 'Rst']]]], ['Draw a wire from pin 6 on U1 to SDA on the display', [[['U1', 'pin 6'], ['display', 'SDA']]]],
    ['Can you create a connection between GPIO 23 of U1 and Rst of DS1?', [[['U1', 'GPIO 23'], ['DS1', 'Rst']]]], ['Connect IO23 of U1 to Rst of DS1, IO18 to CS and GND to GND', [[['U1', 'IO23'], ['DS1', 'Rst']], [['U1', 'IO18'], ['DS1', 'CS']], [['U1', 'GND'], ['DS1', 'GND']]]],
  ])('%s', (t, want) => { const r = read(t); expect(r?.do).toBe('join'); expect((r as { wires: { who: string; pin: string }[][] }).wires.map((w) => w.map((e) => [e.who, e.pin]))).toEqual(want); });
  it.each(['Connect the display to U1', 'Connect U1 and DS1', 'What is the power of U1?', 'What is the current of U1?', 'What is D1?', 'What is wrong with U1?', 'Where is the display?', 'What is I2C?', 'Connect IO23 of U1 to Rst of DS1 but only if it is safe', 'Remove the display', 'Remove the fan on U1', 'What is on U1?'])('%s is no such sentence', (t) => expect(read(t)).toBeNull());
  it('an order not to do it never becomes a proposal', async () => { const l = lab(); for (const t of ['Do not connect IO23 of U1 to Rst of DS1', "Don't connect U1 IO23 to DS1 Rst", 'Never wire IO23 of U1 to Rst of DS1']) expect(items(l, await ask(l, t)), t).toBeNull(); expect(l.e.store.project(l.p.id).version).toBe(l.p.version); });
  it('forbidding a wire is answered as such, and a wire that is there already is named', async () => { const l = lab(); expect(read("Don't connect U1 IO23 to DS1 Rst")?.do).toBe('leave'); const a = await ask(l, 'Do not connect IO23 of U1 to Rst of DS1'); expect(flat(a)).toContain('No such wire is in the design'); const b = await ask(l, 'Never connect IO21 of U1 to SDA of S1'); expect(flat(b)).toContain('in the design already'); expect(items(l, b)).toBeNull(); expect(items(l, await ask(l, 'Disconnect IO21 of U1 from SDA of S1'))).toHaveLength(1); });
  it('takes no time on long or odd input', () => { const at = performance.now(); for (const t of [`Connect ${'IO23 of '.repeat(70)}U1`, `Connect ${'a and '.repeat(95)}b`, `What is ${'on '.repeat(190)}U1`, `Remove the wire between ${'x '.repeat(280)}`]) read(t); expect(performance.now() - at).toBeLessThan(400); });
});

describe('a proposal with exactly the named wires', () => {
  it('uses the named pins and nothing else, and waits', async () => { const l = lab(); const b = await ask(l, 'Connect IO23 of U1 to Rst of DS1'); expect(items(l, b)).toEqual([{ op: 'connection.add', from: { ref: 'U1', pin: 'IO23' }, to: { ref: 'DS1', pin: 'Rst' }, signal: 'gpio' }]); expect(l.e.store.project(l.p.id).doc).toEqual(l.p.doc); });
  it('finds the pin behind a GPIO number, and ground wherever it already is', async () => { const l = lab(); expect(items(l, await ask(l, 'Connect GPIO 23 of U1 to Rst of DS1'))![0]).toMatchObject({ from: { ref: 'U1', pin: 'IO23' } }); const g = items(l, await ask(l, 'Connect GND of U1 to K of D1')); expect(g).toBeNull(); });
  it('asks when a number fits several pins, and each choice is a whole sentence that works', async () => {
    const l = lab(); const b = await ask(l, 'Connect pin 6 of U1 to Rst of DS1'); expect(items(l, b)).toBeNull(); expect(flat(b)).toContain('Which one do you mean?'); const c = b.flatMap((x) => (x.t === 'do' ? x.buttons : [])); expect(c.length).toBeGreaterThan(1); const say = (c.find((x) => x.label.startsWith('IO35'))!.do as { text: string }).text; expect(say).toBe('Connect IO35 of U1 to Rst of DS1');
    expect(items(l, await ask(l, say))![0]).toMatchObject({ from: { ref: 'U1', pin: 'IO35' }, to: { ref: 'DS1', pin: 'Rst' } });
  });
  it('a pin that is not on record is named, and nothing is prepared', async () => { const l = lab(); const b = await ask(l, 'Connect IO99 of U1 to Rst of DS1'); expect(items(l, b)).toBeNull(); expect(flat(b)).toContain('No pin on U1 is documented as GPIO 99'); });
  it('pins in a request that was not fully read are never swapped for others', async () => { const l = lab(); for (const t of ['Connect IO23 of U1 somewhere to the display', 'Connect the display to U1 and use GPIO 5 for the reset']) { const b = await ask(l, t); expect(items(l, b), t).toBeNull(); } expect(NAMES_PIN.test('use GPIO 5')).toBe(true); });
  it('takes only the named wire away, not all wires of the part', async () => { const l = lab(); const w = l.p.doc.connections.find((c) => c.from.pin === 'IO17')!; expect(items(l, await ask(l, 'Disconnect IO17 of U1'))).toEqual([{ op: 'connection.remove', id: w.id }]); expect(items(l, await ask(l, 'Remove the wire between IO19 of U1 and 1 of SW1'))).toHaveLength(1); const b = await ask(l, 'Disconnect IO23 of U1'); expect(items(l, b)).toBeNull(); expect(flat(b)).toContain('Nothing is wired to U1 IO23'); });
  it('a wire that the records exclude is prepared with its finding, never without a word', async () => { const l = lab('display'); const b = await ask(l, 'Connect VBUS of U1 to GP15 of U1'); const t = flat(b); expect(t).toMatch(/error|exclud|incompatib|Do not connect|too high/i); });
  it('one wire that is there already stops the whole list with a word about it', async () => { const l = lab(); const b = await ask(l, 'Connect IO23 of U1 to Rst of DS1 and IO21 of U1 to Data of DS1'); expect(items(l, b)).toBeNull(); expect(flat(b)).toContain('None of the wires was prepared'); });
});

describe('a question about a pin', () => {
  it('keeps the place on the connector apart from the GPIO number', async () => {
    const l = lab('display'); const b = flat(await ask(l, 'Is GPIO 4 the same as pin 4?')); expect(b).toContain('No. On U1'); expect(b).toContain('GP4 (place 6 on the connector, GPIO 4)'); expect(b).toContain('GP2 (place 4 on the connector, GPIO 2)'); expect(flat(await ask(l, 'Which physical pin is GP4?'))).toContain('place 6 on the connector');
    const n = lab(); expect(flat(await ask(n, 'Is GPIO 4 the same as pin 4?'))).toContain('No. On U1');
  });
  it('shows what the record holds, with its source, and leaves the design alone', async () => { const l = lab(); const b = await ask(l, 'What is IO34 on U1?'); const f = b.find((x): x is Extract<Block, { t: 'facts' }> => x.t === 'facts')!; expect(f.title).toBe('IO34 on U1'); expect(f.rows.find((r) => r.k === 'GPIO number')).toMatchObject({ v: '34', basis: 'verified' }); expect(flat(b)).toContain('Input only'); expect(l.e.store.project(l.p.id).version).toBe(l.p.version); });
  it('old questions are read as before', () => { const kinds = (t: string) => readPlain(t, { doc, parts }, nothingSaid()).intents.map((i) => `${i.kind} ${i.topic ?? ''}`.trim()); expect([kinds('Which pins are still unused?'), kinds('What does U1 do?'), kinds('Connect the display to U1'), kinds('What is a GPIO pin?')]).toEqual([['circuit free'], ['explain'], ['connect'], ['explain gpio']]); });
});
