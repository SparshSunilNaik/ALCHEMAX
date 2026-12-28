// Six made-up inventions, each from an idea to wires between documented pins. `npm run demonstrate-invention` takes them through every workbench.
// Every board, sensor and display is an exact part of the library with its documents. Nobody built, powered or measured any of them, and their names say so.
import type { CatalogPart } from '../src/core/catalog.ts';
import { arrangeParts } from '../src/core/invention.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { kit } from './samples.ts';

type Kit = ReturnType<typeof kit>; const NOTE = 'A made-up invention for a demonstration. Nobody built or measured it.';
export const INVENTION_IDS = ['clock', 'deck', 'station', 'game', 'hub', 'status'] as const; export type InventionId = (typeof INVENTION_IDS)[number];
/** What each one is, and the sentence somebody could start it with. */
export const INVENTIONS: Record<InventionId, { letter: string; name: string; idea: string }> = {
  clock: { letter: 'A', name: 'Invention A: Desk clock (fictional)', idea: 'I have an ESP32, a small OLED display and two buttons. I want to build a desk clock for under ₹2,000.' },
  deck: { letter: 'B', name: 'Invention B: Pocket terminal (fictional)', idea: 'A small portable computer with a Raspberry Pi Zero 2 W, a status light and a button to shut it down.' },
  station: { letter: 'C', name: 'Invention C: Desk weather station (fictional)', idea: 'A station for the desk that shows temperature, humidity, pressure and how bright the room is.' },
  game: { letter: 'D', name: 'Invention D: Reaction game (fictional)', idea: 'A game for two: a light goes on, and whoever presses a button first wins.' },
  hub: { letter: 'E', name: 'Invention E: Sensor hub (fictional)', idea: 'A small board that several sensors plug into, all on one I2C bus.' },
  status: { letter: 'F', name: 'Invention F: Status display (fictional)', idea: 'A small colour display for the desk that a program can write a status on, with a light and a button.' },
};
/** USB feeds the board, and the board makes 3.3 V for everything else. Both voltages are assumptions until somebody measures them. */
const usb = (k: Kit, how: 'linear' | 'switching' = 'linear') => { k.d.rails = [{ id: 'usb', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'usb', partRef: 'U1', conversion: how, basis: 'assumption' }]; };
const done = (k: Kit, c: CatalogPart[]) => { arrangeParts(k.d, c); return ProjectDoc.parse(k.d); };
/** A light behind its resistor, from a pin to ground. */
const light = (k: Kit, n: number, pin: string, gnd: string, led: string, what: string, net: string) => { k.part(`R${n}`, 'yageo-cfr-25jb-52-330r', `Limits the current of ${what}`, { ohms: 330 }); k.part(`D${n}`, led, what); k.wire('U1', pin, `R${n}`, '1', 'gpio', net); k.wire(`R${n}`, '2', `D${n}`, 'A', 'gpio', `${net}_LED`); k.wire(`D${n}`, 'K', 'U1', gnd, 'ground', 'GND'); };
/** A button from a pin to ground. The pull-up is the one inside the controller, which the program has to switch on. */
const button = (k: Kit, n: number, pin: string, gnd: string, what: string, net: string) => { k.part(`SW${n}`, 'omron-b3f-1000', what); k.wire('U1', pin, `SW${n}`, '1', 'gpio', net); k.wire('U1', gnd, `SW${n}`, '4', 'ground', 'GND'); };

