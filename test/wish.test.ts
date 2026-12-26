import { describe, expect, it } from 'vitest';
import { ProjectDoc } from '../src/core/project.ts';
import { mentioned, rank, wishes, type World } from '../src/core/wish.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const doc = ProjectDoc.parse(cyberdeck(parts)); const w: World = { doc, parts }; const first = (t: string, x = w) => wishes(t, x)[0];
describe('What somebody wants, in their own words', () => {
  it('understands the question of the owner and leads to the exact model first', () => {
    const r = wishes('I own a Raspberry Pi 3. Can I use it instead of the Pi 5?', w); expect(r[0]).toMatchObject({ label: 'See what changes with Raspberry Pi 3 instead of U1, Raspberry Pi 5', hint: 'First: which model exactly', do: { kind: 'replace', ref: 'U1', want: 'Raspberry Pi 3', componentId: null, own: true } }); expect(r[1]!.do).toEqual({ kind: 'own', name: 'Raspberry Pi 3' });
  });
  it.each([['Can I use my Pi 3 instead of the Pi 5?', 'U1', 'Raspberry Pi 3'], ['replace the Raspberry Pi 5 with a Raspberry Pi 3 Model B', 'U1', 'Raspberry Pi 3 Model B'], ['swap U2 for an ESP32-S3', 'U2', 'ESP32-S3'], ['What if I put a Raspberry Pi 4 in place of the pi 5', 'U1', 'Raspberry Pi 4'], ['can a Pico W replace the ESP32?', 'U2', 'Pico W'], ['Raspberry Pi Zero 2 W instead of U1', 'U1', 'Raspberry Pi Zero 2 W'], ['switch from the pi 5 to a jetson nano', 'U1', 'jetson nano']])('%s', (t, ref, want) => { expect(first(t)!.do).toMatchObject({ kind: 'replace', ref, want }); });
  it('goes straight to the comparison when the library has the exact part, and asks when several parts fit', () => { expect(first('use a Raspberry Pi Zero 2 W instead of the pi 5')).toMatchObject({ hint: 'Shows every consequence', do: { componentId: 'raspberry-pi-zero-2-w' } }); expect(wishes('replace the display with an e-paper display', w).map((x) => (x.do as { ref?: string }).ref)).toEqual(['DS1', 'DS2']); });
  it('does not invent a part to replace', () => { expect(first('use a Pi 3 instead of the Jetson')!.do).toEqual({ kind: 'find', words: 'Raspberry Pi 3' }); expect(wishes('use a Pi 3 instead of the Pi 5', { doc: null, parts }).some((x) => x.do.kind === 'replace')).toBe(false); });
  it.each([['What can I build with what I have?', '/components/owned/builds'], ['What do I still need?', '/components/owned/project'], ['Can I replace this component with something I have?', '/components/owned/project']])('%s', (t, to) => { expect(first(t)!.do).toEqual({ kind: 'place', at: { to } }); });
  it.each([['what should I do next?', 'next'], ['show the pins of the ESP32', 'Pins:U2'], ['datasheet of U1', 'Specifications:U1'], ['how much power does the keyboard need', 'Power:KB1'], ['record a measurement for U2', 'Record a measurement:U2'], ['check the design', 'validate'], ['find a BME280', 'find'], ['I want to build a weather station with an e-paper display', 'idea'], ['I have a soldering station', 'own'], ['replace the active cooler', 'replace:FAN1']])('%s', (t, id) => { expect(first(t)!.id).toBe(id); });
  it('leaves ordinary questions alone', () => { for (const t of ['Why does an I2C bus need pull-up resistors?', 'hello', 'I have a question', 'I have to go', 'noctua', '((((', 'instead of', 'replace with', 'a'.repeat(5000)]) expect(wishes(t, w)).toEqual([]); });
  it('takes about no time on hostile input', () => { const t0 = performance.now(); for (const t of ['use '.repeat(400), 'replace a with '.repeat(100), 'i have '.repeat(200), 'can '.repeat(400) + 'replace x']) wishes(t, w); expect(performance.now() - t0).toBeLessThan(400); });
  it('knows parts by reference, name, role and kind', () => { expect(mentioned('the keyboard', w)).toEqual(['KB1']); expect(mentioned('u1', w)).toEqual(['U1']); expect(mentioned('power supply', w)).toEqual(['PS1']); expect(mentioned('flux capacitor', w)).toEqual([]); });
});
describe('One search over everything', () => {
  const all = [{ id: 'a', label: 'Power', hint: 'Instrument' }, { id: 'b', label: 'Raspberry Pi 27W USB-C Power Supply', hint: 'Component' }, { id: 'c', label: 'Settings', hint: 'Page', more: 'power user options' }, ...Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, label: `Empowered part ${i}`, hint: 'Component' }))];
  it('puts whole words first and lets no kind crowd out the others', () => { const r = rank('power', all); expect(r[0]!.id).toBe('a'); expect(r[1]!.id).toBe('b'); expect(r.filter((x) => x.hint === 'Component')).toHaveLength(5); expect(r[2]!.id).toBe('c'); expect(rank('power xyz', all)).toEqual([]); });
});
