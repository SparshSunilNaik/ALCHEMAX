// CYBERDECK, Prototype Zero. Exploratory data, not a finished design: nothing here is marked accepted, because the owner has not chosen yet.
import type { CatalogPart, Basis } from '../src/core/catalog.ts';
import { arrangeParts } from '../src/core/invention.ts';
import { emptyDoc, ProjectDoc, type Claim, type Connection, type Requirement, type Step } from '../src/core/project.ts';
import { stagesFor } from '../src/core/stages.ts';

export const CYBERDECK_NAME = 'CYBERDECK — Prototype Zero';
const PI = 'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html';

export function cyberdeck(catalog: CatalogPart[]): ProjectDoc {
  const d = emptyDoc(CYBERDECK_NAME, 'A self-contained, repairable computer built around documented modules. Prototype Zero stays on the bench and runs from an approved wall supply. Its job is to prove the electronics before anything portable is attempted.');
  const spec = (id: string | undefined) => catalog.find((c) => c.id === id);
  d.intendedUse = 'Bench computer for writing firmware, driving lab instruments and running local tools. Portable use comes later.';
  d.targetHardware = 'Raspberry Pi 5 with an optional ESP32 for front-panel controls';

  let n = 0;
  const req = (text: string, kind: Requirement['kind'], priority: Requirement['priority'], basis: Basis = 'user', note?: string) => d.requirements.push({ id: `r${++n}`, text, kind, priority, basis, status: 'proposed', ...(note ? { note } : {}) });
  req('A working computer with its own screen, keyboard and storage in one enclosure.', 'goal', 'must');
  req('The first build runs from a bench or wall supply and contains no battery.', 'electrical', 'must');
  req('Every module can be reached and replaced with a screwdriver.', 'mechanical', 'must');
  req('Uses documented, commercially available modules only.', 'constraint', 'must');
  req('Boots Linux and runs a browser, an editor and the tools for firmware work.', 'software', 'must', 'assumption', 'Inferred from the intended use. Change it if you had something else in mind.');
  req('Exposes at least two USB ports for programmers and instruments.', 'functional', 'should', 'assumption');
  req('Shows power and activity state without the main screen.', 'functional', 'should', 'assumption');
  req('Has physical controls such as a knob and a few keys that software can react to.', 'functional', 'could', 'assumption');
  req('Stays below the throttling temperature of the processor during a long compile.', 'electrical', 'should', 'assumption', 'To be measured. The enclosure decides this more than the cooler does.');
  req('Connects over Wi-Fi and wired Ethernet.', 'functional', 'should', 'assumption');

  let c = 0;
  const claim = (l: Claim[], text: string, basis: Basis, o: { source?: string; note?: string } = {}) => l.push({ id: `c${++c}`, text, basis, status: 'proposed', ...o });
  const E = d.architecture.electrical;
  claim(E, 'One 5.1 V, 5 A USB-C supply feeds the Raspberry Pi, and everything else is fed from the Pi.', 'assumption', { note: 'Simple and safe for the bench. A later version may put its own 5 V regulator in front.' });
  claim(E, 'With a 5 A supply, USB devices on a Raspberry Pi 5 share 1.6 A. With any other supply they share 600 mA.', 'verified', { source: PI });
  claim(E, 'Pi 5 GPIO runs at 3.3 V and must not see 5 V.', 'verified', { source: PI });
  claim(E, 'The ESP32 hangs on a USB port, which carries both its power and its serial link. No GPIO wires run between the two computers.', 'assumption', { note: 'This avoids shared pins, level questions and back-powering.' });
  claim(E, 'Battery subsystem: deliberately absent. It will be its own project with its own review.', 'user');
  const S = d.architecture.software;
  claim(S, 'Raspberry Pi OS (64-bit) on microSD first. Move to NVMe once the hardware is stable.', 'assumption');
  claim(S, 'A small service on the Pi reads front-panel events from the ESP32 over USB serial and turns them into key presses or scripts.', 'assumption');
  claim(S, 'ESP32 firmware: debounced buttons, quadrature knob, status OLED. A line-based text protocol keeps it easy to debug with a terminal.', 'assumption');
  claim(S, 'If the ESP32 is unplugged or crashes, the computer keeps working and only loses its extra controls.', 'assumption');
  const M = d.architecture.mechanical;
  claim(M, 'A tray carries all electronics. The screen and keyboard bolt to it, so the deck can be tested open before any shell exists.', 'assumption');
  claim(M, 'Air enters low at the front and leaves high at the back, past the cooler.', 'assumption');
  claim(M, 'Connectors that wear out (USB, power) get short panel extensions, so a broken port is a cheap part and not a dead computer.', 'assumption');

  const U = d.unknowns;
  claim(U, 'Peak current of the Raspberry Pi 5 under your workload. Only typical bare-board current is published.', 'unknown');
  claim(U, 'Current drawn by the keyboard and the active cooler. Neither has a published figure here.', 'unknown');
  claim(U, 'Which NVMe drive, and how much it draws while writing.', 'unknown');
  claim(U, 'Whether the display is readable and comfortable at the angle of the enclosure.', 'unknown');
  claim(U, 'Temperature inside a closed enclosure after an hour of load.', 'unknown');
  claim(U, 'Your budget and local prices. No price is entered, because none was checked.', 'unknown');

  d.concepts = [
    {
      id: 'slab', name: 'Slab', summary: 'A thick tablet that leans on its own foot, with the screen on top and a full keyboard in front of it. Everything lies flat in one tray.', status: 'candidate',
      pros: ['The display connects to the Pi with one ribbon and two power wires', 'Touch works without extra hardware', 'Flat layout is the easiest to measure, wire and cool'],
      cons: ['Largest footprint of the three', 'The keyboard is a separate slab unless it is built in', 'Uses the display ribbon, so a camera has only one port left'],
      parts: [
        { name: 'Raspberry Pi 5 (8GB)', componentId: 'raspberry-pi-5-8gb', basis: 'assumption' }, { name: 'Raspberry Pi Touch Display 2, 7 inch', componentId: 'raspberry-pi-touch-display-2-7in', basis: 'assumption' },
        { name: 'Raspberry Pi Keyboard and Hub', componentId: 'rpi-keyboard-hub', basis: 'assumption' }, { name: 'M.2 HAT+ with an NVMe drive', componentId: 'rpi-m2-hat-plus', basis: 'assumption' },
      ],
      facts: [{ label: 'Screen outline', value: '189.5 × 120 mm', basis: 'verified' }, { label: 'Keyboard outline', value: '284.8 × 121.6 mm', basis: 'verified' }, { label: 'Front-panel controls', value: 'Optional ESP32', basis: 'assumption' }],
    },
    {
      id: 'clam', name: 'Clamshell', summary: 'A lid with an HDMI screen, hinged to a base with a compact keyboard. Closest to a laptop.', status: 'candidate',
      pros: ['Protects screen and keys when closed', 'HDMI display works with any computer, so the parts stay reusable', 'Smallest when shut'],
      cons: ['Hinges and cables through hinges are the hardest mechanical part of any deck', 'HDMI plugs and adapters eat space', 'A compact keyboard still has to be chosen'],
      parts: [
        { name: 'Raspberry Pi 5 (8GB)', componentId: 'raspberry-pi-5-8gb', basis: 'assumption' }, { name: 'Waveshare 7inch HDMI LCD (C)', componentId: 'waveshare-7inch-hdmi-lcd-c', basis: 'assumption' },
        { name: 'Compact USB keyboard, not chosen', basis: 'unknown' }, { name: 'Hinge set, not chosen', basis: 'unknown' },
      ],
      facts: [{ label: 'Screen outline', value: '164.9 × 107 mm', basis: 'verified' }, { label: 'Hinge load', value: 'Not calculated', basis: 'unknown' }],
    },
    {
      id: 'field', name: 'Field terminal', summary: 'A small text-first terminal on a Raspberry Pi Zero 2 W. Slower, cooler and far easier to power later.', status: 'candidate',
      pros: ['Typical draw is a fraction of a Pi 5', 'No fan needed at light load, which should be checked', 'Small enough for one afternoon of printing'],
      cons: ['A modern browser will struggle', 'One USB port, so a hub is needed at once', 'No NVMe'],
      parts: [
        { name: 'Raspberry Pi Zero 2 W', componentId: 'raspberry-pi-zero-2-w', basis: 'assumption' }, { name: 'Waveshare 7inch HDMI LCD (C)', componentId: 'waveshare-7inch-hdmi-lcd-c', basis: 'assumption' },
        { name: 'Raspberry Pi 15W USB-C supply', componentId: 'rpi-15w-usb-c-psu-us', basis: 'assumption', note: 'The Zero 2 W has micro-USB, so this needs an adapter.' },
      ],
      facts: [{ label: 'Typical board current', value: '350 mA', basis: 'verified' }, { label: 'Bench phase', value: 'Same rules, no battery', basis: 'user' }],
    },
  ];

  d.rails = [
    { id: 'main', name: '5.1 V main', volts: 5.1, maxMa: 5000, source: 'external', conversion: 'none', basis: 'verified', note: 'Raspberry Pi 27W USB-C supply, 5.1 V at 5 A.' },
    { id: 'usb', name: 'USB 5 V from the Pi', volts: 5.1, maxMa: 1600, source: 'regulator', inputRailId: 'main', partRef: 'U1', conversion: 'none', basis: 'verified', note: 'Shared by all USB devices and the fan header, and only with a 5 A supply.' },
    { id: 'aux33', name: 'ESP32 3.3 V', volts: 3.3, source: 'regulator', inputRailId: 'usb', partRef: 'U2', conversion: 'linear', basis: 'assumption', note: 'Made by the regulator on the ESP32 board. Its limit is not in the catalogue.' },
  ];
  const part = (ref: string, id: string | undefined, role: string, o: Partial<ProjectDoc['parts'][number]> = {}) => d.parts.push({ ref, name: (id && spec(id)?.name) || o.name || ref, role, ...(id ? { componentId: id } : {}), qty: 1, currentBasis: 'unknown', costBasis: 'unknown', basis: 'assumption', status: 'proposed', x: 0, y: 0, ...o });
  part('U1', 'raspberry-pi-5-8gb', 'Main computer', { railId: 'main', typMa: 800, peakMa: 2400, currentBasis: 'assumption', note: 'Typical is the published bare-board figure. Peak is a planning guess for full CPU load. Measure it.' });
  part('PS1', 'rpi-27w-usb-c-psu', 'Wall supply for the bench phase');
  part('DS1', 'raspberry-pi-touch-display-2-7in', 'Main screen', { railId: 'main', note: 'Data goes over the DSI ribbon, which is not part of the wire list.' });
  part('KB1', 'rpi-keyboard-hub', 'Keyboard', { railId: 'usb', note: 'Connects over USB.' });
  part('FAN1', 'rpi-active-cooler', 'Processor cooling', { railId: 'usb', note: 'Plugs into the fan header, which shares the USB current limit.' });
  part('A1', 'rpi-m2-hat-plus', 'NVMe adapter', { railId: 'main', typMa: 300, peakMa: 1200, currentBasis: 'assumption', note: 'Figures stand for the adapter plus a drive that is not chosen yet.' });
  part('U2', 'esp32-devkitc-v4', 'Front-panel controller, optional', { railId: 'usb', typMa: 80, peakMa: 379, currentBasis: 'assumption', note: 'Typical is a guess with the radio idle. Peak is the documented radio peak of the module.' });
  part('DS2', 'adafruit-326', 'Status display', { railId: 'aux33' });
  part('ENC1', 'bourns-pec11r-4215f-s0024', 'Front-panel knob');
  part('SW1', 'omron-b3f-1000', 'Front-panel key 1'); part('SW2', 'omron-b3f-1000', 'Front-panel key 2');
  part('D1', 'kingbright-wp7113id', 'Activity light'); part('R1', 'yageo-cfr-25jb-52-330r', 'Limits current of D1', { ohms: 330 });

  let w = 0;
  const wire = (a: string, ap: string, b: string, bp: string, signal: Connection['signal'], net: string, note?: string) => d.connections.push({ id: `w${++w}`, from: { ref: a, pin: ap }, to: { ref: b, pin: bp }, signal, net, status: 'provisional', basis: 'assumption', ...(note ? { note } : {}) });
  wire('U1', '5V.1', 'DS1', '5 V (red)', 'power', '5V_MAIN', 'Check the cable colours against the display guide.');
  wire('U1', 'GND.1', 'DS1', 'GND (black)', 'ground', 'GND_PI');
  wire('U2', '3V3', 'DS2', 'VIN', 'power', '3V3_AUX'); wire('U2', 'GND.1', 'DS2', 'GND', 'ground', 'GND_AUX');
  wire('U2', 'IO21', 'DS2', 'Data', 'i2c', 'SDA'); wire('U2', 'IO22', 'DS2', 'Clk', 'i2c', 'SCL');
  const pu = 'Enable the internal pull-up in firmware.';
  wire('U2', 'IO32', 'ENC1', 'A', 'gpio', 'ENC1_A', pu); wire('U2', 'IO33', 'ENC1', 'B', 'gpio', 'ENC1_B', pu); wire('U2', 'GND.1', 'ENC1', 'C', 'ground', 'GND_AUX');
  wire('U2', 'IO18', 'ENC1', '1', 'gpio', 'ENC1_SW', pu); wire('U2', 'GND.1', 'ENC1', '2', 'ground', 'GND_AUX');
  wire('U2', 'IO19', 'SW1', '1', 'gpio', 'BTN1', pu); wire('U2', 'GND.1', 'SW1', '4', 'ground', 'GND_AUX');
  wire('U2', 'IO23', 'SW2', '1', 'gpio', 'BTN2', pu); wire('U2', 'GND.1', 'SW2', '4', 'ground', 'GND_AUX');
  wire('U2', 'IO17', 'R1', '1', 'gpio', 'LED'); wire('R1', '2', 'D1', 'A', 'gpio', 'LED_A'); wire('U2', 'GND.1', 'D1', 'K', 'ground', 'GND_AUX');
  arrangeParts(d, catalog);

  const B = d.blocks; const b = (id: string, label: string, kind: ProjectDoc['blocks'][number]['kind'], x: number, y: number, partRef?: string, note?: string, basis: Basis = 'assumption') => B.push({ id, label, kind, x, y, basis, ...(partRef ? { partRef } : {}), ...(note ? { note } : {}) });
  b('psu', 'Wall supply, 27 W', 'power', 360, 10, 'PS1', 'An approved external supply. No mains wiring inside the deck.');
  b('pi', 'Raspberry Pi 5', 'compute', 360, 150, 'U1', 'Runs Linux and everything the user sees.');
  b('disp', '7 inch touch display', 'display', 700, 40, 'DS1', 'Ribbon for data, two wires for power.');
  b('nvme', 'NVMe storage', 'storage', 700, 150, 'A1', 'Optional at first. Start from microSD.');
  b('cool', 'Active cooler', 'cooling', 700, 260, 'FAN1', 'Speed is controlled by the Pi.');
  b('kbd', 'Keyboard and hub', 'input', 20, 40, 'KB1', 'Standard USB, so any keyboard works for the first tests.');
  b('net', 'Wi-Fi and Ethernet', 'comms', 20, 150, undefined, 'Built into the Pi. Keep metal away from its antenna.');
  b('esp', 'ESP32 front panel', 'compute', 360, 300, 'U2', 'Optional. Talks to the Pi over USB serial.');
  b('ctl', 'Knob, two keys, light', 'input', 20, 300, 'ENC1', 'Physical controls that software can map freely.');
  b('oled', 'Status display', 'display', 700, 370, 'DS2', 'Shows state even when the main screen is off.');
  b('case', 'Tray and enclosure', 'mechanical', 360, 430, undefined, 'A bare tray first. The shell follows once dimensions are measured.');
  b('batt', 'Battery, later', 'power', 20, 430, undefined, 'Not part of Prototype Zero. Needs its own reviewed design.', 'unknown');
  let l = 0; const link = (from: string, to: string, kind: 'power' | 'data' | 'mechanical' | 'thermal', label = '') => d.links.push({ id: `l${++l}`, from, to, kind, label });
  link('psu', 'pi', 'power', 'USB-C 5.1 V'); link('pi', 'disp', 'data', 'DSI'); link('pi', 'nvme', 'data', 'PCIe'); link('pi', 'cool', 'thermal', 'fan header'); link('kbd', 'pi', 'data', 'USB'); link('net', 'pi', 'data'); link('pi', 'esp', 'data', 'USB serial'); link('ctl', 'esp', 'data', 'GPIO'); link('esp', 'oled', 'data', 'I2C'); link('esp', 'case', 'mechanical', 'mounted');

  const env = (item: string, id?: string, note?: string) => { const s = id ? spec(id)?.dims : undefined; d.envelope.push({ id: `e${d.envelope.length + 1}`, item, dims: s ? { l: s.l, w: s.w, ...(s.h ? { h: s.h } : {}) } : {}, basis: s?.src ? s.basis : 'unknown', ...(s?.src ? { source: s.src } : {}), ...(note ? { note } : {}) }); };
  env('Raspberry Pi 5 board', 'raspberry-pi-5-8gb', 'Outline only. Plugs and their cables need another 30 to 40 mm on two sides, which you should measure.');
  env('Touch Display 2', 'raspberry-pi-touch-display-2-7in'); env('Keyboard', 'rpi-keyboard-hub'); env('Active cooler', 'rpi-active-cooler'); env('M.2 HAT+', 'rpi-m2-hat-plus', 'Height above the Pi depends on the spacers.'); env('ESP32 board', 'esp32-devkitc-v4'); env('Status display', 'adafruit-326');
  env('Cable bend space', undefined, 'Measure with your real cables. USB-C and ribbon cables need more than you expect.');
  d.enclosure = {
    inner: { l: 210, w: 140, h: 45 }, wall: 3, floor: 3, lid: 3, fitGap: 0.3, fitGapBasis: 'assumption', basis: 'assumption', note: 'Electronics tray for the slab concept, sized to sit behind the display. 210 mm fits common printer beds only diagonally or in two pieces, so check your printer first.',
    boards: [
      { id: 'pi5', name: 'Raspberry Pi 5', l: 85, w: 56, x: 12, y: 40, standoff: 6, postD: 6, holeD: 2.2, holes: [{ x: 3.5, y: 3.5 }, { x: 61.5, y: 3.5 }, { x: 3.5, y: 52.5 }, { x: 61.5, y: 52.5 }], basis: 'assumption', source: 'https://datasheets.raspberrypi.com/rpi5/raspberry-pi-5-mechanical-drawing.pdf' },
      { id: 'esp', name: 'ESP32 board', l: spec('esp32-devkitc-v4')?.dims?.l ?? 55, w: spec('esp32-devkitc-v4')?.dims?.w ?? 28, x: 130, y: 40, standoff: 6, postD: 6, holeD: 2.2, holes: [], basis: 'assumption' },
    ],
    cutouts: [
      { id: 'pwr', name: 'USB-C power', side: 'front', shape: 'rect', x: 24, y: 10, w: 14, h: 9, basis: 'assumption' }, { id: 'usb', name: 'USB and Ethernet', side: 'left', shape: 'rect', x: 72, y: 16, w: 56, h: 20, basis: 'assumption' },
      { id: 'knob', name: 'Knob', side: 'lid', shape: 'round', x: 185, y: 110, w: 7.2, h: 7.2, basis: 'assumption' }, { id: 'oled', name: 'Status display window', side: 'lid', shape: 'rect', x: 150, y: 110, w: 26, h: 15, basis: 'assumption' },
    ],
    vents: { side: 'back', count: 14, slotW: 2.5, slotH: 24, pitch: 6 },
  };
  d.firmware = { framework: 'pio-arduino', board: 'esp32-devkitc-v4' };

  let k = 0; const risk = (title: string, area: ProjectDoc['risks'][number]['area'], likelihood: number, impact: number, mitigation: string) => d.risks.push({ id: `k${++k}`, title, area, likelihood, impact, mitigation, status: 'open', basis: 'assumption' });
  risk('Under-voltage when screen, drive and processor peak together', 'electrical', 3, 4, 'Use the 27 W supply and a short cable. Watch for the low-voltage warning. Measure current before closing the case.');
  risk('Processor throttles inside a closed case', 'thermal', 4, 3, 'Fit the active cooler, print the vents, and log temperature during a one-hour compile.');
  risk('Someone adds a battery before the design is ready for it', 'safety', 2, 5, 'Prototype Zero has no battery connector. The battery gets its own project, a protected pack, a finished charger module and an outside review.');
  risk('Hot-plugging the display ribbon damages the Pi or the screen', 'electrical', 2, 4, 'Shut down and unplug the supply before touching any ribbon cable.');
  risk('Printed tray does not match the real boards', 'mechanical', 3, 2, 'Measure everything with callipers, enter the numbers in the envelope sheet, and print one corner first.');
  risk('5 V reaches a Raspberry Pi GPIO pin', 'electrical', 2, 5, 'Keep the ESP32 on USB only. Connect no other wires between the two boards.');
  risk('Parts are out of stock or priced badly locally', 'supply', 3, 2, 'Every interface is a standard one (HDMI, USB, M.2), so each part has alternatives.');

  let v = 0; const chk = (text: string, method: ProjectDoc['checks'][number]['method'], expected?: string) => d.checks.push({ id: `v${++v}`, text, method, status: 'pending', ...(expected ? { expected } : {}) });
  chk('Concept chosen and the reasons written down', 'inspection'); chk('Electrical rules show no errors', 'calculation', 'Zero errors. Unknowns are resolved or accepted on purpose.');
  chk('Front-panel logic passes its tests on this computer', 'tool'); chk('Resistance between 5 V and ground with power off', 'measurement', 'Not close to 0 Ω');
  chk('Main 5 V at the Pi header while idle', 'measurement', '4.9 to 5.2 V'); chk('Main 5 V at the Pi header under full load', 'measurement', 'Above 4.8 V, and no low-voltage warning');
  chk('Current from the wall supply while idle', 'measurement', 'Compare with the typical figure in the power budget'); chk('Current from the wall supply under full load', 'measurement', 'Below 4 A, which is 80 % of the rating');
  chk('Processor temperature after one hour of load, case closed', 'measurement', 'Below the throttling point given in the Pi documentation'); chk('Front panel works after unplugging and reconnecting it', 'measurement', 'Controls come back without a reboot');

  const step = (title: string, detail: string, o: Partial<Step> = {}) => d.steps.push({ id: `s${d.steps.length + 1}`, title, detail, done: false, basis: 'assumption', ...(d.steps.length ? { needs: [`s${d.steps.length}`] } : {}), ...o });
  const wires = (...nets: string[]) => d.connections.filter((x) => nets.includes(x.net ?? '')).map((x) => x.id);
  step('Choose a concept', 'Compare the three concepts and mark one as selected. Set the others aside, do not delete them.', { purpose: 'Everything after this depends on the choice.', criteria: ['One concept is marked as selected', 'The reason is written in the notebook'] });
  step('Boot the bare Pi', 'Raspberry Pi 5, cooler, microSD, official supply, and any HDMI monitor and keyboard you own.', { purpose: 'If this does not work alone, nothing added later will.', parts: ['U1', 'PS1', 'FAN1'], tools: ['HDMI monitor', 'USB keyboard', 'microSD card'], view: 'assembly', criteria: ['It starts ten times in a row', 'No low-voltage warning appears'], verify: 'It boots, and no low-voltage warning appears.' });
  step('Measure the baseline', 'Record idle and full-load current with an inline USB-C meter, and the voltage at the header.', { purpose: 'Later readings only mean something next to these.', parts: ['U1', 'PS1'], tools: ['Inline USB-C meter', 'Multimeter'], view: 'electrical', measure: [{ id: 'idle-ma', what: 'Supply current, idle', unit: 'mA' }, { id: 'load-ma', what: 'Supply current, full load', unit: 'mA' }, { id: 'idle-v', what: '5 V at the header, idle', unit: 'V', expected: 5.05, tolerance: 0.15, from: 'requirement' }, { id: 'load-v', what: '5 V at the header, full load', unit: 'V', expected: 5, tolerance: 0.2, from: 'requirement' }], warning: 'Touch the 5 V header pin with one probe only. A slip onto the next pin can destroy the Pi.', verify: 'Both readings are stored under Experiments.' });
  step('Add the display', 'Shut down and unplug. Connect ribbon and power wires as in the wiring plan.', { purpose: 'The screen is the largest load after the processor.', parts: ['U1', 'DS1'], view: 'electrical', connections: wires('5V_MAIN', 'GND_PI'), criteria: ['The supply was unplugged before the ribbon was touched', 'Both power wires were checked against the display guide'], warning: 'Check the two power wires twice. Reversed polarity kills the display.', verify: 'Picture and touch both work.' });
  step('Build the front panel on a breadboard', 'ESP32, status display, knob and keys. Power it from a computer, not from the Pi, until it behaves.', { purpose: 'A fault here should not reach the Pi.', parts: ['U2', 'DS2', 'ENC1', 'SW1', 'SW2', 'D1', 'R1'], tools: ['Breadboard', 'Jumper wires', 'Multimeter'], view: 'electrical', connections: d.connections.filter((x) => x.from.ref === 'U2' || x.from.ref === 'R1').map((x) => x.id), measure: [{ id: 'aux-v', what: '3.3 V on the panel board', unit: 'V', expected: 3.3, tolerance: 0.1, from: 'requirement' }], criteria: ['Ground was wired first', 'R1 sits in series with D1', 'Every control was tried'], verify: 'Every control prints exactly one line per action.' });
  step('Join panel and Pi', 'Connect the ESP32 to a USB port of the Pi and start the panel service.', { parts: ['U1', 'U2'], tools: ['USB cable'], criteria: ['No wire other than the USB cable joins the two boards'], verify: 'Unplugging the panel does not disturb the Pi.' });
  step('Mount everything on an open tray', 'Print the tray and screw the modules down with standoffs. Leave the lid off.', { parts: ['U1', 'U2', 'DS1', 'A1', 'FAN1'], tools: ['Callipers', 'Screwdriver'], view: 'fabrication', criteria: ['Every board outline was measured before printing', 'No metal touches a board'], verify: 'Nothing rattles, no cable is bent sharply.' });
  step('Run it for a day', 'Use it for real work. Note temperature, noise and annoyances in the notebook.', { measure: [{ id: 'temp', what: 'Processor temperature after one hour of load', unit: '°C' }], criteria: ['It ran for a full day'] });
  step('Seal revision A', 'Store a revision, then decide what the enclosure and the next prototype should change.', { criteria: ['The revision is sealed'] });
  d.milestones = stagesFor(d, spec);
  d.references = [
    { id: 'f1', title: 'Raspberry Pi 5 documentation', url: PI }, { id: 'f2', title: 'Raspberry Pi 5 mechanical drawing', url: 'https://datasheets.raspberrypi.com/rpi5/raspberry-pi-5-mechanical-drawing.pdf' },
    ...['raspberry-pi-touch-display-2-7in', 'esp32-devkitc-v4', 'rpi-m2-hat-plus'].flatMap((id, i) => { const s = spec(id); const url = s?.datasheetUrl ?? s?.sourceUrl; return url ? [{ id: `f${i + 3}`, title: s!.name, url }] : []; }),
  ];
  return ProjectDoc.parse(d);
}