const MAKE: Record<InventionId, (c: CatalogPart[]) => ProjectDoc> = {
  clock: (c) => {
    const k = kit(INVENTIONS.clock.name, `Shows the time on a small display. Two buttons set it. ${NOTE}`, c); usb(k); k.d.budget = { amount: 2000, currency: 'INR' };
    k.need('Shows hours and minutes on a small display.'); k.need('Two buttons set the time.'); k.need('Runs from a USB cable.');
    k.part('U1', 'esp32-devkitc-v4', 'Controller', { railId: 'usb' }); k.part('DS1', 'adafruit-326', 'Display', { railId: 'v33' });
    k.wire('U1', '3V3', 'DS1', 'VIN', 'power', '3V3'); k.wire('U1', 'GND.1', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', 'IO21', 'DS1', 'Data', 'i2c', 'SDA'); k.wire('U1', 'IO22', 'DS1', 'Clk', 'i2c', 'SCL');
    button(k, 1, 'IO18', 'GND.2', 'Sets the hours', 'HOURS'); button(k, 2, 'IO19', 'GND.3', 'Sets the minutes', 'MINUTES');
    k.block('usb', 'USB cable', 'power', 20, 40); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('oled', 'Display', 'display', 640, 120, 'DS1'); k.block('b1', 'Hours', 'input', 20, 160, 'SW1'); k.block('b2', 'Minutes', 'input', 20, 280, 'SW2'); k.link('usb', 'mcu', 'power', '5 V'); k.link('mcu', 'oled', 'data', 'I2C'); k.link('b1', 'mcu', 'data', 'GPIO'); k.link('b2', 'mcu', 'data', 'GPIO');
    k.ask('How the clock keeps the time while the cable is out. No battery and no clock chip is planned.'); k.check('Compare the shown time with a clock that you trust after one day.'); return done(k, c);
  },
  deck: (c) => {
    const k = kit(INVENTIONS.deck.name, `A very small computer to carry around, with a light that shows that it runs and a button that asks it to shut down. It has nothing to do with any real project of the same kind. ${NOTE}`, c);
    k.d.rails = [{ id: 'usb', name: 'USB 5 V', volts: 5, source: 'external', conversion: 'none', basis: 'assumption' }, { id: 'v33', name: '3.3 V from the board', volts: 3.3, source: 'regulator', inputRailId: 'usb', partRef: 'U1', conversion: 'switching', basis: 'assumption' }];
    k.need('A light shows that the computer runs.'); k.need('A button asks it to shut down cleanly.'); k.need('It fits in a coat pocket.');
    k.part('U1', 'raspberry-pi-zero-2-w', 'Computer', { railId: 'usb' }); light(k, 1, 'GP17', 'GND.3', 'kingbright-wp7113gd', 'Running light', 'RUNNING'); button(k, 1, 'GP27', 'GND.4', 'Asks for a shutdown', 'SHUTDOWN');
    k.block('usb', 'USB supply', 'power', 20, 120); k.block('pi', 'Computer', 'compute', 330, 120, 'U1'); k.block('led', 'Running light', 'display', 640, 40, 'D1'); k.block('btn', 'Shutdown button', 'input', 640, 200, 'SW1'); k.link('usb', 'pi', 'power', '5 V'); k.link('pi', 'led', 'data', 'GPIO'); k.link('btn', 'pi', 'data', 'GPIO');
    k.ask('Which screen and which keyboard. Neither is chosen, so their power and size are unknown.'); k.ask('What the computer draws while it starts.'); k.check('Measure 5 V at the board while it starts.'); return done(k, c);
  },
  station: (c) => {
    const k = kit(INVENTIONS.station.name, `Shows the climate of a room and how bright it is. ${NOTE}`, c); usb(k, 'switching');
    k.need('Shows temperature, humidity and air pressure.'); k.need('Shows how bright the room is.'); k.need('Everything shares two signal wires.');
    k.part('U1', 'raspberry-pi-pico-w', 'Controller', { railId: 'usb' }); k.part('S1', 'adafruit-2652', 'Climate sensor', { railId: 'v33' }); k.part('S2', 'adafruit-4681', 'Light sensor', { railId: 'v33' }); k.part('DS1', 'adafruit-938', 'Display', { railId: 'v33' });
    for (const [ref, v, g, d, cl] of [['S1', 'VIN', 'GND', 'SDI', 'SCK'], ['S2', 'VIN', 'GND', 'SDA', 'SCL'], ['DS1', 'VIN', 'GND', 'Data', 'Clk']] as const) { k.wire('U1', '3V3(OUT)', ref, v, 'power', '3V3'); k.wire('U1', 'GND.1', ref, g, 'ground', 'GND'); k.wire('U1', 'GP4', ref, d, 'i2c', 'SDA'); k.wire('U1', 'GP5', ref, cl, 'i2c', 'SCL'); }
    k.block('usb', 'USB cable', 'power', 20, 40); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('air', 'Climate sensor', 'sensor', 20, 160, 'S1'); k.block('lux', 'Light sensor', 'sensor', 20, 280, 'S2'); k.block('oled', 'Display', 'display', 640, 120, 'DS1'); k.link('usb', 'mcu', 'power', '5 V'); k.link('air', 'mcu', 'data', 'I2C'); k.link('lux', 'mcu', 'data', 'I2C'); k.link('mcu', 'oled', 'data', 'I2C');
    k.ask('How much the warm controller heats the climate sensor in a small case.'); k.check('Compare the temperature with a thermometer that you trust.'); return done(k, c);
  },
  game: (c) => {
    const k = kit(INVENTIONS.game.name, `A light goes on after a random wait, and whoever presses first wins. ${NOTE}`, c); usb(k, 'switching');
    k.need('A light starts each round.'); k.need('Each of two players has a button.'); k.need('A second light shows who was first.');
    k.part('U1', 'raspberry-pi-pico', 'Controller', { railId: 'usb' }); light(k, 1, 'GP16', 'GND.5', 'kingbright-wp7113id', 'Start light', 'START'); light(k, 2, 'GP17', 'GND.6', 'kingbright-wp7113gd', 'Winner light', 'WINNER'); button(k, 1, 'GP14', 'GND.4', 'Button of player one', 'PLAYER1'); button(k, 2, 'GP15', 'GND.3', 'Button of player two', 'PLAYER2');
    k.block('usb', 'USB cable', 'power', 20, 120); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('go', 'Start light', 'display', 640, 40, 'D1'); k.block('win', 'Winner light', 'display', 640, 200, 'D2'); k.block('p1', 'Player one', 'input', 20, 240, 'SW1'); k.block('p2', 'Player two', 'input', 20, 360, 'SW2'); k.link('usb', 'mcu', 'power', '5 V'); k.link('mcu', 'go', 'data', 'GPIO'); k.link('mcu', 'win', 'data', 'GPIO'); k.link('p1', 'mcu', 'data', 'GPIO'); k.link('p2', 'mcu', 'data', 'GPIO');
    k.ask('How long a button bounces. The program has to wait that long before it trusts a press.'); k.check('Measure the voltage across R1 while the start light is on, and work out the current.'); return done(k, c);
  },
  hub: (c) => {
    const k = kit(INVENTIONS.hub.name, `A very small controller with a switch for the I2C bus and two sensors. ${NOTE}`, c); usb(k);
    k.need('Two sensors are read over the same two wires.'); k.need('A bus switch is there for more sensors later.'); k.need('It is no larger than a matchbox.');
    k.part('U1', 'seeed-xiao-esp32c3', 'Controller', { railId: 'usb' }); k.part('U2', 'adafruit-5626', 'Switch for the I2C bus', { railId: 'v33' }); k.part('S1', 'adafruit-5665', 'Temperature and humidity', { railId: 'v33' }); k.part('S2', 'adafruit-5027', 'Precise temperature', { railId: 'v33' });
    for (const [ref, v, g] of [['U2', 'V+', '-'], ['S1', 'VIN', 'GND'], ['S2', 'VIN', 'GND']] as const) { k.wire('U1', '3V3', ref, v, 'power', '3V3'); k.wire('U1', 'GND', ref, g, 'ground', 'GND'); k.wire('U1', 'D4', ref, 'SDA', 'i2c', 'SDA'); k.wire('U1', 'D5', ref, 'SCL', 'i2c', 'SCL'); }
    k.block('usb', 'USB cable', 'power', 20, 120); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('mux', 'Bus switch', 'comms', 640, 40, 'U2'); k.block('s1', 'Temperature and humidity', 'sensor', 640, 160, 'S1'); k.block('s2', 'Precise temperature', 'sensor', 640, 280, 'S2'); k.link('usb', 'mcu', 'power', '5 V'); k.link('mcu', 'mux', 'data', 'I2C'); k.link('mcu', 's1', 'data', 'I2C'); k.link('mcu', 's2', 'data', 'I2C');
    k.ask('Which addresses the sensors and the switch answer on, and whether two of them collide.'); k.check('Measure both I2C lines while nothing is sent. They have to rest near 3.3 V.'); return done(k, c);
  },
  status: (c) => {
    const k = kit(INVENTIONS.status.name, `A colour display that a program writes a status on, with a light for "look here" and a button for "seen". ${NOTE}`, c); usb(k);
    k.need('A program can write a line of status on the display. Nothing is read back from it, so its MISO line stays open.'); k.need('A light asks for attention.'); k.need('A button says that the status was seen.');
    k.part('U1', 'esp32-c3-devkitm-1', 'Controller', { railId: 'usb' }); k.part('DS1', 'adafruit-4311', 'Colour display', { railId: 'v33' });
    k.wire('U1', '3V3.1', 'DS1', 'VIN', 'power', '3V3'); k.wire('U1', 'GND.1', 'DS1', 'GND', 'ground', 'GND'); k.wire('U1', 'IO6', 'DS1', 'SCK', 'spi', 'SCK'); k.wire('U1', 'IO7', 'DS1', 'MOSI', 'spi', 'MOSI'); k.wire('U1', 'IO10', 'DS1', 'CS', 'spi', 'CS'); k.wire('U1', 'IO3', 'DS1', 'D/C', 'gpio', 'DC'); k.wire('U1', 'IO4', 'DS1', 'RST', 'gpio', 'RESET');
    light(k, 1, 'IO5', 'GND.9', 'kingbright-wp7113id', 'Attention light', 'ATTENTION'); button(k, 1, 'IO1', 'GND.3', 'Says that it was seen', 'SEEN');
    k.block('usb', 'USB cable', 'power', 20, 120); k.block('mcu', 'Controller', 'compute', 330, 120, 'U1'); k.block('tft', 'Colour display', 'display', 640, 40, 'DS1'); k.block('led', 'Attention light', 'display', 640, 200, 'D1'); k.block('btn', 'Seen button', 'input', 20, 280, 'SW1'); k.link('usb', 'mcu', 'power', '5 V'); k.link('mcu', 'tft', 'data', 'SPI'); k.link('mcu', 'led', 'data', 'GPIO'); k.link('btn', 'mcu', 'data', 'GPIO');
    k.ask('What the display draws with its backlight at full brightness.'); k.check('Measure 3.3 V at the display while the backlight is on.'); return done(k, c);
  },
};
export const invention = (id: InventionId, catalog: CatalogPart[]): ProjectDoc => MAKE[id](catalog);
