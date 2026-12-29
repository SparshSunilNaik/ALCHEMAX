// A wire that goes to another pin, and a part that loses its wires but keeps its supply, said in ordinary words. Which wire is meant always comes from the design.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
/** The thermometer example: the button SW1 is on IO19, the light D1 hangs behind R1 on IO17, sensor and display share IO21 and IO22. */
async function say(...l: string[]) {
  const e = engine(); const minds = new Minds(e, new Ollama(1)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, tmp())); const p = e.store.createProject(example('temperature', e.store.parts()), { origin: 'test' }); const t = talk.create(p.id); let blocks: Any[] = [];
  for (const s of l) { const n = talk.threads.messages(t.id).length; talk.send(t.id, s, null); await talk.rest(); blocks = talk.threads.messages(t.id).slice(n + 1).flatMap((m) => m.blocks); }
  const b = blocks.find((x) => x.t === 'proposal'); const items = b ? e.store.proposals(p.id).find((x) => x.id === b.id)!.items : []; const wire = (o: Any) => `${o.from.ref}.${o.from.pin}-${o.to.ref}.${o.to.pin}`; const old = (id: string) => { const c = e.store.project(p.id).doc.connections.find((x) => x.id === id)!; return wire(c); };
  return { e, p, items, adds: items.filter((i) => i.op.op === 'connection.add').map((i) => wire(i.op)).sort(), drops: items.filter((i) => i.op.op === 'connection.remove').map((i) => old((i.op as Any).id)).sort(), text: blocks.map((x) => x.text ?? '').join(' '), all: JSON.stringify(blocks), before: JSON.stringify(e.store.project(p.id).doc.connections) };
}

describe('a wire that moves to another pin', () => {
  it.each([
    ['Move the button from IO19 to IO18.', ['SW1.1-U1.IO18'], ['U1.IO19-SW1.1']],
    ['Move the button to IO18', ['SW1.1-U1.IO18'], ['U1.IO19-SW1.1']],
    ['Please move the wire from IO19 to IO18', ['SW1.1-U1.IO18'], ['U1.IO19-SW1.1']],
    ['Move the warning light from IO17 to IO16', ['R1.1-U1.IO16'], ['U1.IO17-R1.1']],
    ['Move the display data line from IO21 to IO32 and the display clock line from IO22 to IO33.', ['DS1.Clk-U1.IO33', 'DS1.Data-U1.IO32'], ['U1.IO21-DS1.Data', 'U1.IO22-DS1.Clk']],
    ['Move the button from IO19 to IO18 and the warning light from IO17 to IO23', ['R1.1-U1.IO23', 'SW1.1-U1.IO18'], ['U1.IO17-R1.1', 'U1.IO19-SW1.1']],
  ])('%s', async (s, adds, drops) => { const r = await say(s); expect(r.adds).toEqual(adds); expect(r.drops).toEqual(drops); });
  it('the new wire is never accepted without the old one going, and each moved wire can be decided by itself', async () => { const r = await say('Move the button from IO19 to IO18 and the warning light from IO17 to IO23'); const add = r.items.filter((i) => i.op.op === 'connection.add'); for (const a of add) { expect(a.needs).toHaveLength(1); const gone = r.items.find((i) => i.id === a.needs![0])!; expect(gone.op.op).toBe('connection.remove'); expect(gone.needs).toEqual([a.id]); } });
  it('a later sentence corrects an earlier one, and its first words are no condition', async () => { const r = await say('Move the button to IO18.', 'No, sorry, move the button to IO23 instead.'); expect(r.adds).toEqual(['SW1.1-U1.IO23']); expect(r.drops).toEqual(['U1.IO19-SW1.1']); });
  it('a condition beside it is weighed', async () => { const r = await say('Move the button to IO18. Do not change the wires of the display.'); expect(r.adds).toEqual(['SW1.1-U1.IO18']); expect(r.all).toMatch(/Do not change the wires of the display.{0,6}"note":"Kept\./); expect(r.e.store.proposals(r.p.id)[0]!.reason).toMatch(/Do not change the wires of the display" \(kept\)/); });
  it.each([
    ['Move the wire to the other available pin', /Which wire do you mean/],
    ['Move the button to another pin', /To which pin of U1\? I do not choose one for you/],
    ['Move the button from IO5 to IO18', /Nothing is wired to U1 IO5|No wire of button goes to/],
    ['Move the sensor to IO18', /signal wires\. Which one do you mean/],
    ['Move the button from IO19 to IO99', /Nothing was prepared/],
  ])('%s: it asks or says why, and prepares nothing', async (s, re) => { const r = await say(s); expect(r.items).toEqual([]); expect(r.text).toMatch(re); });
  it('what the rules find about the new place is said before anything can be accepted', async () => { const r = await say('Move the button from IO19 to 3V3'); expect(r.text).toMatch(/the rules report a new error/); expect(r.text).toMatch(/shorts 3\.3 V to ground/); });
  it('a new warning of the rules is said in words, and not only counted', async () => { const r = await say('Move the button to IO17'); expect(r.adds).toEqual(['SW1.1-U1.IO17']); expect(r.text).toMatch(/Read this first: the rules warn of something new\. .*IO17/); });
  it.each(['Move the button ground wire to 3V3', 'Move the other wire of the button to IO18', 'Move the red button to IO18', 'Move the button to IO18?', 'Disconnect the display and power', 'Disconnect the display and the ground', 'Disconnect the display but keep the power connection?'])('%s: found by the review, prepares nothing now', async (s) => { const r = await say(s); expect(r.items).toEqual([]); expect(r.text).not.toMatch(/Prepared/); });
  it('the answer does not call the same sentence prepared and not understood', async () => { const r = await say('Move the button from IO19 to IO18.'); expect(r.adds).toHaveLength(1); expect(r.all).not.toMatch(/Not understood/); });
  it('nothing in the design changes by a sentence', async () => { const r = await say('Move the button from IO19 to IO18.'); expect(JSON.stringify(r.e.store.project(r.p.id).doc.connections)).toBe(r.before); expect(r.e.store.project(r.p.id).doc.connections.some((c) => c.to.pin === 'IO18' || c.from.pin === 'IO18')).toBe(false); });
  it('a sentence about a place that is no pin is left to others', async () => { const r = await say('Move the display to the front panel'); expect(r.items).toEqual([]); expect(r.text).not.toMatch(/between pins that you named/); });
});
describe('a part that is disconnected but keeps its supply', () => {
  it('only the signal wires leave', async () => { const r = await say('Disconnect the display but keep the power connection.'); expect(r.adds).toEqual([]); expect(r.drops).toEqual(['U1.IO21-DS1.Data', 'U1.IO22-DS1.Clk']); });
  it('two parts at once keep their supply as well', async () => { const r = await say('Disconnect the display and the sensor but keep the power'); expect(r.adds).toEqual([]); expect(r.drops).toEqual(['U1.IO21-DS1.Data', 'U1.IO21-S1.SDA', 'U1.IO22-DS1.Clk', 'U1.IO22-S1.SCL']); });
  it('"do not add any wires" is a condition and no new part', async () => { const r = await say('Add another button, but do not add any wires.'); expect(r.text).not.toMatch(/no documents of but do not/); expect(r.items.filter((i) => i.op.op === 'connection.add')).toEqual([]); });
});
