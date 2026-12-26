import { describe, expect, it } from 'vitest';
import { readCommand } from '../src/core/command.ts';

const doc = { parts: [{ ref: 'U1' }, { ref: 'U2' }, { ref: 'DS1' }] } as never; const names = [{ ref: 'U1', label: 'Raspberry Pi 5' }, { ref: 'U2', label: 'ESP32 front panel' }];
const topic = (t: string, picked: string | null = null) => readCommand(t, doc, picked, names).topic;
describe('requests typed on the Workbench', () => {
  it('finds the subject of the examples in the brief', () => {
    expect(topic('Review this power architecture')).toBe('power'); expect(topic('Explain the unknown electrical constraints')).toBe('unknown'); expect(topic('Compare these two components')).toBe('compare'); expect(topic('Help me design the enclosure')).toBe('enclosure'); expect(topic('Generate a firmware proposal')).toBe('firmware'); expect(topic('Explain why this validation failed')).toBe('failure'); expect(topic('What should I test before assembling this?')).toBe('test');
  });
  it('leaves everything else to a model instead of guessing', () => { for (const t of ['Why does an I2C bus need pull-up resistors?', 'hello', 'in case it rains', 'Tell me a joke']) expect(topic(t)).toBeNull(); });
  it('finds parts by reference, by name and by selection, and only parts that exist', () => { expect(readCommand('compare u1 with DS1', doc, null, names).refs).toEqual(['U1', 'DS1']); expect(readCommand('compare the ESP32 front panel with U9', doc, 'U1', names).refs).toEqual(['U2', 'U1']); expect(topic('What does this do?', 'U2')).toBe('part'); });
  it('copes with odd input', () => { for (const t of ['', '((((', 'U1'.repeat(2000), '<script>']) expect(() => readCommand(t, doc, null, names)).not.toThrow(); });
});
