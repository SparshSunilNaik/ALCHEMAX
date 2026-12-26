import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { readPlain } from '../src/core/plain.ts';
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
describe('a type code from a flea market', () => { it('needs no language model, also with "what is it" behind it', () => { const r = read('I found a small board called VL53L1X, what is it and would it fit in here?'); expect(r.intents.map((i) => i.kind)).toEqual(['research']); expect(r.left).toEqual([]); }); });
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
