import { afterAll, describe, expect, it } from 'vitest';
import { readRules } from '../src/core/intent.ts';
import { Plan } from '../src/core/plan.ts';
import { Planner, readSimulation, type Got, type Planned } from '../src/core/planner.ts';
import { nothingSaid, type Said } from '../src/core/refer.ts';
import type { Block } from '../src/core/talk.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { worldOf } from '../src/server/world.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { Engine } from '../src/server/engine.ts';
import { tmp } from './kit.ts';

const e = new Engine(tmp()); afterAll(() => e.close()); e.store.setSetting('research.outside', 'off'); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const reg = labRegistry(); const o = new Orchestrator(e, reg); const extra = { desk: new Desk(e, e.dataDir), actor: 'owner' as const };
const plan = (text: string, said: Partial<Said> = {}, got: Got = {}, open = true): Planned => new Planner(worldOf(e, open ? p.id : null, { ...nothingSaid(), ...said }, null), got).make(readRules(text).intents[0]!);
const run = async (text: string, said: Partial<Said> = {}, got: Got = {}): Promise<{ status: string; blocks: Block[]; text: string; tools: string[] }> => { const x = plan(text, said, got); if (x.kind === 'ask') return { status: 'ask', blocks: [], text: x.ask, tools: [] }; if (x.kind === 'answer') return { status: 'answer', blocks: x.blocks, text: JSON.stringify(x.blocks), tools: [] }; const r = await o.run(x.plan, { projectId: p.id, extra }); const blocks = r.blocks.flatMap((b) => b.blocks); return { status: r.run.status, blocks, text: `${r.run.says} ${JSON.stringify(blocks)}`, tools: r.run.steps.map((s) => s.tool) }; };

