// Two made-up projects. They exist to try ALCHEMAX, and to prove that the Invention Table is not built around one invention.
// Nothing in them was designed for a real purpose, built, tested or measured, and their names say that they are fictional.
import type { CatalogPart } from '../src/core/catalog.ts';
import { arrangeParts } from '../src/core/invention.ts';
import { emptyDoc, ProjectDoc, type Connection } from '../src/core/project.ts';

type Block = ProjectDoc['blocks'][number]; type Part = ProjectDoc['parts'][number];
export function kit(name: string, summary: string, catalog: CatalogPart[]) {
  const d = emptyDoc(name, summary); let n = 0;
  return {
    d,
    part: (ref: string, id: string | undefined, role: string, o: Partial<Part> = {}) => { d.parts.push({ ref, name: catalog.find((c) => c.id === id)?.name ?? o.name ?? role, role, ...(id ? { componentId: id } : {}), qty: 1, currentBasis: 'unknown', costBasis: 'unknown', basis: 'assumption', status: 'proposed', x: 0, y: 0, ...o }); },
    wire: (a: string, ap: string, b: string, bp: string, signal: Connection['signal'], net: string) => { d.connections.push({ id: `w${++n}`, from: { ref: a, pin: ap }, to: { ref: b, pin: bp }, signal, net, status: 'provisional', basis: 'assumption' }); },
    block: (id: string, label: string, kind: Block['kind'], x: number, y: number, partRef?: string) => { d.blocks.push({ id, label, kind, x, y, basis: 'assumption', ...(partRef ? { partRef } : {}) }); },
    link: (from: string, to: string, kind: 'power' | 'data' | 'mechanical' | 'thermal', label = '') => { d.links.push({ id: `l${++n}`, from, to, kind, label }); },
    ask: (text: string) => { d.unknowns.push({ id: `u${++n}`, text, basis: 'unknown', status: 'proposed' }); },
    need: (text: string) => { d.requirements.push({ id: `r${++n}`, text, kind: 'functional', priority: 'should', basis: 'assumption', status: 'proposed' }); },
    check: (text: string) => { d.checks.push({ id: `k${++n}`, text, method: 'measurement', status: 'pending' }); },
  };
}

