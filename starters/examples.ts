// Six made-up circuits, from two resistors up to a device with three supplies. They show the way from an idea to a simulation.
// Every part is either an exact part of the library with its documents, or it is called a stand-in. Nobody built, tested or measured any of them.
import type { CatalogPart } from '../src/core/catalog.ts';
import type { ExampleId } from '../src/core/examples.ts';
import { arrangeParts } from '../src/core/invention.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { kit } from './samples.ts';

type Kit = ReturnType<typeof kit>; const NOTE = 'A made-up example for learning. Nobody built or measured it.';
/** A source that stands for "some supply of this voltage". It has no maker and no documents, so its limits stay unknown. */
const source = (k: Kit, ref: string, name: string, volts: number) => k.part(ref, undefined, 'Supply for the experiment', { name, pins: [{ name: 'PLUS', role: 'power-out', fns: [], volts }, { name: 'MINUS', role: 'ground', fns: [] }], note: 'A stand-in, not a product. Its voltage is an assumption and its limits are unknown.' });
const done = (k: Kit, catalog: CatalogPart[]) => { arrangeParts(k.d, catalog); return ProjectDoc.parse(k.d); };

const MAKE: Record<ExampleId, (c: CatalogPart[]) => ProjectDoc> = {
  resistors: (c) => {
    const k = kit('Example A: Resistor network (fictional)', `Two resistors share 5 V, and a third one loads the point between them. ${NOTE}`, c);
    k.need('Get a smaller voltage out of 5 V with two resistors.'); k.need('See what happens to it when something draws current from it.');
    source(k, 'J1', '5 V bench supply (stand-in)', 5); k.part('R1', 'yageo-cfr-25jb-52-10k', 'Upper resistor', { ohms: 10_000 }); k.part('R2', 'yageo-cfr-25jb-52-10k', 'Lower resistor', { ohms: 10_000 }); k.part('R3', 'yageo-cfr-25jb-52-10k', 'Load on the middle', { ohms: 10_000 });
    k.wire('J1', 'PLUS', 'R1', '1', 'power', 'VIN'); k.wire('R1', '2', 'R2', '1', 'analog', 'MID'); k.wire('R1', '2', 'R3', '1', 'analog', 'MID'); k.wire('R2', '2', 'J1', 'MINUS', 'ground', 'GND'); k.wire('R3', '2', 'J1', 'MINUS', 'ground', 'GND');
    k.block('psu', '5 V supply', 'power', 20, 120, 'J1'); k.block('top', 'Upper resistor', 'power', 330, 40, 'R1'); k.block('low', 'Lower resistor', 'power', 330, 200, 'R2'); k.block('load', 'Load', 'power', 640, 120, 'R3'); k.link('psu', 'top', 'power', '5 V'); k.link('top', 'low', 'data', 'middle'); k.link('top', 'load', 'data', 'middle');
    k.ask('How much current the supply can give before its voltage drops.'); k.check('Measure the voltage in the middle with and without R3.'); return done(k, c);
  },
  rc: (c) => {
    const k = kit('Example B: Charging a capacitor (fictional)', `A capacitor fills up through a resistor, and its voltage rises in a curve. ${NOTE}`, c);
    k.need('See how a voltage rises slowly instead of at once.'); k.need('Reach about 63 % of the supply after one second.');
    source(k, 'J1', '5 V bench supply (stand-in)', 5); k.part('R1', 'yageo-cfr-25jb-52-10k', 'Charging resistor', { ohms: 10_000 }); k.part('C1', 'nichicon-uvr1h101mpd', 'Capacitor that fills up', { farads: 1e-4 });
    k.wire('J1', 'PLUS', 'R1', '1', 'power', 'VIN'); k.wire('R1', '2', 'C1', '+', 'analog', 'VC'); k.wire('C1', '-', 'J1', 'MINUS', 'ground', 'GND');
    k.block('psu', '5 V supply', 'power', 20, 120, 'J1'); k.block('res', 'Charging resistor', 'power', 330, 120, 'R1'); k.block('cap', 'Capacitor', 'power', 640, 120, 'C1'); k.link('psu', 'res', 'power', '5 V'); k.link('res', 'cap', 'data', 'rising voltage');
    k.ask('How far the real capacitor is from its printed value. Parts like this can be 20 % off.'); k.check('Record the voltage at the capacitor over five seconds.'); return done(k, c);
  },
  led: (c) => {
    const k = kit('Example C: LED indicator (fictional)', `A red light that glows while a button is held. ${NOTE}`, c);
    k.need('A small red light shows that the button is held.'); k.need('The light must not take more current than it is made for.');
    source(k, 'J1', '5 V bench supply (stand-in)', 5); k.part('SW1', 'omron-b3f-1000', 'Button'); k.part('R1', 'yageo-cfr-25jb-52-330r', 'Limits the current', { ohms: 330 }); k.part('D1', 'kingbright-wp7113id', 'Red light');
    k.wire('J1', 'PLUS', 'SW1', '1', 'power', 'VIN'); k.wire('SW1', '4', 'R1', '1', 'other', 'SWITCHED'); k.wire('R1', '2', 'D1', 'A', 'other', 'LED'); k.wire('D1', 'K', 'J1', 'MINUS', 'ground', 'GND');
    k.block('psu', '5 V supply', 'power', 20, 120, 'J1'); k.block('btn', 'Button', 'input', 230, 120, 'SW1'); k.block('res', 'Resistor', 'power', 440, 120, 'R1'); k.block('led', 'Red light', 'display', 650, 120, 'D1'); k.link('psu', 'btn', 'power', '5 V'); k.link('btn', 'res', 'data', 'switched'); k.link('res', 'led', 'data', 'limited');
    k.ask('How bright the light has to be to be seen in daylight.'); k.check('Measure the voltage across R1 and work out the current from it.'); return done(k, c);
  },
  display: (c) => {
    const k = kit('Example D: Controller with a display (fictional)', `A small board writes on a small display over two wires. ${NOTE}`, c); const { d } = k;
    k.need('Shows a few words on a small display.'); k.need('Uses as few signal wires as possible.');
    d.rails = [{ id: 'usb', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'usb', partRef: 'U1', conversion: 'switching', basis: 'assumption' }];
    k.part('U1', 'raspberry-pi-pico-2', 'Controller', { railId: 'usb' }); k.part('DS1', 'adafruit-326', 'Display', { railId: 'v33' });
    k.wire('U1', '3V3(OUT)', 'DS1', 'VIN', 'power', '3V3'); k.wire('U1', 'GND.1', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', 'GP4', 'DS1', 'Data', 'i2c', 'SDA'); k.wire('U1', 'GP5', 'DS1', 'Clk', 'i2c', 'SCL');
    k.block('usb', 'USB cable', 'power', 20, 120); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('oled', 'Display', 'display', 640, 120, 'DS1'); k.link('usb', 'mcu', 'power', '5 V'); k.link('mcu', 'oled', 'data', 'I2C');
    k.ask('What the display draws with every pixel lit.'); k.check('Measure both I2C lines while nothing is sent. They have to rest near 3.3 V.'); return done(k, c);
  },
  temperature: (c) => {
    const k = kit('Example E: Temperature monitor (fictional)', `Shows the temperature of a room and lights a red light when it is too warm. ${NOTE}`, c); const { d } = k;
    k.need('Shows the temperature of the room.'); k.need('A red light warns above a limit.'); k.need('A button changes the limit.');
    d.rails = [{ id: 'usb', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'usb', partRef: 'U1', conversion: 'linear', basis: 'assumption' }];
    k.part('U1', 'esp32-devkitc-v4', 'Controller', { railId: 'usb' }); k.part('S1', 'adafruit-5027', 'Temperature sensor', { railId: 'v33' }); k.part('DS1', 'adafruit-326', 'Display', { railId: 'v33' }); k.part('SW1', 'omron-b3f-1000', 'Changes the limit'); k.part('R1', 'yageo-cfr-25jb-52-330r', 'Limits the current of the light', { ohms: 330 }); k.part('D1', 'kingbright-wp7113id', 'Warning light');
    k.wire('U1', '3V3', 'S1', 'VIN', 'power', '3V3'); k.wire('U1', 'GND.1', 'S1', 'GND', 'ground', 'GND'); k.wire('U1', 'IO21', 'S1', 'SDA', 'i2c', 'SDA'); k.wire('U1', 'IO22', 'S1', 'SCL', 'i2c', 'SCL'); k.wire('U1', '3V3', 'DS1', 'VIN', 'power', '3V3'); k.wire('U1', 'GND.1', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', 'IO21', 'DS1', 'Data', 'i2c', 'SDA'); k.wire('U1', 'IO22', 'DS1', 'Clk', 'i2c', 'SCL');
    k.wire('U1', 'IO19', 'SW1', '1', 'gpio', 'LIMIT'); k.wire('U1', 'GND.1', 'SW1', '4', 'ground', 'GND'); k.wire('U1', 'IO17', 'R1', '1', 'gpio', 'WARN'); k.wire('R1', '2', 'D1', 'A', 'gpio', 'WARN_LED'); k.wire('D1', 'K', 'U1', 'GND.1', 'ground', 'GND');
    k.block('usb', 'USB cable', 'power', 20, 40); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('air', 'Temperature sensor', 'sensor', 20, 160, 'S1'); k.block('oled', 'Display', 'display', 640, 40, 'DS1'); k.block('warn', 'Warning light', 'display', 640, 160, 'D1'); k.block('btn', 'Button', 'input', 20, 280, 'SW1'); k.link('usb', 'mcu', 'power', '5 V'); k.link('air', 'mcu', 'data', 'I2C'); k.link('mcu', 'oled', 'data', 'I2C'); k.link('mcu', 'warn', 'data', 'GPIO'); k.link('btn', 'mcu', 'data', 'GPIO');
    k.ask('How much the warm controller heats the sensor in a small case.'); k.check('Compare the reading with a thermometer that you trust.'); return done(k, c);
  },
  desk: (c) => {
    const k = kit('Example F: Desk console with three supplies (fictional)', `A small device for the desk with a display, a climate sensor and a fan. One 12 V input feeds 5 V and 3.3 V. ${NOTE}`, c); const { d } = k;
    k.need('Runs everything from one 12 V plug.'); k.need('Shows the climate of the room.'); k.need('Stays cool without being heard. The fan is not chosen yet.');
    d.rails = [{ id: 'v12', name: '12 V input', volts: 12, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v5', name: '5 V', volts: 5, source: 'regulator', inputRailId: 'v12', partRef: 'U2', conversion: 'switching', basis: 'assumption' }, { id: 'v33', name: '3.3 V', volts: 3.3, source: 'regulator', inputRailId: 'v12', partRef: 'U3', conversion: 'switching', basis: 'assumption' }];
    source(k, 'J1', '12 V wall supply (stand-in)', 12); k.part('U2', 'pololu-d24v50f5', 'Makes 5 V', { railId: 'v12' }); k.part('U3', 'pololu-d24v10f3', 'Makes 3.3 V', { railId: 'v12' }); k.part('U1', 'raspberry-pi-pico-w', 'Controller', { railId: 'v5' }); k.part('S1', 'adafruit-5665', 'Temperature and humidity', { railId: 'v33' }); k.part('DS1', 'adafruit-326', 'Display', { railId: 'v33' }); k.part('FAN1', undefined, 'Quiet fan', { name: 'Quiet 5 V fan, not chosen yet', railId: 'v5' });
    k.wire('J1', 'PLUS', 'U2', 'VIN', 'power', '12V'); k.wire('J1', 'PLUS', 'U3', 'VIN', 'power', '12V'); k.wire('J1', 'MINUS', 'U2', 'GND', 'ground', 'GND'); k.wire('J1', 'MINUS', 'U3', 'GND', 'ground', 'GND'); k.wire('U2', 'VOUT', 'U1', 'VSYS', 'power', '5V'); k.wire('U2', 'GND', 'U1', 'GND.1', 'ground', 'GND');
    k.wire('U3', 'VOUT', 'S1', 'VIN', 'power', '3V3'); k.wire('U3', 'GND', 'S1', 'GND', 'ground', 'GND'); k.wire('U3', 'VOUT', 'DS1', 'VIN', 'power', '3V3'); k.wire('U3', 'GND', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', 'GP4', 'S1', 'SDA', 'i2c', 'SDA'); k.wire('U1', 'GP5', 'S1', 'SCL', 'i2c', 'SCL'); k.wire('U1', 'GP4', 'DS1', 'Data', 'i2c', 'SDA'); k.wire('U1', 'GP5', 'DS1', 'Clk', 'i2c', 'SCL');
    k.block('in', '12 V input', 'power', 20, 120, 'J1'); k.block('five', '5 V converter', 'power', 230, 40, 'U2'); k.block('three', '3.3 V converter', 'power', 230, 200, 'U3'); k.block('pi', 'Controller', 'compute', 440, 40, 'U1'); k.block('oled', 'Display', 'display', 660, 40, 'DS1'); k.block('air', 'Room sensor', 'sensor', 660, 160, 'S1'); k.block('fan', 'Fan', 'cooling', 440, 200, 'FAN1'); k.link('in', 'five', 'power', '12 V'); k.link('in', 'three', 'power', '12 V'); k.link('five', 'pi', 'power', '5 V'); k.link('five', 'fan', 'power', '5 V'); k.link('three', 'air', 'power', '3.3 V'); k.link('three', 'oled', 'power', '3.3 V'); k.link('pi', 'oled', 'data', 'I2C'); k.link('air', 'pi', 'data', 'I2C'); k.link('fan', 'pi', 'thermal');
    k.ask('Which fan, and what it draws while it starts.'); k.ask('What the controller draws at its peak, while it uses the radio.'); k.check('Measure 5 V and 3.3 V before the controller is connected.'); return done(k, c);
  },
};
export const example = (id: ExampleId, catalog: CatalogPart[]): ProjectDoc => MAKE[id](catalog);
