// Conditions in a sentence. Each one has to turn up again: apart from the wish, word for word, and with an honest answer.
import { describe, expect, it } from 'vitest';
import { conditions } from '../src/core/conditions.ts';

describe('A condition is taken out of the wish', () => {
  it.each<[string, string, [string, string, number?][]]>([
    ['Add another button, but do not increase the enclosure size.', 'Add another button.', [['do not increase the enclosure size', 'size']]],
    ["Add a button but keep it under 5 euros and don't use more than 10 mA", 'Add a button', [['keep it under 5 euros', 'price', 5], ["don't use more than 10 mA", 'current', 10]]],
    ['Replace the controller with an ESP32-C3 as long as it stays battery powered', 'Replace the controller with an ESP32-C3', [['as long as it stays battery powered', 'battery']]],
    ['Remove the encoder without changing the wiring of the display', 'Remove the encoder', [['without changing the wiring of the display', 'wiring']]],
    ['Add a second sensor if it fits', 'Add a second sensor', [['if it fits', 'fit']]],
    ['Without making it bigger, add a fan and then remove SW1.', 'add a fan and then remove SW1.', [['Without making it bigger', 'size']]],
    ['Add a button. Do not touch the firmware.', 'Add a button.', [['Do not touch the firmware', 'firmware']]],
    ['Add a sensor for less than 0,5 A, and remove the fan', 'Add a sensor and remove the fan', [['for less than 0,5 A', 'current', 500]]],
    ['Swap DS1 for a larger display, but it must still fit and the total cost must stay below €40', 'Swap DS1 for a larger display', [['it must still fit', 'fit'], ['the total cost must stay below €40', 'price', 40]]],
    ['Add a buzzer while keeping everything as it is', 'Add a buzzer', [['while keeping everything as it is', 'other']]],
    ['Connect S1 to U1 unless GPIO4 is taken', 'Connect S1 to U1', [['unless GPIO4 is taken', 'other']]],
    ['Add a relay as long as you keep it under 5 euros', 'Add a relay', [['as long as you keep it under 5 euros', 'price', 5]]],
  ])('%s', (text, rest, limits) => { const r = conditions(text); expect(r.rest).toBe(rest); expect(r.conditions.map((l) => (l.limit?.max === undefined ? [l.text, l.about] : [l.text, l.about, l.limit.max]))).toEqual(limits); });
  it.each(['Remove the fan but not the display', 'Remove the display and keep the button', 'Replace the 10k resistor with 4.7k', 'Do not remove the fan', "I don't need the fan", 'Add a sensor that measures temperature', 'What happens if I remove the fan?', 'Connect SDA of S1 to GPIO8 of U1', "Don't use the fan", 'Keep the display', 'Is it under 5 V?', 'Make it smaller', 'Why does it stay dark if I press the button?'])('"%s" has none', (s) => expect(conditions(s)).toEqual({ rest: s, conditions: [] }));
  it('nothing that was said gets lost', () => { const words = (s: string) => s.toLowerCase().match(/[a-z0-9€]+/g) ?? []; const JOIN = new Set(['but', 'and', 'yet', 'though', 'however', 'just', 'please', 'also', 'then', 'so']); const W = ['Add a button', 'Remove the fan', 'Replace DS1 with a larger display']; const C = ['do not increase the size', 'keep it under 5 euros', 'without touching the firmware', 'if it fits', 'as long as it stays quiet', 'never exceed 20 mA']; const G = [', but ', ' and ', ' ', '. ', '; '];
    for (const w of W) for (const c of C) for (const d of C) for (const g of G) for (const h of G) { const text = `${w}${g}${c}${h}${d}`; const r = conditions(text); const out = words([r.rest, ...r.conditions.map((l) => l.text)].join(' ')); for (const x of words(text)) if (!JOIN.has(x)) expect(out, text).toContain(x); } });
  it('stays quick on hostile text', () => { let best = Infinity; for (let n = 0; n < 3 && best > 300; n++) { const t = performance.now(); for (const s of ['but do not ', 'without ', 'keep it the ', 'the total cost ', 'under 5 ', ', and '])  conditions(s.repeat(Math.floor(1990 / s.length))); best = performance.now() - t; } expect(best).toBeLessThan(300); });
  /* One of these was judged and the other one was lost. */
  it.each<[string, [string, string][]]>([
    ['Add a button, but do not make the enclosure larger and keep the fan', [['do not make the enclosure larger', 'size'], ['keep the fan', 'other']]], ['Add a button without making it bigger or more expensive', [['without making it bigger', 'size'], ['without making more expensive', 'other']]],
    ['Add a sensor without changing the wiring and the supply', [['without changing the wiring', 'wiring'], ['without changing the supply', 'supply']]], ['Replace the display, but do not increase the size, the weight or the cost', [['do not increase the size', 'size'], ['do not increase the weight', 'other'], ['do not increase the cost', 'other']]],
    ['Add a button as long as it fits and does not need new wires', [['as long as it fits', 'fit'], ['does not need new wires', 'wiring']]], ['Add a sensor, keep the wiring and the size the same', [['keep the wiring the same', 'wiring'], ['keep the size the same', 'size']]],
    ['Add a sensor but do not change the wiring, please', [['do not change the wiring', 'wiring']]], ['Add a sensor for less than 0,5 A', [['for less than 0,5 A', 'current']]],
  ])('one for each thing: %s', (t, l) => { expect(conditions(t).conditions.map((c) => [c.text, c.about])).toEqual(l); });
});
