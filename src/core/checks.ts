// Deterministic electrical checks. Each finding says what it looked at, how it decided, what it assumed and what to do.
import { Flow } from './reach.ts';
import { isController, type Basis, type CatalogPart, type Pin, type Rating, type RatingKey } from './catalog.ts';
import { names, plugsIn } from './identity.ts';
import { partCurrent, railBudgets, DERATE_PCT, efficiency, peakText } from './budget.ts';
import type { Connection, ProjectDoc } from './project.ts';
import { asMa, asW, mulDiv, showMa, showV, showW, si, volts, type MicroV } from './units.ts';
import { buildNets, key, netVolts, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

export const ENGINE_VERSION = '2.3.0';
export type Severity = 'error' | 'warning' | 'unknown' | 'info';
export interface Input { label: string; value: string; basis: Basis }
export interface Finding {
  id: string; rule: string; severity: Severity; title: string; explain: string;
  inputs: Input[]; calc?: string; assumptions: string[]; action: string; refs: string[]; connections: string[];
  /** Something is gone or not there. No two values exclude each other. */ absent?: boolean;
  /** The exact pins, where the rule knows them and no wire says it. */ pins?: { ref: string; pin: string }[];
}
/** What became of a rule. "passed" means that everything it applies to was compared and nothing was wrong. It never means that a circuit is safe. */
export type RuleState = 'error' | 'warning' | 'unknown' | 'passed' | 'not checked' | 'not applicable';
export interface Coverage { rule: string; state: RuleState; checked: number; /** Parts or nets the rule applies to but could not look at. */ skipped: string[]; /** Parts whose result rests on an assumed rating. */ assumed: string[] }
export interface CheckReport { engine: string; findings: Finding[]; counts: Record<Severity, number>; rulesRun: string[]; coverage: Coverage[]; notCovered: string[]; limits: string }

/** "why" is for somebody who has never met the problem. */
export const RULES: Record<string, { name: string; why: string; how: string; blind: string }> = {
  'part.identity': { name: 'Exact part chosen', why: 'Two boards with the same name can have different pins and different limits.', how: 'Every part should name an exact catalogue variant, because ratings belong to variants.', blind: 'It cannot tell whether the board in your hand is that variant.' },
  'supply.range': { name: 'Supply voltage range', why: 'Too much voltage destroys a part at once. Too little makes it fail now and then, which is harder to find.', how: 'Rail voltage must lie within the documented supply range of each part on it.', blind: 'It uses nominal voltages. Real supplies drift, and long wires drop some of it.' },
  'voltage.path': { name: 'Voltage along the whole path', why: 'A fuse, a button or a resistor does not end a circuit. What stands behind it can still get the full voltage.', how: 'Every supply and every output is followed through the parts that conduct, to each pin that has a limit on record.', blind: 'It follows direct voltage only. Two or more resistors are not calculated, except a simple divider with known values.' },
  'output.path': { name: 'Outputs joined through a switch', why: 'Two outputs that meet when a button is pressed push against each other.', how: 'Outputs on both sides of a button or another part that lets everything through are reported.', blind: 'It cannot see whether the firmware ever drives them against each other.' },
  'net.short': { name: 'Shorted nets', why: 'A short lets the supply push as much current as it can. Wires and parts get hot within seconds.', how: 'No net may join a supply to ground, or two different supply voltages.', blind: 'It sees stored connections only, not solder bridges or crossed wires.' },
  'pin.exists': { name: 'Pin exists', why: 'A wire to a pin that does not exist ends up on the wrong pin of the real board.', how: 'Each connected pin must be in the documented pin list of that exact part.', blind: 'It trusts the pin list in the catalogue.' },
  'pin.conflict': { name: 'Pin used twice', why: 'Two jobs on one pin disturb each other, and one of them can damage the other.', how: 'A signal pin should carry one kind of signal and one net name.', blind: 'It cannot see a pin that the firmware uses for something else.' },
  'pin.restricted': { name: 'Boot, reserved and special pins', why: 'Some pins decide how the chip starts. A button in the wrong place can keep the board from booting.', how: 'Pins the documentation marks as boot-strapping, reserved or limited are flagged.', blind: 'It knows only the cautions that the documentation records.' },
  'pin.function': { name: 'Pin can do this job', why: 'Many pins can switch on and off, but only some can speak I2C, SPI or a serial port, or give a PWM signal.', how: 'A pin on an I2C, SPI, serial, USB or PWM wire should have that function in its pin list.', blind: 'It knows only what the pin list says, and which chips can put a function on any pin where the maker says so.' },
  'interface.complete': { name: 'All lines of an interface', why: 'I2C and SPI need several lines at once. With one of them missing nothing is ever sent, and nothing looks broken.', how: 'A part that has one line of I2C or SPI wired needs the others too.', blind: 'It does not know lines that a part needs besides these, such as reset or interrupt.' },
  'part.support': { name: 'Supporting parts', why: 'Some chips need a capacitor or a resistor next to them. Without it they start badly or not at all, and it is hard to see why.', how: 'Capacitors and resistors that the maker asks for, with the words of the document, must be there.', blind: 'It knows only parts whose document somebody read for this. It does not compare capacitance, or how close the parts sit.' },
  'pin.direction': { name: 'Signal direction', why: 'Two outputs that push against each other make a short through both chips. Two inputs just wait for ever.', how: 'A net needs something that can drive it, and only one push-pull output.', blind: 'It cannot see how the firmware sets a pin.' },
  'logic.level': { name: 'Logic levels', why: 'Many chips tolerate 3.3 V only. 5 V on such a pin can kill it, even if it seems to work at first.', how: 'The driver voltage must not exceed what the receiver tolerates, and should reach 70 % of the receiver logic level.', blind: 'It compares nominal high levels. It does not check the low level, load or speed.' },
  'analog.interface': { name: 'Analog and digital', why: 'A digital pin reads only on and off, so the measured value is lost.', how: 'An analog signal needs a pin with a documented ADC function.', blind: 'It does not check accuracy, source impedance or reference voltage.' },
  'i2c.address': { name: 'I2C addresses', why: 'Two parts that answer to the same name talk at the same time, and the data is garbage.', how: 'Two parts on one bus cannot share a 7-bit address.', blind: 'It cannot see jumpers or solder pads that were changed on the module.' },
  'i2c.pullup': { name: 'I2C pull-ups', why: 'I2C parts can only pull a line down. Without a resistor that pulls it up, nothing is ever sent.', how: 'SDA and SCL need pull-ups. In parallel they must not ask a device to sink over 3 mA.', blind: 'It does not know the capacitance of the wires.' },
  'i2c.control': { name: 'Who runs the I2C bus', why: 'One board gives the clock and starts every transfer. When two do that without knowing of each other, transfers break now and then, which is hard to find.', how: 'Two boards that can both run a bus are pointed out when other devices are on it.', blind: 'It cannot see what the firmware does, or whether both boards are set up to share the bus.' },
  'i2c.lines': { name: 'I2C line order', why: 'With data and clock swapped, no device answers. Nothing breaks, but nothing works.', how: 'SDA goes to SDA and SCL to SCL.', blind: 'It does not check software buses on other pins.' },
  'spi.select': { name: 'SPI chip select', why: 'Without its own select line, two devices answer at once.', how: 'Each SPI device on a shared clock needs its own chip-select net.', blind: 'It does not check clock mode or speed.' },
  'uart.cross': { name: 'UART crossover', why: 'If both sides talk on the same wire, neither hears the other.', how: 'TX of one side goes to RX of the other.', blind: 'It does not check baud rate.' },
  'power.budget': { name: 'Rail current', why: 'An overloaded supply drops its voltage. Computers then restart for no visible reason.', how: `Peak load must fit the source rating. Typical load should stay under ${DERATE_PCT} % of it.`, blind: 'It does not cover inrush current or voltage drop.' },
  'regulator.headroom': { name: 'Regulator headroom', why: 'Without enough voltage above its output, a regulator stops regulating.', how: 'Input minus output must exceed the dropout voltage of a linear regulator.', blind: 'It uses the worst documented dropout, not the one at your load.' },
  'regulator.heat': { name: 'Regulator heat', why: 'A linear regulator turns the spare voltage into heat. Too hot, it switches off or fails.', how: 'Loss power times thermal resistance gives the temperature rise at the junction.', blind: 'It assumes 40 °C air and the test board of the datasheet.' },
  'gpio.load': { name: 'GPIO load', why: 'A pin can drive a small light, not a motor. Too much current destroys the pin or the whole chip.', how: 'Motors, fans and other loads must not hang directly off a GPIO pin.', blind: 'It does not add up the current of all pins together.' },
  'led.resistor': { name: 'LED series resistor', why: 'An LED does not limit its own current. Without a resistor it burns out, and it may take the pin with it.', how: 'An LED on a GPIO or a rail needs a resistor in its path.', blind: 'It looks at single LEDs, not at chains or drivers.' },
  'ground.common': { name: 'Common ground', why: 'A signal is a voltage compared with ground. Without a shared ground it means nothing to the other side.', how: 'Parts that exchange signals need a shared ground net.', blind: 'It cannot see grounds that are joined by a USB cable or a shared supply.' },
  'power.connected': { name: 'Power pins connected', why: 'A part without power may still half work through its signal pins, which is confusing and can damage it.', how: 'A wired part needs its supply pins connected.', blind: 'It cannot see power that arrives through a connector without documented pins.' },
  'power.sources': { name: 'One source per supply net', why: 'Two supplies on one net push against each other. With no supply, nothing on the net runs.', how: 'A supply net needs exactly one source, and the rail set for a part should be the one it is wired to.', blind: 'It cannot see a USB cable that feeds the same net.' },
  'regulator.output': { name: 'Regulator output', why: 'A regulator gives the voltage it was made for, whatever the drawing says.', how: 'The rail voltage must be one the regulator can make.', blind: 'It does not check a voltage that you set with a trimmer.' },
  'led.current': { name: 'LED current', why: 'Too much current shortens the life of the LED or ends it, and it loads the pin.', how: '(supply − forward voltage) ÷ resistance must stay under the rating of the LED and of the pin that drives it.', blind: 'It assumes the typical forward voltage. Bright or cold LEDs differ.' },
  'part.polarity': { name: 'Polarity', why: 'An electrolytic capacitor the wrong way round can burst. An LED the wrong way round stays dark.', how: 'LEDs and electrolytic capacitors must face the right way.', blind: 'It checks LEDs and electrolytic capacitors, not diodes or connectors.' },
  'pull.voltage': { name: 'Voltage through resistors', why: 'A resistor to a higher voltage can put that voltage on a pin that cannot take it.', how: 'The voltage that pull-ups and dividers put on a pin must not exceed what the pin tolerates.', blind: 'It ignores the current that flows into the pin.' },
  'switch.path': { name: 'Pressed switches', why: 'A mistake in a button does nothing until somebody presses it.', how: 'Closing a button or encoder contact must not short a supply or put too much voltage on a pin.', blind: 'It looks at one pressed contact at a time.' },
  'resistor.power': { name: 'Resistor heat', why: 'A resistor above its rating gets hot enough to burn a finger or the board.', how: 'Voltage squared ÷ resistance must stay under the power rating of the resistor.', blind: 'It checks resistors between two fixed voltages, not ones that carry pulses.' },
  'connector.pins': { name: 'Connector pinout', why: 'A cable that joins the wrong pins can put the supply on a signal line.', how: 'Mated connectors of the same type should join like-numbered pins.', blind: 'It only compares connectors of the same type.' },
  'part.host': { name: 'Made for this computer', why: 'A cooler, a display or an add-on board often fits one computer only, even if the plug looks alike.', how: 'A part whose maker lists the computers it works with needs one of them in the project.', blind: 'It knows only add-ons whose list was read from the maker, and it sees no cable that you have to change.' },
  'supply.plug': { name: 'Plug of the supply', why: 'A strong supply is of no use if it does not plug in, and adapters add loss.', how: 'The plug of a ready-made supply is compared with the power socket of the part it feeds.', blind: 'It compares names of plugs. It cannot see an adapter you own.' },
};

/** Whether the maker says that this chip can put the function on this pin. An input cannot drive a bus. */
export const canRoute = (s: CatalogPart | undefined, p: Pin, job: string): boolean => p.role === 'signal' && p.fns.includes('gpio') && !p.reserved && p.dir !== 'in' && !!s?.routes?.some((r) => (r.jobs as string[]).includes(job));
/** Lines that a device has and that belong to the interface, but that nobody wired. */
export function lackOf(kind: string, pins: Pin[], on: (f: Pin['fns'][number]) => boolean): string[] {
  const own = (f: Pin['fns'][number]) => pins.some((p) => p.fns.includes(f)); const miss = (f: Pin['fns'][number]) => own(f) && !on(f);
  if (kind === 'i2c') return [...(miss('i2c-sda') && on('i2c-scl') ? ['SDA'] : []), ...(miss('i2c-scl') && on('i2c-sda') ? ['SCL'] : [])];
  if (kind === 'spi') return [...(miss('spi-sck') && (on('spi-mosi') || on('spi-miso')) ? ['SCK'] : []), ...(on('spi-sck') && !on('spi-mosi') && !on('spi-miso') && (own('spi-mosi') || own('spi-miso')) ? ['a data line'] : [])]; return [];
}
const SAY_JOB: Partial<Record<string, string>> = { i2c: 'I2C', spi: 'SPI', uart: 'a serial port', usb: 'USB', pwm: 'PWM' };
/** Said out loud, because a rule that does not exist cannot warn anyone. */
export const NOT_COVERED = [
  'Inrush current when power is switched on', 'Electrical noise, ripple and decoupling', 'Signal integrity, cable length and bus capacitance', 'Wire thickness, connector current and voltage drop in cables',
  'Battery charging, protection and safety', 'Temperature of anything except voltage regulators', 'Voltage ratings of capacitors', 'The total current of all GPIO pins together', 'Pin states during power-up and reset', 'Static discharge, radio interference and mains voltage',
];
const LIMITS = 'These rules compare stored design data. They do not replace KiCad ERC, measurement or a review by someone qualified, and they cannot see mistakes in the physical wiring.';

const rated = (lookup: Lookup, p: NetPin, k: RatingKey, field: 'min' | 'typ' | 'max') => {
  const r = lookup(p.part.componentId)?.ratings[k];
  // A pin can have a tighter limit than the part as a whole.
  if (k === 'ioMaxV' && field === 'max' && p.info?.role === 'signal' && p.info.maxV !== undefined) return { v: p.info.maxV, basis: r?.basis && r.basis !== 'unknown' ? r.basis : p.spec?.pinsBasis ?? 'unknown' };
  return r && r.basis !== 'unknown' && r[field] !== undefined ? { v: r[field]!, basis: r.basis } : undefined;
};
/** Supply range of one supply pin. */
const supplyRange = (p: NetPin): Rating | undefined => { const r = p.spec?.ratings.supplyV; const i = p.info; return !i || (i.minV === undefined && i.maxV === undefined) ? r : { basis: r?.basis && r.basis !== 'unknown' ? r.basis : p.spec?.pinsBasis ?? 'unknown', ...(i.minV !== undefined ? { min: i.minV } : {}), ...(i.maxV !== undefined ? { max: i.maxV } : {}), ...(r?.src ? { src: r.src } : {}) }; };
const v2 = (n: number) => showV(volts(n));

export function runChecks(doc: ProjectDoc, lookup: Lookup): CheckReport {
  const out: Finding[] = [];
  const seen = new Map<string, number>();
  const push = (f: Omit<Finding, 'id' | 'assumptions' | 'connections' | 'refs' | 'inputs'> & Partial<Finding>) => {
    const base = `${f.rule}:${(f.refs ?? []).join('+')}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    out.push({ assumptions: [], connections: [], refs: [], inputs: [], ...f, id: n > 1 ? `${base}#${n}` : base });
  };
  // Bookkeeping: what each rule looked at, what it could not look at, and what rests on a guess.
  const checked = new Map<string, number>(); const skipped = new Map<string, Set<string>>(); const assumed = new Map<string, Set<string>>();
  const note = (m: Map<string, Set<string>>, rule: string, ref: string) => { const x = m.get(rule) ?? new Set<string>(); x.add(ref); m.set(rule, x); };
  const look = (rule: string, n = 1) => { checked.set(rule, (checked.get(rule) ?? 0) + n); };
  const skip = (rule: string, ref: string) => note(skipped, rule, ref);
  const weigh = (rule: string, ref: string, basis: Basis | undefined) => { if (basis === 'assumption' || basis === 'ai') note(assumed, rule, ref); };

  // A rejected part is not going to be built in, so neither it nor its wires may satisfy a rule.
  const active = doc.parts.filter((p) => p.status !== 'rejected');
  const inUse = new Set(active.map((p) => p.ref));
  const wires = doc.connections.filter((c) => inUse.has(c.from.ref) && inUse.has(c.to.ref));
  const nets = buildNets({ ...doc, parts: active, connections: wires }, lookup); const flow = new Flow({ ...doc, parts: active, connections: wires }, lookup, nets);
  const partOf = (ref: string) => active.find((p) => p.ref === ref);
  const cids = (n: Net) => n.connections.map((c) => c.id);
  const refsOf = (n: Net) => [...new Set(n.pins.map((p) => p.ref))];

  // ---- Helpers that answer one electrical question each ----
  const val: typeof rated = (l, p, k, field) => { if (k === 'ioMaxV' && field === 'max' && p.info?.toSupply) { const v = supplyOf(p.ref); return v === undefined ? undefined : { v, basis: 'calculated' }; } return rated(l, p, k, field); };
  /** What a supply pin puts out. An adjustable one has a range. */
  const sourceOf = (p: NetPin): { min: number; max: number } | undefined => {
    if (p.info?.role !== 'power-out') return undefined;
    if (p.info.volts !== undefined) return { min: p.info.volts, max: p.info.volts };
    const r = p.spec?.ratings.outputV; if (!r || r.basis === 'unknown') return undefined;
    const min = r.min ?? r.typ; const max = r.max ?? r.typ; return min === undefined || max === undefined ? undefined : { min, max };
  };
  const supplyNetOf = (ref: string) => nets.find((n) => n.kind === 'power' && n.pins.some((x) => x.ref === ref && x.info?.role === 'power-in'));
  const railOf = (ref: string) => doc.rails.find((r) => r.id === partOf(ref)?.railId);
  /** The voltage a part runs from: from its wire if there is one, else from the rail it is assigned to. */
  const supplyOf = (ref: string): number | undefined => { const n = supplyNetOf(ref); return (n && netVolts(n)[0]?.volts) ?? railOf(ref)?.volts; };
  /** Fixed voltage of a net: ground, a supply, or the rail of a part that is fed from it. */
  const fixed = (n: Net | undefined): number | undefined => {
    if (!n) return undefined;
    if (n.kind === 'ground') return 0;
    const s = n.pins.map(sourceOf).filter((x) => !!x).map((x) => x!.max); if (s.length) return Math.max(...s);
    return n.kind === 'power' ? n.pins.filter((p) => p.info?.role === 'power-in').map((p) => p.info?.volts ?? railOf(p.ref)?.volts).find((v) => v !== undefined) : undefined;
  };
  /** A bidirectional level converter works at a different voltage on each side. */
  const shifterSide = (p: NetPin): { v: number; basis: Basis } | undefined => {
    if (p.spec?.family !== 'level-shifter') return undefined;
    const names = /^A\d/.test(p.pin) ? ['LV', 'VCCA'] : /^B\d/.test(p.pin) ? ['HV', 'VCCB'] : []; const n = nets.find((x) => x.pins.some((q) => q.ref === p.ref && names.includes(q.pin)));
    const v = fixed(n); return v === undefined ? undefined : { v, basis: 'calculated' };
  };
  /** The high level a pin puts on its net. */
  const levelOf = (p: NetPin, bus: boolean) => val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max') ?? shifterSide(p) ?? (bus ? pulledTo(p) : undefined);
  const ohmsOf = (p: NetPin) => (p.spec?.family === 'passive' ? p.part.ohms ?? p.spec.ratings.resistanceOhm?.typ : undefined);
  const isResistor = (p: NetPin) => p.info?.role === 'passive' && p.spec?.family === 'passive' && (ohmsOf(p) !== undefined || /resist/i.test(p.spec.name));
  const otherEnd = (p: NetPin, here: Net) => nets.find((n) => n !== here && n.pins.some((q) => q.ref === p.ref));
  const highest = (n: Net | undefined, bus = false): number | undefined => { const f = fixed(n); if (f !== undefined || !n) return f; const xs = n.pins.filter((p) => p.info?.role === 'signal' && p.info.dir !== 'in').map((p) => levelOf(p, bus)?.v).filter((v): v is number => v !== undefined); return xs.length ? Math.max(...xs) : undefined; };
  const near = (a: number, b: number) => Math.abs(volts(a) - volts(b)) <= Math.abs(volts(b)) * 0.05;
  const needsSupply = (ref: string) => { const s = lookup(partOf(ref)?.componentId); return !!s && !['passive', 'connector', 'led', 'button'].includes(s.family) && (s.pins.some((x) => x.role === 'power-in') || !!s.ratings.supplyV); };
  const ranged = new Set<string>(); // parts whose supply voltage was compared with a rating

  if (wires.length < doc.connections.length) { const gone = [...new Set(doc.connections.flatMap((c) => [c.from.ref, c.to.ref]).filter((x) => !inUse.has(x)))]; push({ rule: 'part.identity', severity: 'info', refs: gone, title: `Wires to ${gone.join(', ')} were left out`, explain: 'The part is rejected, so the rules treat it as not fitted.', action: 'Remove the wires, or accept the part again.' }); }

  // Add-ons and the computers they were made for
  const computers = active.filter((p) => isController(lookup(p.componentId)));
  for (const p of active) {
    const f = lookup(p.componentId)?.fits; if (!f) continue; if (!computers.length) { skip('part.host', p.ref); continue; } look('part.host'); weigh('part.host', p.ref, f.basis); if (computers.some((c) => f.models.some((m) => names(lookup(c.componentId)!.name, m)))) continue;
    push({ rule: 'part.host', severity: 'warning', refs: [p.ref], title: `${p.ref} is not made for ${computers.map((c) => lookup(c.componentId)!.name).slice(0, 2).join(' or ')}`, explain: `The maker of ${p.name} lists ${f.models.join(', ')}. ${f.note ?? ''}`.trim(), inputs: [{ label: 'Made for', value: f.models.join(', '), basis: f.basis }], action: 'Leave it out, choose one that fits, or go back to a computer from the list.' });
  }
  // The plug of a supply and the socket it goes into
  for (const s of active.filter((p) => !p.railId && lookup(p.componentId)?.family === 'power' && !doc.rails.some((r) => r.partRef === p.ref))) {
    const spec = lookup(s.componentId)!; const has = plugsIn(`${spec.name} ${spec.package} ${spec.traits?.powerOutput?.text ?? ''}`); const id = doc.blocks.filter((b) => b.partRef === s.ref).map((b) => b.id); if (!id.length || !has.length) continue;
    for (const p of active.filter((x) => doc.links.some((l) => l.kind === 'power' && id.includes(l.from) && doc.blocks.some((b) => b.id === l.to && b.partRef === x.ref)))) {
      const socket = lookup(p.componentId)?.traits?.powerInput; const need = plugsIn(socket?.text ?? ''); if (!need.length) { skip('supply.plug', p.ref); continue; } look('supply.plug'); if (need.some((x) => has.includes(x))) continue;
      push({ rule: 'supply.plug', severity: 'warning', refs: [s.ref, p.ref], title: `${s.ref} does not plug into ${p.ref}, which needs ${need.join(' or ')}`, explain: `${s.name} ends in ${has.join(' or ')}. The documents of ${p.name} say: ${socket!.text}.`, inputs: [{ label: 'Socket', value: socket!.text, basis: socket!.basis }], action: `Choose a supply with ${need.join(' or ')} that delivers what the maker recommends.` });
    }
  }

  // Part identity
  for (const p of active) {
    look('part.identity');
    if (!p.componentId) push({ rule: 'part.identity', severity: 'unknown', refs: [p.ref], title: `${p.ref} has no exact part yet`, explain: `${p.name} is a placeholder, so its voltage, current and pin ratings are unknown.`, action: 'Pick the exact board or part number in Parts.' });
    else if (!lookup(p.componentId)) push({ rule: 'part.identity', severity: 'unknown', refs: [p.ref], title: `${p.ref} points to a missing catalogue part`, explain: `"${p.componentId}" is not in this catalogue. A similar variant is never substituted.`, action: 'Choose a part that exists, or add this one to the catalogue.' });
  }

  // Supply range by rail assignment
  for (const p of active) {
    const rail = doc.rails.find((r) => r.id === p.railId);
    const spec = lookup(p.componentId);
    if (!rail || !spec) continue;
    if (p.ref === rail.partRef) continue; // this part makes the rail
    const r = spec.ratings.supplyV;
    // Boards often accept a second voltage on a labelled pin, e.g. an UNO takes 7 to 12 V on VIN and 5 V on its 5V pin.
    if (spec.pins.some((x) => x.role === 'power-in' && x.volts !== undefined && near(rail.volts, x.volts))) { ranged.add(p.ref); look('supply.range'); continue; }
    // An output pin of the same voltage is no invitation to feed the part through it.
    const back = spec.pins.find((x) => x.role === 'power-out' && x.volts !== undefined && near(rail.volts, x.volts));
    const fits = r && r.basis !== 'unknown' && ((r.typ !== undefined && r.min === undefined && r.max === undefined && near(rail.volts, r.typ)) || (r.min !== undefined && r.max !== undefined && rail.volts >= r.min && rail.volts <= r.max));
    if (back && !fits) { push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], title: `${p.ref} would be fed through its ${back.name} output`, explain: `${spec.name} makes ${v2(back.volts!)} itself on ${back.name}. The ${rail.name} rail would push into that output instead of supplying the part.`, inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }], action: 'Assign the part to the rail that feeds its supply input, unless its documentation allows this.' }); ranged.add(p.ref); continue; }
    weigh('supply.range', p.ref, r?.basis);
    if (r && r.basis !== 'unknown' && r.min === undefined && r.max === undefined && r.typ !== undefined) {
      ranged.add(p.ref); look('supply.range');
      if (!near(rail.volts, r.typ))
        push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], title: `${p.ref} is specified for ${v2(r.typ)}`, explain: `The ${rail.name} rail is ${v2(rail.volts)}. The documentation gives only a nominal voltage, so how far it may deviate is unknown.`, inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }, { label: 'Nominal supply', value: v2(r.typ), basis: r.basis }], assumptions: ['5 % deviation from nominal is accepted.'], action: `Supply it with ${v2(r.typ)}.` });
      continue;
    }
    if (!r || r.basis === 'unknown' || (r.min === undefined && r.max === undefined)) {
      if (r || ['passive', 'button', 'encoder', 'connector', 'led'].includes(spec.family) === false) ranged.add(p.ref);
      if (r || ['passive', 'button', 'encoder', 'connector', 'led'].includes(spec.family) === false)
        push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], title: `${p.ref} supply range is unknown`, explain: `The catalogue has no documented supply range for ${spec.name}.`, inputs: [{ label: 'Rail', value: `${rail.name}, ${v2(rail.volts)}`, basis: rail.basis }], action: 'Read the supply range in the datasheet and add it to the part.' });
      continue;
    }
    ranged.add(p.ref); look('supply.range');
    const low = r.min !== undefined && volts(rail.volts) < volts(r.min);
    const high = r.max !== undefined && volts(rail.volts) > volts(r.max);
    if (low || high)
      push({
        rule: 'supply.range', severity: 'error', refs: [p.ref],
        title: high ? `${p.ref} would get too much voltage` : `${p.ref} would not get enough voltage`,
        explain: high ? `${p.name} is rated up to ${v2(r.max!)}. The ${rail.name} rail is ${v2(rail.volts)}, which can destroy it.` : `${p.name} needs at least ${v2(r.min!)}. The ${rail.name} rail is ${v2(rail.volts)}.`,
        inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }, { label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max ?? '?'} V${r.note ? ` (${r.note})` : ''}`, basis: r.basis }],
        calc: high ? `${v2(rail.volts)} > ${v2(r.max!)}` : `${v2(rail.volts)} < ${v2(r.min!)}`,
        assumptions: ['The rail sits exactly at its nominal voltage. Real supplies vary by a few percent.'],
        action: high ? 'Move the part to a lower rail or add a regulator.' : 'Move the part to a higher rail or choose a part rated for this one.',
      });
    else if (r.limit === 'absolute' && r.max !== undefined && rail.volts > r.max * 0.9) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], title: `${p.ref} would run close to its absolute maximum`, explain: `${v2(r.max)} is where damage starts, not a voltage to work at. The ${rail.name} rail is ${v2(rail.volts)}.`, inputs: [{ label: 'Absolute maximum', value: v2(r.max), basis: r.basis }], assumptions: ['Less than 10 % distance is treated as too close.'], action: 'Use a lower input voltage.' });
    else if (r.min === undefined || r.max === undefined) push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], title: `${p.ref} has only half a supply range`, explain: `The ${r.min === undefined ? 'lowest' : 'highest'} supply voltage of ${spec.name} is not documented here, so the rail cannot be cleared.`, inputs: [{ label: 'Rail', value: `${rail.name}, ${v2(rail.volts)}`, basis: rail.basis }], action: 'Read both ends of the range in the datasheet.' });
  }

  // Pin-level rules
  const pinUse = new Map<string, { signals: Set<string>; names: Set<string>; conns: string[]; ref: string; pin: string }>();
  for (const c of wires) for (const e of [c.from, c.to]) {
    const u = pinUse.get(key(e)) ?? { signals: new Set(), names: new Set(), conns: [], ref: e.ref, pin: e.pin };
    u.signals.add(c.signal); if (c.net) u.names.add(c.net); u.conns.push(c.id);
    pinUse.set(key(e), u);
  }
  const undocumented = new Set<string>();
  for (const u of pinUse.values()) {
    const part = partOf(u.ref)!;
    const { pins, documented, basis, src } = pinsOf(part, lookup);
    const info = pins.find((p) => p.name === u.pin);
    if (!documented) { undocumented.add(u.ref); continue; }
    look('pin.exists'); if (info?.role === 'signal') { look('pin.conflict'); look('pin.restricted'); }
    if (!info) {
      push({ rule: 'pin.exists', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} has no pin called ${u.pin}`, explain: `The documented pin list for ${part.name} does not include ${u.pin}. It may belong to a different board variant.`, inputs: [{ label: 'Pin list', value: `${pins.length} pins${src ? `, ${src}` : ''}`, basis: basis as Basis }], action: 'Reconnect to a pin that is on the board you actually have.' });
      continue;
    }
    if (info.role === 'nc') push({ rule: 'pin.exists', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is not connected inside`, explain: 'The documentation marks this pin as "no connect".', action: 'Move the wire to a working pin.' });
    if ((u.signals.size > 1 || u.names.size > 1) && info.role === 'signal')
      push({ rule: 'pin.conflict', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is assigned twice`, explain: `This pin is used for ${[...(u.signals.size > 1 ? u.signals : u.names)].join(' and ')}. One pin can do one job at a time.`, action: 'Move one of the signals to a free pin.' });
    if (info.reserved) push({ rule: 'pin.restricted', severity: 'error', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is reserved`, explain: info.caution ?? 'The documentation says this pin is used on the board itself.', action: 'Use another pin.' });
    else if (info.strap) push({ rule: 'pin.restricted', severity: 'warning', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} is read at boot`, explain: info.caution ?? 'The chip samples this pin at reset to choose its boot mode. A part that pulls it the wrong way can stop the board from starting or flashing.', action: 'Prefer another pin. If you keep it, make sure nothing drives it during reset.' });
    else if (info.caution && info.role === 'signal') push({ rule: 'pin.restricted', severity: 'info', refs: [u.ref], connections: u.conns, title: `${u.ref} ${u.pin} has a documented limit`, explain: info.caution, action: 'Check that this use is compatible.' });
  }
  for (const ref of undocumented) push({ rule: 'pin.exists', severity: 'unknown', refs: [ref], title: `${ref} has no documented pins`, explain: 'Connections to it cannot be checked.', action: 'Choose a catalogue part with a pin list, or enter the pins from the datasheet yourself.' });

  // Net-level rules
  const runBy = new Set<string>();
  for (const net of nets) {
    const roles = (r: string) => net.pins.filter((p) => p.info?.role === r);
    const supplies = netVolts(net);
    const distinct = [...new Set(supplies.map((s) => volts(s.volts)))];
    if (net.kind !== 'signal') look('net.short');
    for (const kind of ['ground', 'power'] as const) if (net.connections.some((c) => c.signal === kind) && net.pins.every((p) => p.info) && net.pins.some((p) => p.info!.role === 'signal') && !net.pins.some((p) => (kind === 'ground' ? p.info!.role === 'ground' : p.info!.role.startsWith('power'))))
      push({ rule: 'pin.conflict', severity: 'warning', refs: refsOf(net), connections: cids(net), title: `${net.name} is labelled ${kind}, but no pin on it is`, explain: `The wire says ${kind}. Its pins are ${net.pins.map((p) => `${p.ref} ${p.pin}`).join(', ')}. The rules go by the pins.`, action: 'Correct the label or the pins.' });
    if (roles('ground').length && (roles('power-out').length || roles('power-in').length)) {
      push({ rule: 'net.short', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} shorts a supply to ground`, explain: `This net joins ${[...roles('power-out'), ...roles('power-in')].map((p) => `${p.ref} ${p.pin}`).join(', ')} to ${roles('ground').map((p) => `${p.ref} ${p.pin}`).join(', ')}.`, action: 'Remove the wrong wire before applying power.' });
      continue;
    }
    if (distinct.length > 1) push({ rule: 'net.short', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} joins different supply voltages`, explain: `${supplies.map((s) => `${s.from} is ${v2(s.volts)}`).join(', ')}. Tying them together forces current from one supply into the other.`, action: 'Separate the two supplies.' });
    // Who feeds this net
    if (net.kind === 'power') {
      const outs = roles('power-out'); const makers = [...new Set(outs.map((p) => p.ref))]; look('power.sources');
      if (makers.length > 1 && distinct.length <= 1) push({ rule: 'power.sources', severity: 'error', refs: makers, connections: cids(net), title: `${net.name} has ${makers.length} sources`, explain: `${outs.map((p) => `${p.ref} ${p.pin}`).join(' and ')} both feed this net. Two regulated outputs never agree exactly, so one pushes current into the other, and a part can be powered while its own supply is off.`, action: 'Keep one source and join only the grounds.' });
      const silent = outs.filter((p) => !sourceOf(p)); if (silent.length) push({ rule: 'power.sources', severity: 'unknown', refs: [...new Set(silent.map((p) => p.ref))], connections: cids(net), title: `The voltage of ${silent.map((p) => `${p.ref} ${p.pin}`).join(', ')} is unknown`, explain: 'Its output voltage is not documented here, so nothing on this net can be compared with it.', action: 'Look up the output voltage, or measure it before you connect anything.' });
      const eaters = roles('power-in'); const driven = net.pins.some((p) => p.info?.role === 'signal' && isController(p.spec));
      if (!outs.length && eaters.length && !driven) {
        const rails = [...new Map(eaters.map((p) => railOf(p.ref)).filter((x) => !!x).map((x) => [x!.id, x!])).values()];
        if (!rails.length && !flow.fedBy(net).length) push({ rule: 'power.sources', severity: 'unknown', refs: refsOf(net), connections: cids(net), title: `Nothing is known to feed ${net.name}`, explain: `${eaters.map((p) => `${p.ref} ${p.pin}`).join(' and ')} are joined, but no source is on this net and no rail is set for them.`, action: 'Wire the source, or assign the parts to a rail.' });
        else if (new Set(rails.map((x) => volts(x.volts))).size > 1) push({ rule: 'power.sources', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} joins parts from different rails`, explain: `${rails.map((x) => `${x.name} is ${v2(x.volts)}`).join(', ')}, but this net ties them together.`, action: 'Separate the nets, or correct the rails.' });
      }
      const seenV = supplies[0]?.volts;
      if (seenV !== undefined) for (const p of eaters) { const rail = railOf(p.ref); if (rail && p.info?.volts === undefined && p.spec?.family !== 'level-shifter' && p.ref !== rail.partRef && !near(rail.volts, seenV)) push({ rule: 'power.sources', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} is wired to ${v2(seenV)}, but assigned to ${rail.name}`, explain: `The wire and the rail disagree. The power budget counts ${p.ref} on ${rail.name} at ${v2(rail.volts)}.`, action: 'Assign the part to the rail it is wired to, or move the wire.' }); }
      // Adjustable sources: the worst case decides.
      for (const src of outs) { const v = sourceOf(src); if (!v || (src.info!.volts !== undefined && !src.spec?.ratings.outputV)) continue; const top = src.spec?.ratings.outputV?.basis !== 'unknown' ? src.spec?.ratings.outputV?.max ?? v.max : v.max;
        for (const p of eaters) { const r = supplyRange(p); const lim = p.info?.volts ?? (r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined); if (lim === undefined || volts(top) <= volts(lim) * 1.05) continue; const adjustable = src.info!.volts === undefined; if (!adjustable && volts(top) > volts(lim) * 1.1) continue; // Not slightly any more. The path rule says it.
          push({ rule: 'supply.range', severity: adjustable ? 'warning' : 'info', refs: [p.ref, src.ref], connections: cids(net), title: adjustable ? `${src.ref} can put out more than ${p.ref} takes` : `${src.ref} may sit slightly above what ${p.ref} is rated for`, explain: `${src.ref} ${src.pin} can deliver up to ${v2(top)}, and ${p.ref} ${p.pin} takes up to ${v2(lim)}.`, calc: `${v2(top)} > ${v2(lim)}`, action: adjustable ? 'Set and measure the output before you connect the part. A fixed supply is safer.' : 'Check the tolerance of both parts.' }); } }
    }
    for (const p of roles('power-in')) { const r = supplyRange(p); if (net.pins.some((q) => sourceOf(q)) && (p.info?.volts !== undefined || (r && r.basis !== 'unknown'))) { ranged.add(p.ref); look('supply.range'); weigh('supply.range', p.ref, p.info?.volts === undefined ? r?.basis : undefined); } }
    if (net.kind === 'power' && supplies.length) {
      // What each consumer sees on its supply pin
      for (const p of roles('power-in')) {
        const r = supplyRange(p);
        const nominal = p.info?.volts;
        if (nominal !== undefined) continue;
        const s = supplies[0]!;
        if (!r || r.basis === 'unknown') { if (!ranged.has(p.ref)) push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `${p.ref} supply range is unknown`, explain: `It is wired to ${s.from} at ${v2(s.volts)}, and the catalogue has no documented range for it.`, action: 'Read the supply range in the datasheet and add it to the part.' }); continue; }
        if ((r.max !== undefined && s.volts > r.max) || (r.min !== undefined && s.volts < r.min))
          push({ rule: 'supply.range', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired to ${v2(s.volts)}`, explain: `${p.part.name} is rated for ${r.min ?? '?'} to ${r.max ?? '?'} V, and ${s.from} supplies ${v2(s.volts)}.`, inputs: [{ label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max ?? '?'} V`, basis: r.basis }], action: 'Connect it to a supply within its range.' });
        else if (r.limit === 'absolute' && r.max !== undefined && s.volts > r.max * 0.9) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} would run close to its absolute maximum`, explain: `${v2(r.max)} is where damage starts, not a voltage to work at. ${s.from} supplies ${v2(s.volts)}.`, inputs: [{ label: 'Absolute maximum', value: v2(r.max), basis: r.basis }], assumptions: ['Less than 10 % distance is treated as too close.'], action: 'Use a lower input voltage.' });
        else if ((r.min === undefined || r.max === undefined) && (r.min !== undefined || r.max !== undefined) && !railOf(p.ref)) push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `${p.ref} has only half a supply range`, explain: `The ${r.min === undefined ? 'lowest' : 'highest'} supply voltage of ${p.part.name} is not documented here, so ${v2(s.volts)} cannot be cleared.`, action: 'Read both ends of the range in the datasheet.' });
      }
      // The low side of a level converter must not be above its high side.
      for (const p of roles('power-in')) { if (p.spec?.family !== 'level-shifter' || !['LV', 'VCCA'].includes(p.pin)) continue; const hi = fixed(nets.find((n) => n.pins.some((q) => q.ref === p.ref && ['HV', 'VCCB'].includes(q.pin)))); const lo = supplies[0]!.volts; if (hi !== undefined && volts(lo) > volts(hi)) push({ rule: 'supply.range', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} has its two supplies swapped`, explain: `${p.pin} is the low side and gets ${v2(lo)}, while the high side gets ${v2(hi)}.`, calc: `${v2(lo)} > ${v2(hi)}`, action: 'Swap the two supplies, and the signals with them.' }); }
      for (const p of roles('power-in')) {
        const nominal = p.info?.volts;
        if (nominal !== undefined && !supplies.some((s) => near(s.volts, nominal)))
          push({ rule: 'supply.range', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} expects ${v2(nominal)}`, explain: `It is wired to ${supplies.map((s) => `${s.from} at ${v2(s.volts)}`).join(', ')}.`, action: 'Connect it to the supply the pin is labelled for.' });
      }
    }
    // A pin tied straight to a supply or to ground cannot also be an output.
    if (net.kind === 'ground' || supplies.length) for (const p of roles('signal')) {
      look('pin.direction'); const where = net.kind === 'ground' ? 'ground' : `${v2(supplies[0]!.volts)}`;
      if (p.info!.dir === 'out') push({ rule: 'pin.direction', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is an output wired to ${where}`, explain: 'As soon as this output drives the other level, it is a short circuit.', action: 'Remove this wire.' });
      else if (p.info!.dir === 'io' && isController(p.spec)) push({ rule: 'pin.direction', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired straight to ${where}`, explain: 'This is harmless while the pin is an input. If the program ever makes it an output, it is a short circuit.', action: 'Use a resistor of about 10 kΩ instead of a wire.' });
    }
    // A supply wired to a signal pin drives it just as an output would, only harder.
    // Without a source on the net, a supply input still carries the voltage it is labelled for, or that of its part's rail.
    const known = net.pins.flatMap((p) => { const v = sourceOf(p); return v ? [{ volts: v.max, from: `${p.ref} ${p.pin}` }] : []; });
    const fed = known.length ? known : roles('power-in').flatMap((p) => { const v = p.info?.volts ?? railOf(p.ref)?.volts; return v === undefined ? [] : [{ volts: v, from: `${p.ref} ${p.pin}` }]; });
    const top = fed.reduce<(typeof fed)[number] | undefined>((m, x) => (!m || x.volts > m.volts ? x : m), undefined);
    if (top) for (const p of roles('signal')) {
      look('logic.level'); if (top.volts < -0.3) { push({ rule: 'logic.level', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired to a negative supply`, explain: `${top.from} is at ${v2(top.volts)}. Signal pins of logic parts must not go below ground.`, action: 'Remove this wire before applying power.' }); continue; }
      const tol = val(lookup, p, 'ioMaxV', 'max'); const logic = val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max');
      const inputs: Input[] = [{ label: 'Supply on this net', value: `${v2(top.volts)}, ${top.from}`, basis: 'assumption' }];
      if (tol && volts(top.volts) > volts(tol.v))
        push({ rule: 'logic.level', severity: 'error', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} is wired to ${v2(top.volts)}`, explain: `This signal pin is rated for ${v2(tol.v)} at most, and ${top.from} puts ${v2(top.volts)} on it. This can destroy the part.`, inputs: [...inputs, { label: `${p.ref} tolerates up to`, value: v2(tol.v), basis: tol.basis }], calc: `${v2(top.volts)} > ${v2(tol.v)}`, action: 'Remove this wire before applying power.' });
      else if (!tol && logic && volts(top.volts) > volts(logic.v) + 300_000)
        push({ rule: 'logic.level', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} ${p.pin} may not survive ${v2(top.volts)}`, explain: `The part runs its signals at ${v2(logic.v)}, and its input limit is not documented here.`, inputs: [...inputs, { label: `${p.ref} logic level`, value: v2(logic.v), basis: logic.basis }], assumptions: ['An input is not assumed to tolerate more than its own logic supply.'], action: 'Look up "absolute maximum input voltage", or remove the wire.' });
      else if (!tol && !logic) push({ rule: 'logic.level', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `What ${p.ref} ${p.pin} tolerates is unknown`, explain: `It is wired to ${v2(top.volts)}, and neither its input limit nor its logic level is documented here.`, inputs, action: 'Look up "absolute maximum input voltage" in the datasheet.' });
    }
    if (net.kind !== 'signal') continue;
    signalNet(net);
  }

  function signalNet(net: Net) {
    const refs = refsOf(net);
    const conns = cids(net);
    const isI2c = net.connections.some((c) => c.signal === 'i2c');
    const isAnalog = net.connections.some((c) => c.signal === 'analog');
    const sig = net.pins.filter((p) => p.info?.role === 'signal');
    if (sig.length) look('pin.direction');
    const bus = isI2c || (!net.connections.some((c) => c.signal === 'spi') && sig.some((p) => !isController(p.spec) && (dedicated(p, 'i2c-sda') || dedicated(p, 'i2c-scl'))));
    // direction
    // The label I2C does not make a plain output let go of the line. Only pins that are made for the bus do.
    const outs = sig.filter((p) => p.info!.dir === 'out' && !(isI2c && p.info!.fns.some((f) => f === 'i2c-sda' || f === 'i2c-scl')));
    // SPI devices share MISO on purpose: each lets go of it while its own select line is high.
    const shared = outs.every((p) => p.info!.fns.includes('spi-miso') && pinsOf(p.part, lookup).pins.some((x) => x.fns.includes('spi-cs')));
    if (outs.length > 1 && !shared) {
      const uart = net.connections.some((c) => c.signal === 'uart') || outs.every((p) => p.info!.fns.includes('uart-tx'));
      push({ rule: uart ? 'uart.cross' : 'pin.direction', severity: 'error', refs, connections: conns, title: uart ? `${net.name} joins two transmitters` : `${net.name} has two outputs`, explain: `${outs.map((p) => `${p.ref} ${p.pin}`).join(' and ')} both drive this net. When they disagree, a large current flows between them.`, action: uart ? 'Swap the wires so each TX goes to the other side\'s RX.' : 'Leave one output, or put a buffer or selector between them.' });
    }
    if (sig.length > 1 && sig.length === net.pins.length && sig.every((p) => p.info!.dir === 'in'))
      push({ rule: 'pin.direction', severity: 'warning', refs, connections: conns, title: `Nothing drives ${net.name}`, explain: `Every pin on this net is an input: ${sig.map((p) => `${p.ref} ${p.pin}`).join(', ')}.`, action: 'Check for swapped wires or an input-only pin used as an output.' });
    // UART swap on multi-function pins
    const u = net.connections.filter((c) => c.signal === 'uart');
    if (u.length) {
      look('uart.cross');
      const only = (p: NetPin, f: 'uart-tx' | 'uart-rx') => p.info!.fns.includes(f) && !p.info!.fns.includes(f === 'uart-tx' ? 'uart-rx' : 'uart-tx');
      const tx = outs.length > 1 ? [] : sig.filter((p) => only(p, 'uart-tx'));
      const rx = sig.filter((p) => only(p, 'uart-rx'));
      if (sig.length === 2 && (tx.length === 2 || rx.length === 2)) push({ rule: 'uart.cross', severity: 'error', refs, connections: conns, title: `${net.name} joins two ${tx.length === 2 ? 'TX' : 'RX'} pins`, explain: 'A serial link crosses over: what one side transmits, the other receives.', action: 'Swap the two wires at one end.' });
    }
    // logic levels
    if (sig.length > 1 && !isAnalog) {
      const lv = sig.map((p) => ({ p, logic: levelOf(p, bus), tol: val(lookup, p, 'ioMaxV', 'max') }));
      const missing = lv.filter((x) => !x.logic);
      const reported = new Set<string>();
      for (const d of lv) {
        if (!d.logic || d.p.info!.dir === 'in') continue;
        for (const r of lv) {
          if (r === d || r.p.ref === d.p.ref || r.p.info!.dir === 'out') continue;
          const pair = `${d.p.ref}>${r.p.ref}`;
          if (reported.has(pair)) continue;
          look('logic.level'); weigh('logic.level', r.p.ref, (r.tol ?? r.logic)?.basis);
          const inputs: Input[] = [{ label: `${d.p.ref} drives at`, value: v2(d.logic.v), basis: d.logic.basis }];
          if (r.tol) inputs.push({ label: `${r.p.ref} tolerates up to`, value: v2(r.tol.v), basis: r.tol.basis });
          if (r.logic) inputs.push({ label: `${r.p.ref} logic level`, value: v2(r.logic.v), basis: r.logic.basis });
          if (r.tol && volts(d.logic.v) > volts(r.tol.v)) {
            reported.add(pair);
            push({ rule: 'logic.level', severity: 'error', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} drives ${r.p.ref} above its limit`, explain: `${d.p.pin} can put ${v2(d.logic.v)} on ${r.p.pin}, which is rated for ${v2(r.tol.v)} at most. This can damage the input.`, inputs, calc: `${v2(d.logic.v)} > ${v2(r.tol.v)}`, assumptions: ['The output swings all the way to its supply.'], action: 'Add a logic-level converter, or run both parts at the same voltage.' });
          } else if (!r.tol && r.logic && volts(d.logic.v) > volts(r.logic.v) + 300_000) {
            reported.add(pair);
            push({ rule: 'logic.level', severity: 'warning', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} may overdrive ${r.p.ref}`, explain: `The driver is at ${v2(d.logic.v)} and the receiver runs at ${v2(r.logic.v)}. The receiver's input limit is not documented here.`, inputs, assumptions: ['An input is not assumed to tolerate more than its own logic supply.'], action: 'Look up "absolute maximum input voltage" for the receiver, or add a level converter.' });
          } else if (r.logic) {
            const need = mulDiv(volts(r.logic.v), 7, 10) as MicroV;
            if (volts(d.logic.v) < need && !bus && !(r.p.spec?.family === 'level-shifter' && r.p.info!.dir === 'in')) {
              reported.add(pair);
              push({ rule: 'logic.level', severity: 'warning', refs: [d.p.ref, r.p.ref], connections: conns, title: `${d.p.ref} may be too low for ${r.p.ref} to read as high`, explain: `A typical CMOS input wants 70 % of its supply to read a 1. That is ${showV(need)}, and the driver gives ${v2(d.logic.v)}.`, inputs, calc: `0.7 × ${v2(r.logic.v)} = ${showV(need)}`, assumptions: ['The receiver has a standard CMOS threshold. TTL-compatible inputs accept less; check VIH in its datasheet.'], action: 'Check VIH for the receiver, or use a 5 V buffer with TTL inputs such as 74AHCT125.' });
            }
          }
        }
      }
      if (missing.length && refs.length > 1)
        push({ rule: 'logic.level', severity: 'unknown', refs: [...new Set(missing.map((m) => m.p.ref))], connections: conns, title: `Logic level on ${net.name} is not fully known`, explain: `No documented logic level for ${[...new Set(missing.map((m) => m.p.ref))].join(', ')}, so this net was not cleared.`, action: 'Add the logic voltage from the datasheet.' });
    }
    // An analog output can reach the supply of the part it comes from, whatever it normally shows.
    if (isAnalog) for (const r of sig) {
      if (!isController(r.spec) && !r.info!.toSupply) continue; const tol = val(lookup, r, 'ioMaxV', 'max') ?? val(lookup, r, 'logicV', 'typ');
      for (const d of sig) {
        if (d.ref === r.ref || d.info!.dir === 'in' || isController(d.spec) || d.info!.toSupply) continue; const v = val(lookup, d, 'logicV', 'typ')?.v ?? supplyOf(d.ref);
        if (v === undefined || !tol) { push({ rule: 'logic.level', severity: 'unknown', refs: [d.ref, r.ref], connections: conns, title: `How high ${d.ref} ${d.pin} can go is unknown`, explain: `${v === undefined ? `The supply voltage of ${d.ref} is not set` : `The input limit of ${r.ref} is not documented here`}, so this analog signal was not cleared.`, action: v === undefined ? `Assign ${d.ref} to a rail or wire its supply.` : 'Look up the input limit in the datasheet.' }); continue; }
        look('logic.level');
        if (volts(v) > volts(tol.v)) push({ rule: 'logic.level', severity: 'warning', refs: [d.ref, r.ref], connections: conns, title: `${d.ref} may put up to ${v2(v)} on ${r.ref} ${r.pin}`, explain: `The analog output runs from ${v2(v)}, and the pin takes ${v2(tol.v)} at most.`, inputs: [{ label: `${r.ref} tolerates up to`, value: v2(tol.v), basis: tol.basis }], calc: `${v2(v)} > ${v2(tol.v)}`, assumptions: ['The output can swing up to its own supply. Some parts stay lower; their datasheet says so.'], action: 'Check the highest output voltage in the datasheet, run the part from 3.3 V, or add a divider.' });
      }
    }
    // analog
    if (isAnalog || sig.some((p) => p.info!.fns.includes('analog-out'))) {
      for (const p of sig) {
        if (!isController(p.spec)) continue;
        look('analog.interface');
        if (!p.info!.fns.includes('adc')) push({ rule: 'analog.interface', severity: 'error', refs, connections: conns, title: `${p.ref} ${p.pin} cannot read an analog voltage`, explain: p.spec?.family === 'raspberry-pi' ? 'Raspberry Pi header pins are digital only. There is no ADC on the board.' : 'The documented functions of this pin do not include an ADC input.', action: 'Use an ADC-capable pin, or add an ADC chip.' });
      }
    }
    // I2C
    // On a controller, "can do I2C" says nothing. Only a declared bus or a module's own I2C pin makes this an I2C net.
    const onBus = bus; if (onBus) look('i2c.lines');
    const sda = onBus ? sig.filter((p) => dedicated(p, 'i2c-sda')) : [];
    const scl = onBus ? sig.filter((p) => dedicated(p, 'i2c-scl')) : [];
    if (sda.length && scl.length) push({ rule: 'i2c.lines', severity: 'error', refs, connections: conns, title: `${net.name} joins SDA to SCL`, explain: `${sda.map((p) => `${p.ref} ${p.pin}`).join(', ')} is data and ${scl.map((p) => `${p.ref} ${p.pin}`).join(', ')} is clock.`, action: 'Swap the two wires at one end.' });
    if (onBus) i2cPullups(net, refs, conns);
    const bosses = onBus ? [...new Set(net.pins.filter((p) => isController(p.spec)).map((p) => p.ref))].sort() : []; if (onBus) look('i2c.control');
    if (bosses.length > 1 && !runBy.has(bosses.join())) {
      runBy.add(bosses.join()); const alone = !net.pins.some((p) => !bosses.includes(p.ref) && p.spec?.family !== 'passive'); const lines = nets.filter((n) => n.connections.some((c) => c.signal === 'i2c') && bosses.every((r) => n.pins.some((p) => p.ref === r)));
      push({ rule: 'i2c.control', severity: alone ? 'info' : 'warning', refs: bosses, connections: [...new Set(lines.flatMap(cids))], title: `${bosses.join(' and ')} can both run this I2C bus`, explain: 'Usually one board gives the clock and starts every transfer. Two boards that do so without knowing of each other break transfers now and then.', assumptions: ['Nothing on record says that one of them only answers, or that both are set up to share the bus.'], action: alone ? 'Decide which board starts the transfers, and set the other one up as a device.' : `Give the devices to one board only, or set ${bosses.length === 2 ? 'both' : 'all'} boards up to share the bus.` });
    }
    if (sda.length && !scl.length) {
      look('i2c.address');
      const byAddr = new Map<number, { ref: string; basis: Basis }[]>();
      for (const p of sda) {
        const list = p.spec?.i2cAddresses ?? [];
        const a = p.part.i2cAddress ?? list[0];
        if (a === undefined) {
          if (!isController(p.spec) && !['level-shifter', 'connector', 'passive'].includes(p.spec?.family ?? 'passive')) push({ rule: 'i2c.address', severity: 'unknown', refs: [p.ref], connections: conns, title: `${p.ref} has no known I2C address`, explain: 'An address clash on this bus cannot be ruled out.', action: 'Find the 7-bit address in the datasheet, or scan the bus on the bench.' });
          continue;
        }
        if (p.part.i2cAddress !== undefined && list.length && !list.includes(p.part.i2cAddress)) push({ rule: 'i2c.address', severity: 'error', refs: [p.ref], connections: conns, title: `${p.ref} cannot use address ${hex(p.part.i2cAddress)}`, explain: `The documented addresses are ${list.map(hex).join(', ')}.`, action: 'Pick one of the documented addresses.' });
        byAddr.set(a, [...(byAddr.get(a) ?? []), { ref: p.ref, basis: p.part.i2cAddress !== undefined ? 'user' : 'assumption' }]);
      }
      for (const [a, who] of byAddr) if (who.length > 1) {
        const alt = who.map((w) => ({ ref: w.ref, free: (lookup(partOf(w.ref)?.componentId)?.i2cAddresses ?? []).filter((x) => x !== a && !byAddr.has(x)) })).find((x) => x.free.length);
        push({ rule: 'i2c.address', severity: 'error', refs: who.map((w) => w.ref), connections: conns, title: `I2C address ${hex(a)} is used by ${who.map((w) => w.ref).join(' and ')}`, explain: 'Both parts would answer at once and corrupt every transfer.', inputs: who.map((w) => ({ label: w.ref, value: hex(a), basis: w.basis })), assumptions: who.some((w) => w.basis === 'assumption') ? ['Parts without a set address are taken at their factory default.'] : [], action: alt ? `Set ${alt.ref} to ${alt.free.map(hex).join(' or ')}.` : 'Use a second I2C bus or an I2C multiplexer.' });
      }
      for (const p of sda) if (p.part.qty > 1 && p.spec && ((p.spec.i2cAddresses.length) || p.part.i2cAddress !== undefined)) push({ rule: 'i2c.address', severity: 'error', refs: [p.ref], connections: conns, title: `${p.part.qty} × ${p.ref} share one address`, explain: 'Identical modules answer at the same address unless each is configured differently.', action: 'List each module as its own part and give each an address.' });
    }
  }

  /** Many I2C breakouts pull SDA and SCL up to whatever feeds them, so their bus voltage is their supply voltage. */
  function pulledTo(p: NetPin): { v: number; basis: Basis } | undefined {
    const pull = p.spec?.ratings.busPullupOhm;
    if (!pull || pull.basis === 'unknown') return undefined;
    const v = supplyOf(p.ref);
    return v === undefined ? undefined : { v, basis: 'calculated' };
  }

  /** Pull-ups on a module that runs above the limit of its neighbours. Its outputs may be lower, but where the pull-ups go decides what the bus rests at. */
  function risingBus(net: Net, conns: string[]) {
    for (const p of net.pins) { const pull = p.spec?.ratings.busPullupOhm; if (!pull || pull.basis === 'unknown') continue; const v = supplyOf(p.ref); const out = val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max'); if (v === undefined || !out || volts(out.v) >= volts(v) * 0.95) continue;
      const weak = net.pins.filter((q) => q.ref !== p.ref && q.info?.role === 'signal').map((q) => ({ q, l: val(lookup, q, 'ioMaxV', 'max') })).filter((x) => x.l && volts(x.l.v) < volts(v)); if (!weak.length) continue;
      push({ rule: 'logic.level', severity: 'unknown', refs: [p.ref, ...new Set(weak.map((x) => x.q.ref))], connections: conns, title: `Where the pull-ups of ${p.ref} go is not on record`, explain: `${p.ref} runs from ${v2(v)} and has pull-up resistors for the bus. If they go to its supply, the bus rests at ${v2(v)}, and ${weak.map((x) => `${x.q.ref} ${x.q.pin} takes ${v2(x.l!.v)} at most`).slice(0, 3).join(', ')}.`, action: 'Look at the schematic of the module, or measure the bus with nothing else connected to it.' }); }
  }

  function dedicated(p: NetPin, f: 'i2c-sda' | 'i2c-scl') {
    const other = f === 'i2c-sda' ? 'i2c-scl' : 'i2c-sda';
    return p.info!.fns.includes(f) && !p.info!.fns.includes(other);
  }

  function i2cPullups(net: Net, refs: string[], conns: string[]) {
    risingBus(net, conns); look('i2c.pullup'); const pulls: { ref: string; ohm: number; basis: Basis }[] = [];
    for (const p of net.pins) {
      const b = p.spec?.ratings.busPullupOhm;
      if (b && b.basis !== 'unknown' && (b.typ ?? b.max) !== undefined) pulls.push({ ref: p.ref, ohm: (b.typ ?? b.max)!, basis: b.basis });
      if (p.info?.role === 'passive' && p.spec?.family === 'passive') {
        const other = nets.find((n) => n !== net && n.kind === 'power' && n.pins.some((q) => q.ref === p.ref));
        const ohm = p.part.ohms ?? p.spec.ratings.resistanceOhm?.typ;
        if (other && ohm) pulls.push({ ref: p.ref, ohm, basis: p.part.ohms ? 'user' : 'verified' });
      }
    }
    if (!pulls.length) {
      push({ rule: 'i2c.pullup', severity: 'warning', refs, connections: conns, title: `${net.name} has no known pull-up`, explain: 'I2C devices only pull the line low. Without a resistor to the logic supply it never returns high, and the bus does not work.', assumptions: ['No pull-up is documented for these modules. Some breakouts carry one that is not recorded here.'], action: 'Check the module schematics. If there is none, add about 4.7 kΩ from SDA and SCL to the 3.3 V rail.' });
      return;
    }
    const logic = net.pins.map((p) => val(lookup, p, 'logicV', 'typ')).filter((x) => !!x).map((x) => x!.v);
    const v = logic.length ? Math.max(...logic) : 3.3;
    const req = 1 / pulls.reduce((s, p) => s + 1 / p.ohm, 0);
    const sink = ((v - 0.4) / req) * 1000;
    if (req > 10_000) push({ rule: 'i2c.pullup', severity: 'warning', refs: pulls.map((p) => p.ref), connections: conns, title: `Pull-ups on ${net.name} are weak`, explain: `Together they come to ${si(req, 'Ω')}. The line then rises slowly, and the bus can fail at normal speed or with longer wires.`, inputs: pulls.map((p) => ({ label: p.ref, value: `${p.ohm} Ω`, basis: p.basis })), assumptions: ['Above about 10 kΩ, ordinary wiring capacitance is enough to distort a 100 kHz bus.'], action: 'Use about 4.7 kΩ.' });
    if (sink > 3) push({ rule: 'i2c.pullup', severity: 'warning', refs: pulls.map((p) => p.ref), connections: conns, title: `Pull-ups on ${net.name} are too strong together`, explain: `${pulls.length} pull-ups in parallel come to ${Math.round(req)} Ω. Each device must then sink ${sink.toFixed(2)} mA, and standard I2C guarantees 3 mA.`, inputs: pulls.map((p) => ({ label: p.ref, value: `${p.ohm} Ω`, basis: p.basis })), calc: `(${v} V − 0.4 V) / ${Math.round(req)} Ω = ${sink.toFixed(2)} mA`, assumptions: [logic.length ? 'Pull-ups go to the highest logic supply on the net.' : 'Pull-ups go to 3.3 V.'], action: 'Remove the pull-ups from one of the modules.' });
  }

  // SPI chip selects
  for (const net of nets) {
    if (net.connections.some((c) => c.signal === 'i2c')) continue; // many modules share one clock pin between I2C and SPI
    const devs = net.pins.filter((p) => p.info?.fns.includes('spi-sck') && !isController(p.spec));
    if (devs.length < 2) continue;
    look('spi.select', devs.length); const cs = devs.map((d) => ({ ref: d.ref, net: nets.find((n) => n.pins.some((p) => p.ref === d.ref && p.info?.fns.includes('spi-cs'))) }));
    for (const c of cs) if (!c.net) push({ rule: 'spi.select', severity: 'error', refs: [c.ref], connections: cids(net), title: `${c.ref} has no chip select`, explain: 'Devices that share SCK listen only when their own select line is low.', action: `Wire the CS pin of ${c.ref} to its own GPIO.` });
    const groups = new Map<Net, string[]>();
    for (const c of cs) if (c.net) groups.set(c.net, [...(groups.get(c.net) ?? []), c.ref]);
    for (const [n, who] of groups) if (who.length > 1) push({ rule: 'spi.select', severity: 'error', refs: who, connections: cids(n), title: `${who.join(' and ')} share a chip select`, explain: 'Both would respond at once and fight over the data line.', action: 'Give each device its own chip-select GPIO.' });
  }

  // Rails
  for (const b of railBudgets(doc, lookup)) {
    const r = b.rail;
    const refs = b.loads.map((l) => l.ref);
    if (b.error) { push({ rule: 'power.budget', severity: 'error', refs: [], title: `${r.name}: ${b.error.toLowerCase()}`, explain: 'The rails cannot be added up until the loop is removed.', action: 'Correct the input rail of one of them.' }); continue; }
    if (b.loads.length) look('power.budget');
    const none = [...new Set(b.unknown)]; const half = [...new Set(b.typOnly)].filter((x) => !none.includes(x));
    if (none.length || half.length) push({ rule: 'power.budget', severity: 'unknown', refs: [...none, ...half], title: `${r.name} total is incomplete`, explain: [none.length ? `No current figure for ${none.join(', ')}. The totals leave them out, so the real load is higher.` : '', half.length ? `Only a typical current is known for ${half.join(', ')}. The peak total counts that, so the real peak can be higher.` : ''].filter(Boolean).join(' '), action: 'Add typical and peak current from the datasheet, or measure them.' });
    const inputs: Input[] = [{ label: 'Typical load', value: showMa(b.typ), basis: 'calculated' }, { label: 'Peak load', value: showMa(b.peak), basis: 'calculated' }];
    if (b.capacity === null) {
      if (b.loads.length) push({ rule: 'power.budget', severity: 'unknown', refs, title: `${r.name} has no source rating`, explain: `The rail needs ${peakText(b) === 'unknown' ? 'an unknown current' : peakText(b)} at peak, but its supply limit is not recorded.`, inputs, action: 'Enter what the supply can deliver.' });
    } else {
      inputs.push({ label: 'Source rating', value: showMa(b.capacity), basis: r.basis });
      const limit = mulDiv(b.capacity, DERATE_PCT, 100);
      const peakAssume = ['All peaks happen at the same moment. That is pessimistic and intended.'];
      if (b.peak > b.capacity) push({ rule: 'power.budget', severity: 'error', refs, title: `${r.name} is overloaded at peak`, explain: `Loads can ask for ${showMa(b.peak)} and the source is rated for ${showMa(b.capacity)}. Expect resets or a hot supply.`, inputs, calc: `${showMa(b.peak)} − ${showMa(b.capacity)} = ${showMa((b.peak - b.capacity) as typeof b.peak)} over`, assumptions: peakAssume, action: 'Use a stronger supply, or move loads to another rail.' });
      else if (b.typ > limit) push({ rule: 'power.budget', severity: 'warning', refs, title: `${r.name} runs close to its limit`, explain: `Typical load is ${showMa(b.typ)}, above ${DERATE_PCT} % of the source rating.`, inputs, calc: `${DERATE_PCT} % × ${showMa(b.capacity)} = ${showMa(limit as typeof b.typ)}`, assumptions: [`Continuous load is kept under ${DERATE_PCT} % of the rating.`], action: 'Choose a source with more margin.' });
    }
    if (r.source === 'regulator') {
      look('regulator.headroom'); if (b.lossPeak !== null) look('regulator.heat');
      const input = doc.rails.find((x) => x.id === r.inputRailId);
      const spec = lookup(doc.parts.find((p) => p.ref === r.partRef)?.componentId);
      const pr = r.partRef ? [r.partRef] : [];
      if (!input) { push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} has no input rail`, explain: 'Headroom and heat cannot be worked out.', action: 'Set which rail feeds this regulator.' }); continue; }
      const vin = volts(input.volts); const vout = volts(r.volts); if (r.partRef) ranged.add(r.partRef);
      // Can this part make that voltage at all?
      const made = spec?.pins.filter((x) => x.role === 'power-out' && x.volts !== undefined).map((x) => x.volts!) ?? []; const ov = spec?.ratings.outputV;
      if (!spec || (!made.length && (!ov || ov.basis === 'unknown'))) { if (r.partRef) skip('regulator.output', r.partRef); }
      else {
        look('regulator.output'); const range = ov && ov.basis !== 'unknown' && ov.min !== undefined && ov.max !== undefined && r.volts >= ov.min && r.volts <= ov.max;
        if (!range && !made.some((x) => near(r.volts, x)) && !(ov?.typ !== undefined && ov.basis !== 'unknown' && near(r.volts, ov.typ))) push({ rule: 'regulator.output', severity: 'error', refs: pr, title: `${r.partRef} does not make ${v2(r.volts)}`, explain: `The rail ${r.name} is set to ${v2(r.volts)}, but ${spec.name} puts out ${made.length ? made.map(v2).join(' or ') : ov!.typ !== undefined ? v2(ov!.typ) : `${ov!.min} to ${ov!.max} V`}. Every check on this rail used the wrong voltage.`, action: 'Correct the rail voltage, or choose another regulator.' });
      }
      const vr = spec?.ratings.supplyV;
      if (vr && vr.basis !== 'unknown' && !spec?.pins.some((x) => x.role !== 'signal' && x.volts !== undefined && volts(x.volts) === volts(input.volts)) && ((vr.max !== undefined && input.volts > vr.max) || (vr.min !== undefined && input.volts < vr.min)))
        push({ rule: 'supply.range', severity: 'error', refs: pr, title: `${r.partRef} input is out of range`, explain: `${input.name} is ${v2(input.volts)}. The regulator accepts ${vr.min ?? '?'} to ${vr.max ?? '?'} V.`, inputs: [{ label: 'Input range', value: `${vr.min ?? '?'} to ${vr.max ?? '?'} V`, basis: vr.basis }], action: 'Use a regulator rated for this input.' });
      if (r.conversion === 'none' && !near(input.volts, r.volts)) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `How ${r.name} is made is not set`, explain: `It goes from ${showV(vin)} to ${showV(vout)}, but the kind of converter is missing, so headroom and heat were not checked.`, action: 'Set the rail to linear or switching.' });
      if (r.conversion === 'switching') {
        const d = spec?.ratings.dropoutV; const need = d && d.basis !== 'unknown' ? (d.max ?? d.typ) : undefined;
        if (need !== undefined && vin - vout < volts(need)) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} would fall out of regulation`, explain: `This converter needs ${v2(need)} between input and output and gets ${showV((vin - vout) as MicroV)}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], calc: `${showV(vin)} − ${showV(vout)} < ${v2(need)}`, action: 'Raise the input voltage, or use a converter that can step up.' });
        else if (need === undefined && vin <= vout) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} only works with a step-up converter`, explain: `The input of ${showV(vin)} is not above the output of ${showV(vout)}, and nothing here says that this converter can step up.`, action: 'Check in the datasheet that it is a boost or buck-boost type.' });
      }
      if (r.conversion === 'linear') {
        const drop = vin - vout;
        const d = spec?.ratings.dropoutV;
        const need = d && d.basis !== 'unknown' ? (d.max ?? d.typ) : undefined;
        if (drop <= 0) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} cannot be made from ${input.name}`, explain: `A linear regulator only steps down. The input is ${showV(vin)} and the output is ${showV(vout)}.`, action: 'Use a higher input, or a boost converter.' });
        else if (need === undefined) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} dropout is unknown`, explain: `There is ${showV(drop as MicroV)} between input and output. Whether that is enough depends on the regulator.`, action: 'Look up "dropout voltage" at your load current.' });
        else if (drop < volts(need)) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} would fall out of regulation`, explain: `The regulator needs ${v2(need)} between input and output and gets ${showV(drop as MicroV)}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], calc: `${showV(vin)} − ${showV(vout)} = ${showV(drop as MicroV)} < ${v2(need)}`, action: 'Raise the input voltage or use a low-dropout part.' });
      }
      const loss = b.lossPeak;
      const pw = spec?.ratings.powerW; const pMax = pw && pw.basis !== 'unknown' ? pw.max ?? pw.typ : undefined;
      if (loss !== null && pMax !== undefined && r.conversion === 'linear' && asW(loss) > pMax) push({ rule: 'regulator.heat', severity: 'error', refs: pr, title: `${r.partRef ?? r.name} exceeds its power rating`, explain: `It has to turn ${showW(loss)} into heat at peak load and is rated for ${pMax} W.`, inputs: [{ label: 'Power rating', value: `${pMax} W`, basis: pw!.basis }], calc: `(${showV(vin)} − ${showV(vout)}) × ${showMa(b.peak)} = ${showW(loss)}`, action: 'Use a switching regulator, or lower the input voltage.' });
      if (loss !== null && loss > 0) {
        const th = spec?.ratings.thetaJaCW; const theta = th && th.basis !== 'unknown' ? (th.typ ?? th.max) : undefined;
        const tj = spec?.ratings.tjMaxC; const tjMax = tj && tj.basis !== 'unknown' ? (tj.max ?? tj.typ) : undefined;
        const ambient = 40;
        const effNote = r.conversion === 'switching' ? efficiency(r, lookup, doc) : null;
        const assumptions = [`${ambient} °C air around the part`, ...(effNote?.basis === 'assumption' ? [`${effNote.pct} % converter efficiency`] : []), ...(tjMax === undefined ? ['125 °C junction limit'] : [])];
        const inputs2: Input[] = [{ label: 'Heat at peak', value: showW(loss), basis: 'calculated' }];
        if (theta !== undefined) {
          inputs2.push({ label: 'Thermal resistance', value: `${theta} °C/W`, basis: th!.basis });
          const t = ambient + asW(loss) * theta;
          const lim = tjMax ?? 125;
          if (t > lim) push({ rule: 'regulator.heat', severity: 'error', refs: pr, title: `${r.partRef ?? r.name} would overheat`, explain: `It has to turn ${showW(loss)} into heat, which takes the junction to about ${Math.round(t)} °C. The limit is ${lim} °C.`, inputs: inputs2, calc: `${ambient} + ${asW(loss).toFixed(2)} W × ${theta} °C/W = ${Math.round(t)} °C`, assumptions, action: 'Use a switching regulator, lower the input voltage, or add a heatsink.' });
          else if (t > lim - 30) push({ rule: 'regulator.heat', severity: 'warning', refs: pr, title: `${r.partRef ?? r.name} will run hot`, explain: `The junction reaches about ${Math.round(t)} °C at peak load.`, inputs: inputs2, calc: `${ambient} + ${asW(loss).toFixed(2)} W × ${theta} °C/W = ${Math.round(t)} °C`, assumptions, action: 'Give it copper area and airflow, and measure it.' });
        } else if (loss > 500_000 && r.conversion === 'linear') push({ rule: 'regulator.heat', severity: 'warning', refs: pr, title: `${r.name} regulator turns ${showW(loss)} into heat`, explain: 'More than half a watt in a small package gets hot. Its thermal resistance is not recorded, so the temperature is unknown.', inputs: inputs2, calc: `(${showV(vin)} − ${showV(vout)}) × ${showMa(b.peak)}`, assumptions, action: 'Look up thermal resistance, or use a switching regulator.' });
      }
    }
  }

  // Loads on GPIO, LEDs
  for (const net of nets) {
    const gpio = net.pins.filter((p) => isController(p.spec) && p.info?.role === 'signal');
    for (const p of net.pins) {
      const direct = p.spec && ((p.spec.family === 'motor' && !p.info?.fns.length && p.info?.role !== 'ground' && !p.spec.interfaces.length) || (p.spec.family === 'fan' && p.info?.role === 'power-in'));
      if (gpio.length && direct) look('gpio.load');
      if (gpio.length && direct) push({ rule: 'gpio.load', severity: 'error', refs: [gpio[0]!.ref, p.ref], connections: cids(net), title: `${p.ref} is powered from a GPIO pin`, explain: `Motors and fans draw far more than a logic pin can give, and kick back voltage when switched off. This would damage ${gpio[0]!.ref}.`, action: 'Drive it through a motor driver or a transistor with a flyback diode, on its own supply.' });
    }
    if (gpio.length && !net.pins.some((p) => p.info?.role === 'power-out')) for (const p of net.pins) {
      if (p.info?.role !== 'power-in') continue; const g = gpio[0]!; look('gpio.load');
      const hardMax = val(lookup, g, 'gpioMaxMa', 'max'); const lim = hardMax ?? val(lookup, g, 'gpioMaxMa', 'typ'); const c = partCurrent(p.part, lookup); if (lim && !hardMax) note(assumed, 'gpio.load', g.ref);
      if (c.peak === null || !lim) push({ rule: 'gpio.load', severity: 'unknown', refs: [g.ref, p.ref], connections: cids(net), title: `Whether ${g.ref} ${g.pin} can power ${p.ref} is unknown`, explain: c.peak === null ? `No current figure is known for ${p.ref}, and a GPIO pin can only supply a few milliamps.` : `The current limit of ${g.ref} ${g.pin} is not documented here.`, action: 'Feed the part from a supply rail instead.' });
      else if (asMa(c.peak) * p.part.qty > lim.v) push({ rule: 'gpio.load', severity: hardMax ? 'error' : 'warning', refs: [g.ref, p.ref], connections: cids(net), title: `${p.ref} asks ${g.ref} ${g.pin} for too much current`, explain: `The load can take ${showMa(c.peak)} and the pin ${hardMax ? 'is rated for' : 'typically manages'} ${lim.v} mA.`, inputs: [{ label: 'Pin limit', value: `${lim.v} mA`, basis: lim.basis }, { label: `${p.ref} peak`, value: showMa(c.peak), basis: c.basis }], action: 'Feed it from a supply rail, and switch it with a transistor if it has to be switched.' });
    }
  }

  // Loads on the supply output of a board or module, when no rail describes that output
  const outputs = new Map<string, { ref: string; volts: number; pins: NetPin[]; conns: string[] }>();
  for (const net of nets) for (const o of net.pins) { const v = sourceOf(o); if (!v) continue; const k = `${o.ref}@${v.max}`; const x = outputs.get(k) ?? { ref: o.ref, volts: v.max, pins: [], conns: [] }; x.conns.push(...cids(net)); for (const p of net.pins) if (p.info?.role === 'power-in' && p.ref !== o.ref && !x.pins.some((q) => q.ref === p.ref)) x.pins.push(p); outputs.set(k, x); }
  for (const o of outputs.values()) {
    if (!o.pins.length || doc.rails.some((r) => r.partRef === o.ref && near(r.volts, o.volts))) continue;
    const spec = lookup(partOf(o.ref)?.componentId); const r = spec?.ratings.outputMaxMa;
    // On a controller board the documented limit belongs to its own regulator, not to the 5 V pin that only passes USB power through.
    const cap = r && r.basis !== 'unknown' && !(isController(spec) && o.volts > 3.6) ? r.max ?? r.typ : undefined; const loads = o.pins.map((p) => ({ ref: p.ref, c: partCurrent(p.part, lookup), qty: p.part.qty }));
    const blank = loads.filter((l) => l.c.peak === null).map((l) => l.ref); const sum = loads.reduce((t, l) => t + (l.c.peak === null ? 0 : asMa(l.c.peak) * l.qty), 0); const refs = [o.ref, ...loads.map((l) => l.ref)];
    if (cap === undefined) { if (loads.some((l) => !railOf(l.ref))) push({ rule: 'power.budget', severity: 'unknown', refs, connections: o.conns, title: `What ${o.ref} can deliver at ${v2(o.volts)} is unknown`, explain: `${loads.map((l) => l.ref).join(', ')} ${loads.length > 1 ? 'draw' : 'draws'} from it${sum ? `, up to ${Number(sum.toFixed(1))} mA` : ''}.`, action: 'Look up how much this output can supply, or feed the parts from a rail.' }); continue; }
    look('power.budget');
    if (sum > cap) push({ rule: 'power.budget', severity: 'error', refs, connections: o.conns, title: `${o.ref} cannot feed everything on its ${v2(o.volts)} output`, explain: `The parts can ask for ${Number(sum.toFixed(1))} mA, and the output is rated for ${cap} mA.`, inputs: [{ label: 'Output rating', value: `${cap} mA`, basis: r!.basis }], calc: `${loads.filter((l) => l.c.peak !== null).map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${asMa(l.c.peak!)}`).join(' + ')} = ${Number(sum.toFixed(1))} mA > ${cap} mA`, assumptions: ['All peaks happen at the same moment.'], action: 'Feed the larger parts from their own regulator.' });
    else if (blank.length) push({ rule: 'power.budget', severity: 'unknown', refs: blank, connections: o.conns, title: `The load on ${o.ref} at ${v2(o.volts)} is incomplete`, explain: `No current figure for ${blank.join(', ')}, so this output was not cleared.`, action: 'Add the current from the datasheet, or measure it.' });
  }

  // LEDs: something must limit the current, and it must be in the path, not beside it.
  const hard = (n: Net) => n.pins.some((x) => x.info && x.info.role !== 'passive' && x.info.role !== 'nc');
  for (const p of active) {
    if (lookup(p.componentId)?.family !== 'led') continue;
    const mine = nets.filter((n) => n.pins.some((x) => x.ref === p.ref)); if (!mine.length) { skip('led.resistor', p.ref); continue; }
    const at = (name: string) => mine.find((n) => n.pins.some((x) => x.ref === p.ref && x.pin === name)); const [a, k] = [at('A'), at('K')];
    if (mine.length < 2 || !a || !k) { skip('led.resistor', p.ref); skip('led.current', p.ref); continue; }
    look('led.resistor'); look('part.polarity');
    const series = [a, k].filter((n) => !hard(n)).flatMap((n) => n.pins.filter((x) => x.ref !== p.ref && isResistor(x)).map((x) => ({ r: x, near: n, far: otherEnd(x, n) }))).filter((x) => x.far !== a && x.far !== k);
    const conns = mine.flatMap(cids);
    if (!series.length) { push({ rule: 'led.resistor', severity: 'error', refs: [p.ref], connections: conns, title: `${p.ref} has no series resistor`, explain: `An LED does not limit its own current. Straight across a pin or supply it burns out, and can take the pin with it.${[a, k].some((n) => n.pins.some((x) => isResistor(x))) ? ' The resistor here sits beside the LED, not in its path.' : ''}`, action: 'Add a resistor in series. For a red LED at 3.3 V, 330 Ω gives roughly 4 mA.' }); continue; }
    const one = series[0]!; const high = one.near === a ? one.far : a; const low = one.near === k ? one.far : k; if (!high || !low) { skip('led.current', p.ref); continue; }
    const pins = [high, low].flatMap((n) => n.pins.filter((x) => isController(x.spec) && x.info?.role === 'signal'));
    for (const g of pins) if (g.info!.dir === 'in') push({ rule: 'pin.direction', severity: 'error', refs: [g.ref, p.ref], connections: conns, title: `${g.ref} ${g.pin} cannot drive ${p.ref}`, explain: 'This pin is an input only. It has no output driver.', action: 'Use a pin that can be an output.' });
    if (high.kind === 'ground' && low.kind !== 'ground') { push({ rule: 'part.polarity', severity: 'warning', refs: [p.ref], connections: conns, title: `${p.ref} is the wrong way round`, explain: 'Its anode goes to ground, so it cannot light. Reversed LEDs also tolerate only a few volts.', action: 'Swap A and K.' }); continue; }
    const vh = highest(high); const vl = low.kind === 'ground' || pins.some((x) => low.pins.includes(x)) ? 0 : fixed(low); const spec = lookup(p.componentId)!; const f = spec.ratings.forwardV; const vf = f && f.basis !== 'unknown' ? f.min ?? f.typ : undefined; const ohm = ohmsOf(one.r);
    if (vh === undefined || vl === undefined || vf === undefined || !ohm) { push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: conns, title: `The current through ${p.ref} is unknown`, explain: `${vf === undefined ? 'The forward voltage of the LED' : !ohm ? `The value of ${one.r.ref}` : 'The voltage that drives it'} is not known.`, action: 'Fill in the missing value.' }); continue; }
    look('led.current'); const ma = ((vh - vl - vf) / ohm) * 1000; const calc = `(${v2(vh)} − ${v2(vf)}) ÷ ${ohm} Ω = ${ma.toFixed(1)} mA`; const lims = [{ who: p.ref, what: 'the LED', r: spec.ratings.forwardMa }, ...pins.map((g) => ({ who: `${g.ref} ${g.pin}`, what: 'the pin', r: g.spec?.ratings.gpioMaxMa }))];
    if (ma <= 0) push({ rule: 'led.current', severity: 'warning', refs: [p.ref], connections: conns, title: `${p.ref} will not light`, explain: `It needs ${v2(vf)} and only ${v2(vh - vl)} is available.`, action: 'Use a higher supply or an LED with a lower forward voltage.' });
    else for (const l of lims) { const m = l.r && l.r.basis !== 'unknown' ? l.r.max ?? l.r.typ : undefined; const typical = m !== undefined && l.r!.max === undefined; if (typical) note(assumed, 'led.current', l.who.split(' ')[0]!); if (m === undefined) push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: conns, title: `What ${l.who} can take is unknown`, explain: `About ${ma.toFixed(1)} mA would flow, and the limit of ${l.what} is not documented here.`, calc, action: 'Look up the limit in the datasheet.' }); else if (ma > m) push({ rule: 'led.current', severity: typical ? 'warning' : 'error', refs: [p.ref, one.r.ref], connections: conns, title: `Too much current through ${l.who}`, explain: `About ${ma.toFixed(1)} mA would flow, and ${l.what} ${typical ? 'typically manages' : 'is rated for'} ${m} mA.`, inputs: [{ label: 'Limit', value: `${m} mA`, basis: l.r!.basis }], calc, assumptions: ['The driver reaches its full supply voltage.', 'The LED sits at its typical forward voltage.'], action: `Use at least ${Math.ceil((vh - vl - vf) / (m / 1000) / 10) * 10} Ω for ${one.r.ref}.` }); }
  }

  // Resistors: what they put on a pin, and how hot they get
  const seenR = new Set<string>();
  for (const net of nets) {
    const rs = net.pins.filter(isResistor);
    for (const x of rs) {
      const far = otherEnd(x, net); if (!far || seenR.has(x.ref)) continue; const va = fixed(net); const vb = fixed(far); if (va === undefined || vb === undefined) continue;
      seenR.add(x.ref); const ohm = ohmsOf(x); if (!ohm) { skip('resistor.power', x.ref); continue; }
      const w = (va - vb) ** 2 / ohm; const r = x.spec!.ratings.powerW; const m = r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined;
      if (m === undefined) { if (w > 0.05) push({ rule: 'resistor.power', severity: 'unknown', refs: [x.ref], connections: cids(net), title: `Whether ${x.ref} can take the heat is unknown`, explain: `It turns ${si(w, 'W')} into heat, and its power rating is not documented here.`, action: 'Look up the power rating.' }); else look('resistor.power'); continue; }
      look('resistor.power'); if (w > m) push({ rule: 'resistor.power', severity: 'error', refs: [x.ref], connections: cids(net), title: `${x.ref} would burn`, explain: `${v2(Math.abs(va - vb))} across ${si(ohm, 'Ω')} makes ${si(w, 'W')} of heat. The part is rated for ${m} W.`, inputs: [{ label: 'Power rating', value: `${m} W`, basis: r!.basis }], calc: `${v2(Math.abs(va - vb))}² ÷ ${si(ohm, 'Ω')} = ${si(w, 'W')}`, action: 'Use a much larger resistance.' });
    }
    if (net.kind !== 'signal') continue; const sig = net.pins.filter((p) => p.info?.role === 'signal'); if (!rs.length || !sig.length) continue;
    const pulls = rs.map((x) => { const far = otherEnd(x, net); return { x, v: highest(far), ohm: ohmsOf(x) }; }).filter((q) => q.v !== undefined); if (!pulls.length) continue;
    const up = Math.max(...pulls.map((q) => q.v!)); const divided = pulls.length > 1 && pulls.some((q) => q.v !== up); const full = pulls.every((q) => q.ohm);
    const v = !divided ? up : full ? pulls.reduce((t, q) => t + q.v! / q.ohm!, 0) / pulls.reduce((t, q) => t + 1 / q.ohm!, 0) : undefined;
    for (const p of sig) {
      const tol = val(lookup, p, 'ioMaxV', 'max'); const lv = levelOf(p, false); const lim = tol?.v ?? (lv ? lv.v + 0.3 : undefined);
      if (v === undefined || lim === undefined) { if (up > (lim ?? 0)) push({ rule: 'pull.voltage', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `The resting voltage of ${p.ref} ${p.pin} is not cleared`, explain: v === undefined ? 'A resistor value is missing, so the divider cannot be worked out.' : `Resistors put ${v2(v)} on it, and its input limit is not documented here.`, action: 'Fill in the missing value.' }); continue; }
      look('pull.voltage'); weigh('pull.voltage', p.ref, (tol ?? lv)?.basis);
      if (volts(v) > volts(lim)) push({ rule: 'pull.voltage', severity: tol ? 'error' : 'warning', refs: [p.ref, ...pulls.map((q) => q.x.ref)], connections: cids(net), title: `${pulls.map((q) => q.x.ref).join(' and ')} ${pulls.length > 1 ? 'put' : 'puts'} ${v2(Number(v.toFixed(3)))} on ${p.ref} ${p.pin}`, explain: `The pin takes ${v2(Number(lim.toFixed(3)))} at most. A resistor limits the current, but the pin is still held above its rating.`, inputs: [{ label: `${p.ref} tolerates up to`, value: v2(Number(lim.toFixed(3))), basis: (tol ?? lv)!.basis }], calc: `${v2(Number(v.toFixed(3)))} > ${v2(Number(lim.toFixed(3)))}`, action: 'Pull up to the supply of this pin, or change the divider.' });
    }
  }

  // Switches: look at the circuit as it is while the contact is closed
  for (const p of active) {
    const fam = lookup(p.componentId)?.family; if (fam !== 'button' && fam !== 'encoder') continue;
    const ends = nets.flatMap((n) => n.pins.filter((x) => x.ref === p.ref && x.info?.role === 'passive').map((x) => ({ n, pin: x.pin })));
    if (!ends.length) { if (fam === 'button') skip('switch.path', p.ref); continue; }
    const joins = (a: string, b: string) => fam === 'button' || (/^[ABC]$/.test(a) && /^[ABC]$/.test(b) ? a === 'C' || b === 'C' : !/^[ABC]$/.test(a) && !/^[ABC]$/.test(b));
    const told = new Set<string>(); if (ends.length > 1) look('switch.path');
    for (const a of ends) for (const b of ends) {
      if (a.n === b.n || !joins(a.pin, b.pin)) continue; const va = fixed(a.n); if (va === undefined || va === 0) continue; const conns = [...cids(a.n), ...cids(b.n)]; const k = [a.n.id, b.n.id].sort().join('~'); if (told.has(k)) continue;
      const vb = fixed(b.n);
      if (vb !== undefined && !near(va, vb)) { told.add(k); push({ rule: 'switch.path', severity: 'error', refs: [p.ref], connections: conns, title: `${p.ref} shorts ${v2(va)} to ${vb === 0 ? 'ground' : v2(vb)} when pressed`, explain: 'Nothing limits the current while the contact is closed.', action: 'Put the switch between a GPIO pin and ground, with a pull-up.' }); continue; }
      for (const q of b.n.pins) { if (q.info?.role !== 'signal') continue; const tol = val(lookup, q, 'ioMaxV', 'max') ?? val(lookup, q, 'logicV', 'typ'); if (tol && volts(va) > volts(tol.v)) { told.add(k); push({ rule: 'switch.path', severity: 'error', refs: [p.ref, q.ref], connections: conns, title: `Pressing ${p.ref} puts ${v2(va)} on ${q.ref} ${q.pin}`, explain: `The pin takes ${v2(tol.v)} at most.`, inputs: [{ label: `${q.ref} tolerates up to`, value: v2(tol.v), basis: tol.basis }], calc: `${v2(va)} > ${v2(tol.v)}`, action: 'Connect the switch to ground instead, and use a pull-up to the supply of the pin.' }); } }
    }
  }
  // Electrolytic capacitors
  for (const p of active) {
    const s = lookup(p.componentId); if (s?.family !== 'passive' || !s.pins.some((x) => x.name === '+') || !s.pins.some((x) => x.name === '-')) continue;
    const at = (n: string) => nets.find((x) => x.pins.some((q) => q.ref === p.ref && q.pin === n)); const plus = fixed(at('+')); const minus = fixed(at('-')); if (plus === undefined || minus === undefined) { skip('part.polarity', p.ref); continue; }
    look('part.polarity'); if (volts(plus) < volts(minus)) push({ rule: 'part.polarity', severity: 'error', refs: [p.ref], connections: nets.filter((n) => n.pins.some((q) => q.ref === p.ref)).flatMap(cids), title: `${p.ref} is the wrong way round`, explain: `Its plus pin is at ${v2(plus)} and its minus pin at ${v2(minus)}. A reversed electrolytic capacitor heats up and can burst.`, action: 'Turn it around before applying power.' });
  }

  // Grounds and supply pins
  const groundNets = nets.filter((n) => n.kind === 'ground');
  const wired = active.filter((p) => nets.some((n) => n.pins.some((x) => x.ref === p.ref)));
  const groundOf = (ref: string) => groundNets.filter((n) => n.pins.some((x) => x.ref === ref));
  for (const p of wired) {
    const { pins } = pinsOf(p, lookup); if (pins.some((x) => x.role === 'ground')) look('ground.common');
    if (pins.some((x) => x.role === 'ground') && !groundOf(p.ref).length)
      push({ rule: 'ground.common', severity: 'error', absent: true, refs: [p.ref], title: `${p.ref} has no ground connection`, explain: 'Current needs a way back. Without ground the part has no reference, and signals may push current through its input protection.', action: `Connect a ground pin of ${p.ref} to the common ground.` });
    const pin = pins.filter((x) => x.role === 'power-in');
    if (pin.length) look('power.connected');
    const open = lookup(p.componentId)?.family === 'level-shifter' ? pin.filter((x) => !nets.some((n) => n.pins.some((q) => q.ref === p.ref && q.pin === x.name))) : [];
    if (open.length) push({ rule: 'power.connected', severity: 'warning', refs: [p.ref], title: `${p.ref} needs ${open.map((x) => x.name).join(' and ')} connected`, explain: 'A level converter needs the supply of both sides, or it cannot tell which voltage each side uses.', action: 'Connect each supply pin to the supply of the parts on that side.' });
    else if (pin.length && !nets.some((n) => n.kind === 'power' && n.pins.some((x) => x.ref === p.ref && (x.info?.role === 'power-in' || (isController(lookup(p.componentId)) && x.info?.role === 'power-out')))))
      push({ rule: 'power.connected', severity: isController(lookup(p.componentId)) ? 'info' : 'warning', absent: true, refs: [p.ref], title: `${p.ref} has no supply wired`, explain: isController(lookup(p.componentId)) ? 'That is fine if the board is powered over its USB connector.' : `None of its supply pins (${pin.map((x) => x.name).join(', ')}) is connected.`, action: 'Wire the supply pin, or note how the part gets power.' });
  }
  const reportedPairs = new Set<string>();
  for (const net of nets) {
    if (net.kind !== 'signal') continue;
    const refs = refsOf(net).filter((r) => groundOf(r).length);
    for (let i = 1; i < refs.length; i++) {
      const a = refs[0]!; const b = refs[i]!; const pair = [a, b].sort().join();
      if (groundOf(a).some((g) => groundOf(b).includes(g)) || reportedPairs.has(pair)) continue;
      reportedPairs.add(pair);
      push({ rule: 'ground.common', severity: 'error', refs: [a, b], connections: cids(net), title: `${a} and ${b} do not share a ground`, explain: `They exchange signals on ${net.name}, but their grounds are on separate nets.`, assumptions: [`${a} and ${b} are not joined through a USB cable or a shared supply that is missing here.`], action: 'Join the two ground nets.' });
    }
  }

  // A supply that was left out feeds nothing
  for (const r of doc.rails) { if (!r.partRef) continue; const maker = doc.parts.find((p) => p.ref === r.partRef); if (maker && maker.status !== 'rejected') continue; const fed = active.filter((p) => p.railId === r.id).map((p) => p.ref); if (fed.length) push({ rule: 'power.sources', severity: 'error', absent: true, refs: fed, title: `Nothing feeds ${r.name} any more`, explain: `${r.partRef} made this rail and is not in the design any more. ${fed.join(', ')} still ${fed.length === 1 ? 'counts' : 'count'} on it.`, action: 'Choose what feeds these parts now, or move them to another rail.' }); }

  // Mated connectors
  for (const c of wires) {
    const a = partOf(c.from.ref)!; const b = partOf(c.to.ref)!; if (a.ref !== b.ref && a.componentId && a.componentId === b.componentId && lookup(a.componentId)?.family === 'connector') look('connector.pins');
    if (a.ref !== b.ref && a.componentId && a.componentId === b.componentId && lookup(a.componentId)?.family === 'connector' && c.from.pin !== c.to.pin)
      push({ rule: 'connector.pins', severity: 'warning', refs: [a.ref, b.ref], connections: [c.id], title: `${a.ref} pin ${c.from.pin} goes to ${b.ref} pin ${c.to.pin}`, explain: 'Cables between matching connectors usually join like-numbered pins. A crossed pair can put supply on a signal.', action: 'Confirm this crossover is intended.' });
  }

  // Does the pin list name the job that the wire gives the pin?
  const JOBS: Partial<Record<Connection['signal'], RegExp>> = { i2c: /^(?:i2c-|data$|clock$)/, spi: /^(?:spi-|data$|clock$)/, uart: /^uart-/, usb: /^usb$/, pwm: /^(?:pwm|control)$/ };
  for (const net of nets) {
    if (net.kind !== 'signal') continue; const kinds = [...new Set(net.connections.map((c) => c.signal))]; const want = kinds.length === 1 ? JOBS[kinds[0]!] : undefined; if (!want) continue;
    const able = (p: NetPin) => p.info!.fns.some((f) => want.test(f)) || canRoute(p.spec, p.info!, kinds[0]!); const pins = net.pins.filter((p) => p.info?.role === 'signal' && p.info.fns.length > 0 && p.spec?.family !== 'level-shifter' && !(kinds[0] === 'pwm' && p.info.dir === 'in')); if (pins.length) look('pin.function', pins.length);
    for (const p of pins) if (!able(p)) { const name = SAY_JOB[kinds[0]!]!; const chip = isController(p.spec); push({ rule: 'pin.function', severity: chip ? 'unknown' : 'warning', refs: [p.ref], pins: [{ ref: p.ref, pin: p.pin }], connections: net.connections.filter((c) => [c.from, c.to].some((e) => e.ref === p.ref && e.pin === p.pin)).map((c) => c.id), title: `${p.ref} ${p.pin} is not listed for ${name}`, explain: `Its pin list names ${p.info!.fns.join(', ')}.${chip ? ' Some chips can put the function on this pin, others cannot, and nothing on record says which.' : ''}`, action: chip ? `Look for ${name} in the pin table of the chip, or use a pin that is listed for it.` : `Use the pin that is listed for ${name}.` }); }
  }

  // One line of a bus alone does nothing
  for (const p of active) {
    const s = lookup(p.componentId); if (!s || isController(s) || ['passive', 'level-shifter', 'connector'].includes(s.family)) continue; const pins = pinsOf(p, lookup).pins;
    for (const kind of ['i2c', 'spi'] as const) { const mine = nets.filter((n) => n.kind === 'signal' && n.connections.some((c) => c.signal === kind) && n.pins.some((x) => x.ref === p.ref)); if (!mine.length) continue; look('interface.complete'); const miss = lackOf(kind, pins, (f) => nets.some((n) => n.kind === 'signal' && n.pins.some((x) => x.ref === p.ref && x.info?.fns.includes(f)))); if (miss.length) push({ rule: 'interface.complete', severity: 'warning', refs: [p.ref], connections: mine.flatMap(cids), title: `${p.ref} has no ${miss.join(' and no ')} wired`, explain: `${SAY_JOB[kind]} needs it. The other lines of ${p.ref} are wired.`, action: `Wire ${miss.join(' and ')} of ${p.ref} too.` }); }
  }

  // Parts that the maker asks for next to this one
  for (const p of active) {
    const spec = lookup(p.componentId); if (!spec) continue; if (!spec.support) { if (spec.family === 'regulator') skip('part.support', p.ref); continue; }
    for (const s of spec.support) for (const pin of s.pins) {
      const net = nets.find((n) => n.pins.some((x) => x.ref === p.ref && x.pin === pin)); if (!net) { skip('part.support', p.ref); continue; } look('part.support'); weigh('part.support', p.ref, s.basis);
      const is = (x: NetPin) => x.spec?.family === 'passive' && (s.kind === 'capacitor') === /capacitor/i.test(x.spec.name); const ends = (n: Net) => (s.to === 'ground' ? n.kind === 'ground' : n.kind === 'power');
      const there = net.pins.filter((x) => x.ref !== p.ref && is(x) && nets.some((n) => n !== net && ends(n) && n.pins.some((y) => y.ref === x.ref))); const what = `${s.kind === 'capacitor' ? 'a capacitor' : 'a resistor'}${s.min !== undefined ? ` of at least ${si(s.min, s.kind === 'capacitor' ? 'F' : 'Ω')}` : s.typ !== undefined ? ` of about ${si(s.typ, s.kind === 'capacitor' ? 'F' : 'Ω')}` : ''}`; const quote = s.from?.quote ? [{ label: s.from.title || 'Document', value: `“${s.from.quote}” (${s.from.where})`, basis: s.basis }] : [];
      if (!there.length) { push({ rule: 'part.support', severity: s.required ? 'warning' : 'info', refs: [p.ref], pins: [{ ref: p.ref, pin }], title: `${p.ref} ${pin} ${s.required ? 'needs' : 'should have'} ${what}`, explain: s.says, inputs: quote, action: `Add ${what} between ${p.ref} ${pin} and ${s.to === 'ground' ? 'ground' : 'the supply'}.`, assumptions: ['No other part on this net has it built in.'] }); continue; }
      const r = s.kind === 'resistor' ? ohmsOf(there[0]!) : undefined; if (r !== undefined && ((s.min !== undefined && r < s.min) || (s.min === undefined && s.typ !== undefined && (r > s.typ * 2.5 || r < s.typ / 2.5)))) push({ rule: 'part.support', severity: s.min !== undefined ? 'warning' : 'info', refs: [there[0]!.ref, p.ref], pins: [{ ref: p.ref, pin }], title: `${there[0]!.ref} is ${si(r, 'Ω')}, the document of ${p.ref} says ${s.min !== undefined ? 'at least' : 'about'} ${si((s.min ?? s.typ)!, 'Ω')}`, explain: s.says, inputs: quote, action: 'Compare the value with the document.' });
    }
  }

  // Parts that a rule should have looked at but could not
  for (const p of active) {
    if (!needsSupply(p.ref)) continue;
    if (!ranged.has(p.ref) && lookup(p.componentId)?.family !== 'power') skip('supply.range', p.ref);
    if (!p.railId && !doc.rails.some((r) => r.partRef === p.ref) && !supplyNetOf(p.ref) && lookup(p.componentId)?.family !== 'power') skip('power.budget', p.ref);
  }

  // What only shows when a voltage is followed further than one wire
  // A design may bring thousands of these, all at the same few wires. Each pair of a part and a way is compared with the findings once, and then only with the ones that came since.
  const told = new Map<string, { f: Finding; merged: Set<string[]> }>(); const paths = flow.problems(); const wiresIn = new Map<Finding, Set<string>>(); const setOf = (f: Finding) => { let x = wiresIn.get(f); if (!x) wiresIn.set(f, (x = new Set(f.connections))); return x; }; const known = new Map<string[], Map<string, { upTo: number; yes: boolean }>>(); for (const n of nets) if (n.kind !== 'ground' && flow.spread(n).length) look('voltage.path');
  for (const p of paths) {
    const bad = p.kind === 'incompatible' ? 'error' as const : 'warning' as const; const covers = (f: Finding) => f.rule !== p.rule && (f.severity === 'error' || (f.severity === 'warning' && bad === 'warning')) && f.refs.includes(p.sink.ref) && (f.connections.length ? p.wires.every((w) => setOf(f).has(w)) : /^supply\./.test(f.rule) && p.sink.info?.role === 'power-in');
    const at = known.get(p.wires) ?? new Map<string, { upTo: number; yes: boolean }>(); known.set(p.wires, at); const same = `${p.rule}|${bad}|${p.sink.ref}|${p.sink.info?.role === 'power-in'}`; const seen = at.get(same) ?? { upTo: 0, yes: false }; at.set(same, seen); while (!seen.yes && seen.upTo < out.length) seen.yes = covers(out[seen.upTo++]!); if (seen.yes) continue;
    // Several pins of one part at one source are one problem.
    const k = `${p.rule}|${bad}|${p.source?.ref ?? ''}|${p.source?.v ?? ''}|${p.sink.ref}`; const old = told.get(k); if (old) { if (!old.merged.has(p.wires)) { old.merged.add(p.wires); old.f.connections = [...new Set([...old.f.connections, ...p.wires])]; wiresIn.delete(old.f); } if (p.refs.some((r) => !old.f.refs.includes(r))) old.f.refs = [...new Set([...old.f.refs, ...p.refs])]; continue; }
    push({ rule: p.rule, severity: bad, refs: p.refs, connections: p.wires, title: p.title, explain: p.explain, ...(p.calc ? { calc: p.calc } : {}), inputs: p.source ? [{ label: p.source.what, value: `${p.source.v} V`, basis: p.source.sure ? 'calculated' : 'assumption' }] : [], action: p.action }); told.set(k, { f: out.at(-1)!, merged: new Set([p.wires]) });
  }

  const order: Record<Severity, number> = { error: 0, warning: 1, unknown: 2, info: 3 };
  out.sort((x, y) => order[x.severity] - order[y.severity] || x.id.localeCompare(y.id));
  const counts = { error: 0, warning: 0, unknown: 0, info: 0 };
  for (const f of out) counts[f.severity]++;
  const coverage = Object.keys(RULES).map((rule): Coverage => {
    const mine = new Set(out.filter((f) => f.rule === rule).map((f) => f.severity)); const n = checked.get(rule) ?? 0; const left = [...(skipped.get(rule) ?? [])].sort();
    const state: RuleState = mine.has('error') ? 'error' : mine.has('warning') ? 'warning' : mine.has('unknown') ? 'unknown' : left.length ? 'not checked' : n ? 'passed' : 'not applicable';
    return { rule, state, checked: n, skipped: left, assumed: [...(assumed.get(rule) ?? [])].sort() };
  });
  return { engine: ENGINE_VERSION, findings: out, counts, rulesRun: Object.keys(RULES), coverage, notCovered: NOT_COVERED, limits: LIMITS };
}
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;
export { asMa };
