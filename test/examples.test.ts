// The six example circuits, the way from idea to simulation, the lessons that use the open circuit, and who does which work.
import { describe, expect, it } from 'vitest';
import { runChecks } from '../src/core/checks.ts';
import { questionsFor } from '../src/core/circuitask.ts';
import { electrical } from '../src/core/electrical.ts';
import { ENGINEERS, TASK_KINDS } from '../src/core/events.ts';
import { EXAMPLE_IDS, EXAMPLES, pathOf, type ExampleId } from '../src/core/examples.ts';
import { TOPICS } from '../src/core/learn.ts';
import { HERE_IDS, hereIn } from '../src/core/lesson.ts';
import { asCircuit, lift } from '../src/core/lift.ts';
import { readPlain } from '../src/core/plain.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { kindOf } from '../src/core/verdict.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { example } from '../starters/examples.ts';
import { design, engine, lookup as made } from './kit.ts';

const E = engine(); const L = E.store.lookup; const parts = E.store.parts(); const make = (id: ExampleId) => example(id, parts); const says = (id: string, d: ProjectDoc, look = L) => hereIn(id, d, look)?.says.join(' ') ?? null;

describe('the example circuits', () => {
  it.each(EXAMPLE_IDS)('%s is marked as made up, has no conflict, and claims nothing that nobody did', (id) => {
    const d = make(id); expect(ProjectDoc.parse(d)).toEqual(d); expect(d.name).toMatch(/^Example [A-F]: .+\(fictional\)$/); expect(d.name).toContain(EXAMPLES[id].name); const r = runChecks(d, L); expect(r.findings.filter((f) => ['incompatible', 'possible'].includes(kindOf(f))).map((f) => f.title)).toEqual([]);
    expect(d.connections.every((c) => c.status === 'provisional')).toBe(true); expect(d.checks.length).toBeGreaterThan(0); expect(d.checks.every((t) => t.status === 'pending')).toBe(true); expect(d.connections.length).toBeGreaterThan(1);
    for (const p of d.parts) if (p.componentId) expect(L(p.componentId), p.ref).toBeDefined(); else if (p.pins) expect(p.pins.length, `${p.ref} is a stand-in and brings its own pins`).toBeGreaterThan(1); else { expect(d.connections.some((x) => x.from.ref === p.ref || x.to.ref === p.ref), `${p.ref} is not chosen, so it has no wires`).toBe(false); expect(d.unknowns.length).toBeGreaterThan(0); }
  });
  it('each one can be added through the app, and leaves the other projects alone', () => { const e = engine(); const own = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'starter', slug: 'cyberdeck-prototype-zero' }); const was = JSON.stringify(e.store.project(own.id)); for (const id of EXAMPLE_IDS) expect(e.store.createProject(example(id, e.store.parts()), { origin: 'sample', demo: true }).demo).toBe(true); expect(JSON.stringify(e.store.project(own.id))).toBe(was); });
  it('the way through an example says what is there and what is open', () => {
    const path = (id: ExampleId, ran: Parameters<typeof pathOf>[4] = null) => { const d = make(id); return pathOf(d, L, runChecks(d, L), lift(d, L), ran); }; expect(path('resistors').map((s) => s.name)).toEqual(['Idea', 'Parts', 'Connections', 'Checks', 'Simulation']);
    expect(path('resistors').at(-1)).toMatchObject({ state: 'open', says: 'Ready to run' }); expect(path('resistors', { outcome: 'info', now: 'same' }).at(-1)).toMatchObject({ state: 'there', says: 'Ran with ngspice, with ideal parts' }); expect(path('resistors', { outcome: 'info', now: 'changed' }).at(-1)).toMatchObject({ state: 'open', says: 'Ran for an earlier wiring' });
    expect(path('display').at(-1)).toMatchObject({ state: 'not possible' }); expect(path('led')[2]!.says).toContain('0 compared with the datasheets by you');
  });
  it('an empty project is open everywhere and never "there"', () => { const d = design({ parts: [] }); expect(pathOf(d, made, runChecks(d, made), lift(d, made), null).some((s) => s.state === 'there')).toBe(false); });
  it('real ngspice agrees with sums done by hand', async () => {
    const run = async (id: ExampleId) => { const e = engine(); const p = e.store.createProject(example(id, e.store.parts()), { origin: 'sample', demo: true }); await e.circuit(p.id, asCircuit(lift(p.doc, e.store.lookup), { id: 'c1', name: 'x', version: p.version })); return JSON.stringify(e.evidenceRows(e.store.project(p.id)).map((x) => e.store.evidence(x.id))); };
    // 5 V over 10 kohm, with 10 kohm and 10 kohm side by side below it: 5 * 5 / 15.
    expect(await run('resistors')).toMatch(/1\.666/); expect(await run('rc')).toMatch(/4\.966/);
  }, 60_000);
});

