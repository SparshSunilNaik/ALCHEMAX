import { describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { INTENT_KINDS, Intent, ownedIn, readRules, type IntentKind } from '../src/core/intent.ts';
import { choose, nothingSaid, refer, referFinding } from '../src/core/refer.ts';
import { fromSorted, SORTS } from '../src/core/sort.ts';
import { runChecks } from '../src/core/checks.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const deck = cyberdeck(parts); const world = { doc: deck, parts, labels: [{ ref: 'DS1', label: '7 inch touch display' }, { ref: 'DS2', label: 'Status display' }, { ref: 'A1', label: 'NVMe storage' }, { ref: 'FAN1', label: 'Active cooler' }] };
const said = (x: Partial<ReturnType<typeof nothingSaid>> = {}) => ({ ...nothingSaid(), ...x });
type Row = [string, IntentKind, Partial<Intent>?];
/** What people say, and what it means. Every row of the command guide is in here. */
const SAYS: Row[] = [
  ['Replace this Raspberry Pi 5 with my Raspberry Pi 3', 'replace', { about: ['Raspberry Pi 5'], to: 'Raspberry Pi 3' }], ['I own a Raspberry Pi 3. Can I use it instead of the Pi 5?', 'replace', { about: ['Raspberry Pi 5'], to: 'Raspberry Pi 3' }], ['Would a Pico work instead of the ESP32?', 'replace', { about: ['ESP32'], to: 'Pico' }], ['What could replace the fan?', 'replace', { about: ['fan'] }],
  ['Remove the NVMe storage', 'remove', { about: ['NVMe storage'] }], ['Could you please remove the NVMe adapter?', 'remove', { about: ['NVMe adapter'] }], ['Take out the fan', 'remove', { about: ['fan'] }],
  ['Use a smaller display', 'modify', { aim: 'smaller', about: ['display'] }], ['Swap the display for a smaller one', 'modify', { aim: 'smaller', about: ['display'] }], ['Make the enclosure smaller', 'modify', { aim: 'smaller', about: ['enclosure'] }], ['Reduce the estimated power consumption', 'modify', { aim: 'less-power', about: [] }], ['Can you make the deck use less power?', 'modify', { aim: 'less-power' }], ['Is there a cheaper display?', 'modify', { aim: 'cheaper', about: ['display'] }],
  ['Add an ESP32', 'add', { about: ['ESP32'] }], ['Add a rotary encoder', 'add', { about: ['rotary encoder'] }], ['Connect DS2 to U1', 'connect', { about: ['DS2'], to: 'U1' }], ['Connect U2 GPIO4 to SW1 1', 'connect', { about: ['U2 GPIO4'], to: 'SW1 1' }], ['Disconnect SW1 from U2', 'disconnect', { about: ['SW1'], to: 'U2' }],
  ['Explain the current power budget', 'power', { long: true, about: [] }], ['How much current does the display draw?', 'power', { about: ['display'] }], ['Review this power architecture', 'power'],
  ['Show the connections for this component', 'connections', { about: ['this component'] }], ['How is DS2 connected?', 'connections', { about: ['DS2'] }], ['Is the touch display compatible with the Raspberry Pi 3?', 'compatibility', { about: ['touch display'], to: 'Raspberry Pi 3' }], ['Can I connect the keyboard to the ESP32?', 'compatibility', { about: ['keyboard'], to: 'ESP32' }],
  ['How big is the display?', 'dimensions', { about: ['display'] }], ['Does the Raspberry Pi 5 fit in the enclosure?', 'dimensions', { about: ['Raspberry Pi 5'] }], ['Help me design the enclosure', 'dimensions', { about: ['enclosure'] }],
  ['Find the missing parts', 'missing'], ['What parts do I still need to buy?', 'missing'], ['Compare this design with the previous revision', 'revisions', { revision: 'previous' }], ['What changed since revision 3?', 'revisions', { revision: 3 }], ['Undo the last change', 'undo'], ['Redo', 'undo', { redo: true }], ['Restore revision 2', 'restore', { revision: 2 }], ['Go back to the previous version', 'restore', { revision: 'previous' }],
  ["I want a small desktop device that shows the time, weather and my computer's status. I have an ESP32.", 'create'], ['I own a Raspberry Pi 3 and an ESP32. Design a small desktop Cyberdeck using as many of my existing components as possible.', 'create'], ['Build me a weather station', 'create'], ["I'd like to build a robot that follows light", 'create'],
  ['What is GPIO?', 'explain', { topic: 'gpio' }], ['What does this voltage regulator do?', 'explain', { topic: 'regulators' }], ['Why can I not connect this component directly to 5V?', 'explain', { topic: 'five-volt', about: ['this component'] }], ["Why can't I connect this component directly to 5 V?", 'explain', { topic: 'five-volt' }], ['What is the difference between I2C and SPI?', 'explain', { topic: 'i2c-spi' }], ['Why does this display need a separate power supply?', 'explain', { topic: 'separate-supply', about: ['this display'] }], ['What does absolute maximum voltage mean?', 'explain', { topic: 'abs-max' }], ['Why is the power calculation incomplete?', 'explain', { topic: 'incomplete-power' }], ['What is a pull-up resistor?', 'explain', { topic: 'pullups' }],
  ['Compare the BME280 and the MPU-6050', 'compare', { about: ['BME280', 'MPU-6050'] }], ['Raspberry Pi 5 vs Raspberry Pi Zero 2 W', 'compare'], ['Research the DHT22 sensor', 'research', { about: ['DHT22 sensor'] }], ['Find the datasheet of the SSD1306', 'research', { about: ['SSD1306'] }],
  ['Suggest an architecture', 'architecture'], ['What other ways are there to build this?', 'architecture'], ['Plan the assembly', 'assembly'], ['How do I put this together?', 'assembly'], ['Plan the firmware', 'firmware'], ['What should I test before assembling this?', 'tests'], ['Write requirements for this project', 'requirements'], ['It must run from a wall supply', 'requirement'], ['Add a requirement that it must be silent', 'requirement', { text: 'it must be silent' }], ['My budget is 8000 rupees', 'requirement'],
  ['Simulate an LED with a 330 ohm resistor at 3.3 V', 'simulate'], ['Check the design', 'check'], ['Is it safe?', 'check'], ['Why is there a warning on the display?', 'diagnose'], ['The status display stays blank', 'diagnose'], ['Explain that warning', 'diagnose'], ['I measured 5.08 V on the main rail', 'evidence'], ['Is this ready to build?', 'readiness'], ['What should I do next?', 'readiness'],
  ['Open the firmware page', 'navigate', { place: 'firmware' }], ['Show the pinout of the ESP32', 'navigate', { place: 'pins', about: ['ESP32'] }], ['What can I build with the parts I own?', 'navigate', { place: 'builds' }], ['Remember that I prefer USB-C connectors', 'remember', { text: 'I prefer USB-C connectors' }], ['What do you remember?', 'recall'], ['Approve it', 'decide', { yes: true }], ['No', 'decide', { yes: false }], ['What can you do?', 'help'], ['I own a DHT22', 'own', { about: ['DHT22'] }],
];
describe('what somebody wants', () => {
  it.each(SAYS)('%s', (text, kind, more = {}) => { const r = readRules(text); expect(r.intents[0]).toMatchObject({ kind, ...more }); expect(r.sure).toBe(true); expect(r.by).toBe('rules'); for (const i of r.intents) expect(Intent.safeParse(i).success).toBe(true); });
  it('keeps two requests apart and in order', () => { expect(readRules('Remove the fan and add a temperature sensor').intents.map((i) => [i.kind, i.about[0]])).toEqual([['remove', 'fan'], ['add', 'temperature sensor']]); expect(readRules('Swap U1 for a Raspberry Pi Zero 2 W and check the design').intents.map((i) => i.kind)).toEqual(['replace', 'check']); });
  it('says when it did not understand', () => { for (const t of ['What is the capital of France?', 'Purple monkeys', 'Tell me a story about resistors in love']) expect(readRules(t).sure).toBe(false); expect(readRules('').intents).toEqual([]); });
  it('finds everything that is owned', () => { expect(ownedIn('I own a Raspberry Pi 3 and an ESP32. Design a deck.')).toEqual(['Raspberry Pi 3', 'ESP32']); expect(ownedIn("I've got two BME280 sensors, a fan and some buttons")).toHaveLength(3); expect(ownedIn('I have a question about I2C')).toEqual([]); });
  it('stays quick on hostile text', () => { const t = performance.now(); for (const x of ['a '.repeat(1000), 'use '.repeat(500), 'replace '.repeat(300) + 'with', `${'of the '.repeat(300)}size?`, 'connect '.repeat(200) + 'to', '(((('.repeat(400), 'I have '.repeat(250)]) readRules(x); expect(performance.now() - t).toBeLessThan(1500); });
  it('covers every kind it promises', () => { const seen = new Set(SAYS.map(([, k]) => k)); expect(INTENT_KINDS.filter((k) => !seen.has(k) && !['question', /* Read by plain.ts */ 'ideas', 'changes', 'warn', 'drop', 'circuit'].includes(k))).toEqual([]); });
});
describe('what a local model may say', () => {
  const text = 'I think the big screen should make room for something from my drawer, the e-paper one'; const open = world; const wish = (x: object) => ({ wishes: [{ start: 'I think the big', kind: 'swap_for', parts: ['DS1'], new_part: '', ...x }] }); const read = (x: unknown, t = text) => fromSorted(x, t, open, nothingSaid());
  it('accepts a filled-in form with parts of the project and words from the message', () => { expect(read(wish({ new_part: 'e-paper' }))).toMatchObject({ by: 'model', intents: [{ kind: 'replace', about: ['DS1'], to: 'e-paper' }] }); });
  it('drops names that nobody said', () => { expect(read(wish({ new_part: 'Waveshare 4.2' }))!.intents[0]!.to).toBeUndefined(); expect(read(wish({ kind: 'remove', parts: ['U99'] }))).toBeNull(); expect(read(wish({ kind: 'look_up', parts: [], new_part: 'BME280' }))).toBeNull(); });
  it('throws away whatever is not the form', () => { for (const x of [null, 'replace', {}, { wishes: [] }, wish({ kind: 'shell' }), wish({ command: 'rm -rf /' }), wish({ parts: 'DS1' }), { ...wish({}), approve: true }, { wishes: Array.from({ length: 9 }, () => wish({}).wishes[0]) }]) expect(read(x)).toBeNull(); });
  it('may not decide, undo or say what is owned, and leaves a question instead', () => { const waits = { ...nothingSaid(), proposal: 'pp_1' }; for (const [kind, ask] of [['undo', 'Undo the last change'], ['approve', 'Show me what waits for a decision'], ['i_have', 'Open my parts']] as const) expect(fromSorted(wish({ kind, parts: [] }), text, open, waits)).toMatchObject({ intents: [{ kind: 'question' }], maybe: [ask] }); });
  it('has no word at all for bringing back a revision, remembering, storing a reading or opening a page', () => { const to = new Set<string>(Object.values(SORTS).map(([, k]) => k)); for (const k of ['restore', 'remember', 'evidence', 'navigate', 'warn']) expect(to.has(k)).toBe(false); });
  it('writes a requirement down only in the words of the owner', () => { const t = 'It is fine so far. Nothing on it may be wider than 20 cm, and what is next?'; expect(fromSorted({ wishes: [{ start: 'Nothing on it may', kind: 'limit', parts: [], new_part: '' }, { start: 'what is next', kind: 'next_step', parts: [], new_part: '' }] }, t, open, nothingSaid())!.intents).toMatchObject([{ kind: 'requirement', text: 'Nothing on it may be wider than 20 cm' }, { kind: 'readiness' }]); });
  it('believes a name in the message more than the pick of the model', () => { expect(read(wish({ kind: 'remove', start: 'the rotary encoder', parts: ['KB1'] }), 'the rotary encoder is a nuisance')!.intents[0]).toMatchObject({ kind: 'remove', about: ['ENC1'] }); });
});
describe('what words point to', () => {
  it('uses what is selected, what was said and what was added', () => {
    expect(refer('this component', world, said({ selected: 'DS2', spoken: ['U1'] }))).toMatchObject({ kind: 'parts', refs: ['DS2'], via: 'selection' }); expect(refer('it', world, said({ spoken: ['U1', 'DS2'] }))).toMatchObject({ refs: ['U1'], via: 'conversation' });
    expect(refer('the part I just added', world, said({ added: ['ENC1'] }))).toMatchObject({ refs: ['ENC1'], via: 'added' }); expect(refer('that display', world, said({ spoken: ['U1', 'DS2'] }))).toMatchObject({ refs: ['DS2'], via: 'conversation' });
  });
  it('asks when several parts fit and nothing narrows it', () => { const r = refer('the display', world, said()); expect(r.kind).toBe('which'); if (r.kind === 'which') { expect(r.refs.sort()).toEqual(['DS1', 'DS2']); expect(r.ask).toContain('Which one do you mean?'); } });
  it('takes all of them when all are meant', () => { expect(refer('the displays', world, said())).toMatchObject({ kind: 'parts', refs: ['DS1', 'DS2'] }); });
  it('never makes a part up', () => { expect(refer('this component', world, said()).kind).toBe('none'); expect(refer('the lidar', world, said())).toMatchObject({ kind: 'none' }); expect(refer('it', world, said({ spoken: ['U99'] })).kind).toBe('none'); });
  it('knows names, references, the enclosure and the whole design', () => { expect(refer('my Raspberry Pi', world, said())).toMatchObject({ refs: ['U1'] }); expect(refer('NVMe storage', world, said())).toMatchObject({ refs: ['A1'] }); expect(refer('ds2', world, said())).toMatchObject({ refs: ['DS2'] }); expect(refer('the enclosure', world, said()).kind).toBe('enclosure'); expect(refer('this design', world, said()).kind).toBe('project'); });
  it('does not speak of parts that were left out', () => { const d = structuredClone(deck); d.parts.find((p) => p.ref === 'DS2')!.status = 'rejected'; expect(refer('the display', { ...world, doc: d }, said({ selected: 'DS2' }))).toMatchObject({ refs: ['DS1'] }); });
  it('finds the finding that is meant', () => { const f = runChecks(deck, engine().store.lookup).findings.filter((x) => x.severity === 'unknown'); expect(f.length).toBeGreaterThan(1); expect(referFinding('that unknown', f, said({ findings: [f[1]!.id] })).one?.id).toBe(f[1]!.id); expect(referFinding('that unknown', f, said()).one).toBeNull(); });
  it('understands an answer to a question', () => { const o = ['Raspberry Pi 3 Model B', 'Raspberry Pi 3 Model B+', 'Raspberry Pi 3 Model A+'].map((n, i) => ({ id: `o${i}`, name: n })); expect([choose('the second one', o), choose('3 model b', o), choose('Model B+', o), choose('A+', o), choose('something else', o), choose('model', o)]).toEqual(['o1', 'o0', 'o1', 'o2', null, null]); });
});
describe('questions typed on the Workbench since the first versions', () => {
  const kind = (t: string) => readRules(t).intents[0]!;
  it.each([['Review this power architecture', 'power'], ['Explain the unknown electrical constraints', 'diagnose'], ['Compare these two components', 'compare'], ['Help me design the enclosure', 'dimensions'], ['Generate a firmware proposal', 'firmware'], ['Explain why this validation failed', 'diagnose'], ['What should I test before assembling this?', 'tests'], ['Why does an I2C bus need pull-up resistors?', 'explain'], ['compare u1 with DS1', 'compare'], ['What does this do?', 'explain']])('%s', (t, k) => { expect(kind(t).kind).toBe(k); });
  it('keeps what says which rules or runs are meant', () => { expect(kind('Explain why this validation failed').topic).toBe('failed'); expect(kind('Show the unknown values').topic).toBe('unknown'); expect(kind('Explain the finding "KB1: supply current is unknown"')).toMatchObject({ kind: 'diagnose', text: 'Explain the finding "KB1: supply current is unknown"' }); });
  it('does not guess', () => { for (const t of ['hello there', 'in case it rains', 'Tell me a joke']) expect(readRules(t).sure, t).toBe(false); });
  it('copes with odd input', () => { for (const t of ['', '((((', 'U1'.repeat(1000), '<script>']) expect(() => readRules(t)).not.toThrow(); });
});

describe('the verb decides, not a noun further on', () => {
  it.each([
    ["Research the INA219 current sensor", "research"],
    ["Look up the W5500 ethernet connection board", "research"],
    ["Find the datasheet of the TPS63020 power converter", "research"],
    ["Search for a 5 V power supply", "research"],
    ["Look for a display with low power", "research"],
    ["Research alternatives to the ESP32", "replace"],
    ["Add a current sensor", "add"],
    ["Add a power switch", "add"],
    ["Add a voltage regulator", "add"],
    ["Add a problem buzzer", "add"],
    ["Add a USB connector", "add"],
    ["Include a battery status display", "add"],
    ["Add an enclosure fan", "add"],
    ["Add two buttons and a power LED", "add"],
    ["Remove the power supply", "remove"],
    ["Remove the wiring harness", "remove"],
    ["Replace the power supply with the Raspberry Pi 15W supply", "replace"],
    ["Compare the INA219 current sensor and the ACS712", "compare"],
    ["Connect the power button to the ESP32", "connect"],
    ["Disconnect the power LED", "disconnect"],
    ["Use a smaller power supply", "modify"],
    ["What is a power budget?", "explain"],
    ["How does an SPI connection work?", "explain"],
    ["Explain what a voltage divider is", "explain"],
    ["How much current does the ESP32 draw?", "power"],
    ["What is the size of the display?", "dimensions"],
    ["Find the missing parts", "missing"],
    ["Find a replacement for the ESP32", "replace"],
    ["Find problems in the design", "diagnose"],
    ["Make the enclosure larger", "modify"],
    ["Give it a power switch", "add"],
    ["Build a power supply tester", "create"],
    ["I want to make a wiring tester with a display", "create"],
    ["Create a device that measures the current of a USB port", "create"],
    ["Design a box that shows the size of a part", "create"],
    ["What does the ESP32 do?", "explain"],
    ["Write the code for the knob", "firmware"],
    ["Do I need a resistor for the LED?", "explain"],
    ["How do I wire the knob?", "connections"],
    ["Which pins does the ESP32 use?", "connections"],
    ["How do I program the ESP32?", "firmware"],
    ["What if I use a Raspberry Pi Zero 2 W instead?", "replace"],
    ["Use my own ESP32", "replace"],
    ["I want it to run on a battery", "requirement"],
    ["Make it portable", "requirement"],
    ["Is there anything I forgot?", "readiness"],
    ["Which parts are not verified?", "diagnose"],
    ["Look for errors", "check"],
    ["How much does it cost?", "help"],
    ["Order the parts", "help"],
    ["Flash the ESP32", "help"],
    ["Delete this project", "help"],
    ["Rename the project to Deck Two", "help"],
    ["Print the enclosure", "help"],
    ["Make a backup", "help"],
    ["Save this version", "help"],
    ["Thanks", "help"],
    ["What does \"unknown\" mean here?", "help"],
    ["Is the ESP32 5 V tolerant?", "explain"],
    ["Make a wiring plan", "connections"],
    ["Add a requirement: it must fit in a bag", "requirement"],
  ])('%s', (text, kind) => { expect(readRules(text).intents[0]!.kind).toBe(kind); });
  it('is not held up by a long run of the same signs', () => { for (const h of ['where is ', 'use my ', 'add the ', 'what is a ']) for (const f of ['.', '!?', 'the ', 'a ', ' ']) { const t = performance.now(); readRules((h + f.repeat(2000)).slice(0, 1990) + 'x?'); expect(performance.now() - t, h + f).toBeLessThan(400); } });
  it('keeps a wish in the words it was said in', () => { expect(readRules('I want it to run on a battery').intents[0]).toMatchObject({ text: 'I want it to run on a battery' }); expect(readRules('Can you make it waterproof?').intents[0]).toMatchObject({ text: 'Make it waterproof' }); });
});
