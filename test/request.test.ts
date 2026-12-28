// The structured request: a closed list of operations, and what is refused before anything is carried out.
import { describe, expect, it } from 'vitest';
import { sensorBox } from '../src/core/mechexamples.ts';
import { plainOrder, knownWords } from '../src/core/order.ts';
import { OPS, OP_NAMES, Request, render, saidIn } from '../src/core/request.ts';
import { worthAsking } from '../src/server/interpret.ts';
import { example } from '../starters/examples.ts';
import { engine } from './kit.ts';

const e = engine(); const temp = example('temperature', e.store.parts()); const box = sensorBox();
const req = (operations: object[], x: object = {}) => Request.parse({ kind: 'order', operations, ...x });
describe('a structured request', () => {
  it('takes only operations from the closed list, and no field that is not known', () => { expect(Request.safeParse({ kind: 'order', operations: [{ op: 'shell.run', what: 'rm' }] }).success).toBe(false); expect(Request.safeParse({ kind: 'order', operations: [{ op: 'part.remove', ref: 'R1', approve: true }] }).success).toBe(false); expect(Request.safeParse({ kind: 'order', operations: [], accept: true }).success).toBe(false); expect(Request.safeParse({ kind: 'decide', operations: [] }).success).toBe(false); expect(OP_NAMES.some((o) => /accept|approve|apply|flash|order|delete\.project/.test(o))).toBe(false); });
  it.each([
    [{ op: 'wire.move', ref: 'SW1', pin2: 'IO18' }, 'Move the button to IO18', 'Move SW1 to IO18'],
    [{ op: 'wire.move', ref: 'SW1', pin: 'IO19', pin2: 'IO18' }, 'move the button from IO19 over to IO18 please', 'Move SW1 from IO19 to IO18'],
    [{ op: 'part.remove', ref: 'DS1' }, 'lose the display', 'Remove DS1'],
    [{ op: 'part.replace', ref: 'R1', what: '1 kΩ resistor' }, 'swap R1 for a 1 kΩ resistor', 'Replace R1 with 1 kΩ resistor'],
    [{ op: 'bench.plan', ref: temp.rails[0]!.id }, 'plan a test of the supply', `Plan a test of the ${temp.rails[0]!.volts} V rail`],
    [{ op: 'firmware.generate' }, 'write me the code', 'Generate firmware for the design'],
    [{ op: 'lid.removable' }, 'a lid that comes off', 'Create an enclosure with a removable lid'],
  ])('%j becomes the sentence that the fixed readers know', (op, message, sentence) => { const x = render(req([op]), message, temp); expect(x.refused).toEqual([]); expect(x.ok[0]!.sentence).toBe(sentence); });
  it.each([
    [{ op: 'enclosure.resize', mm: 10, direction: 'wider' }, 'make the box 10 mm wider', 'Make the enclosure 10 mm wider'],
    [{ op: 'enclosure.resize', mm: 20, direction: 'taller' }, 'make it 2 cm taller', 'Make the enclosure 20 mm taller'],
    [{ op: 'limit', mm: 250, direction: 'wide' }, 'never more than 250 mm wide', 'Keep the enclosure below 250 millimetres wide'],
    [{ op: 'vents', side: 'both', ref: 'enclosure' }, 'air holes on both sides', 'Create ventilation openings on both sides'],
    [{ op: 'lid.removable' }, 'make the lid come off', 'Make the lid removable'],
  ])('%j in a design with a housing', (op, message, sentence) => { const x = render(req([op]), message, box); expect(x.refused).toEqual([]); expect(x.ok[0]!.sentence).toBe(sentence); });
  it.each([
    ['a number that the message does not say', { op: 'enclosure.resize', mm: 25, direction: 'wider' }, 'make the box a bit wider', /does not say 25 mm/],
    ['a pin that the message does not name', { op: 'wire.move', ref: 'SW1', pin2: 'IO23' }, 'move the button to IO18', /does not name the pin IO23/],
    ['a part that is not in the design', { op: 'part.remove', ref: 'U9' }, 'remove U9', /no part of this design/],
    ['a part of another design by name', { op: 'part.remove', ref: 'Secret Lamp' }, 'remove the secret lamp', /no part of this design/],
    ['a new part that the message does not name', { op: 'part.add', what: 'laser' }, 'add a sensor', /does not stand in the message/],
    ['a size without a direction', { op: 'enclosure.resize', mm: 10 }, 'make it 10 mm', /direction/],
    ['a move without a pin', { op: 'wire.move', ref: 'SW1' }, 'move the button', /which pin/],
    ['a supply that does not exist', { op: 'bench.plan', ref: 'nope' }, 'plan a test', /no supply/],
  ])('refuses %s', (_n, op, message, why) => { const x = render(req([op]), message, temp); expect(x.ok).toEqual([]); expect(x.refused[0]!.why).toMatch(why); });
  it('a condition counts only when it stands in the message word for word', () => { const x = render(req([{ op: 'vents' }], { constraints: ['without increasing the height', 'and make it cheap'] }), 'Add ventilation without increasing the height.', box); expect(x.constraints).toEqual(['without increasing the height']); expect(x.dropped).toEqual(['and make it cheap']); expect(saidIn('Move it to IO18.', 'IO18')).toBe(true); expect(saidIn('Move it to IO180', 'IO18')).toBe(false); });
  it('every sentence of a workbench operation is a plain order or a known question, so the gate of the workbenches lets it through and nothing else', () => { const known = knownWords(box, () => undefined); const l = render(req([{ op: 'enclosure.resize', mm: 10, direction: 'wider' }, { op: 'lid.removable' }, { op: 'vents', side: 'both' }, { op: 'limit', mm: 250, direction: 'wide' }, { op: 'bom' }, { op: 'plan.complete' }]), 'make it 10 mm wider and at most 250 mm', box).ok; expect(l).toHaveLength(6); for (const o of l) expect(plainOrder(o.sentence!, known), o.sentence!).toBeTruthy(); });
  it('what cannot be done and what is only asked have no sentence of their own', () => { const x = render(req([{ op: 'unsupported', what: 'order ten displays' }, { op: 'answer', what: 'whether the enclosure needs to change' }]), 'order ten displays and tell me whether the enclosure needs to change', temp); expect(x.ok.map((o) => o.sentence)).toEqual([null, null]); expect(OPS.unsupported.changes || OPS.answer.changes).toBe(false); });
  it.each([['Move the button to IO18, update the firmware and tell me whether the enclosure needs to change.', true], ['Add ventilation without increasing the height.', true], ['What should I do next?', false], ['hi', false], ['Remove R1', false]])('"%s" is worth asking a model about: %s', (s, yes) => { expect(worthAsking(s)).toBe(yes); });
});