describe('a request becomes a plan', () => {
  const WORKS: [string, string, RegExp, Partial<Said>?][] = [
    ['Explain the current power budget', 'power_look', /lower bound|typical/], ['How much power does the ESP32 need?', 'power_look', /U2/], ['Show the connections for this component', 'connections_look', /U2 has \d+|U2/, { selected: 'U2' }], ['Find the missing parts', 'missing_parts_inspect', /empty/], ['What should I do next?', 'project_next_steps', /next step/i],
    ['Why can\'t I connect this component to 5 V here?', 'topic_explain', /3\.\d V/, { selected: 'U2' }], ['What is a GPIO?', 'topic_explain', /documented GPIO pins are used/], ['What is the difference between I2C and SPI?', 'topic_explain', /Wired with I2C/], ['Why does this display need a separate supply?', 'topic_explain', /DS1/, { selected: 'DS1' }], ['What does absolute maximum mean?', 'topic_explain', /damaged/], ['Why is this power calculation incomplete?', 'topic_explain', /not known for/], ['What does a pull-up do?', 'topic_explain', /pull-up on the board/], ['What does this voltage regulator do?', 'topic_explain', /aux33|3\.3 V/i],
    ['Explain the rotary encoder', 'part_explain', /ENC1/], ['What is the BH1750?', 'component_explain', /Light/], ['Check the design', 'validation_run', /does not mean that the design is safe/], ['How big is the enclosure?', 'sizes_look', /Enclosure, inside/], ['Simulate an LED with 470 ohm at 5 V', 'simulation_run', /Not a measurement/], ['Plan the assembly', 'rule_propose', /"t":"proposal"/], ['What should I measure before I build it?', 'rule_propose', /"t":"proposal"|nothing to add/i],
    ['Compare the BME280 and the SHT45', 'component_compare', /Supply voltage/], ['Are the BME280 and the Raspberry Pi 5 compatible?', 'fit_look', /Signal voltage/], ['Can I use the active cooler with the Raspberry Pi Zero 2 W?', 'fit_look', /not Raspberry Pi Zero 2 W/], ['What could replace the rotary encoder?', 'alternatives_look', /same kind/], ['Research the BH1750', 'library_look', /already in your library|fits the words/], ['The display stays blank', 'trouble_look', /not a diagnosis/], ['Replace the Raspberry Pi 5 with a Raspberry Pi Zero 2 W', 'replacement_propose', /"t":"proposal"/],
  ];
  it.each(WORKS)('%s', async (text, tool, want, said) => { const r = await run(text, said); expect(r.tools, r.text).toContain(tool); expect(['done', 'partial'], r.text).toContain(r.status); expect(r.text).toMatch(want); expect(r.text).not.toMatch(/undefined|NaN|\[object/); });
  it('only names tools that exist and may be planned, and never changes the design', () => { for (const [t, , , said] of WORKS) { const x = plan(t, said); if (x.kind !== 'plan') throw new Error(t); expect(Plan.safeParse(x.plan).success).toBe(true); for (const s of x.plan.steps) expect(() => reg.forPlan(s.tool)).not.toThrow(); } expect(e.store.project(p.id).version).toBe(p.version); });
});
describe('when something is missing', () => {
  it('asks which exact board is meant and goes on with the answer', async () => { const x = plan('Replace the Raspberry Pi 5 with my Raspberry Pi 3'); expect(x).toMatchObject({ kind: 'ask', slot: 'to' }); if (x.kind !== 'ask') return; expect(x.options.map((q) => q.name)).toContain('Raspberry Pi 3 Model B+'); const got = Planner.answer('the 3 Model B', x.options, x.slot, x.got); expect(got!.to).toBe('raspberry-pi-3-model-b'); expect((await run('Replace the Raspberry Pi 5 with my Raspberry Pi 3', {}, got!)).text).toContain('Raspberry Pi 3 Model B'); /* The library has no Raspberry Pi 4. */ const y = plan('Replace the Raspberry Pi 5 with my Raspberry Pi 4'); if (y.kind !== 'ask') throw new Error(y.kind); expect((await run('Replace the Raspberry Pi 5 with my Raspberry Pi 4', {}, Planner.answer('the 4 Model B', y.options, y.slot, y.got)!)).text).toContain('no documents of Raspberry Pi 4 Model B yet'); expect(Planner.answer('what is a gpio', x.options, x.slot, x.got)).toBeNull(); });
  it('asks which part "this" is when nothing is selected', () => { const x = plan('Show the connections of this component'); expect(x.kind).toBe('ask'); });
  it('does not guess between two displays', () => { const x = plan('Explain the display'); expect(x.kind).toBe('ask'); if (x.kind === 'ask') expect(x.options.map((q) => q.id).sort()).toEqual(['DS1', 'DS2']); });
  it('says that a project is needed, or that a part does not exist', () => { expect(plan('Check the design', {}, {}, false)).toMatchObject({ kind: 'answer' }); expect(JSON.stringify(plan('Show the connections of the camera'))).toContain('no part that is called'); });
  it('admits what it cannot answer', () => { const x = plan('Who won the football match?'); expect(x.kind).toBe('answer'); expect(JSON.stringify(x)).toContain('could not match'); });
});
describe('history and decisions', () => {
  it('only offers a button for undo, restore and approval', () => { expect(JSON.stringify(plan('Undo that'))).toContain('nothing to undo'); e.store.createRevision(p.id, 'First', ''); expect(JSON.stringify(plan('Go back to revision 1'))).toContain('"act":"restore"'); expect(JSON.stringify(plan('Go back to revision 9'))).toContain('no such revision'); const y = plan('yes'); expect(y).toMatchObject({ kind: 'answer' }); expect(JSON.stringify(y)).toContain('only made with the buttons'); });
  it('says when nothing differs from the last revision', () => { expect(JSON.stringify(plan('Compare this design with the previous revision'))).toContain('same as in every stored revision'); });
});
it('reads the numbers of a simulation and leaves the rest to the model', () => { expect(readSimulation('Simulate a divider with 10k ohm and 4.7 kΩ at 12 V')).toMatchObject({ params: { vin: 12, r1: 10000, r2: 4700 } }); expect(readSimulation('RC with 100 nF and 1 kohm in spice')).toMatchObject({ engine: 'ngspice', params: { r: 1000, c: 1e-7 } }); expect(readSimulation('simulate the whole deck')).toBeNull(); });

describe('a beginner asks', () => {
  const said = (text: string) => JSON.stringify(plan(text));
  it('says what it cannot do and offers what is there', () => { for (const [t, words] of [['Order the parts', 'cannot order'], ['How much does it cost?', 'No price is on record'], ['Flash the ESP32', 'never switch, flash'], ['Delete this project', 'only archived on its own page'], ['Rename the project to Deck Two', 'on its own page'], ['Print the enclosure', 'Nothing is sent to a machine'], ['Make a backup', 'in the settings'], ['Save this version', 'as a revision by itself'], ['What does "unknown" mean here?', 'never counted as zero']] as const) { const x = plan(t); expect(x.kind, t).toBe('answer'); expect(JSON.stringify(x), t).toContain(words); } });
  it('has the same honest answers without a project', () => { for (const t of ['Order the parts', 'Flash the board', 'Thanks']) expect(plan(t, {}, {}, false).kind).toBe('answer'); });
  it('asks what the new part takes the place of, and names only parts of that kind', () => { const x = plan('What if I use a Raspberry Pi Zero 2 W instead?'); expect(x).toMatchObject({ kind: 'ask', slot: 'about0' }); if (x.kind === 'ask') expect(x.options.map((o) => o.id).sort()).toEqual(['U1', 'U2']); });
  it('goes on with the answer', () => { const x = plan('What if I use a Raspberry Pi Zero 2 W instead?', {}, { about0: 'U1' }); expect(x.kind).toBe('plan'); expect(JSON.stringify(x)).toContain('U1'); });
  it('looks through the library when only "something weaker" is wanted', () => { const x = plan('Swap the big computer for something weaker'); expect(x.kind).toBe('plan'); expect(JSON.stringify(x)).toContain('could replace U1'); });
  it('explains the resistor and the divider without a model', () => { expect(said('Do I need a resistor for the LED?')).toContain('led-resistor'); expect(said('Explain what a voltage divider is')).toContain('"divider"'); });
});