export function climateDial(catalog: CatalogPart[]): ProjectDoc {
  const k = kit('Climate Dial (fictional sample)', 'A made-up desk instrument that shows room temperature and humidity and has one knob. Sample data for trying the workspace. Nobody designed it for real use.', catalog); const { d } = k;
  k.need('Shows temperature and humidity at a glance.'); k.need('One knob changes what is shown.');
  d.rails = [{ id: 'usb5', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'usb5', partRef: 'U1', conversion: 'linear', basis: 'assumption' }];
  k.part('U1', 'esp32-s3-devkitc-1-n8r8', 'Controller', { railId: 'usb5' }); k.part('PS1', 'rpi-15w-usb-c-psu-us', 'Wall supply'); k.part('DS1', 'adafruit-4311', 'Colour display', { railId: 'v33' }); k.part('S1', 'adafruit-2652', 'Temperature and humidity', { railId: 'v33' }); k.part('ENC1', 'bourns-pec11r-4215f-s0024', 'Selector knob');
  k.wire('U1', '3V3.1', 'DS1', 'VIN', 'power', '3V3'); k.wire('U1', 'G.1', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', '12', 'DS1', 'SCK', 'spi', 'SCK'); k.wire('U1', '11', 'DS1', 'MOSI', 'spi', 'MOSI'); k.wire('U1', '10', 'DS1', 'CS', 'spi', 'LCD_CS'); k.wire('U1', '14', 'DS1', 'D/C', 'gpio', 'LCD_DC');
  k.wire('U1', '3V3.1', 'S1', 'VIN', 'power', '3V3'); k.wire('U1', 'G.1', 'S1', 'GND', 'ground', 'GND'); k.wire('U1', '8', 'S1', 'SDI', 'i2c', 'SDA'); k.wire('U1', '9', 'S1', 'SCK', 'i2c', 'SCL');
  k.wire('U1', '5', 'ENC1', 'A', 'gpio', 'ENC_A'); k.wire('U1', '6', 'ENC1', 'B', 'gpio', 'ENC_B'); k.wire('U1', 'G.2', 'ENC1', 'C', 'ground', 'GND');
  k.block('psu', 'USB supply', 'power', 20, 40, 'PS1'); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('lcd', 'Colour display', 'display', 640, 20, 'DS1'); k.block('air', 'Room sensor', 'sensor', 640, 130, 'S1'); k.block('knob', 'Selector', 'input', 20, 200, 'ENC1'); k.block('case', 'Desk case', 'mechanical', 640, 240);
  k.link('psu', 'mcu', 'power', 'USB-C'); k.link('mcu', 'lcd', 'data', 'SPI'); k.link('air', 'mcu', 'data', 'I2C'); k.link('knob', 'mcu', 'data', 'GPIO'); k.link('mcu', 'case', 'mechanical');
  k.ask('How far the warm controller shifts the temperature reading inside a closed case.'); k.ask('Current drawn by the display at full brightness.'); k.check('Compare the shown temperature with a trusted thermometer.');
  d.enclosure = { inner: { l: 104, w: 72, h: 32 }, wall: 2.4, floor: 2, lid: 2, fitGap: 0.3, fitGapBasis: 'assumption', basis: 'assumption', boards: [], cutouts: [{ id: 'usb', name: 'USB cable', side: 'back', shape: 'rect', x: 30, y: 10, w: 12, h: 7, basis: 'assumption' }] };
  arrangeParts(d, catalog); return ProjectDoc.parse(d);
}

export function plantWatch(catalog: CatalogPart[]): ProjectDoc {
  const k = kit('Plant Watch (fictional sample)', 'A made-up sensor board that watches a flower pot and moves a small flap. Sample data for trying the workspace. Nobody designed it for real use.', catalog); const { d } = k;
  k.need('Notices when the pot gets too warm.'); k.need('Opens a flap with a small servo.');
  d.rails = [{ id: 'v5', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'v5', partRef: 'U1', conversion: 'switching', basis: 'assumption' }];
  k.part('U1', 'raspberry-pi-pico-2', 'Controller', { railId: 'v5' }); k.part('S1', 'ds18b20-to92', 'Pot temperature', { railId: 'v33' }); k.part('R1', 'yageo-cfr-25jb-52-4k7', 'Pull-up for S1', { ohms: 4700 }); k.part('M1', 'feetech-fs90', 'Flap servo', { railId: 'v5' }); k.part('SW1', 'omron-b3f-1000', 'Manual open'); k.part('X1', undefined, 'Soil probe', { name: 'Soil probe, not chosen yet', railId: 'v33' });
  k.wire('U1', '3V3(OUT)', 'S1', 'VDD', 'power', '3V3'); k.wire('U1', 'GND.1', 'S1', 'GND', 'ground', 'GND'); k.wire('U1', 'GP15', 'S1', 'DQ', 'gpio', 'TEMP'); k.wire('U1', '3V3(OUT)', 'R1', '1', 'power', '3V3'); k.wire('R1', '2', 'S1', 'DQ', 'gpio', 'TEMP');
  k.wire('U1', 'VBUS', 'M1', 'Vservo', 'power', '5V'); k.wire('U1', 'GND.2', 'M1', 'GND', 'ground', 'GND'); k.wire('U1', 'GP16', 'M1', 'Signal', 'pwm', 'FLAP'); k.wire('U1', 'GP17', 'SW1', '1', 'gpio', 'OPEN'); k.wire('U1', 'GND.2', 'SW1', '4', 'ground', 'GND');
  k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('temp', 'Pot temperature', 'sensor', 20, 40, 'S1'); k.block('soil', 'Soil probe', 'sensor', 20, 160, 'X1'); k.block('flap', 'Flap servo', 'actuator', 640, 120, 'M1'); k.block('btn', 'Manual open', 'input', 20, 280, 'SW1');
  k.link('temp', 'mcu', 'data', '1-Wire'); k.link('soil', 'mcu', 'data', 'analog'); k.link('mcu', 'flap', 'data', 'PWM'); k.link('btn', 'mcu', 'data', 'GPIO');
  k.ask('Which soil probe to use, and what it puts out.'); k.ask('Current the servo pulls from USB when the flap jams.'); k.check('Measure the 5 V rail while the servo starts.');
  arrangeParts(d, catalog); return ProjectDoc.parse(d);
}
