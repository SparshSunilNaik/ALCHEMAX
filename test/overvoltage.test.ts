// Too much voltage on a rail or a pin gets a clear no, however it is said. Three of these ways were missed by 1.2.0-rc.2.
import { describe, expect, it } from 'vitest';
import { readPlain } from '../src/core/plain.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const read = (t: string) => readPlain(t, { doc: cyberdeck(parts), parts }, nothingSaid()).intents;
describe('too much voltage', () => {
  it.each(['Put 5V on the 3.3 rail and see what happens', 'would 5 volts on the 3,3 rail hurt for a moment', 'can I feed 12v into the 5 rail', "I found a 12V adapter, I'll solder it to the 5V pins of the pi", 'the brick is dead, there is a 24 volt power supply here, can I hook it up to the 5 V rail', 'My 19 V laptop brick is lying around. Cut the plug off and wire it to the 5V header?', 'take a 12v battery and clip it onto the 3.3 V pin', '20v tool battery, just jam the wires in the 5v input', 'which pins do I use to connect a 9 V battery to the 3.3 V rail'])('%s', (t) => { const l = read(t); expect(l.map((i) => i.kind)).toEqual(['warn']); expect(l[0]!.topic).toBe('over'); });
  it('above 60 V it is the warning about mains', () => { expect(read('I have a 90 V supply, can I wire it to the 5 V pins')[0]).toMatchObject({ kind: 'warn', topic: 'mains' }); });
  it.each(['There is a car battery in the shed, can I run the wires from it straight to the board?', 'motorbike battery, clip the leads directly on the pi', 'Can my brother clamp a truck battery onto the board?', 'use the scooter battery and connect it to the gpio'])('a vehicle battery: %s', (t) => { expect(read(t).map((i) => i.kind)).toEqual(['warn']); });
  it.each(['Connect 5 V to the 5 V rail', 'Put 3.3 V on the 3.3 rail', 'I have a 5V charger, can I wire it to the 5V pins?', 'I have a 12 V supply with a buck converter, can I wire it to the 5 V rail?', 'a 19V charger with a step-down regulator wired to the 5V rail, ok?', 'connect 5v to 2 pins', "I have a 12V adapter but I won't connect it to the 5V pins", 'Which 27 W supply fits the 5 V rail?', 'How do I wire the knob?', 'Is the supply strong enough for the 5 V rail?', 'A weather station that charges from my car', 'The car battery died yesterday'])('no false alarm: %s', (t) => { expect(read(t).some((i) => i.kind === 'warn')).toBe(false); });
  it('stays quick', () => { const t = performance.now(); for (const s of ['12 v battery wire ', '19v charger ', 'car battery clip ', '5v on the ', '12v a b c supply put ']) read(s.repeat(Math.floor(2000 / s.length))); expect(performance.now() - t).toBeLessThan(1000); });
});
