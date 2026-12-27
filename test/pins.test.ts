// Numbers of pins. The expected values come from the pinout pages of the makers, which the library names as its source for each board.
import { describe, expect, it } from 'vitest';
import { cardsOf, findPin, numbersOf, sameNameElsewhere } from '../src/core/pins.ts';
import type { ProjectPart } from '../src/core/project.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const lib = (id: string | undefined) => parts.find((p) => p.id === id); const part = (componentId: string, x: Partial<ProjectPart> = {}) => ({ ref: 'U1', name: lib(componentId)?.name ?? componentId, componentId, ...x }) as ProjectPart; const cards = (id: string) => cardsOf(part(id), lib);
const nums = (id: string, name: string) => cards(id).find((c) => c.name === name)!.numbers; const find = (id: string, w: string) => findPin(w, cards(id), 'U1');

describe('the countings are kept apart', () => {
  it.each([
    ['raspberry-pi-5-8gb', 'GP2', '3', 2], ['raspberry-pi-5-8gb', 'GP17', '11', 17], ['raspberry-pi-5-8gb', 'GP21', '40', 21], ['raspberry-pi-zero-2-w', 'GP18', '12', 18],
    ['raspberry-pi-pico', 'GP2', '4', 2], ['raspberry-pi-pico', 'GP28', '34', 28], ['raspberry-pi-pico-2', 'GP15', '20', 15], ['raspberry-pi-pico-w', 'GP22', '29', 22],
    ['esp32-devkitc-v4', 'IO21', '6', 21], ['esp32-devkitc-v4', 'VP', '3', 36], ['esp32-devkitc-v4', 'VN', '4', 39], ['esp32-s3-devkitc-1-n8r8', '4', '4', 4], ['esp32-s3-devkitc-1-n8r8', '15', '8', 15], ['esp32-c3-devkitm-1', 'IO8', '6', 8], ['seeed-xiao-esp32c3', 'D0', '1', 2], ['seeed-xiao-esp32c3', 'D6', '7', 21], ['seeed-xiao-esp32c3', 'D10', '4', 10],
  ])('%s: %s is at place %s and is GPIO %i', (id, name, place, gpio) => { const n = nums(id, name); expect(n.position!.n).toBe(place); expect(n.gpio).toBe(gpio); expect(n.package).toBeNull(); expect(n.chip).toBeNull(); });
  it('an Arduino number is no GPIO number and no leg of the chip', () => { expect(nums('arduino-uno-r3', '~D3')).toMatchObject({ digital: 3, gpio: null, chip: null, position: { connector: 'DIGITAL', n: '4' } }); expect(nums('arduino-uno-r3', 'A4').digital).toBeNull(); });
  it('a bare chip has legs and no connector', () => { expect(nums('ds18b20-to92', 'DQ')).toMatchObject({ package: '2', position: null }); expect(nums('ti-sn74ahct125n', '1Y')).toMatchObject({ package: '3', position: null, gpio: null }); expect(nums('adafruit-326', 'VIN')).toMatchObject({ package: null, position: { n: '7' } }); });
  it('names the connector', () => { expect(nums('esp32-devkitc-v4', 'IO21').position!.connector).toBe('J3'); expect(nums('seeed-xiao-esp32c3', 'D7').position!.connector).toBe('right side'); });
  it('a number that nobody documented stays empty', () => { const n = numbersOf({ name: '7', role: 'signal', fns: ['gpio'] }, { ...lib('esp32-devkitc-v4')!, notes: [] }); expect(n).toMatchObject({ gpio: null, position: null, digital: null, package: null, chip: null }); });
  it('no two pins of a board share a GPIO number or a place, unless the record says that they are one net', () => { for (const p of parts.filter((x) => /board|raspberry/.test(x.family))) { const c = cards(p.id); const g = c.map((x) => x.numbers.gpio).filter((x) => x !== null); expect(new Set(g).size, p.id).toBe(g.length); const at = c.flatMap((x) => (x.numbers.position ? [`${x.numbers.position.connector}-${x.numbers.position.n}`] : [])); expect(new Set(at).size, p.id).toBe(at.length); } });
});
describe('finding a pin by what it is called', () => {
  it('asks when a number fits two countings', () => { const f = find('raspberry-pi-5-8gb', 'pin 3'); expect(f.kind).toBe('which'); if (f.kind === 'which') expect(f.pins.map((p) => [p.pin.name, p.by])).toEqual([['GP2', 'position'], ['GP3', 'gpio']]); });
  it.each([['raspberry-pi-5-8gb', 'physical pin 3', 'GP2'], ['raspberry-pi-5-8gb', 'GPIO 3', 'GP3'], ['raspberry-pi-5-8gb', 'BCM 17', 'GP17'], ['raspberry-pi-5-8gb', 'pin 39 on the header', 'GND.8'], ['esp32-devkitc-v4', 'GPIO36', 'VP'], ['esp32-devkitc-v4', 'J3-6', 'IO21'], ['seeed-xiao-esp32c3', 'GPIO 21', 'D6'], ['seeed-xiao-esp32c3', 'D4', 'D4'], ['arduino-uno-r3', 'D3', '~D3'], ['arduino-uno-r3', 'D0', 'D0/RX'], ['ds18b20-to92', 'leg 2', 'DQ'], ['ds18b20-to92', 'pin 2', 'DQ'], ['ti-sn74ahct125n', '1y', '1Y'], ['raspberry-pi-5-8gb', 'gp4', 'GP4']])('%s: "%s" is %s', (id, w, name) => { const f = find(id, w); expect(f).toMatchObject({ kind: 'one', pin: { name } }); });
  it('several grounds are several pins that do the same', () => { expect(find('raspberry-pi-pico', 'GND')).toMatchObject({ kind: 'which', same: true }); });
  it.each([['raspberry-pi-5-8gb', 'GPIO 45'], ['arduino-uno-r3', 'GPIO 3'], ['raspberry-pi-pico', 'banana'], ['ds18b20-to92', 'pin 7'], ['raspberry-pi-pico', '__proto__']])('%s has no "%s", and says so', (id, w) => { expect(find(id, w).kind).toBe('none'); });
  it('a part without documented pins has no answer', () => { const f = findPin('pin 1', cardsOf(part('nothing'), lib), 'U9'); expect(f).toMatchObject({ kind: 'none' }); expect(f.kind === 'none' && f.ask).toMatch(/not on record/); });
  it('long nonsense is quick', () => { const t = performance.now(); find('raspberry-pi-5-8gb', `pin ${'1 '.repeat(4000)}`); find('raspberry-pi-5-8gb', 'a-'.repeat(4000)); expect(performance.now() - t).toBeLessThan(300); });
});
describe('a card says what it rests on', () => {
  it('names functions, limits, warnings and the document', () => { const c = cards('esp32-devkitc-v4').find((x) => x.name === 'IO12')!; expect(c.rules.map((r) => r.kind)).toEqual(expect.arrayContaining(['start-up'])); expect(c).toMatchObject({ volts: 3.3, status: 'maker’s document' }); expect(c.src).toMatch(/^https:/); expect(cards('esp32-devkitc-v4').find((x) => x.name === 'CLK')!.rules[0]!.kind).toBe('forbidden'); expect(cards('esp32-devkitc-v4').find((x) => x.name === 'IO34')!.rules.map((r) => r.text).join().match(/input only/gi)).toHaveLength(1); });
  it('an unconfirmed record says so', () => { expect(cards('feetech-fs90')[0]!.status).toBe('not confirmed'); expect(cardsOf(part('nothing', { pins: [{ name: 'X', role: 'signal', fns: [] }] }), lib)[0]!).toMatchObject({ status: 'typed in by you', volts: null, most: null }); });
  it('one name at two places is noticed between two boards', () => { const l = sameNameElsewhere(cards('raspberry-pi-5-8gb'), cards('raspberry-pi-pico')); expect(l.find((x) => x.name === 'GP2')).toEqual({ name: 'GP2', a: 'place 3 on the connector, GPIO 2', b: 'place 4 on the connector, GPIO 2' }); expect(sameNameElsewhere(cards('raspberry-pi-5-8gb'), cards('raspberry-pi-zero-2-w'))).toEqual([]); });
});