describe('lessons that start with the open circuit', () => {
  it('every lesson belongs to a written topic', () => { for (const id of HERE_IDS) expect(TOPICS.some((t) => t.id === id), id).toBe(true); });
  it('uses the values of the circuit, and works them out right', () => {
    expect(says('resistance', make('resistors'))).toContain('10 kΩ'); expect(says('divider', make('resistors'))).toContain('5 V times 10 kΩ divided by 20 kΩ is 2.5 V. R3 also hangs there'); expect(says('capacitor', make('rc'))).toContain('10 kΩ times 100 µF is 1 s'); expect(says('led-resistor', make('temperature'))).toContain('From 3.3 V, 1.4 V is left for R1, and that lets about 4.24 mA through');
    expect(says('digital-buses', make('temperature'))).toContain('DS1, S1 and U1 share I2C on SCL and SDA'); expect(says('voltage', make('rc'))).toBe('J1 PLUS gives 5 V, by assumption.');
  });
  it('says "at least" when a current is not on record, and names who is missing', () => { const d = cyberdeck(parts); expect(says('current', d)).toMatch(/at least .+Nobody has written down what .*FAN1/); expect(says('watts', d)).toContain('is at least'); });
  it('says that something is not there instead of making it up', () => {
    const d = design({ parts: [] }); for (const id of HERE_IDS) { const t = says(id, d, made); if (t !== null) expect(t, id).not.toMatch(/\d ?(?:V|A|mA|W|Ω|kΩ)\b/); }
    expect(says('domains', make('display'))).toContain('DS1 has no fixed signal voltage on record. The wired pins take up to 5 V.'); expect(says('watts', make('led'))).toBe('No current is on record here, so no power can be worked out.');
  });
  it('never says that a wire is open when its verdict says that every comparison was possible', () => {
    for (const id of EXAMPLE_IDS) { const d = make(id); const m = electrical(d, L); const open = /signal voltage of (.+?) is not on record, and/.exec(says('domains', d)!)?.[1]?.split(/, | and /) ?? []; const clear = m.wires.filter((w) => !['power', 'ground'].includes(w.signal) && w.verdict === 'clear').flatMap((w) => [w.from.split(':')[0]!, w.to.split(':')[0]!]); for (const r of open) expect(clear, `${id} ${r}`).not.toContain(r); }
  });
  it('the circuit page offers only questions that the reader knows', () => {
    for (const id of EXAMPLE_IDS) { const d = make(id); const ats = [{ part: null, wire: null }, ...d.parts.map((p) => ({ part: p.ref, wire: null })), ...d.connections.map((c) => ({ part: null, wire: c.id }))]; const all = new Set(['diagram', 'power', 'sim', 'talk'].flatMap((tab) => ats.flatMap((at) => questionsFor(d, L, { tab, ...at, marked: true, first: EXAMPLES[id].try })))); for (const q of all) { const r = readPlain(q, { doc: d, parts }, nothingSaid()); expect(r.sure, q).toBe(true); expect(r.left, q).toEqual([]); expect(r.intents.length, q).toBe(1); } }
  });
  it('does not change the design', () => { const d = make('desk'); const was = JSON.stringify(d); for (const id of HERE_IDS) hereIn(id, d, L); expect(JSON.stringify(d)).toBe(was); });
  it.each([['What is voltage?', 'voltage'], ['Explain current in my circuit', 'current'], ['What does a resistor do?', 'resistance'], ['What are watts?', 'watts'], ['Explain capacitors', 'capacitor'], ['What is an analog signal?', 'analog'], ['Explain voltage domains', 'domains'], ['How do parts talk to each other?', 'digital-buses'], ['What does a simulation tell me?', 'simulation'], ['Why should I measure?', 'measuring']])('"%s" is read as %s', (q, id) => expect(readPlain(q, { doc: make('temperature'), parts }, nothingSaid()).intents.map((i) => `${i.kind} ${i.topic}`)).toEqual([`explain ${id}`]));
});

describe('who does which work', () => {
  const e = engine(); const reg = labRegistry(new Minds(e, new Ollama(1))); const kind = (tool: string, a: Record<string, unknown> = {}) => { const j = reg.forPlan(tool).job; return typeof j === 'function' ? j(a) : j; }; const who = (tool: string, a: Record<string, unknown> = {}) => TASK_KINDS[kind(tool, a)!].engineer;
  it('gives each kind of electrical question to the engineer whose field it is', () => {
    expect([who('circuit_look', { ask: 'free' }), who('circuit_look', { ask: 'link' }), who('circuit_look', { ask: 'needs' }), who('supply_look'), who('sizes_look'), who('findings_look')]).toEqual(['chip', 'flux', 'probe', 'volt', 'bolt', 'probe']);
    for (const t of Object.values(TASK_KINDS)) expect(ENGINEERS[t.engineer]).toBeDefined();
  });
});
