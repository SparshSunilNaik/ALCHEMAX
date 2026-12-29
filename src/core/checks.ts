// Deterministic electrical checks. Each finding says what it looked at, how it decided, what it assumed and what to do.
import { settle, type Settled } from './contradict.ts';
import { builtIn, loadsOf, setsCurrent, type Lit } from './load.ts';
import { type Doubt, doubtsOf, mayClear, once, Flow, ANODE, CATHODE, guess } from './reach.ts';
import { isController, type Basis, type CatalogPart, type Pin, type Rating, type RatingKey } from './catalog.ts';
import { names, plugsIn } from './identity.ts';
import { batteryWord, cell, CELL, MAINS, mainsRecord, namesCell, regulatedName } from './battery.ts';
import { openLoads, lossy, mayEat, TOO_LARGE, outsideSays, behind, driven, eaters as eatersOf, given, partCurrent, railBudgets, share, works, unclear, stepsUp, onlyUp, madeHow, railCapacity, DEFAULT_EFFICIENCY_PCT, DERATE_PCT, efficiency, peakText } from './budget.ts';
import type { Connection, ProjectDoc, ProjectPart } from './project.ts';
import { asMa, asW, mulDiv, showMa, showV, showW, si, volts, type MicroV } from './units.ts';
import { Supply } from './supply.ts';
import { buildNets, key, netVolts, pinsOf, type Lookup, type Net, type NetPin } from './wiring.ts';

export const ENGINE_VERSION = '2.8.0';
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
export interface Coverage { rule: string; state: RuleState; checked: number; /** Parts or nets the rule applies to but could not look at. */ skipped: string[]; /** Parts whose result rests on an assumed rating. */ assumed: string[]; /** Why this rule gives no pass although it found nothing. */ limited?: string }
/** Rules whose reviews by AI programs ended with open findings. They still report every error, warning and open question they find. When they find nothing, that is not counted as a pass: the state is "not checked", with the reason beside it. No person has reviewed them either. */
export const UNSETTLED: Record<string, string> = { 'supply.range': 'It found nothing, and that is no pass. The reviews of this rule ended with open findings: it can miss a part on a supply input pin of a board, it believes a regulator that is one by its family only, and it does not see the supply of a board that was only assigned. Compare the highest voltage of every source with what each part stands yourself.', 'logic.level': 'It found nothing, and that is no pass. It takes the supply of each part from its own sum and not from the walk along the supply path, so a supply that is higher than entered can go unseen. Compare the levels yourself.', 'regulator.headroom': 'It found nothing, and that is no pass. It takes the voltage that a regulator gets from its own sum and not from the walk along the supply path. Compare the highest and lowest input voltage with the data sheet yourself.' };
export interface CheckReport { engine: string; findings: Finding[]; counts: Record<Severity, number>; rulesRun: string[]; coverage: Coverage[]; notCovered: string[]; limits: string }

/** "why" is for somebody who has never met the problem. */
export const RULES: Record<string, { name: string; why: string; how: string; blind: string }> = {
  'part.identity': { name: 'Exact part chosen', why: 'Two boards with the same name can have different pins and different limits.', how: 'Every part should name an exact catalogue variant, because ratings belong to variants.', blind: 'It cannot tell whether the board in your hand is that variant.' },
  'part.record': { name: 'The record of a part contradicts itself', why: 'When two values on record cannot both be true, nobody knows which one is wrong. Whatever is worked out with either of them looks certain and is not.', how: 'The values of each part are compared with each other: a usual value outside its own range, a signal level above what its own pins survive, a current above what its recommended supply gives, a temperature above what its chip may reach. Both values then count as assumptions: they can still warn, and nothing passes because of them.', blind: 'It compares only quantities that depend on each other. Two wrong values that fit together are not noticed.' },
  'supply.range': { name: 'Supply voltage range', why: 'Too much voltage destroys a part at once. Too little makes it fail now and then, which is harder to find.', how: 'Rail voltage must lie within the documented supply range of each part on it. For a motor or a buzzer with two plain pins, the voltage between them is taken from the wires.', blind: 'It follows a supply through wires, switches, resistors, diodes and fuses to every source, and takes a battery at its full voltage when a document or you say what that is. It judges every pin that takes a supply, and a pin that gives one when another source stands on its wire. Supply pins of one board with the same name are one piece of metal. A signal pin is no supply: a pull-up ends there. It cannot see what a part of unknown behaviour does to a voltage, whether a pin of a board is regulated when the record does not say so, how a source that can be set is set, or how many cells stand in a row. In each of these cases it asks, and does not pass. It still believes a part that is a regulator only by its family. It does not see a part that taps a supply input pin of a board, such as VSYS while VBUS is fed, because no record says how the two are joined inside. It does not see that a board that was only assigned to a supply brings that supply onto its pins. The voltage that a regulator takes in and the levels of signals are judged by other rules with their own sums. A battery is fuller than its nominal voltage: look up its full voltage yourself.' },
  'voltage.path': { name: 'Voltage along the whole path', why: 'A fuse, a button or a resistor does not end a circuit. What stands behind it can still get the full voltage.', how: 'Every supply and every output is followed through the parts that conduct, to each pin that has a limit on record.', blind: 'It follows steady voltage only. A network of resistors is calculated when every value in it is on record, and stays open when one is missing.' },
  'output.path': { name: 'Outputs joined through a switch', why: 'Two outputs that meet when a button is pressed push against each other.', how: 'Outputs on both sides of a button or another part that lets everything through are reported, and so is a supply or an output that pushes more than 5 mA into a lower supply.', blind: 'It cannot see whether the firmware ever drives them against each other.' },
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
  'i2c.pullup': { name: 'I2C pull-ups', why: 'I2C parts can only pull a line down. Without a resistor that pulls it up, nothing is ever sent.', how: 'SDA and SCL need pull-ups. In parallel they must not ask a device to sink over 3 mA. A resistor counts with the voltage that it goes to.', blind: 'It does not know the capacitance of the wires.' },
  'i2c.control': { name: 'Who runs the I2C bus', why: 'One board gives the clock and starts every transfer. When two do that without knowing of each other, transfers break now and then, which is hard to find.', how: 'Two boards that can both run a bus are pointed out when other devices are on it.', blind: 'It cannot see what the firmware does, or whether both boards are set up to share the bus.' },
  'i2c.lines': { name: 'I2C line order', why: 'With data and clock swapped, no device answers. Nothing breaks, but nothing works.', how: 'SDA goes to SDA and SCL to SCL.', blind: 'It does not check software buses on other pins.' },
  'spi.select': { name: 'SPI chip select', why: 'Without its own select line, two devices answer at once.', how: 'Each SPI device on a shared clock needs its own chip-select net.', blind: 'It does not check clock mode or speed.' },
  'uart.cross': { name: 'UART crossover', why: 'If both sides talk on the same wire, neither hears the other.', how: 'TX of one side goes to RX of the other.', blind: 'It does not check baud rate.' },
  'power.budget': { name: 'Rail current', why: 'An overloaded supply drops its voltage. Computers then restart for no visible reason.', how: `Peak load must fit the source rating. Typical load should stay under ${DERATE_PCT} % of it.`, blind: 'It does not cover inrush current or voltage drop.' },
  'regulator.headroom': { name: 'Regulator headroom', why: 'Without enough voltage above its output, a regulator stops regulating.', how: 'Input minus output must exceed the dropout voltage of a linear regulator.', blind: 'It uses the worst documented dropout, not the one at your load.' },
  'regulator.heat': { name: 'Regulator heat', why: 'A linear regulator turns the spare voltage into heat. Too hot, it switches off or fails.', how: 'Loss power times thermal resistance gives the temperature rise at the junction. Without the thermal resistance, the highest temperature or the current of the load, the rule stays open.', blind: 'It assumes 40 °C air and the test board of the datasheet.' },
  'gpio.load': { name: 'GPIO load', why: 'A pin can drive a small light, not a motor. Too much current destroys the pin or the whole chip.', how: 'Motors, fans and other loads must not hang directly off a GPIO pin. What resistors and lights take from one pin is added up.', blind: 'It does not add up the current of all pins together.' },
  'led.resistor': { name: 'What limits the current of an LED', why: 'An LED does not limit its own current. Where nothing else does, it burns out, and it may take the pin with it.', how: 'Three things count: a resistor in the path of the LED, a resistor that the record of the LED names inside it, and an output whose record says that it sets the current. Straight between voltages that are known, an LED is an error. Where nobody knows what stands in front of it, that is a warning.', blind: 'A driver counts only when the record of its pin names the current. What the driver is set to by other parts is not worked out.' },
  'ground.common': { name: 'Common ground', why: 'A signal is a voltage compared with ground. Without a shared ground it means nothing to the other side.', how: 'Parts that exchange signals need a shared ground net.', blind: 'It cannot see grounds that are joined by a USB cable or a shared supply.' },
  'power.connected': { name: 'Power pins connected', why: 'A part without power may still half work through its signal pins, which is confusing and can damage it.', how: 'A wired part needs its supply pins connected.', blind: 'It cannot see power that arrives through a connector without documented pins.' },
  'power.sources': { name: 'One source per supply net', why: 'Two supplies on one net push against each other. With no supply, nothing on the net runs.', how: 'A supply net needs exactly one source, and the rail set for a part should be the one it is wired to.', blind: 'It cannot see a USB cable that feeds the same net.' },
  'regulator.output': { name: 'Regulator output', why: 'A regulator gives the voltage it was made for, whatever the drawing says.', how: 'The rail voltage must be one the regulator can make.', blind: 'It does not check a voltage that you set with a trimmer.' },
  'led.current': { name: 'LED current', why: 'Too much current shortens the life of the LED or ends it, and it loads the pin.', how: 'The current is calculated from all resistors, lights and buttons around the LED, and must stay under the rating of the LED and of the pin that drives it.', blind: 'It assumes the typical forward voltage. Bright or cold LEDs differ.' },
  'part.polarity': { name: 'Polarity', why: 'An electrolytic capacitor the wrong way round can burst. An LED the wrong way round stays dark.', how: 'LEDs and electrolytic capacitors must face the right way.', blind: 'It checks LEDs and electrolytic capacitors, not diodes or connectors.' },
  'pull.voltage': { name: 'Voltage through resistors', why: 'A resistor to a higher voltage can put that voltage on a pin that cannot take it.', how: 'The voltage that pull-ups and dividers put on a pin must not exceed what the pin tolerates.', blind: 'It ignores the current that flows into the pin.' },
  'switch.path': { name: 'Pressed switches', why: 'A mistake in a button does nothing until somebody presses it.', how: 'Closing a button or encoder contact must not short a supply or put too much voltage on a pin, and it should give enough voltage to be read.', blind: 'It looks at one pressed contact at a time.' },
  'resistor.power': { name: 'Resistor heat', why: 'A resistor above its rating gets hot enough to burn a finger or the board.', how: 'The heat is calculated from the steady current through the resistor and must stay under its power rating.', blind: 'It uses steady currents, not pulses.' },
  'connector.pins': { name: 'Connector pinout', why: 'A cable that joins the wrong pins can put the supply on a signal line.', how: 'Mated connectors of the same type should join like-numbered pins.', blind: 'It only compares connectors of the same type.' },
  'part.host': { name: 'Made for this computer', why: 'A cooler, a display or an add-on board often fits one computer only, even if the plug looks alike.', how: 'A part whose maker lists the computers it works with needs one of them in the project.', blind: 'It knows only add-ons whose list was read from the maker, and it sees no cable that you have to change.' },
  'supply.plug': { name: 'Plug of the supply', why: 'A strong supply is of no use if it does not plug in, and adapters add loss.', how: 'The plug of a ready-made supply is compared with the power socket of the part it feeds.', blind: 'It compares names of plugs. It cannot see an adapter you own.' },
};

/** Rules that read the record of one part and no wire. */
const OWN_RECORD = new Set(['part.identity', 'part.record', 'part.host', 'supply.plug']);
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
  if (k === 'ioMaxV' && field === 'max' && p.info?.role === 'signal' && p.info.maxV !== undefined) return { v: p.info.maxV, basis: /* A guessed pin list gives a guessed limit, whatever stands behind the rest of the record. */ !guess(p.spec?.pinsBasis) && r?.basis && r.basis !== 'unknown' ? r.basis : p.spec?.pinsBasis ?? 'unknown' };
  return r && r.basis !== 'unknown' && r[field] !== undefined ? { v: r[field]!, basis: r.basis } : undefined;
};
/** Supply range of one supply pin. */
const supplyRange = (p: NetPin): Rating | undefined => { const r = p.spec?.ratings.supplyV; const i = p.info; return !i || (i.minV === undefined && i.maxV === undefined) ? r : { basis: !guess(p.spec?.pinsBasis) && r?.basis && r.basis !== 'unknown' ? r.basis : p.spec?.pinsBasis ?? 'unknown', /* A pin may say one end only. The other one is that of the part. */ ...((i.minV ?? (r?.basis === 'unknown' ? undefined : r?.min)) !== undefined ? { min: i.minV ?? r!.min } : {}), ...((i.maxV ?? (r?.basis === 'unknown' ? undefined : r?.max)) !== undefined ? { max: i.maxV ?? r!.max } : {}), ...(i.maxV === undefined && r?.limit ? { limit: r.limit } : {}), ...(r?.src ? { src: r.src } : {}) }; };
const v2 = (n: number) => showV(volts(n));
/** Supply pins that run the inside of a regulator and feed no output. */
const SIDE = /^(?:V_?)?(?:BIAS|CTRL|CNTL|CONTROL|EN\w*|IO|DDIO|CCIO|AUX)$/i;

/** More findings than this are summed up for each rule, where they are shown. */
const ALL_FINDINGS = 600; const FULL = new WeakMap<CheckReport, { all: Finding[]; shown: Map<Finding, Finding> }>();
/** Every finding, and not only the ones that are listed. A comparison or a decision that used the short list could miss a confirmed problem. */
export const everyFinding = (r: CheckReport): Finding[] => FULL.get(r)?.all ?? r.findings;
/** The finding under which this one is listed: itself, or the line that counts it. */
export const listedAs = (r: CheckReport, f: Finding): Finding => FULL.get(r)?.shown.get(f) ?? f;
/** Shortens a long list for showing. Findings about a whole part, about single wires and about something that is gone mean different things and are counted apart. */
export function gather(all: Finding[]): { list: Finding[]; shown: Map<Finding, Finding> } {
  const shown = new Map<Finding, Finding>(); if (all.length <= ALL_FINDINGS) return { list: all, shown }; const each = new Map<string, Finding[]>(); for (const f of all) { const k = `${f.rule}|${f.severity}|${f.connections.length > 0 ? 'wires' : 'parts'}${f.absent ? '|gone' : ''}`; const l = each.get(k); if (l) l.push(f); else each.set(k, [f]); }
  const room = Math.max(20, Math.floor(ALL_FINDINGS / each.size)); const keep = new Set<Finding>(); const sums = new Map<Finding, Finding>();
  for (const [k, l] of each) { const rest = l.length > room + 1 ? l.slice(room) : []; for (const f of rest.length ? l.slice(0, room) : l) keep.add(f); if (!rest.length) continue; const refs = new Set<string>(); const w = new Set<string>(); for (const f of rest) { for (const r of f.refs) refs.add(r); for (const c of f.connections) w.add(c); } const { rule, severity, absent } = rest[0]!; const sum: Finding = { id: `${rule}:more|${k.split('|').slice(1).join('|')}`, rule, severity, title: `${rest.length} more of the same kind: ${RULES[rule]?.name ?? rule}`, explain: 'There are too many to list one by one.', inputs: [], assumptions: [], action: 'Solve the listed ones first. Then the check shows what is left.', refs: [...refs], connections: [...w], ...(absent ? { absent } : {}) }; for (const f of rest) shown.set(f, sum); sums.set(rest[0]!, sum); }
  return { list: all.flatMap((f) => (keep.has(f) ? [f] : sums.has(f) ? [sums.get(f)!] : [])), shown };
}
let shared: Map<Lookup, Map<string, CheckReport>> | null = null;
/** While `work` runs, a design with the same content is checked once. The library cannot change in between, because nothing in here waits. */
export function checkOnce<T>(work: () => T): T { if (shared) return work(); shared = new Map(); try { return work(); } finally { shared = null; } }
export function runChecks(doc: ProjectDoc, lookup: Lookup): CheckReport {
  if (!shared) return checkAll(doc, lookup); let l = shared.get(lookup); if (!l) shared.set(lookup, (l = new Map())); const k = JSON.stringify(doc); let r = l.get(k); if (!r) l.set(k, (r = checkAll(doc, lookup))); return r;
}
function checkAll(doc: ProjectDoc, raw: Lookup): CheckReport {
  /* What contradicts itself is an assumption for every rule below. */ const lookup: Lookup = (id) => { const p = raw(id); return p && settle(p); };
  const out: Finding[] = [];
  const seen = new Map<string, number>();
  const push = (f: Omit<Finding, 'id' | 'assumptions' | 'connections' | 'refs' | 'inputs'> & Partial<Finding>) => {
    /* The name of a finding is repeated at every wire, so a long list of parts is shortened in it. */ const l = f.refs ?? []; const base = `${f.rule}:${l.length > 12 ? `${l.slice(0, 6).join('+')}+${l.length - 6}~${[...l.join('+')].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) >>> 0, 5381).toString(36)}` : l.join('+')}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    out.push({ assumptions: [], connections: [], refs: [], inputs: [], ...f, id: n > 1 ? `${base}#${n}` : base });
  };
  // Bookkeeping: what each rule looked at, what it could not look at, and what rests on a guess.
  const checked = new Map<string, number>(); const skipped = new Map<string, Set<string>>(); const assumed = new Map<string, Set<string>>();
  const note = (m: Map<string, Set<string>>, rule: string, ref: string) => { const x = m.get(rule) ?? new Set<string>(); x.add(ref); m.set(rule, x); };
  const look = (rule: string, n = 1) => { checked.set(rule, (checked.get(rule) ?? 0) + n); };
  const skip = (rule: string, ref: string) => note(skipped, rule, ref);
  const weigh = (rule: string, ref: string, basis: Basis | undefined) => { if (guess(basis)) note(assumed, rule, ref); };
  /** A comparison that found nothing, and the limit in it is a guess. A guess can show a mistake and never the absence of one. */
  const rest = (rule: string, l: Doubt[], refs: string[], connections: string[] = []) => { for (const d of l) onGuess(rule, d.who, d.what, 'assumption', refs, connections, d.ref); };
  const onGuess = (rule: string, who: string, what: string, basis: Basis | undefined, refs: string[], connections: string[] = [], ref = who.split(' ')[0]!) => { if (!guess(basis)) return; note(assumed, rule, ref || who); const title = `${what} of ${who} is only a guess`; if (!out.some((f) => f.rule === rule && f.title === title)) push({ rule, severity: 'unknown', refs, connections, title, explain: `By this figure nothing speaks against it, but nobody stands behind the figure. So this was not cleared.`, action: 'Look it up in the datasheet, and enter it with its source.' }); };

  // A rejected part is not going to be built in, so neither it nor its wires may satisfy a rule.
  const active = doc.parts.filter((p) => p.status !== 'rejected');
  const inUse = new Set(active.map((p) => p.ref));
  const wires = doc.connections.filter((c) => inUse.has(c.from.ref) && inUse.has(c.to.ref));
  const nets = buildNets({ ...doc, parts: active, connections: wires }, lookup); const flow = new Flow({ ...doc, parts: active, connections: wires }, lookup, nets); const loads = loadsOf(flow); const during = (w: string) => (w ? ` That is with ${w}.` : '');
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
  /** Only a battery runs down. The lowest voltage of a wall adapter or a regulator is its tolerance. */
  const mayRunDown = (ref: string | undefined): boolean => { const p = ref ? partOf(ref) : undefined; const s = lookup(p?.componentId); const o = s?.ratings.outputV; if (!p || !s || !o || s.family === 'regulator') return false; const is = cell(p.name, s); const named = is === 'yes' || is === 'open' && CELL.test(`${p.name} ${s.name}`); if (is === 'no' || !named && (s.family !== 'power' || MAINS.test(s.name))) return false; /* A battery stays one unless its numbers say that somebody can set it. A supply from 1.25 to 30 V is not empty at 1.25 V, and a power bank that gives 5 or 20 V does not stand at 20 V. */ const top = o.max !== undefined && (o.typ !== undefined ? o.max / o.typ : o.min ? o.max / o.min / 1.7 : 1); return top === false || top <= (named ? 1.6 : 1.35) && (named || o.typ !== undefined && (o.min === undefined || o.min < o.typ)); };
  /** The lowest voltage that a supply has while it works. A battery begins full and ends far below its usual value. One that can be set to several voltages names no usual one. */
  const lowest = (ref: string | undefined, usual: number): number => { const o = ref ? lookup(partOf(ref)?.componentId)?.ratings.outputV : undefined; return o && o.basis !== 'unknown' && o.min !== undefined && o.typ !== undefined && mayRunDown(ref) && (near(o.typ, usual / 1e6) || /* Where nothing names the voltage, a full battery is taken. */ (o.max !== undefined && near(o.max, usual / 1e6))) ? Math.min(usual, volts(o.min)) : usual; };
  /** A supply on record with a lowest and a highest voltage and no usual one: a battery, or one that can be set. Nobody knows at which end it works, so the lowest one may show a gap and never a fault. */
  const openLow = (ref: string | undefined, to: number, need: number) => { const o = ref ? lookup(partOf(ref)?.componentId)?.ratings.outputV : undefined; if (o && o.basis !== 'unknown' && o.typ === undefined && o.min !== undefined && o.max !== undefined && o.min - to < need - 1e-6) note(assumed, 'regulator.headroom', ref!); };
  const runsLow = (name: string, from: number, to: number, need: number, refs: string[], connections: string[] = []) => ({ rule: 'regulator.headroom' as const, severity: 'warning' as const, refs, connections, title: `${name} falls out of regulation at the lowest voltage of its supply`, explain: `At its usual voltage the supply is high enough. At the lowest one on record, ${v2(Number(from.toFixed(3)))}, only ${v2(Number((from - to).toFixed(3)))} are left for the regulator, and it needs ${v2(need)}. Its output then follows the supply down.`, calc: `${v2(Number(from.toFixed(3)))} − ${v2(to)} = ${v2(Number((from - to).toFixed(3)))} < ${v2(need)}`, action: 'Use a regulator with a lower dropout, a converter that steps up and down, or stop before the supply gets that low.' });
  const supplyNetOf = (ref: string) => nets.find((n) => n.kind === 'power' && n.pins.some((x) => x.ref === ref && x.info?.role === 'power-in'));
  const railOf = (ref: string) => doc.rails.find((r) => r.id === partOf(ref)?.railId);
  /** The voltage a part runs from: from its wire if there is one, else from the rail it is assigned to. */
  const supplyOf = (ref: string): number | undefined => { const n = supplyNetOf(ref); return (n && netVolts(n)[0]?.volts) ?? railOf(ref)?.volts; };
  /** The list names the usual voltage of a battery, and a wire carries the highest one. Both are the same supply. */
  const inRange = (r: { partRef?: string | undefined; volts: number } | undefined) => { const o = r?.partRef ? lookup(partOf(r.partRef)?.componentId)?.ratings.outputV : undefined; return r && o && o.basis !== 'unknown' && o.max !== undefined && (o.min ?? o.typ) !== undefined && r.volts >= (o.min ?? o.typ! * 0.9) - 1e-6 && r.volts <= o.max + 1e-6 ? o : undefined; };
  /** The highest voltage of the battery behind a line of the list, or nothing when it is no battery. A usual voltage that fits says little about a full one. */
  /** The highest output voltage of the part behind a supply, when it is documented or entered by the owner. Whatever kind of part it is. Several of them say nothing, because nothing on record says how they are joined. */
  /** How high a supply can get, decided in one place for a part that is assigned to it and for a part that is wired to it. Five reviews found a way past every version that looked for words in names, so nothing passes here for a word inside a name.
      firm: exactly one source part stands behind it, and its record gives a highest output voltage that is documented or entered by the owner. A usual voltage does not stand in for it, with two exceptions that come from records and not from names: a regulator of one fixed voltage, where the design or a wire says that it makes the supply, and an output pin whose voltage the record of the source part documents. A word for a battery takes both away.
      named: no source part, or one without any output on record, and the whole name of the supply is that of regulated equipment (regulatedName in battery.ts). A source part has to be named so itself, by its record when it has one.
      open: everything else, with what is missing. `raw` is the highest output that anybody has said, also as a guess, so that a source that can give more is still spoken of. */
  type Ceiling = { is: 'firm'; top: number; basis: Basis } | { is: 'named' } | { is: 'open'; why: 'battery' | 'many' | 'guess' | 'unknown'; raw?: number };
  const ceiling = (o: { supply?: string | undefined; src?: ProjectPart | undefined; makes: boolean; nominal: number; pin?: number | undefined }): Ceiling => {
    const src = o.src; const sp = lookup(src?.componentId); const out = sp?.ratings.outputV; const sure = !!out && (out.basis === 'verified' || out.basis === 'reported' || out.basis === 'user'); const many = (src?.qty ?? 1) > 1; const bat = batteryWord(o.supply, src?.name, sp?.name) || (!!src && !!sp && sp.family !== 'regulator' && cell(src.name, sp) === 'yes');
    if (src && !many && sure && out!.max !== undefined) return { is: 'firm', top: out!.max, basis: out!.basis };
    if (src && sp && !many && !bat) { if (o.makes && sp.family === 'regulator' && sure && out!.typ !== undefined && out!.min === undefined && out!.max === undefined) return { is: 'firm', top: out!.typ, basis: out!.basis }; const pin = o.pin ?? sp.pins.find((x) => x.role === 'power-out' && x.volts !== undefined && near(x.volts, o.nominal))?.volts; if (pin !== undefined && !guess(sp.pinsBasis) && out?.max === undefined) return { is: 'firm', top: pin, basis: sp.pinsBasis }; }
    /* The official supply of a board, by its record with a documented usual voltage: it holds that voltage, whatever the supply is called in the design. */ if (src && sp && !many && !bat && sure && out!.basis !== 'reported' && out!.typ !== undefined && out!.max === undefined && out!.min === undefined && mainsRecord(sp)) return { is: 'named' };
    if ((!src || !out) && !bat && (o.supply === undefined || regulatedName(o.supply)) && (src ? regulatedName(sp ? sp.name : src.name) : o.supply !== undefined)) return { is: 'named' };
    return { is: 'open', why: bat ? 'battery' : many ? 'many' : out?.max !== undefined ? 'guess' : 'unknown', ...(out?.max !== undefined ? { raw: out.max } : {}) };
  };
  /** What is said to a part with a highest rated voltage about a supply whose ceiling is open or above that rating. Nothing, when the ceiling is established and within it. */
  const askCeiling = (c: Ceiling, p: { ref: string; name: string }, r: Rating, at: { name: string; volts: number; basis?: Basis | undefined }, src: ProjectPart | undefined, more: { connections?: string[]; covered?: boolean } = {}): void => {
    if (r.max === undefined) return; const refs = [p.ref, ...(src ? [src.ref] : [])]; const who = src?.name ?? at.name; const extra = more.connections ? { connections: more.connections } : {}; const top = c.is === 'firm' ? c.top : c.is === 'open' ? c.raw : undefined;
    if (top !== undefined && volts(top) > volts(r.max) && volts(at.volts) <= volts(r.max)) { if (!more.covered) push({ rule: 'supply.range', severity: 'unknown', refs, ...extra, title: `${p.ref} on a source that can give more than it stands`, explain: `${who} can give up to ${v2(top)} ${c.is === 'firm' ? 'by its record' : 'by a figure that nobody has confirmed'}, and ${p.name} is rated up to ${v2(r.max)}. ${at.name} is entered as ${v2(at.volts)}. Whether the source is set to that, and stays there, is not on record.`, inputs: [{ label: 'Highest output of the source', value: v2(top), basis: c.is === 'firm' ? c.basis : 'unknown' }, { label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max} V`, basis: r.basis }], action: 'Make sure that the source cannot give more than the part stands, or put a regulator between them.' }); return; }
    if (c.is !== 'open') return;
    if (c.why === 'battery') { push({ rule: 'supply.range', severity: 'unknown', refs, ...extra, title: `${p.ref} on a battery whose full voltage is not established`, explain: `${who} feeds ${at.name}. How high its voltage is when it is full is ${(src?.qty ?? 1) > 1 ? `not established, because ${src!.qty} of them are in the design and nothing says how they are joined` : c.raw === undefined ? 'not on record' : 'only a guess'}, so nobody can say whether ${p.name}, rated up to ${v2(r.max)}, stands it.`, inputs: [{ label: 'Supply voltage', value: v2(at.volts), basis: at.basis ?? 'unknown' }], action: 'Read the full and the empty voltage of the battery in its data sheet and add them to the part.' }); return; }
    if (volts(r.max) >= volts(at.volts) && volts(r.max) < volts(at.volts) * 1.2) push({ rule: 'supply.range', severity: 'unknown', refs, ...extra, title: `${p.ref} on a supply whose highest voltage is not on record`, explain: `${at.name} is entered as ${v2(at.volts)}. How high it can get is not on record, and nothing says that it holds its voltage. ${p.name} is rated up to ${v2(r.max)}, which is less than a fifth above. A fifth is a margin chosen for a lithium cell, which stands 14 % above its nominal voltage when it is full. Other cells and other sources can go higher.`, inputs: [{ label: 'Supply voltage', value: v2(at.volts), basis: at.basis ?? 'unknown' }, { label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max} V`, basis: r.basis }], action: 'Say what feeds this supply: choose the exact part with its highest output voltage, or name it as nothing but a USB, wall or bench supply.' });
  };
  const topOf = (r: { partRef?: string | undefined; volts: number } | undefined): number | undefined => { const o = r?.partRef ? lookup(partOf(r.partRef)?.componentId)?.ratings.outputV : undefined; return r && o && o.basis !== 'unknown' && mayRunDown(r.partRef) ? o.max : undefined; };
  const fullOf = (r: { partRef?: string | undefined; volts: number } | undefined): number | undefined => { const o = inRange(r); const made = o && nets.flatMap((n) => n.pins).filter((p) => p.ref === r!.partRef).map(sourceOf).find((x) => !!x); return made && near(made.max, o.max!) ? made.max : r?.volts; };
  /** Fixed voltage of a net: ground, a supply, or the rail of a part that is fed from it. */
  const fixed = (n: Net | undefined): number | undefined => {
    if (!n) return undefined;
    if (n.kind === 'ground') return 0;
    const s = n.pins.map(sourceOf).filter((x) => !!x).map((x) => x!.max); if (s.length) return Math.max(...s);
    return n.kind === 'power' && !flow.astray(n) ? n.pins.filter((p) => p.info?.role === 'power-in').map((p) => p.info?.volts ?? fullOf(railOf(p.ref))).find((v) => v !== undefined) : undefined;
  };
  /** A bidirectional level converter works at a different voltage on each side. */
  const shifterSide = (p: NetPin): { v: number; basis: Basis } | undefined => {
    if (p.spec?.family !== 'level-shifter') return undefined;
    const names = /^A\d/.test(p.pin) ? ['LV', 'VCCA'] : /^B\d/.test(p.pin) ? ['HV', 'VCCB'] : []; const n = nets.find((x) => x.pins.some((q) => q.ref === p.ref && names.includes(q.pin)));
    const v = fixed(n); /* It is as certain as the supply on that side. */ return v === undefined ? undefined : { v, basis: shaky(n).length ? 'assumption' : 'calculated' };
  };
  /** The high level a pin puts on its net. */
  const levelOf = (p: NetPin, bus: boolean) => val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max') ?? shifterSide(p) ?? (bus ? pulledTo(p) : undefined);
  const oneOhm = (p: NetPin) => (p.spec?.family === 'passive' ? p.part.ohms ?? p.spec.ratings.resistanceOhm?.typ : undefined);
  /** Several pieces of one resistor stand side by side, so together they have less. */
  const ohmsOf = (p: NetPin) => { const r = oneOhm(p); return r === undefined ? undefined : r / Math.max(1, p.part.qty); };
  const isResistor = (p: NetPin) => p.info?.role === 'passive' && p.spec?.family === 'passive' && (ohmsOf(p) !== undefined || /resist/i.test(p.spec.name));
  /** Whether a net leads through known resistors, and through nothing else, to ground or to a supply. Then it is a divider, and its voltages follow from the resistors alone. A light, a motor or a transistor on the way conducts in its own manner. */
  const onlyResistors = (from: Net, back: Net): boolean => { const seen = new Set<Net>([back, from]); const todo = [from]; let ends = false; while (todo.length) { const n = todo.pop()!; if (fixed(n) !== undefined || n.kind === 'ground') { ends = true; continue; } for (const p of n.pins) { /* An input takes nothing, and neither does a capacitor, an open button or a part that is wired nowhere else. */ if (p.info?.role === 'signal' && (p.info.dir === 'in' || p.info.dir !== 'out' && isController(p.spec) && n.connections.some((c) => c.signal === 'analog'))) continue; if (p.spec?.family === 'button' || p.spec?.family === 'passive' && /capacitor/i.test(p.spec.name) || p.info?.role !== 'signal' && nets.filter((x) => x.pins.some((q) => q.ref === p.ref)).length < 2) continue; if (!isResistor(p) || !ohmsOf(p)) return false; const o = otherEnd(p, n); if (o && !seen.has(o)) { seen.add(o); todo.push(o); } } } return ends; };
  const otherEnd = (p: NetPin, here: Net) => nets.find((n) => n !== here && n.pins.some((q) => q.ref === p.ref));
  const highest = (n: Net | undefined, bus = false): number | undefined => { const f = fixed(n); if (f !== undefined || !n) return f; const xs = n.pins.filter((p) => p.info?.role === 'signal' && p.info.dir !== 'in').map((p) => levelOf(p, bus)?.v).filter((v): v is number => v !== undefined); return xs.length ? Math.max(...xs) : undefined; };
  const near = (a: number, b: number) => Math.abs(volts(a) - volts(b)) <= Math.abs(volts(b)) * 0.05;
  const needsSupply = (ref: string) => { const s = lookup(partOf(ref)?.componentId); return !!s && !['passive', 'connector', 'led', 'button'].includes(s.family) && (s.pins.some((x) => x.role === 'power-in') || !!s.ratings.supplyV); };
  /** Parts whose word about the voltage on this net nobody stands behind: a supply, the pin list that names the voltage, or a rail that somebody supposed. */
  const shaky = (n: Net | undefined): string[] => flow.shaky(n); const netOf = (p: NetPin) => nets.find((n) => n.pins.some((q) => q.ref === p.ref && q.pin === p.pin));
  const feedsOf = (ref: string) => flow.shakyFeeds(ref);
  /** What this input takes is not on record. The rules then go by the voltage it works with itself, and that is an assumption, or by nothing. */
  const unsaid = (p: NetPin): boolean => p.info?.role === 'signal' && p.info.dir !== 'out' && p.spec?.family !== 'level-shifter' && !val(lookup, p, 'ioMaxV', 'max'); const weak = (p: NetPin): boolean => unsaid(p) || guess(val(lookup, p, 'ioMaxV', 'max')?.basis);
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
    if (p.componentId && lookup(p.componentId)) look('part.record'); for (const c of (lookup(p.componentId) as Settled | undefined)?.clash ?? []) push({ rule: 'part.record', severity: 'unknown', refs: [p.ref], title: `The record of ${p.ref} contradicts itself`, explain: `${c.says}. Until one of them is corrected, both count as assumptions. Open is ${c.hits}.`, action: 'Open the document of the part, find out which value is wrong, and correct the record.' });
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
    weigh('supply.range', p.ref, r?.basis); if (r && r.basis !== 'unknown') weigh('supply.range', p.ref, rail.basis);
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
    /* How high this supply can get is decided in `ceiling`, the same for a wire. A battery at a documented full voltage above the rating is the error below. */
    { const src = rail.partRef ? partOf(rail.partRef) : undefined; const sp = lookup(src?.componentId); const o = sp?.ratings.outputV; const c = ceiling({ supply: rail.name, src, makes: rail.source === 'regulator', nominal: rail.volts }); askCeiling(c, p, r, rail, src, { covered: (topOf(rail) ?? 0) > (r.max ?? Infinity) });
      if (c.is === 'firm' && src && (batteryWord(src.name, sp?.name, rail.name) || (!!sp && sp.family !== 'regulator' && cell(src.name, sp) === 'yes')) && o?.min !== undefined && r.min !== undefined && volts(o.min) < volts(r.min) && volts(rail.volts) >= volts(r.min)) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref, src.ref], title: `${p.ref} gets too little when the battery is nearly empty`, explain: `${src.name} goes down to ${v2(o.min)}, and ${p.name} needs at least ${v2(r.min)}. It will stop or misbehave before the battery is empty.`, inputs: [{ label: 'Lowest battery voltage', value: v2(o.min), basis: o.basis }, { label: 'Rated supply', value: `${r.min} to ${r.max ?? '?'} V`, basis: r.basis }], calc: `${v2(o.min)} < ${v2(r.min)}`, action: 'Use a regulator that works down to the empty voltage, or accept the shorter running time.' }); }
    const low = r.min !== undefined && volts(rail.volts) < volts(r.min);
    const top = Math.max(rail.volts, topOf(rail) ?? rail.volts); const high = r.max !== undefined && volts(top) > volts(r.max);
    if (low || high)
      push({
        rule: 'supply.range', severity: 'error', refs: [p.ref],
        title: high ? `${p.ref} would get too much voltage` : `${p.ref} would not get enough voltage`,
        explain: high ? `${p.name} is rated up to ${v2(r.max!)}. The ${rail.name} rail is ${v2(rail.volts)}${top > rail.volts ? `, and ${v2(top)} at its highest` : ''}, which can destroy it.` : `${p.name} needs at least ${v2(r.min!)}. The ${rail.name} rail is ${v2(rail.volts)}.`,
        inputs: [{ label: 'Rail voltage', value: v2(rail.volts), basis: rail.basis }, { label: 'Rated supply', value: `${r.min ?? '?'} to ${r.max ?? '?'} V${r.note ? ` (${r.note})` : ''}`, basis: r.basis }],
        calc: high ? `${v2(top)} > ${v2(r.max!)}` : `${v2(rail.volts)} < ${v2(r.min!)}`,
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
        const lost = flow.astray(net); if (lost) push({ rule: 'power.sources', severity: 'unknown', refs: [...new Set([...eaters.map((p) => p.ref), ...lost.by])], connections: lost.wires, title: `What ${eaters.map((p) => p.ref).join(' and ')} would get is unknown`, explain: `The supply pin hangs on ${lost.from} through ${lost.by.join(' and ')}.${rails.length ? ` That ${eaters.length > 1 ? 'they are' : 'it is'} assigned to ${rails.map((x) => x.name).join(' and ')} does not change it.` : ''} A resistor takes a part of the voltage away, and a signal pin is not made to feed a part.`, action: 'Wire the supply pin straight to its supply.' });
        if (!rails.length && !flow.fedBy(net).length && !lost) push({ rule: 'power.sources', severity: 'unknown', refs: refsOf(net), connections: cids(net), title: `Nothing is known to feed ${net.name}`, explain: `${eaters.map((p) => `${p.ref} ${p.pin}`).join(' and ')} are joined, but no source is on this net and no rail is set for them.`, action: 'Wire the source, or assign the parts to a rail.' });
        else if (new Set(rails.map((x) => volts(x.volts))).size > 1) push({ rule: 'power.sources', severity: 'error', refs: refsOf(net), connections: cids(net), title: `${net.name} joins parts from different rails`, explain: `${rails.map((x) => `${x.name} is ${v2(x.volts)}`).join(', ')}, but this net ties them together.`, action: 'Separate the nets, or correct the rails.' });
      }
      const seenV = supplies[0]?.volts;
      if (seenV !== undefined) for (const p of eaters) { const rail = railOf(p.ref); if (rail && p.info?.volts === undefined && p.spec?.family !== 'level-shifter' && p.ref !== rail.partRef && !near(rail.volts, seenV)) push({ rule: 'power.sources', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} is wired to ${v2(seenV)}, but assigned to ${rail.name}`, explain: `The wire and the rail disagree. The power budget counts ${p.ref} on ${rail.name} at ${v2(rail.volts)}.`, action: 'Assign the part to the rail it is wired to, or move the wire.' }); }
      // Adjustable sources: the worst case decides.
      for (const src of outs) { const v = sourceOf(src); if (!v || (src.info!.volts !== undefined && !src.spec?.ratings.outputV)) continue; const top = src.spec?.ratings.outputV?.basis !== 'unknown' ? src.spec?.ratings.outputV?.max ?? v.max : v.max;
        for (const p of eaters) { const r = supplyRange(p); const lim = p.info?.volts ?? (r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined); const adjustable = src.info!.volts === undefined; const label = p.info?.volts !== undefined; const abs = !label && r?.limit === 'absolute'; if (lim === undefined || volts(top) <= volts(lim) * (adjustable || label ? 1.05 : abs ? 0.9 : 1.0001)) continue; if (!adjustable && (volts(top) > volts(lim) * (label ? 1.25 : abs ? 1.0001 : 1.1) || (abs && volts(src.info!.volts!) > volts(lim) * 0.9))) continue; // Not slightly any more, or said already. The path rule or the rule above says it.
          push({ rule: 'supply.range', severity: adjustable || abs || (!label && volts(top) > volts(src.info!.volts!) * 1.05) ? 'warning' : 'info', refs: [p.ref, src.ref], connections: cids(net), title: adjustable ? `${src.ref} can put out more than ${p.ref} takes` : abs ? `${src.ref} may come close to the absolute maximum of ${p.ref}` : `${src.ref} may sit slightly above what ${p.ref} is rated for`, explain: `${src.ref} ${src.pin} can deliver up to ${v2(top)}, and ${p.ref} ${p.pin} takes up to ${v2(lim)}.`, calc: `${v2(top)} > ${v2(lim)}`, action: adjustable ? 'Set and measure the output before you connect the part. A fixed supply is safer.' : 'Check the tolerance of both parts.' }); } }
    }
    for (const p of roles('power-in')) { const r = supplyRange(p); if (net.pins.some((q) => sourceOf(q)) && (p.info?.volts !== undefined || (r && r.basis !== 'unknown'))) { ranged.add(p.ref); look('supply.range'); weigh('supply.range', p.ref, p.info?.volts === undefined ? r?.basis : undefined); } }
    /* A battery is wired straight to a part that stops before the battery is empty. */
    for (const p of roles('power-in')) { const r = supplyRange(p); if (p.info?.volts !== undefined || !r || r.basis === 'unknown' || r.min === undefined) continue; for (const q of net.pins) { const s = sourceOf(q); if (!s || s.max < r.min) continue; const low = lowest(q.ref, volts(s.max)) / 1e6; if (low < r.min - 1e-6) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} gets too little at the lowest voltage of its supply`, explain: `It needs at least ${v2(r.min)}, and ${q.ref} goes down to ${v2(low)}.`, calc: `${v2(low)} < ${v2(r.min)}`, action: 'Use a converter that steps up and down, or stop before the supply gets that low.' }); } }
    // Behind a fuse or a switch it is the same supply. What is too high there is said by the path rule.
    if (net.kind === 'power' && !supplies.length) { const far = flow.fedBy(net).find((x) => x.real && x.v > 0); if (far) for (const p of roles('power-in')) {
      const r = supplyRange(p); if (p.info?.volts !== undefined || !r || r.basis === 'unknown') continue; const v = volts(far.v);
      if (r.limit === 'absolute' && r.max !== undefined && v <= volts(r.max) && v > volts(r.max) * 0.9) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], connections: cids(net), title: `${p.ref} would run close to its absolute maximum`, explain: `${v2(r.max)} is where damage starts, not a voltage to work at. ${far.what} supplies ${v2(far.v)}.`, inputs: [{ label: 'Absolute maximum', value: v2(r.max), basis: r.basis }], assumptions: ['Less than 10 % distance is treated as too close.'], action: 'Use a lower input voltage.' });
      else if ((r.min === undefined) !== (r.max === undefined) && !(r.max !== undefined && v > volts(r.max)) && !(r.min !== undefined && v < volts(r.min))) push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `${p.ref} has only half a supply range`, explain: `The ${r.min === undefined ? 'lowest' : 'highest'} supply voltage of ${p.part.name} is not documented here, so ${v2(far.v)} cannot be cleared.`, action: 'Read both ends of the range in the datasheet.' });
    } }
    /* The same question as for a part that is assigned to a supply: how high can what it is wired to get? Found by the fifth look: a part that was only wired to a battery was never asked. */
    if (net.kind === 'power') for (const p of roles('power-in')) { const r = supplyRange(p); if (p.info?.volts !== undefined || !r || r.basis === 'unknown' || r.max === undefined) continue; for (const q of net.pins) { if (q.info?.role !== 'power-out' || q.ref === p.ref || railOf(p.ref)?.partRef === q.ref) continue; const out = q.spec?.ratings.outputV; const nominal = q.info.volts ?? sourceOf(q)?.max ?? out?.typ; if (nominal === undefined || nominal > r.max) continue; askCeiling(ceiling({ src: q.part, makes: true, nominal, pin: q.spec && !guess(q.spec.pinsBasis) ? q.info.volts : undefined }), { ref: p.ref, name: p.part.name }, r, { name: `${q.ref} ${q.pin}`, volts: nominal }, q.part, { connections: cids(net), covered: true }); } }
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
    /* Alarm outputs often only pull down, so that several can share a wire with one resistor. Whether these do is not on record. */ const alarm = outs.every((p) => /^\/?(?:n?int\w?|irq|n?alert|alrt|drdy|rdy|n?fault|pg|pgood)\d*(?:[_/#]\w*)?$/i.test(p.pin.replace(/^[A-Z]+\d*_/, ''))) && net.pins.some((x) => isResistor(x) && otherEnd(x, net)?.kind === 'power');
    if (outs.length > 1 && !shared && alarm) push({ rule: 'pin.direction', severity: 'unknown', refs, connections: conns, title: `Whether the outputs on ${net.name} may share a wire is unknown`, explain: `${outs.map((p) => `${p.ref} ${p.pin}`).join(' and ')} share this net with a resistor to the supply. That is right when each of them only pulls down (open drain), and it damages them when they also drive up.`, action: 'Look for "open drain" at these pins in the datasheets.' });
    else if (outs.length > 1 && !shared) {
      const uart = net.connections.some((c) => c.signal === 'uart') || outs.every((p) => p.info!.fns.includes('uart-tx'));
      push({ rule: uart ? 'uart.cross' : 'pin.direction', severity: 'error', refs, connections: conns, title: uart ? `${net.name} joins two transmitters` : `${net.name} has two outputs`, explain: `${outs.map((p) => `${p.ref} ${p.pin}`).join(' and ')} both drive this net. When they disagree, a large current flows between them.`, action: uart ? 'Swap the wires so each TX goes to the other side\'s RX.' : 'Leave one output, or put a buffer or selector between them.' });
    }
    if (sig.length > 1 && sig.length === net.pins.length && sig.every((p) => p.info!.dir === 'in'))
      push({ rule: 'pin.direction', severity: 'warning', refs, connections: conns, title: `Nothing drives ${net.name}`, explain: `Every pin on this net is an input: ${sig.map((p) => `${p.ref} ${p.pin}`).join(', ')}.`, action: 'Check for swapped wires or an input-only pin used as an output.' });
    // SPI lines keep their names on both sides. A controller that is not known to route them elsewhere sends on its MOSI pin, and so does a device on its MISO pin.
    /* The label of this one wire does not decide: a device that has any wire labelled SPI is used over SPI, also when its data wire was labelled as something else. */ const spiDevs = new Set(doc.connections.filter((c) => c.signal === 'spi').flatMap((c) => [c.from.ref, c.to.ref]));
    if (net.connections.some((c) => c.signal === 'spi') || sig.some((p) => !isController(p.spec) && spiDevs.has(p.ref))) { const is = (p: NetPin, f: 'spi-mosi' | 'spi-miso') => p.info!.fns.includes(f) && !p.info!.fns.includes(f === 'spi-mosi' ? 'spi-miso' : 'spi-mosi') && !(isController(p.spec) && canRoute(p.spec, p.info!, 'spi')); const own = sig.filter((p) => isController(p.spec)); const dev = sig.filter((p) => !isController(p.spec)); const a = own.find((p) => is(p, 'spi-mosi')); const b = dev.find((p) => is(p, 'spi-miso')); const c = own.find((p) => is(p, 'spi-miso')); const d = dev.find((p) => is(p, 'spi-mosi')); const two = a && b ? [a, b] : c && d ? [c, d] : null;
      if (two) push({ rule: 'pin.direction', severity: 'warning', refs, connections: conns, title: `${net.name} joins MOSI to MISO`, explain: `${two[0]!.ref} ${two[0]!.pin} ${a && b ? 'sends to the device, and' : 'listens to the device, and'} ${two[1]!.ref} ${two[1]!.pin} ${a && b ? 'sends to the controller. Two outputs on one wire push against each other' : 'listens to the controller, so nobody sends anything on this wire'}. On SPI, MOSI goes to MOSI (also SI, DIN) and MISO to MISO (also SO, DOUT).`, assumptions: ['The program uses the pins that the board names for SPI. No document here says that they can be moved.'], action: 'Swap the two data wires at one end.' }); }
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
          look('logic.level'); weigh('logic.level', r.p.ref, (r.tol ?? r.logic)?.basis); weigh('logic.level', d.p.ref, d.logic.basis); weigh('logic.level', r.p.ref, r.logic?.basis);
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
    return v === undefined ? undefined : { v, basis: guess(pull.basis) ? pull.basis : feedsOf(p.ref).length ? 'assumption' : 'calculated' };
  }

  /** Pull-ups on a module that runs above the limit of its neighbours. Its outputs may be lower, but where the pull-ups go decides what the bus rests at. */
  function risingBus(net: Net, conns: string[]) {
    for (const p of net.pins) { const pull = p.spec?.ratings.busPullupOhm; if (!pull || pull.basis === 'unknown') continue; const v = supplyOf(p.ref) ?? flow.supplyOf(p.ref); const out = val(lookup, p, 'logicV', 'typ') ?? val(lookup, p, 'logicV', 'max'); if (v === undefined || !out || volts(out.v) >= volts(v) * 0.95) continue;
      const weak = net.pins.filter((q) => q.ref !== p.ref && q.info?.role === 'signal').map((q) => ({ q, l: val(lookup, q, 'ioMaxV', 'max') })).filter((x) => x.l && volts(x.l.v) < volts(v)); if (!weak.length) continue;
      push({ rule: 'logic.level', severity: 'unknown', refs: [p.ref, ...new Set(weak.map((x) => x.q.ref))], connections: conns, title: `Where the pull-ups of ${p.ref} go is not on record`, explain: `${p.ref} runs from ${v2(v)} and has pull-up resistors for the bus. If they go to its supply, the bus rests at ${v2(v)}, and ${weak.map((x) => `${x.q.ref} ${x.q.pin} takes ${v2(x.l!.v)} at most`).slice(0, 3).join(', ')}.`, action: 'Look at the schematic of the module, or measure the bus with nothing else connected to it.' }); }
  }

  function dedicated(p: NetPin, f: 'i2c-sda' | 'i2c-scl') {
    const other = f === 'i2c-sda' ? 'i2c-scl' : 'i2c-sda';
    return p.info!.fns.includes(f) && !p.info!.fns.includes(other);
  }

  function i2cPullups(net: Net, refs: string[], conns: string[]) {
    risingBus(net, conns); look('i2c.pullup'); const pulls: { ref: string; ohm: number; basis: Basis; /** What a resistor goes to. For those on a module that is not on record. */ v?: number | undefined }[] = [];
    for (const p of net.pins) {
      const b = p.spec?.ratings.busPullupOhm;
      if (b && b.basis !== 'unknown' && (b.typ ?? b.max) !== undefined) pulls.push({ ref: p.ref, ohm: (b.typ ?? b.max)!, basis: b.basis });
      if (p.info?.role === 'passive' && p.spec?.family === 'passive') {
        const other = nets.find((n) => n !== net && n.kind === 'power' && n.pins.some((q) => q.ref === p.ref));
        const ohm = p.part.ohms ?? p.spec.ratings.resistanceOhm?.typ;
        if (other && ohm) pulls.push({ ref: p.ref, ohm: ohm / Math.max(1, p.part.qty), basis: p.part.ohms ? 'user' : p.spec.ratings.resistanceOhm!.basis, v: fixed(other) }); if (other && ohm && fixed(other) === undefined) note(assumed, 'i2c.pullup', p.ref); for (const x of shaky(other)) note(assumed, 'i2c.pullup', x);
      }
    }
    if (!pulls.length) {
      push({ rule: 'i2c.pullup', severity: 'warning', refs, connections: conns, title: `${net.name} has no known pull-up`, explain: 'I2C devices only pull the line low. Without a resistor to the logic supply it never returns high, and the bus does not work.', assumptions: ['No pull-up is documented for these modules. Some breakouts carry one that is not recorded here.'], action: 'Check the module schematics. If there is none, add about 4.7 kΩ from SDA and SCL to the 3.3 V rail.' });
      return;
    }
    const logic = net.pins.map((p) => val(lookup, p, 'logicV', 'typ')).filter((x) => !!x).map((x) => x!.v);
    const v = logic.length ? Math.max(...logic) : 3.3;
    const req = 1 / pulls.reduce((s, p) => s + 1 / p.ohm, 0);
    const sink = pulls.reduce((s, p) => s + Math.max(0, (p.v ?? v) - 0.4) / p.ohm, 0) * 1000; const own = pulls.filter((p) => p.v !== undefined); const oneV = pulls.every((p) => (p.v ?? v) === (pulls[0]!.v ?? v)) ? pulls[0]!.v ?? v : null; if (own.length < pulls.length && !logic.length) note(assumed, 'i2c.pullup', pulls.find((p) => p.v === undefined)!.ref);
    if (req <= 10_000 && sink <= 3) { for (const p of pulls) onGuess('i2c.pullup', p.ref, 'The pull-up', p.basis, [p.ref], conns); for (const p of net.pins) weigh('i2c.pullup', p.ref, val(lookup, p, 'logicV', 'typ')?.basis); }
    if (req > 10_000) push({ rule: 'i2c.pullup', severity: 'warning', refs: pulls.map((p) => p.ref), connections: conns, title: `Pull-ups on ${net.name} are weak`, explain: `Together they come to ${si(req, 'Ω')}. The line then rises slowly, and the bus can fail at normal speed or with longer wires.`, inputs: pulls.map((p) => ({ label: p.ref, value: `${p.ohm} Ω`, basis: p.basis })), assumptions: ['Above about 10 kΩ, ordinary wiring capacitance is enough to distort a 100 kHz bus.'], action: 'Use about 4.7 kΩ.' });
    if (sink > 3) push({ rule: 'i2c.pullup', severity: 'warning', refs: pulls.map((p) => p.ref), connections: conns, title: `Pull-ups on ${net.name} are too strong together`, explain: `${pulls.length} pull-ups in parallel come to ${Math.round(req)} Ω. Each device must then sink ${sink.toFixed(2)} mA, and standard I2C guarantees 3 mA.`, inputs: pulls.map((p) => ({ label: p.ref, value: `${p.ohm} Ω`, basis: p.basis })), calc: oneV !== null ? `(${oneV} V − 0.4 V) / ${Math.round(req)} Ω = ${sink.toFixed(2)} mA` : `${pulls.map((p) => `(${p.v ?? v} V − 0.4 V) / ${Math.round(p.ohm)} Ω`).join(' + ')} = ${sink.toFixed(2)} mA`, assumptions: own.length === pulls.length ? [] : [logic.length ? 'Pull-ups on a module go to the highest logic supply on the net.' : 'Pull-ups on a module go to 3.3 V.'], action: 'Remove the pull-ups from one of the modules.' });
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

  /** What a converter turns into heat, against what its record says about it. The same with and without a list of supplies. */
  function heat(who: string, id: string | undefined, watts: number, linear: boolean, calc: string, guesses: string[], doubts: Doubt[], gaps: boolean, connections: string[] | undefined, rail = who, refs = [who]) {
    const before = out.length; warmth(); if (watts > 0 && !out.slice(before).some((f) => f.severity === 'error')) { rest('regulator.heat', doubts, refs, connections); } /* Something takes current from it, and nobody knows how much. The heat is only a lower bound then. */ if (gaps) skip('regulator.heat', who);
    function warmth() {
    const spec = lookup(id); const wiresOf = connections ? { connections } : {}; const pw = spec?.ratings.powerW; const pMax = pw && pw.basis !== 'unknown' ? pw.max ?? pw.typ : undefined; const shown = showW(Math.round(watts * 1e6) as Parameters<typeof showW>[0]); look('regulator.heat');
    if (pMax !== undefined && linear && watts > pMax) push({ rule: 'regulator.heat', severity: 'error', refs, ...wiresOf, title: `${who} exceeds its power rating`, explain: `It has to turn ${shown} into heat at peak load and is rated for ${pMax} W.`, inputs: [{ label: 'Power rating', value: `${pMax} W`, basis: pw!.basis }], calc, action: 'Use a switching regulator, or lower the input voltage.' });
    if (watts <= 0) return; if (pMax !== undefined && linear && watts <= pMax) onGuess('regulator.heat', who, 'The power rating', pw!.basis, refs, connections); const th = spec?.ratings.thetaJaCW; const theta = th && th.basis !== 'unknown' ? (th.typ ?? th.max) : undefined; const tj = spec?.ratings.tjMaxC; const tjMax = tj && tj.basis !== 'unknown' ? (tj.max ?? tj.typ) : undefined; const ambient = 40;
    const assumptions = [`${ambient} °C air around the part`, ...guesses, ...(tjMax === undefined ? ['125 °C junction limit'] : [])]; const inputs: Input[] = [{ label: 'Heat at peak', value: shown, basis: 'calculated' }];
    /** What is missing leaves the rule open. Less than half a watt gets no line of its own. */ function open(title: string, explain: string, action: string, how: string) { skip('regulator.heat', who); if (watts > 0.5) push({ rule: 'regulator.heat', severity: 'unknown', refs, ...wiresOf, title, explain, inputs, calc: how, assumptions, action }); }
    if (theta !== undefined) {
      inputs.push({ label: 'Thermal resistance', value: `${theta} °C/W`, basis: th!.basis }); const t = ambient + watts * theta; const lim = tjMax ?? 125; const sum = `${ambient} + ${watts.toFixed(2)} W × ${theta} °C/W = ${Math.round(t)} °C`;
      if (t > lim) push({ rule: 'regulator.heat', severity: 'error', refs, ...wiresOf, title: `${who} would overheat`, explain: `It has to turn ${shown} into heat, which takes the junction to about ${Math.round(t)} °C. The limit is ${lim} °C.`, inputs, calc: sum, assumptions, action: 'Use a switching regulator, lower the input voltage, or add a heatsink.' });
      else if (t > lim - 30) push({ rule: 'regulator.heat', severity: 'warning', refs, ...wiresOf, title: `${who} will run hot`, explain: `The junction reaches about ${Math.round(t)} °C at peak load.`, inputs, calc: sum, assumptions, action: 'Give it copper area and airflow, and measure it.' }); if (t <= lim && tjMax === undefined) open(`How hot ${who} may get is not on record`, `The junction reaches about ${Math.round(t)} °C at peak load. That is below the ${lim} °C that many chips take, and nothing on record says that this one does.`, 'Look up the highest junction temperature in the datasheet.', sum); if (t <= lim) { onGuess('regulator.heat', who, 'The thermal resistance', th!.basis, refs, connections); if (tjMax !== undefined) onGuess('regulator.heat', who, 'The highest temperature', tj!.basis, refs, connections); }
    } else if (watts <= 0.5 || !linear) open(`How hot ${who} gets is not known`, `It has to turn ${shown} into heat at peak load, and its thermal resistance is not on record.`, 'Look up the thermal resistance in the datasheet.', calc);
    else push({ rule: 'regulator.heat', severity: 'warning', refs, ...wiresOf, title: `${rail} regulator turns ${shown} into heat`, explain: 'More than half a watt in a small package gets hot. Its thermal resistance is not recorded, so the temperature is unknown.', inputs, calc, assumptions, action: 'Look up thermal resistance, or use a switching regulator.' });
    }
  }

  // Rails
  /** What is wired to the input of a regulator, whatever the list of supplies says. */
  const feeds = (ref: string, all = false): number[] => { const l = flow.netsOf(ref).filter((n) => n.kind !== 'ground').flatMap((n) => n.pins.filter((p) => p.ref === ref && p.info?.role === 'power-in').map((p) => ({ n, aside: SIDE.test(p.pin) }))); const main = l.filter((x) => !x.aside); return [...new Set((main.length ? main : l).flatMap((x) => flow.fedBy(x.n).filter((s) => all || s.real).map((s) => s.v)))].filter((v) => v > 0).sort((a, b) => a - b); };
  /** Heat of one part, collected over all of its outputs. */ const warm = new Map<string, { id: string | undefined; watts: number; linear: boolean; calc: string; guesses: string[]; doubts: Doubt[]; gaps: boolean; name: string; refs: string[] }[]>(); const peaks = new Map<string, number>(); const looped = new Set<string>();
  /** A plain step-up converter lets a higher input straight through. */ const tooHigh = (ref: string, from: number, to: number, refs: string[], connections?: string[]) => ({ rule: 'regulator.headroom' as const, severity: 'warning' as const, refs, ...(connections ? { connections } : {}), title: `${ref} gets more than it is meant to make`, explain: `Its name says that it steps up, and it gets ${v2(from)} to make ${v2(to)}. Most of these converters let a higher input through to the output, so the parts behind it could get ${v2(from)}.`, action: 'Use a converter that steps down, or one that is made for both directions.' });
  const noWord = (ref: string, drop: number, refs: string[], connections?: string[]) => ({ rule: 'regulator.headroom' as const, severity: 'unknown' as const, refs, ...(connections ? { connections } : {}), title: `Nothing on record says that ${ref} switches`, explain: `The list calls it a switching converter. If it is a linear one, it has to turn ${v2(Number(drop.toFixed(3)))} times the whole current into heat.`, action: 'Look it up in the datasheet, and add its efficiency.' });
  const budgets = railBudgets(doc, lookup); /** Converters on this supply whose own load is not known. What feeds them is not cleared either. */ const unsure = (id: string, seen = new Set<string>()): string[] => (seen.has(id) ? [] : (seen.add(id), budgets.filter((x) => x.rail.source === 'regulator' && x.rail.inputRailId === id && x.rail.partRef && (x.unknown.length || x.typOnly.length)).flatMap((x) => [x.rail.partRef!, ...unsure(x.rail.id, seen)])));
  for (const b of budgets) {
    const r = b.rail; peaks.set(r.id, asMa(b.peak));
    const refs = [...new Set(b.loads.flatMap((l) => l.parts ?? [l.ref]))];
    /* The wires from the supply to these parts carry the same current, also through a fuse. */ const way = (l: string[], from = true) => [...new Set([...l, ...(from && r.partRef ? [r.partRef] : []), ...l.flatMap((x) => flow.netsOf(x)).filter((n) => n.kind !== 'ground' && n.pins.some((q) => l.includes(q.ref) && q.info?.role === 'power-in') && !flow.supplies(n).some((q) => q.real)).flatMap((n) => flow.spread(n).filter((t) => t.path.length && t.how === 'full' && flow.supplies(t.net).some((q) => q.real && near(q.v, r.volts))).flatMap((t) => t.path.map((q) => q.ref)))])];
    if (b.error) { looped.add(r.id); push({ rule: 'power.budget', severity: 'error', refs: [], title: `${r.name}: ${b.error.toLowerCase()}`, ...(b.error === TOO_LARGE ? { explain: 'More current is asked for than any supply can give, so one of the figures behind it is wrong.', action: 'Look at the currents, the numbers of pieces and the voltages on this supply.' } : { explain: 'The rails cannot be added up until the loop is removed.', action: 'Correct the input rail of one of them.' }) }); continue; }
    if (b.loads.length) look('power.budget');
    const away = b.missed ?? []; const none = b.unknown.filter((x) => !away.includes(x)); const half = [...new Set(b.typOnly)].filter((x) => !b.unknown.includes(x));
    if (b.unknown.length || half.length) push({ rule: 'power.budget', severity: 'unknown', refs: way([...b.unknown, ...half, ...unsure(r.id)], away.length > 0 || unsure(r.id).length > 0), title: `${r.name} total is incomplete`, explain: [none.length ? `No current figure for ${none.join(', ')}. The totals leave them out, so the real load is higher.` : '', outsideSays(away), half.length ? `Only a typical current or a guess is known for ${half.join(', ')}. The peak total counts that, so the real peak can be higher.` : ''].filter(Boolean).join(' '), action: none.length || half.length ? 'Add typical and peak current from the datasheet, or measure them.' : 'Put these parts on this supply, and say for every converter which supply it is fed from.' });
    const inputs: Input[] = [{ label: 'Typical load', value: showMa(b.typ), basis: 'calculated' }, { label: 'Peak load', value: showMa(b.peak), basis: 'calculated' }];
    if (b.capacity === null) {
      if (b.loads.length) push({ rule: 'power.budget', severity: 'unknown', refs, title: `${r.name} has no source rating`, explain: `The rail needs ${peakText(b) === 'unknown' ? 'an unknown current' : peakText(b)} at peak, but its supply limit is not recorded.`, inputs, action: 'Enter what the supply can deliver.' });
    } else {
      inputs.push({ label: 'Source rating', value: showMa(b.capacity), basis: r.limitBasis ?? r.basis });
      const limit = mulDiv(b.capacity, DERATE_PCT, 100);
      const peakAssume = ['All peaks happen at the same moment. That is pessimistic and intended.'];
      if (b.vague && b.peak <= b.capacity) push({ rule: 'power.budget', severity: 'unknown', refs, title: `What ${r.name} can deliver is only a guess`, explain: `The loads fit into ${showMa(b.capacity)}, but nobody stands behind that figure. So this supply was not cleared.`, inputs, action: 'Look up the rating of the supply, and enter it.' });
      if (b.peak <= b.capacity) rest('power.budget', b.guesses, refs);
      if (b.peak > b.capacity) push({ rule: 'power.budget', severity: 'error', refs: way(refs), title: `${r.name} is overloaded at peak`, explain: `Loads can ask for ${showMa(b.peak)} and the source is rated for ${showMa(b.capacity)}. Expect resets or a hot supply.`, inputs, calc: `${showMa(b.peak)} − ${showMa(b.capacity)} = ${showMa((b.peak - b.capacity) as typeof b.peak)} over`, assumptions: peakAssume, action: 'Use a stronger supply, or move loads to another rail.' });
      else if (b.typ > limit) push({ rule: 'power.budget', severity: 'warning', refs, title: `${r.name} runs close to its limit`, explain: `Typical load is ${showMa(b.typ)}, above ${DERATE_PCT} % of the source rating.`, inputs, calc: `${DERATE_PCT} % × ${showMa(b.capacity)} = ${showMa(limit as typeof b.typ)}`, assumptions: [`Continuous load is kept under ${DERATE_PCT} % of the rating.`], action: 'Choose a source with more margin.' });
    }
    if (r.source === 'regulator') {
      look('regulator.headroom'); for (const x of [r, doc.rails.find((q) => q.id === r.inputRailId)]) if (guess(x?.basis)) note(assumed, 'regulator.headroom', r.partRef ?? r.name); if (r.partRef) for (const x of feedsOf(r.partRef)) note(assumed, 'regulator.headroom', x);
      const input = doc.rails.find((x) => x.id === r.inputRailId);
      const spec = lookup(doc.parts.find((p) => p.ref === r.partRef)?.componentId);
      const pr = r.partRef ? [r.partRef] : [];
      if (!input) { push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} has no input rail`, explain: 'Headroom and heat cannot be worked out.', action: 'Set which rail feeds this regulator.' }); continue; }
      /* What is wired there counts, and not what the list says about it. */ const wired = r.partRef ? feeds(r.partRef) : []; const real = wired.at(-1) ?? 0; const other = wired.length > 0 && !wired.some((v) => near(v, input.volts) || near(v, fullOf(input) ?? input.volts)); const how = madeHow(r, doc, lookup); const fed = other ? real : input.volts; const vin = volts(fed); const vout = volts(r.volts); if (r.partRef) ranged.add(r.partRef);
      if (how !== r.conversion) push({ rule: 'regulator.headroom', severity: 'warning', refs: pr, title: `${r.partRef ?? r.name} is listed as switching, but the records describe a linear regulator`, explain: `A linear regulator turns the whole difference between ${showV(vin)} and ${showV(vout)} into heat. Headroom, heat and the current from ${input.name} were calculated for a linear one.`, action: 'Set the supply to linear, or choose a converter that switches.' });
      else if (r.conversion === 'switching' && spec?.family === 'regulator' && vin > vout && share(doc.parts.find((p) => p.ref === r.partRef)?.name ?? '', spec) === null) push(noWord(r.partRef!, fed - r.volts, pr));
      if (vin > vout && onlyUp(doc.parts.find((p) => p.ref === r.partRef)?.name ?? '', spec)) push(tooHigh(r.partRef!, fed, r.volts, pr));
      if (other) push({ rule: 'power.sources', severity: 'warning', refs: pr, connections: [...new Set(flow.netsOf(r.partRef!).filter((n) => n.kind !== 'ground' && n.pins.some((p) => p.ref === r.partRef && p.info?.role === 'power-in')).flatMap(cids))], title: `${r.partRef} is wired to ${v2(real)}, but listed as fed from ${input.name}`, explain: `The wire and the list disagree. ${input.name} has ${v2(input.volts)}, and the current of ${r.name} is counted there. Headroom and heat were calculated with the ${v2(real)} that are wired.`, action: 'Correct the wire, or say in the list which supply feeds it.' });
      // Can this part make that voltage at all?
      const made = spec?.pins.filter((x) => x.role === 'power-out' && x.volts !== undefined).map((x) => x.volts!) ?? []; const ov = spec?.ratings.outputV;
      if (!spec || (!made.length && (!ov || ov.basis === 'unknown'))) { if (r.partRef) skip('regulator.output', r.partRef); }
      else {
        look('regulator.output'); const range = ov && ov.basis !== 'unknown' && ov.min !== undefined && ov.max !== undefined && r.volts >= ov.min && r.volts <= ov.max;
        if (!range && !made.some((x) => near(r.volts, x)) && !(ov?.typ !== undefined && ov.basis !== 'unknown' && near(r.volts, ov.typ))) push({ rule: 'regulator.output', severity: 'error', refs: pr, title: `${r.partRef} does not make ${v2(r.volts)}`, explain: `The rail ${r.name} is set to ${v2(r.volts)}, but ${spec.name} puts out ${made.length ? made.map(v2).join(' or ') : ov!.typ !== undefined ? v2(ov!.typ) : `${ov!.min} to ${ov!.max} V`}. Every check on this rail used the wrong voltage.`, action: 'Correct the rail voltage, or choose another regulator.' });
      }
      const vr = spec?.ratings.supplyV;
      if (vr && vr.basis !== 'unknown' && !spec?.pins.some((x) => x.role !== 'signal' && x.volts !== undefined && volts(x.volts) === vin) && ((vr.max !== undefined && Math.max(fed, topOf(input) ?? fed) > vr.max) || (vr.min !== undefined && fed < vr.min)))
        push({ rule: 'supply.range', severity: 'error', refs: pr, title: `${r.partRef} input is out of range`, explain: `${other ? 'The wired supply' : input.name} is ${v2(fed)}${(topOf(input) ?? 0) > fed ? `, and ${v2(topOf(input)!)} at its highest` : ''}. The regulator accepts ${vr.min ?? '?'} to ${vr.max ?? '?'} V.`, inputs: [{ label: 'Input range', value: `${vr.min ?? '?'} to ${vr.max ?? '?'} V`, basis: vr.basis }], action: 'Use a regulator rated for this input.' });
      if (r.conversion === 'none' && !near(fed, r.volts)) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `How ${r.name} is made is not set`, explain: `It goes from ${showV(vin)} to ${showV(vout)}, but the kind of converter is missing, so headroom and heat were not checked.`, action: 'Set the rail to linear or switching.' });
      if (how === 'switching') {
        const d = spec?.ratings.dropoutV; const need = d && d.basis !== 'unknown' ? (d.max ?? d.typ) : undefined;
        if (need !== undefined && vin - vout < volts(need)) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} would fall out of regulation`, explain: `This converter needs ${v2(need)} between input and output and gets ${showV((vin - vout) as MicroV)}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], calc: `${showV(vin)} − ${showV(vout)} < ${v2(need)}`, action: 'Raise the input voltage, or use a converter that can step up.' }); else if (need !== undefined) onGuess('regulator.headroom', r.partRef ?? r.name, 'The dropout voltage', d!.basis, pr);
        else if (vin > vout) note(assumed, 'regulator.headroom', r.partRef ?? r.name); else if (!stepsUp(doc.parts.find((p) => p.ref === r.partRef)?.name ?? '', spec)) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} only works with a step-up converter`, explain: `The input of ${showV(vin)} is not above the output of ${showV(vout)}, and nothing here says that this converter can step up.`, action: 'Check in the datasheet that it is a boost or buck-boost type.' });
      }
      if (how === 'linear') {
        const drop = vin - vout;
        const d = spec?.ratings.dropoutV;
        const need = d && d.basis !== 'unknown' ? (d.max ?? d.typ) : undefined;
        if (need !== undefined) openLow(input.partRef, r.volts, need); if (drop <= 0) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} cannot be made from ${input.name}`, explain: `A linear regulator only steps down. The input is ${showV(vin)} and the output is ${showV(vout)}.`, action: 'Use a higher input, or a boost converter.' });
        else if (need === undefined) push({ rule: 'regulator.headroom', severity: 'unknown', refs: pr, title: `${r.name} dropout is unknown`, explain: `There is ${showV(drop as MicroV)} between input and output. Whether that is enough depends on the regulator.`, action: 'Look up "dropout voltage" at your load current.' });
        else if (drop < volts(need)) push({ rule: 'regulator.headroom', severity: 'error', refs: pr, title: `${r.name} would fall out of regulation`, explain: `The regulator needs ${v2(need)} between input and output and gets ${showV(drop as MicroV)}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], calc: `${showV(vin)} − ${showV(vout)} = ${showV(drop as MicroV)} < ${v2(need)}`, action: 'Raise the input voltage or use a low-dropout part.' }); else if (lowest(input.partRef, vin) - vout < volts(need)) push(runsLow(r.name, lowest(input.partRef, vin) / 1e6, vout / 1e6, need, pr)); else onGuess('regulator.headroom', r.partRef ?? r.name, 'The dropout voltage', d!.basis, pr);
      }
      const loss = other && how === 'linear' ? ((Math.max(0, fed - r.volts) * asMa(b.peak) * 1000) as NonNullable<typeof b.lossPeak>) : b.lossPeak; const spare = how === 'switching' ? efficiency(r, lookup, doc) : null;
      if (loss !== null) { const who = r.partRef ?? r.name; warm.set(who, [...(warm.get(who) ?? []), { id: spec?.id, watts: asW(loss), linear: how === 'linear', calc: `(${showV(vin)} − ${showV(vout)}) × ${showMa(b.peak)} = ${showW(loss)}`, guesses: spare?.basis === 'assumption' ? [`${spare.pct} % converter efficiency`] : [], doubts: once([...b.guesses, ...(how === 'switching' ? lossy(who, doc, lookup, r) : []), ...[r, input].filter((x) => guess(x.basis) && !(x === input && other)).map((x) => ({ what: 'The voltage', who: x.name, ref: r.partRef ?? '' }))]), gaps: openLoads(b).length > 0, name: r.name, refs: pr }]); }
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
    /* Any output can be wired to a supply pin, not only one of a controller. What hangs on it counts together, also behind a fuse, a switch or another part. */
    if (net.kind === 'ground' || net.pins.some((p) => p.info?.role === 'power-out')) continue; const might = (p: NetPin) => val(lookup, p, 'gpioMaxMa', 'max')?.v ?? val(lookup, p, 'gpioMaxMa', 'typ')?.v ?? 0; const g = gpio[0] ?? net.pins.filter((p) => p.info?.role === 'signal' && p.info.dir !== 'in').sort((a, b) => Number(b.info!.dir === 'out') - Number(a.info!.dir === 'out') || might(b) - might(a))[0]; if (!g) continue;
    if (flow.spread(net).some((t) => t.how === 'full' && t.net.kind !== 'ground' && flow.supplies(t.net).some((x) => x.real))) continue; const fed = eatersOf(net, flow, lookup).filter((e) => e.pin.ref !== g.ref && e.pin.info?.role === 'power-in').filter((e, k, l) => l.findIndex((x) => x.pin.ref === e.pin.ref) === k); if (!fed.length) continue; look('gpio.load');
    const hardMax = val(lookup, g, 'gpioMaxMa', 'max'); const lim = hardMax ?? val(lookup, g, 'gpioMaxMa', 'typ'); if (lim && !hardMax) note(assumed, 'gpio.load', g.ref); const seen = new Set([g.ref, ...fed.map((e) => e.pin.ref)]); const level = levelOf(g, false)?.v ?? 3.3; const blank = new Set<string>(); const usual = new Set<string>(); let sum = 0; const rows: Input[] = []; const doubts: Doubt[] = guess(levelOf(g, false)?.basis) ? [{ what: 'The output voltage', who: `${g.ref} ${g.pin}`, ref: g.ref }] : [];
    for (const { pin: p } of fed) { const c = partCurrent(p.part, lookup); if (c.peak === null) blank.add(p.ref); else { if (!c.peakKnown) usual.add(p.ref); sum += asMa(c.peak) * p.part.qty; rows.push({ label: `${p.ref} peak`, value: `${p.part.qty > 1 ? `${p.part.qty} × ` : ''}${showMa(c.peak)}`, basis: c.basis }); } const far = behind(p.ref, level, doc, lookup, flow, seen); const own = given(p.ref, flow); doubts.push(...far.guesses, ...own.guesses); sum += far.peak + own.ma; for (const r of [...far.unknown, ...driven(p.ref, flow, lookup)]) blank.add(r); for (const r of far.typOnly) usual.add(r); if (far.peak + own.ma >= 0.05) rows.push({ label: `Through ${p.ref}`, value: `${Number((far.peak + own.ma).toFixed(1))} mA`, basis: 'calculated' }); }
    const lights = loads.pins.get(key(g)); if (lights) { doubts.push(...lights.doubts); sum += lights.amps * 1000; rows.push({ label: lights.refs.slice(0, 4).join(', '), value: `${(lights.amps * 1000).toFixed(1)} mA`, basis: 'calculated' }); }
    const who = fed.map((e) => e.pin.ref); const many = who.length > 1; const list = who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who.at(-1)}` : who[0]!; const refs = [g.ref, ...who]; const connections = [...new Set([...cids(net), ...fed.flatMap((e) => (e.net === net ? [] : cids(e.net)))])]; const gaps = [...blank, ...usual];
    if (lim && sum > lim.v * 1.0001) push({ rule: 'gpio.load', severity: hardMax ? 'error' : 'warning', refs, connections, title: `${list} ${many ? 'ask' : 'asks'} ${g.ref} ${g.pin} for too much current`, explain: `The load can take ${Number(sum.toFixed(1))} mA${many ? ' together' : ''} and the pin ${hardMax ? 'is rated for' : 'typically manages'} ${lim.v} mA.`, inputs: [{ label: 'Pin limit', value: `${lim.v} mA`, basis: lim.basis }, ...rows], action: 'Feed it from a supply rail, and switch it with a transistor if it has to be switched.' });
    else if (gaps.length || !lim) push({ rule: 'gpio.load', severity: 'unknown', refs, connections, title: `Whether ${g.ref} ${g.pin} can power ${list} is unknown`, explain: !lim ? `The current limit of ${g.ref} ${g.pin} is not documented here.` : blank.size ? `No current figure is known for ${[...blank].join(', ')}, and a signal pin can only supply a few milliamps.` : `Only a usual current is known for ${[...usual].join(', ')}, and the peak can be higher.`, action: 'Feed the part from a supply rail instead.' }); else { onGuess('gpio.load', `${g.ref} ${g.pin}`, 'The current limit', lim.basis, refs, connections); rest('gpio.load', once(doubts), refs, connections); }
  }

  // Loads on the supply output of a board or module, when no rail describes that output
  const outputs = new Map<string, { ref: string; volts: number; pins: NetPin[]; conns: string[]; via: Set<string>; amps: number; by: Set<string>; open: Set<string>; when: string; doubts: Doubt[] }>();
  for (const net of nets) for (const o of net.pins) { const v = sourceOf(o); if (!v) continue; const k = `${o.ref}@${v.max}`; const x = outputs.get(k) ?? { ref: o.ref, volts: v.max, pins: [], conns: [], via: new Set<string>(), amps: 0, by: new Set<string>(), open: new Set<string>(), when: '', doubts: [] }; x.conns.push(...cids(net)); /* What hangs behind a fuse or a switch takes its current from here as well. */ for (const { pin: p, net: far, path } of net.kind === 'ground' ? [] : eatersOf(net, flow, lookup)) if (p.ref !== o.ref && !net.pins.some((q) => q.ref === p.ref && q.info?.role === 'power-out') && !x.pins.some((q) => q.ref === p.ref)) { x.pins.push(p); if (far !== net) { x.conns.push(...cids(far)); for (const q of path) x.via.add(q.ref); } } const plain = loads.supplies.get(net); if (plain && flow.supplies(net).find((s) => s.real)?.ref === o.ref) { x.amps += plain.amps; if (plain.amps > 1e-6) x.doubts.push(...plain.doubts); for (const r of plain.refs) x.by.add(r); for (const r of plain.open) x.open.add(r); x.conns.push(...plain.wires); x.when ||= plain.when; } outputs.set(k, x); }
  const hot = new Map<string, { loss: number; linear: boolean; parts: string[]; name: string; conns: string[]; calc: string[]; eff: number | null; doubts: Doubt[]; gaps: boolean; /** Several inputs with different voltages. */ either?: number[] }>();
  for (const o of outputs.values()) {
    const plain = o.amps * 1000; /* A pull-up takes next to nothing. */ const some = plain >= 1; o.conns = [...new Set(o.conns)]; if (!o.pins.length && !some && !o.open.size) continue; const lists = doc.rails.filter((r) => r.partRef === o.ref && near(r.volts, o.volts)); const listed = lists[0]; /* The rules about supplies in the list do the rest. Without a known supply in front they cannot say how hot it gets. */ const cold = !!listed && listed.source === 'regulator' && listed.conversion !== 'none' && doc.rails.some((r) => r.id === listed.inputRailId) && !looped.has(listed.id);
    const spec = lookup(partOf(o.ref)?.componentId); const r = spec?.ratings.outputMaxMa;
    // On a controller board the documented limit belongs to its own regulator, not to the 5 V pin that only passes USB power through.
    const typed = lists.flatMap((x) => (x.maxMa === undefined ? [] : [x.maxMa])); const cap = r && r.basis !== 'unknown' && !(isController(spec) && o.volts > 3.6) ? r.max ?? r.typ : typed.length ? Math.max(...typed) : undefined; const known = new Set([o.ref, ...o.pins.map((p) => p.ref)]); const eaters = o.pins.flatMap((p) => { const own = { ref: p.ref, c: partCurrent(p.part, lookup), qty: p.part.qty }; /* A regulator or a board hands current on, and all of it comes through this output. */ const far = behind(p.ref, o.volts, doc, lookup, flow, known); o.doubts.push(...far.guesses); for (const r of far.unknown) o.open.add(r); for (const r of driven(p.ref, flow, lookup)) if (!known.has(r)) o.open.add(r); const gives = given(p.ref, flow); o.doubts.push(...gives.guesses); const mA = (x: number) => Math.round(x * 1000) as NonNullable<typeof own.c.peak>; return [own, ...(gives.ma >= 0.5 ? [{ ref: gives.refs.join(', '), c: { typ: mA(gives.ma), peak: mA(gives.ma), peakKnown: true, basis: 'calculated' as const, from: `from pins of ${p.ref}` }, qty: 1 }] : []), ...(far.peak > 0 || far.typOnly.length ? [{ ref: far.refs.join(', '), c: { typ: mA(far.typ), peak: mA(far.peak), peakKnown: !far.typOnly.length, basis: 'calculated' as const, from: `through ${p.ref}` }, qty: 1 }] : [])]; });
    const blank = [...new Set([...eaters.filter((l) => l.c.peak === null).map((l) => l.ref), ...o.open])]; const usual = [...new Set(eaters.filter((l) => l.c.peak !== null && !l.c.peakKnown).map((l) => l.ref))].filter((x) => !blank.includes(x)); const sum = Math.max(eaters.reduce((t, l) => t + (l.c.peak === null ? 0 : asMa(l.c.peak) * l.qty), 0) + plain, ...lists.map((x) => peaks.get(x.id) ?? 0)); const refs = [...new Set([o.ref, ...eaters.flatMap((l) => l.ref.split(', ')), ...(some ? o.by : []), ...o.via])]; const names = [...eaters.map((l) => l.ref), ...(some ? [...o.by].filter((x) => !eaters.some((l) => l.ref === x)) : [])];
    const doubts = once([...o.doubts, ...lists.flatMap((x) => budgets.find((q) => q.rail.id === x.id)?.guesses ?? [])]);
    if (spec?.family === 'regulator' && !cold) { const ins = feeds(o.ref, true); const from = ins.at(-1) ?? 0; const part = works(o.ref, doc, lookup) ?? (listed && madeHow(listed, doc, lookup) === 'switching' ? efficiency(listed, lookup, doc).pct / 100 : null); const eff = part ?? (from <= o.volts ? DEFAULT_EFFICIENCY_PCT / 100 : null); const loss = eff !== null ? (sum / 1000) * o.volts * (1 / Math.min(1, eff) - 1) : (sum / 1000) * (from - o.volts);
      if (from > 0 && loss > 0) { const h = hot.get(o.ref) ?? { loss: 0, linear: eff === null, parts: [], name: o.ref, conns: [], calc: [], eff, doubts: [], gaps: false }; h.gaps ||= blank.length + usual.length > 0; h.doubts.push(...doubts, ...(eff === null ? [] : lossy(o.ref, doc, lookup, listed && madeHow(listed, doc, lookup) === 'switching' ? listed : undefined))); h.loss += loss; h.linear ||= eff === null; if (ins.length > 1) h.either = ins; h.conns.push(...o.conns, ...flow.netsOf(o.ref).filter((n) => n.kind !== 'ground').flatMap(cids)); h.calc.push(eff === null ? `(${v2(from)} − ${v2(o.volts)}) × ${Number(sum.toFixed(1))} mA` : `${v2(o.volts)} × ${Number(sum.toFixed(1))} mA × (1 ÷ ${Math.round(eff * 100)} % − 1)`); hot.set(o.ref, h); }
      else if (from > 0 && (blank.length || usual.length)) { look('regulator.heat'); skip('regulator.heat', o.ref); } for (const r of [...feedsOf(o.ref), ...o.pins.length ? shaky(netOf(o.pins[0]!)) : []]) note(assumed, 'regulator.headroom', r); if (from > o.volts && eff !== null && (!spec.ratings.dropoutV || spec.ratings.dropoutV.basis === 'unknown')) { look('regulator.headroom'); note(assumed, 'regulator.headroom', o.ref); }
      if (from > 0 && from <= o.volts + 1e-6 && !stepsUp(partOf(o.ref)?.name ?? '', spec)) push({ rule: 'regulator.headroom', severity: 'unknown', refs: [o.ref], connections: o.conns, title: `${o.ref} only works with a step-up converter`, explain: `Its input of ${v2(from)} is not above its output of ${v2(o.volts)}, and nothing here says that this converter can step up.`, action: 'Check in the datasheet that it is a boost or buck-boost type.' });
      if (from > o.volts && onlyUp(partOf(o.ref)?.name ?? '', spec)) push(tooHigh(o.ref, from, o.volts, [o.ref], o.conns)); if (from > o.volts && sum > 0 && part !== null && (unclear(partOf(o.ref)?.name ?? '', spec) || listed?.conversion === 'switching' && listed.efficiencyPct === undefined && share(partOf(o.ref)?.name ?? '', spec) === null)) push({ ...noWord(o.ref, from - o.volts, [o.ref], o.conns), ...(listed?.conversion === 'switching' ? {} : { explain: `The words on its record speak for a converter that switches and for a linear one. If it is linear, it has to turn ${v2(Number((from - o.volts).toFixed(3)))} times the whole current into heat, and it takes far more from its supply.` }) });
      if (from > o.volts && eff === null && sum > 0) { const d = spec.ratings.dropoutV; const need = d && d.basis !== 'unknown' ? d.max ?? d.typ : undefined; look('regulator.headroom'); if (need !== undefined) for (const x of flow.netsOf(o.ref).filter((n) => n.pins.some((q) => q.ref === o.ref && q.info?.role === 'power-in')).flatMap((n) => flow.fedBy(n))) openLow(x.ref, o.volts, need); if (need !== undefined && from - o.volts < need - 1e-6) push({ rule: 'regulator.headroom', severity: 'error', refs: [o.ref], connections: o.conns, title: `${o.ref} would fall out of regulation`, explain: `The regulator needs ${v2(need)} between input and output and gets ${v2(Number((from - o.volts).toFixed(3)))}.`, inputs: [{ label: 'Dropout', value: v2(need), basis: d!.basis }], action: 'Raise the input voltage or use a low-dropout part.' }); else if (need === undefined) push({ rule: 'regulator.headroom', severity: 'unknown', refs: [o.ref], connections: o.conns, title: `The dropout of ${o.ref} is unknown`, explain: `There is ${v2(Number((from - o.volts).toFixed(3)))} between its input and its output. Whether that is enough depends on the regulator.`, action: 'Look up "dropout voltage" at your load current.' }); else if (Math.min(from, ...flow.netsOf(o.ref).filter((n) => n.pins.some((q) => q.ref === o.ref && q.info?.role === 'power-in')).flatMap((n) => flow.fedBy(n)).map((x) => lowest(x.ref, volts(from)) / 1e6)) - o.volts < need - 1e-6) push(runsLow(o.ref, Math.min(from, ...flow.netsOf(o.ref).filter((n) => n.pins.some((q) => q.ref === o.ref && q.info?.role === 'power-in')).flatMap((n) => flow.fedBy(n)).map((x) => lowest(x.ref, volts(from)) / 1e6)), o.volts, need, [o.ref], o.conns)); else onGuess('regulator.headroom', o.ref, 'The dropout voltage', d!.basis, [o.ref], o.conns); } }
    const tooMuch = () => ({ rule: 'power.budget' as const, severity: 'error' as const, refs, connections: o.conns, title: `${o.ref} cannot feed everything on its ${v2(o.volts)} output`, explain: `The parts can ask for ${Number(sum.toFixed(1))} mA, and the output is rated for ${cap} mA.${some ? during(o.when) : ''}`, inputs: [{ label: 'Output rating', value: `${cap} mA`, basis: r && r.basis !== 'unknown' ? r.basis : listed?.limitBasis ?? listed?.basis ?? 'unknown' }], calc: `${[...eaters.filter((l) => l.c.peak !== null).map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${asMa(l.c.peak!)}`), ...(some ? [`${Number(plain.toFixed(1))}`] : [])].join(' + ')} = ${Number(sum.toFixed(1))} mA > ${cap} mA`, assumptions: ['All peaks happen at the same moment.'], action: 'Feed the larger parts from their own regulator.' });
    /* A supply in the list is judged above, with what the list says. What hangs on the real output is added up here once more, because a list can name one output twice, or leave a converter out. */ if (listed) { if (cap !== undefined && sum > cap && !lists.some((x) => !looped.has(x.id) && (peaks.get(x.id) ?? 0) > (railCapacity(x, doc, lookup) ?? Infinity))) push(tooMuch()); continue; }
    if (cap === undefined) { /* A part that the list puts on another source is wired to this one all the same. */ if (eaters.some((l) => { const q = railOf(l.ref); return !q || !!q.partRef && q.partRef !== o.ref; }) || (!eaters.length && plain > 20)) push({ rule: 'power.budget', severity: 'unknown', refs, connections: o.conns, title: `What ${o.ref} can deliver at ${v2(o.volts)} is unknown`, explain: `${names.join(', ')} ${names.length > 1 ? 'draw' : 'draws'} from it${sum ? `, up to ${Number(sum.toFixed(1))} mA` : ''}.`, action: 'Look up how much this output can supply, or feed the parts from a rail.' }); continue; }
    look('power.budget');
    if (sum > cap) push(tooMuch());
    else if (blank.length || usual.length) push({ rule: 'power.budget', severity: 'unknown', refs: [...blank, ...usual], connections: o.conns, title: `The load on ${o.ref} at ${v2(o.volts)} is incomplete`, explain: `${[blank.length ? `Nobody can say what ${blank.join(', ')} ${blank.length > 1 ? 'take' : 'takes'}` : '', usual.length ? `${blank.length ? 'only' : 'Only'} a typical current is known for ${usual.join(', ')}, and the peak can be higher` : ''].filter(Boolean).join(', and ')}. So this output was not cleared.`, action: 'Add the current from the datasheet, or measure it.' });
    else rest('power.budget', doubts, refs, o.conns); if (sum <= cap && !blank.length && !usual.length) onGuess('power.budget', o.ref, 'The output rating', r && r.basis !== 'unknown' && cap === (r.max ?? r.typ) ? r.basis : undefined, refs, o.conns);
  }

  /* One part has one temperature, whatever the number of its outputs. */ for (const ref of new Set([...warm.keys(), ...hot.keys()])) { const l = warm.get(ref) ?? []; const h = hot.get(ref); const guesses = h && h.eff !== null && !share('', lookup(partOf(ref)?.componentId)) ? [`${Math.round(h.eff * 100)} % converter efficiency`] : [];
    if (l.length === 1 && !h) { const x = l[0]!; heat(ref, x.id, x.watts, x.linear, x.calc, x.guesses, x.doubts, x.gaps, undefined, x.name, x.refs); continue; } const watts = l.reduce((t, x) => t + x.watts, h?.loss ?? 0); if (h?.either) { push({ rule: 'regulator.heat', severity: 'unknown', refs: [ref], connections: [...new Set(h.conns)], title: `The heat of ${ref} is unknown`, explain: `It has several supply inputs, with ${h.either.map(v2).join(' and ')}, and nothing on record says which one its output is made from.${watts > 0 ? ` With the highest one it is ${si(watts, 'W')}.` : ''}`, action: 'Say in the list of supplies which one feeds it.' }); continue; }
    heat(ref, partOf(ref)?.componentId, watts, l.some((x) => x.linear) || !!h?.linear, `${[...l.map((x) => x.calc.split(' = ')[0]), ...(h?.calc ?? [])].join(' + ')} = ${si(watts, 'W')}`, [...new Set([...l.flatMap((x) => x.guesses), ...guesses])], once([...l.flatMap((x) => x.doubts), ...(h?.doubts ?? [])]), l.some((x) => x.gaps) || !!h?.gaps, h ? [...new Set(h.conns)] : undefined); }

  /** An LED whose current comes from the calculation of the whole circuit around it. */
  const over = (ref: string, spec: CatalogPart, pins: NetPin[], lit: Lit, conns: string[]) => {
    const ma = lit.amps * 1000; look('led.current'); if (lit.rough) skip('led.current', ref);
    for (const l of [{ who: ref, what: 'the LED', r: spec.ratings.forwardMa }, ...pins.map((g) => ({ who: `${g.ref} ${g.pin}`, what: 'the pin', r: g.spec?.ratings.gpioMaxMa }))]) {
      const m = l.r && l.r.basis !== 'unknown' ? l.r.max ?? l.r.typ : undefined; const typical = m !== undefined && l.r!.max === undefined; if (typical) note(assumed, 'led.current', l.who.split(' ')[0]!);
      if (m === undefined) push({ rule: 'led.current', severity: 'unknown', refs: [ref], connections: conns, title: `What ${l.who} can take is unknown`, explain: `About ${ma.toFixed(1)} mA would flow, and the limit of ${l.what} is not documented here.`, action: 'Look up the limit in the datasheet.' });
      else if (ma > m * 1.0001 && l.who === ref) push({ rule: 'led.current', severity: typical ? 'warning' : 'error', refs: lit.refs, connections: conns, title: `Too much current through ${ref}`, explain: `About ${ma.toFixed(1)} mA would flow, and the LED ${typical ? 'typically manages' : 'is rated for'} ${m} mA.${during(lit.when)}`, inputs: [{ label: 'Limit', value: `${m} mA`, basis: l.r!.basis }], assumptions: ['The driver reaches its full supply voltage.', 'All ways that the current can take count together.'], action: 'Use a larger resistance on the way to it.' }); else if (ma <= m) { onGuess('led.current', l.who, 'The current limit', l.r!.basis, [ref], conns); rest('led.current', lit.doubts, [ref], conns); }
    }
  };

  // LEDs: something must limit the current, and it must be in the path, not beside it.
  const hard = (n: Net) => n.pins.some((x) => x.info && x.info.role !== 'passive' && x.info.role !== 'nc');
  /** Whether every way from the source through this light and back meets a resistor somewhere, also behind other lights. One that lies beside the light does not count. */ const inString = (ref: string, a: Net, k: Net): boolean => { const open = (from: Net, /** A light lets current through one way only. */ side: RegExp): Set<Net> => { const seen = new Set([from]); const ends = new Set<Net>(); const q = [from]; while (q.length) { const n = q.shift()!; if (hard(n) || n.kind === 'ground' || n.pins.some((x) => x.ref !== ref && !(x.spec && ['led', 'button', 'passive'].includes(x.spec.family)))) { ends.add(n); continue; } for (const x of n.pins) if (x.ref !== ref && !isResistor(x) && (x.spec?.family !== 'led' || side.test(x.pin))) for (const m of nets) if (!seen.has(m) && m.pins.some((y) => y.ref === x.ref)) { seen.add(m); q.push(m); } } return ends; }; return !open(a, CATHODE).size || !open(k, ANODE).size; };
  for (const p of active) {
    if (lookup(p.componentId)?.family !== 'led') continue;
    const mine = nets.filter((n) => n.pins.some((x) => x.ref === p.ref)); if (!mine.length) { skip('led.resistor', p.ref); continue; }
    const at = (name: RegExp) => mine.filter((n) => n.pins.some((x) => x.ref === p.ref && name.test(x.pin))); const [as, ks] = [at(ANODE), at(CATHODE)]; const [a, k] = [as[0], ks[0]];
    if (mine.length !== 2 || as.length !== 1 || ks.length !== 1 || !a || !k || a === k) { skip('led.resistor', p.ref); skip('led.current', p.ref); if (mine.length > 1) push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: mine.flatMap(cids), title: `The current through ${p.ref} is unknown`, explain: `Which way it takes through ${[...new Set(mine.flatMap((n) => n.pins.filter((x) => x.ref === p.ref).map((x) => x.pin)))].slice(0, 6).join(', ')} cannot be read from the names of these pins, so nothing was calculated.`, action: 'Give each of its lights a resistor of its own, and compare the pins with its datasheet.' }); continue; }
    look('led.resistor'); look('part.polarity');
    const series = [a, k].filter((n) => !hard(n)).flatMap((n) => n.pins.filter((x) => x.ref !== p.ref && isResistor(x)).map((x) => ({ r: x, near: n, far: otherEnd(x, n) }))).filter((x) => x.far !== a && x.far !== k);
    const conns = mine.flatMap(cids); /* The whole circuit around it, with every way that current can take. */ const lit = loads.leds.get(p.ref); const known = !!lit && !lit.open.length && lit.amps > 1e-6; const ledWires = [...new Set([...conns, ...(lit?.wires ?? [])])];
    /* Outputs that set a current instead of a voltage. They count when nothing else can feed this end of the light. */ const own = builtIn(lookup(p.componentId)); const setBy = (n: Net): { pins: NetPin[]; ma: number } | null => { const l = n.pins.filter((x) => x.ref !== p.ref && x.info?.role !== 'nc'); const s = l.filter((x) => setsCurrent(x) !== undefined); return s.length && l.every((x) => s.includes(x) || (x.info?.role === 'signal' && x.info.dir === 'in') || x.spec?.family === 'led') ? { pins: s, ma: s.reduce((m, x) => m + setsCurrent(x)!, 0) } : null; }; /* The lights were calculated without such outputs. Current that flows all the same comes from another place, and the output does not limit that. */ const besides = !!lit && lit.besides > 1e-6; const drive = besides ? null : setBy(a) ?? setBy(k);
    if (drive) { const src = [...new Set(drive.pins.map((x) => x.ref))]; const name = drive.pins.map((x) => `${x.ref} ${x.pin}`).join(' and '); const m = lookup(p.componentId)!.ratings.forwardMa; const most = m && m.basis !== 'unknown' ? m.max : undefined; look('led.current');
      push({ rule: 'led.resistor', severity: 'info', refs: [p.ref, ...src], connections: ledWires, title: `${name} ${drive.pins.length > 1 ? 'set' : 'sets'} the current through ${p.ref}`, explain: `The record says that ${drive.pins.length > 1 ? 'these outputs let' : 'this output lets'} at most ${drive.ma} mA through, so no resistor is needed for that.`, action: 'Compare the current that the driver is set to with its datasheet.' }); if (drive.pins.some((x) => x.spec?.pinsBasis === 'reported')) push({ rule: 'led.resistor', severity: 'unknown', refs: [p.ref, ...src], connections: ledWires, title: `That ${name} ${drive.pins.length > 1 ? 'set' : 'sets'} the current is not confirmed`, explain: 'It stands in a record whose pins nobody has compared with the datasheet. Without this limit the LED needs a resistor.', action: 'Compare the pins with the datasheet of the driver.' });
      if (most === undefined) push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: ledWires, title: `What ${p.ref} can take is unknown`, explain: `Up to ${drive.ma} mA can flow, and the limit of the LED is not documented here.`, action: 'Look up the limit in the datasheet.' }); else if (drive.ma > most) push({ rule: 'led.current', severity: 'error', refs: [p.ref, ...src], connections: ledWires, title: `Too much current through ${p.ref}`, explain: `${name} can give up to ${drive.ma} mA, and the LED is rated for ${most} mA.`, inputs: [{ label: 'Limit', value: `${most} mA`, basis: m!.basis }], action: 'Use a driver with a lower current, or an LED that takes more.' }); continue; }
    /* Outputs whose record says neither a voltage nor a current. A supply, a ground and a pin of a controller are none of them, and next to one of those a silent output changes nothing. */ const mute = [a, k].flatMap((n) => (n.kind === 'ground' || fixed(n) !== undefined || n.pins.some((x) => x.ref !== p.ref && (isController(x.spec) || x.info?.role === 'power-out')) ? [] : n.pins.filter((x) => x.ref !== p.ref && !['led', 'button', 'passive', 'connector'].includes(x.spec?.family ?? '') && (!x.info || (x.info.role === 'signal' && x.info.dir !== 'in' && !(x.spec?.ratings.logicV && x.spec.ratings.logicV.basis !== 'unknown'))))));
    if (own && !series.length && known && !lit!.bare) { over(p.ref, lookup(p.componentId)!, [], lit!, ledWires); continue; }
    if (lit?.bare ? series.length > 0 : !series.length && known) { if (lit!.bare) { push({ rule: 'led.resistor', severity: lit!.open.length ? 'warning' : 'error', refs: lit!.refs, connections: ledWires, title: `Nothing limits the current through ${p.ref}`, explain: `There is a way around the resistor.${during(lit!.when)} An LED does not limit its own current and burns out.`, action: 'Put the resistor where all of the current has to pass it.' }); continue; } }
    else if (!series.length && lit && !lit.open.length && !lit.rough && lit.amps <= 1e-6 && inString(p.ref, a, k)) { push({ rule: 'led.current', severity: 'warning', refs: [p.ref], connections: conns, title: `${p.ref} will not light`, explain: 'There is a resistor in this string, and no current comes through in any position of the buttons.', action: 'Use a higher supply, fewer lights in a row, or look at what is wired next to it.' }); continue; }
    else if (!series.length && own) { push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: ledWires, title: `The current through ${p.ref} is unknown`, explain: `Its record names a resistor of ${own} Ω inside it, but what drives it or its forward voltage is not known.`, action: 'Fill in the missing value.' }); continue; }
    /* Whether something in front of it limits the current cannot be said when its record is silent. That is no permission. */ else if (!series.length && mute.length) { const who = mute.map((x) => `${x.ref} ${x.pin}`).slice(0, 4).join(', '); push({ rule: 'led.resistor', severity: 'warning', refs: [p.ref], connections: ledWires, title: `Nothing on record limits the current through ${p.ref}`, explain: `There is no resistor in its path, and the record of ${who} does not say whether it limits the current. If it does not, the LED burns out and can take the output with it.`, action: 'Look in the datasheet for a constant-current output. Without one, put a resistor in series.' }); continue; }
    else if (!series.length) { push({ rule: 'led.resistor', severity: 'error', refs: [p.ref], connections: ledWires, title: `${p.ref} has no series resistor`, explain: `An LED does not limit its own current. Straight across a pin or supply it burns out, and can take the pin with it.${[a, k].some((n) => n.pins.some((x) => isResistor(x))) ? ' The resistor here sits beside the LED, not in its path.' : ''}`, action: 'Add a resistor in series. For a red LED at 3.3 V, 330 Ω gives roughly 4 mA.' }); continue; }
    const spec = lookup(p.componentId)!; const one = series[0]; if (!one) { over(p.ref, spec, [], lit!, ledWires); continue; } /* The wire on the far side of the resistor carries the same current. */ const all = [...new Set([...ledWires, ...wires.filter((c) => c.from.ref === one.r.ref || c.to.ref === one.r.ref).map((c) => c.id)])]; const high = one.near === a ? one.far : a; const low = one.near === k ? one.far : k; if (!high || !low) { if (known) over(p.ref, spec, [], lit!, ledWires); else skip('led.current', p.ref); continue; }
    const pins = [high, low].flatMap((n) => n.pins.filter((x) => isController(x.spec) && x.info?.role === 'signal'));
    for (const g of pins) if (g.info!.dir === 'in') push({ rule: 'pin.direction', severity: 'error', refs: [g.ref, p.ref], connections: all, title: `${g.ref} ${g.pin} cannot drive ${p.ref}`, explain: 'This pin is an input only. It has no output driver.', action: 'Use a pin that can be an output.' });
    /* A resistor to ground beside the light is not the one in its path. The calculated current knows better. */ if (known && high.kind === 'ground') { over(p.ref, spec, pins, lit!, ledWires); continue; }
    if (high.kind === 'ground' && low.kind !== 'ground') { push({ rule: 'part.polarity', severity: 'warning', refs: [p.ref], connections: all, title: `${p.ref} is the wrong way round`, explain: 'Its anode goes to ground, so it cannot light. Reversed LEDs also tolerate only a few volts.', action: 'Swap A and K.' }); continue; }
    const vh = highest(high); const vl = low.kind === 'ground' || pins.some((x) => low.pins.includes(x)) ? 0 : fixed(low); const f = spec.ratings.forwardV; const vf = f && f.basis !== 'unknown' ? f.min ?? f.typ : undefined; const ohm = ohmsOf(one.r);
    /* The short calculation is right only when all of the current takes this one way. */ const short = vh === undefined || vl === undefined || vf === undefined || !ohm ? undefined : (vh - vl - vf) / ohm; if (known && (short === undefined || lit!.amps > Math.max(0, short) * 1.02 + 1e-5 || lit!.amps < short * 0.9 || series.length > 1)) { over(p.ref, spec, pins, lit!, ledWires); continue; }
    if (lit && !lit.open.length && !lit.rough && lit.amps <= 1e-6 && short !== undefined && short > 0) { look('led.current'); push({ rule: 'led.current', severity: 'warning', refs: [p.ref], connections: all, title: `${p.ref} will not light`, explain: 'Something beside it takes the current, so the voltage across it stays below what it needs.', action: 'Look at what is wired next to this LED.' }); continue; }
    if (lit?.open.length && short !== undefined && lit.refs.length < 2 && lit.amps <= 1e-6) skip('led.current', p.ref); if (lit?.rough && !known) skip('led.current', p.ref);
    if (vh === undefined || vl === undefined || vf === undefined || !ohm) { push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: all, title: `The current through ${p.ref} is unknown`, explain: `${vf === undefined ? 'The forward voltage of the LED' : !ohm ? `The value of ${one.r.ref}` : 'The voltage that drives it'} is not known.`, action: 'Fill in the missing value.' }); continue; }
    look('led.current'); const ma = ((vh - vl - vf) / ohm) * 1000; const calc = `(${v2(vh)} − ${v2(vf)}) ÷ ${ohm} Ω = ${ma.toFixed(1)} mA`; const lims = [{ who: p.ref, what: 'the LED', r: spec.ratings.forwardMa }, ...pins.map((g) => ({ who: `${g.ref} ${g.pin}`, what: 'the pin', r: g.spec?.ratings.gpioMaxMa }))];
    if (ma <= 0) push({ rule: 'led.current', severity: 'warning', refs: [p.ref], connections: all, title: `${p.ref} will not light`, explain: `It needs ${v2(vf)} and only ${v2(vh - vl)} is available.`, action: 'Use a higher supply or an LED with a lower forward voltage.' });
    else for (const l of lims) { const m = l.r && l.r.basis !== 'unknown' ? l.r.max ?? l.r.typ : undefined; const typical = m !== undefined && l.r!.max === undefined; if (typical) note(assumed, 'led.current', l.who.split(' ')[0]!); if (m === undefined) push({ rule: 'led.current', severity: 'unknown', refs: [p.ref], connections: all, title: `What ${l.who} can take is unknown`, explain: `About ${ma.toFixed(1)} mA would flow, and the limit of ${l.what} is not documented here.`, calc, action: 'Look up the limit in the datasheet.' }); else if (ma > m) push({ rule: 'led.current', severity: typical ? 'warning' : 'error', refs: [p.ref, one.r.ref], connections: all, title: `Too much current through ${l.who}`, explain: `About ${ma.toFixed(1)} mA would flow, and ${l.what} ${typical ? 'typically manages' : 'is rated for'} ${m} mA.`, inputs: [{ label: 'Limit', value: `${m} mA`, basis: l.r!.basis }], calc, assumptions: ['The driver reaches its full supply voltage.', 'The LED sits at its typical forward voltage.'], action: `Use at least ${Math.ceil((vh - vl - vf) / (m / 1000) / 10) * 10} Ω for ${one.r.ref}.` }); else { onGuess('led.current', l.who, 'The current limit', l.r!.basis, [p.ref], all); rest('led.current', once([...(lit?.doubts ?? []), ...flow.doubts([p.ref, one.r.ref])]), [p.ref], all); } }
  }

  // One pin with several lights, and a pin that a button joins with something else
  for (const l of loads.pins.values()) {
    if (l.sets) continue; /* It lets no more through than its record says. */ const g = l.pin; const r = g.spec?.ratings.gpioMaxMa; const m = r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined; const ma = l.amps * 1000;
    if (m === undefined) { if (ma > 1 && !out.some((f) => f.rule === 'led.current' && f.title === `What ${g.ref} ${g.pin} can take is unknown`)) push({ rule: 'gpio.load', severity: 'unknown', refs: [g.ref, ...l.refs], connections: l.wires, title: `Whether ${g.ref} ${g.pin} can carry this current is unknown`, explain: `${l.refs.join(', ')} ${l.refs.length > 1 ? 'ask' : 'asks'} for about ${ma.toFixed(1)} mA, and the current limit of this pin is not documented here.${during(l.when)}`, action: 'Look up how much current this output can give, or use a larger resistance.' }); continue; } look('gpio.load'); if (ma <= m * 1.0001) { onGuess('gpio.load', `${g.ref} ${g.pin}`, 'The current limit', r!.basis, [g.ref, ...l.refs], l.wires); rest('gpio.load', l.doubts, [g.ref, ...l.refs], l.wires); } if (ma <= m * 1.0001 || (l.refs.filter((x) => loads.leds.has(x)).length < 2 && out.some((f) => f.rule === 'led.current' && f.title === `Too much current through ${g.ref} ${g.pin}`))) continue; const typical = r!.max === undefined;
    push({ rule: 'gpio.load', severity: typical ? 'warning' : 'error', refs: [g.ref, ...l.refs], connections: l.wires, title: `${g.ref} ${g.pin} has to carry too much current`, explain: `Together ${l.refs.join(', ')} ask for about ${ma.toFixed(1)} mA, and the pin ${typical ? 'typically manages' : 'is rated for'} ${m} mA.${during(l.when)}`, inputs: [{ label: 'Pin limit', value: `${m} mA`, basis: r!.basis }], action: 'Use larger resistors, fewer lights on this pin, or a transistor.' });
  }
  for (const m of loads.meets) { const [a, b] = m.pins.map((p) => `${p.ref} ${p.pin}`) as [string, string]; push({ rule: 'output.path', severity: 'unknown', refs: [...new Set([...m.pins.map((p) => p.ref), ...m.refs])], connections: m.wires, title: `Whether ${a} and ${b} both drive is unknown`, explain: `Both can be outputs, and only ${m.refs.join(' and ')} ${m.refs.length > 1 ? 'stand' : 'stands'} between them. If one is high while the other is low, about ${m.amps > 30 ? 'as much as they can give' : `${(m.amps * 1000).toFixed(0)} mA`} would flow, and ${Number((m.limit * 1000).toFixed(1))} mA is the most for one of them.`, action: 'Set one of them up as an input in the firmware, or put a larger resistor between them.' }); }
  for (const s of loads.shorts) if (!s.sure) push({ rule: 'output.path', severity: 'unknown', refs: [s.pin.ref, ...s.by], connections: s.wires, title: `Whether ${s.pin.ref} ${s.pin.pin} is only read here is unknown`, explain: `This pin can be an output, and a light hangs on it. As an output it would be shorted when ${s.by.join(' or ')} closes. As an input it is fine.`, action: 'Set it up as an input in the firmware, or put a resistor of about 1 kΩ between the pin and the button.' }); else if (s.pin.info?.dir !== 'out') push({ rule: 'output.path', severity: 'warning', refs: [s.pin.ref, ...s.by], connections: s.wires, title: `${s.by.join(' and ')} can short the output ${s.pin.ref} ${s.pin.pin}`, explain: `This pin has to drive something here, so it is an output. When ${s.by.join(' or ')} closes, nothing limits its current.`, action: 'Put the button on a pin of its own, or a resistor in series with it.' });

  // Resistors: what they put on a pin, and how hot they get
  const seenR = new Set<string>(); const across = (w: number, ohm: number) => Number(Math.sqrt(w * ohm).toFixed(3));
  for (const [ref, h] of loads.heat) {
    const part = partOf(ref)!; const r = lookup(part.componentId)?.ratings.powerW; const m = r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined; const pins = nets.filter((n) => n.pins.some((p) => p.ref === ref)); if (pins.length === 2 && pins.every((n) => fixed(n) !== undefined)) continue;
    if (m === undefined) { if (h.watts > 0.05) push({ rule: 'resistor.power', severity: 'unknown', refs: [ref], connections: h.wires, title: `Whether ${ref} can take the heat is unknown`, explain: `It turns ${si(h.watts, 'W')} into heat, and its power rating is not documented here.${during(h.when)}`, action: 'Look up the power rating.' }); continue; }
    look('resistor.power'); if (h.watts > m * 1.0001) push({ rule: 'resistor.power', severity: 'error', refs: [ref], connections: h.wires, title: `${ref} would burn`, explain: `${v2(Number(h.volts.toFixed(2)))} across it and ${(h.amps * 1000).toFixed(0)} mA make ${si(h.watts, 'W')} of heat. The part is rated for ${m} W.${during(h.when)}`, inputs: [{ label: 'Power rating', value: `${m} W`, basis: r!.basis }], calc: `${v2(Number(h.volts.toFixed(2)))} × ${(h.amps * 1000).toFixed(0)} mA = ${si(h.watts, 'W')}`, action: 'Use a much larger resistance.' }); else { if (h.watts > 0.05) onGuess('resistor.power', ref, 'The power rating', r!.basis, [ref], h.wires); rest('resistor.power', h.doubts, [ref], h.wires); }
  }
  for (const net of nets) {
    const rs = net.pins.filter(isResistor);
    for (const x of rs) {
      const far = otherEnd(x, net); if (!far || seenR.has(x.ref)) continue; const va = fixed(net); const vb = fixed(far); if (va === undefined || vb === undefined) continue;
      seenR.add(x.ref); const ohm = oneOhm(x); if (!ohm) { skip('resistor.power', x.ref); continue; }
      const hot = loads.heat.get(x.ref); const w = Math.max((va - vb) ** 2 / ohm, hot?.watts ?? 0); const where = [...new Set([...[...net.connections, ...far.connections].filter((c) => c.from.ref === x.ref || c.to.ref === x.ref).map((c) => c.id), ...(hot?.wires ?? [])])]; const r = x.spec!.ratings.powerW; const m = r && r.basis !== 'unknown' ? r.max ?? r.typ : undefined;
      if (m === undefined) { if (w > 0.05) push({ rule: 'resistor.power', severity: 'unknown', refs: [x.ref], connections: where, title: `Whether ${x.ref} can take the heat is unknown`, explain: `It turns ${si(w, 'W')} into heat, and its power rating is not documented here.`, action: 'Look up the power rating.' }); else { look('resistor.power'); rest('resistor.power', once([...doubtsOf(x), ...(hot?.doubts ?? [])]), [x.ref], where); } continue; }
      look('resistor.power'); if (w > m) push({ rule: 'resistor.power', severity: 'error', refs: [x.ref], connections: where, title: `${x.ref} would burn`, explain: `${v2(across(w, ohm))} across ${si(ohm, 'Ω')} makes ${si(w, 'W')} of heat. The part is rated for ${m} W.`, inputs: [{ label: 'Power rating', value: `${m} W`, basis: r!.basis }], calc: `${v2(across(w, ohm))}² ÷ ${si(ohm, 'Ω')} = ${si(w, 'W')}`, action: 'Use a much larger resistance.' }); else { if (w > 0.05) onGuess('resistor.power', x.ref, 'The power rating', r!.basis, [x.ref], where); rest('resistor.power', once([...doubtsOf(x), ...(hot?.doubts ?? [])]), [x.ref], where); }
    }
    if (net.kind !== 'signal') continue; const sig = net.pins.filter((p) => p.info?.role === 'signal'); if (!rs.length || !sig.length) continue;
    /* A resistor that leads on to further parts makes a divider with them. Its far end has no voltage of its own, so voltage.path works out the whole of it. */ if (rs.some((x) => { const far = otherEnd(x, net); return !!far && (highest(far) === undefined || fixed(far) === undefined && far.connections.some((c) => c.signal === 'analog')) && !!ohmsOf(x) && onlyResistors(far, net); }) && rs.every((x) => ohmsOf(x))) { /* What the divider leaves is worked out there. Whether a pin without a limit on record can take it, nobody knows. */ for (const p of sig) if (!val(lookup, p, 'ioMaxV', 'max') && !levelOf(p, false)) note(assumed, 'pull.voltage', p.ref); continue; }
    const pulls = rs.map((x) => { const far = otherEnd(x, net); return { x, v: highest(far), ohm: ohmsOf(x) }; }).filter((q) => q.v !== undefined); if (!pulls.length) continue;
    const up = Math.max(...pulls.map((q) => q.v!)); const divided = pulls.length > 1 && pulls.some((q) => q.v !== up); const full = pulls.every((q) => q.ohm);
    const v = !divided ? up : full ? pulls.reduce((t, q) => t + q.v! / q.ohm!, 0) / pulls.reduce((t, q) => t + 1 / q.ohm!, 0) : undefined;
    for (const p of sig) {
      const tol = val(lookup, p, 'ioMaxV', 'max'); const lv = levelOf(p, false); const lim = tol?.v ?? (lv ? lv.v + 0.3 : undefined);
      if (v === undefined || lim === undefined) { if (up > (lim ?? 0)) push({ rule: 'pull.voltage', severity: 'unknown', refs: [p.ref], connections: cids(net), title: `The resting voltage of ${p.ref} ${p.pin} is not cleared`, explain: v === undefined ? 'A resistor value is missing, so the divider cannot be worked out.' : `Resistors put ${v2(v)} on it, and its input limit is not documented here.`, action: 'Fill in the missing value.' }); continue; }
      look('pull.voltage'); if (weak(p)) note(assumed, 'pull.voltage', p.ref); for (const q of pulls) for (const x of shaky(otherEnd(q.x, net))) note(assumed, 'pull.voltage', x); weigh('pull.voltage', p.ref, (tol ?? lv)?.basis); if (divided) for (const q of pulls) for (const d of doubtsOf(q.x)) note(assumed, 'pull.voltage', d.ref);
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
      const vb = fixed(b.n); for (const x of [...shaky(a.n), ...shaky(b.n), ...b.n.pins.filter((q) => weak(q) || q.info?.role === 'signal' && q.info.dir !== 'out' && (!levelOf(q, false) || guess(levelOf(q, false)!.basis))).map((q) => q.ref)]) note(assumed, 'switch.path', x);
      if (vb !== undefined && !near(va, vb)) { told.add(k); push({ rule: 'switch.path', severity: 'error', refs: [p.ref], connections: conns, title: `${p.ref} shorts ${v2(va)} to ${vb === 0 ? 'ground' : v2(vb)} when pressed`, explain: 'Nothing limits the current while the contact is closed.', action: 'Put the switch between a GPIO pin and ground, with a pull-up.' }); continue; }
      for (const q of b.n.pins) { const high = q.info?.role === 'signal' && q.info.dir !== 'out' && va > 0 && !told.has(k) ? val(lookup, q, 'logicV', 'typ') : undefined; if (high && volts(va) < (mulDiv(volts(high.v), 7, 10) as MicroV)) { told.add(k); push({ rule: 'switch.path', severity: 'warning', refs: [p.ref, q.ref], connections: conns, title: `Pressing ${p.ref} may not be enough for ${q.ref} ${q.pin}`, explain: `It gives ${v2(va)}. An input that works at ${v2(high.v)} usually wants 70 % of that to read a 1.${q.info!.dir === 'io' ? ` If the program ever makes the pin an output, it pushes ${v2(high.v)} into the supply of ${v2(va)}.` : ''}`, inputs: [{ label: `${q.ref} logic level`, value: v2(high.v), basis: high.basis }], calc: `${v2(va)} < 0.7 × ${v2(high.v)}`, assumptions: ['The input has a standard CMOS threshold. TTL-compatible inputs accept less.'], action: 'Lead the switch to the supply that the part itself works with.' }); }
        if (q.info?.role !== 'signal') continue; const tol = val(lookup, q, 'ioMaxV', 'max') ?? val(lookup, q, 'logicV', 'typ'); if (tol && volts(va) > volts(tol.v)) { told.add(k); push({ rule: 'switch.path', severity: 'error', refs: [p.ref, q.ref], connections: conns, title: `Pressing ${p.ref} puts ${v2(va)} on ${q.ref} ${q.pin}`, explain: `The pin takes ${v2(tol.v)} at most.`, inputs: [{ label: `${q.ref} tolerates up to`, value: v2(tol.v), basis: tol.basis }], calc: `${v2(va)} > ${v2(tol.v)}`, action: 'Connect the switch to ground instead, and use a pull-up to the supply of the pin.' }); } }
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
    /* "clock" and "data" name a line of the bus on a device only. On a controller they are something else: a clock output, or the pins for debugging. */ const able = (p: NetPin) => p.info!.fns.some((f) => want.test(f) && !(isController(p.spec) && (f === 'clock' || f === 'data'))) || canRoute(p.spec, p.info!, kinds[0]!); const pins = net.pins.filter((p) => p.info?.role === 'signal' && p.info.fns.length > 0 && p.spec?.family !== 'level-shifter' && !(kinds[0] === 'pwm' && p.info.dir === 'in')); if (pins.length) look('pin.function', pins.length);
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
      const r = s.kind === 'resistor' ? oneOhm(there[0]!) : undefined; if (r !== undefined && ((s.min !== undefined && r < s.min) || (s.min === undefined && s.typ !== undefined && (r > s.typ * 2.5 || r < s.typ / 2.5)))) push({ rule: 'part.support', severity: s.min !== undefined ? 'warning' : 'info', refs: [there[0]!.ref, p.ref], pins: [{ ref: p.ref, pin }], title: `${there[0]!.ref} is ${si(r, 'Ω')}, the document of ${p.ref} says ${s.min !== undefined ? 'at least' : 'about'} ${si((s.min ?? s.typ)!, 'Ω')}`, explain: s.says, inputs: quote, action: 'Compare the value with the document.' });
    }
  }

  // Two plain pins, and nothing says which of them is the supply: motors, buzzers, lamps. The wires say what stands between them.
  for (const p of active) {
    const spec = lookup(p.componentId); const r = spec?.ratings.supplyV; if (!spec || !r || r.basis === 'unknown' || ['passive', 'connector', 'button', 'encoder', 'led'].includes(spec.family) || pinsOf(p, lookup).pins.some((x) => x.role === 'power-in') || out.some((f) => f.rule === 'supply.range' && f.refs.length === 1 && f.refs[0] === p.ref)) continue;
    const ends = nets.filter((n) => n.pins.some((x) => x.ref === p.ref && (x.info?.role === 'passive' || x.info?.role === 'ground'))); if (ends.length < 2) continue; const at = ends.map((n) => { if (n.kind === 'ground') return 0; const s = flow.fedBy(n).filter((x) => x.real).map((x) => x.v); return s.length ? s.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)) : flow.spread(n).some((t) => t.how === 'full' && t.net.kind === 'ground') ? 0 : undefined; }); const known = at.filter((x): x is number => x !== undefined); if (!known.some((x) => x !== 0)) continue;
    /* A side that nobody describes, such as the output of a driver, can be pulled down to ground. */ const whole = known.length === at.length; const across = Math.max(...known, ...(whole ? [] : [0])) - Math.min(...known, ...(whole ? [] : [0])); if (across <= 0) continue; const conns = ends.flatMap(cids); const top = r.max ?? (r.min === undefined && r.typ !== undefined ? r.typ * 1.1 : undefined); const least = r.min ?? (r.max === undefined && r.typ !== undefined ? r.typ * 0.9 : undefined); const text = r.min === undefined && r.max === undefined ? `made for ${v2(r.typ!)}` : `rated for ${r.min ?? '?'} to ${r.max ?? '?'} V`; const inputs: Input[] = [{ label: 'Rated supply', value: text, basis: r.basis }]; const flat = r.max === undefined && r.min === undefined;
    ranged.add(p.ref); look('supply.range'); weigh('supply.range', p.ref, r.basis); for (const n of ends) for (const x of shaky(n)) note(assumed, 'supply.range', x); if (!whole) skip('supply.range', p.ref);
    if (top !== undefined && volts(Number(across.toFixed(6))) > volts(Number(top.toFixed(6)))) push({ rule: 'supply.range', severity: whole && !flat ? 'error' : 'warning', refs: [p.ref], connections: conns, title: `${p.ref} ${whole ? 'would' : 'can'} get too much voltage`, explain: `${p.name} is ${text}, and ${whole ? `${v2(Number(across.toFixed(6)))} stand` : `up to ${v2(Number(across.toFixed(6)))} can stand`} between its pins by the wires.`, inputs, calc: `${v2(Number(across.toFixed(6)))} > ${v2(Number(top.toFixed(6)))}`, action: 'Feed it from a lower supply.' });
    else if (whole && least !== undefined && across < least) push({ rule: 'supply.range', severity: flat ? 'warning' : 'error', refs: [p.ref], connections: conns, title: `${p.ref} would not get enough voltage`, explain: `${p.name} is ${text}, and only ${v2(Number(across.toFixed(6)))} stand between its pins by the wires.`, inputs, calc: `${v2(Number(across.toFixed(6)))} < ${v2(Number(least.toFixed(6)))}`, action: 'Feed it from a supply that fits.' });
    else if (r.limit === 'absolute' && r.max !== undefined && across > r.max * 0.9) push({ rule: 'supply.range', severity: 'warning', refs: [p.ref], connections: conns, title: `${p.ref} would run close to its absolute maximum`, explain: `${v2(r.max)} is where damage starts, not a voltage to work at. ${v2(Number(across.toFixed(6)))} stand between its pins.`, inputs, assumptions: ['Less than 10 % distance is treated as too close.'], action: 'Use a lower voltage.' });
    else if (whole && !flat && (r.min === undefined || r.max === undefined)) push({ rule: 'supply.range', severity: 'unknown', refs: [p.ref], connections: conns, title: `${p.ref} has only half a supply range`, explain: `The ${r.min === undefined ? 'lowest' : 'highest'} supply voltage of ${p.name} is not documented here, so ${v2(Number(across.toFixed(6)))} cannot be cleared.`, action: 'Read both ends of the range in the datasheet.' });
  }

  // Parts that a rule should have looked at but could not
  for (const p of active) {
    if (!p.railId && !needsSupply(p.ref) && !doc.rails.some((r) => r.partRef === p.ref) && p.componentId && (lookup(p.componentId)?.family !== 'level-shifter' || !lookup(p.componentId)?.pins.length) && mayEat(lookup(p.componentId), wires.some((c) => c.from.ref === p.ref || c.to.ref === p.ref))) skip('power.budget', p.ref);
    if (!needsSupply(p.ref)) continue;
    if (!ranged.has(p.ref) && lookup(p.componentId)?.family !== 'power') skip('supply.range', p.ref);
    if (!p.railId && !doc.rails.some((r) => r.partRef === p.ref) && !supplyNetOf(p.ref) && lookup(p.componentId)?.family !== 'power') skip('power.budget', p.ref);
  }

  // What only shows when a voltage is followed further than one wire
  // A design may bring thousands of these, all at the same few wires. Each pair of a part and a way is compared with the findings once, and then only with the ones that came since.
  /* Only a rule that speaks of the voltage itself can stand for this one. "Too much current" asks for a stronger supply, and that would destroy a part that gets too much voltage. */ const VOLTAGE = new Set(['supply.range', 'net.short', 'power.sources', 'logic.level', 'pull.voltage', 'switch.path', 'analog.interface', 'output.path', 'voltage.path', 'supply.plug', 'regulator.output']);
  const told = new Map<string, { f: Finding; merged: Set<string[]>; wires: Set<string>; refs: Set<string> }>(); const paths = flow.problems(); const wiresIn = new Map<Finding, Set<string>>(); const setOf = (f: Finding) => { let x = wiresIn.get(f); if (!x) wiresIn.set(f, (x = new Set(f.connections))); return x; }; const known = new Map<string[], Map<string, { upTo: number; yes: boolean }>>(); for (const n of nets) if (n.kind !== 'ground' && flow.spread(n).length) { look('voltage.path'); for (const p of n.pins) if (p.spec?.family === 'passive') for (const d of doubtsOf(p)) note(assumed, 'voltage.path', d.ref); if (flow.spread(n).length > 1) for (const p of n.pins) { const l = flow.limit(p); if (l && !l.sure || p.info?.role === 'signal' && p.info.dir !== 'out' && p.info.maxV === undefined && guess(p.spec?.ratings.ioMaxV?.basis)) note(assumed, 'voltage.path', p.ref); } }
  for (const n of nets) if (n.kind !== 'ground' && flow.cut(n)) skip('voltage.path', n.name);
  // The rules above compare. What their numbers rest on is weighed here once for all of them, so that none can forget it: a supply that nobody stands behind, and an input whose limit is only supposed.
  for (const n of nets) {
    if (n.kind === 'ground') continue; const from = shaky(n); const own = flow.supplies(n); const feeds = n.pins.some((p) => p.info?.role === 'power-in'); const inputs = n.pins.filter((p) => p.info?.role === 'signal' && p.info.dir !== 'out');
    for (const r of from) { if (feeds) { note(assumed, 'supply.range', r); note(assumed, 'power.sources', r); } if (own.length > 1) note(assumed, 'net.short', r); if (inputs.length) note(assumed, 'logic.level', r); note(assumed, 'voltage.path', r); }
    /* What an output puts out, and what a supply pin takes. */ const tells = n.pins.filter((p) => p.info?.role === 'signal' && p.info.dir !== 'in' && (levelOf(p, true) ? guess(levelOf(p, true)!.basis) : feedsOf(p.ref).length > 0)); const takes = n.pins.filter((p) => p.info?.role === 'power-in' && (guess(supplyRange(p)?.basis) || p.info.volts !== undefined && guess(p.spec?.pinsBasis)));
    const doubtful = inputs.filter(weak); if (!doubtful.length && !tells.length && !takes.length) continue; const pushes = (p: NetPin) => flow.spread(n).some((t) => flow.supplies(t.net).some((s) => s.ref !== p.ref) || t.net.pins.some((q) => q.ref !== p.ref && q.info?.role === 'signal' && q.info.dir !== 'in'));
    for (const p of takes) if (pushes(p)) { note(assumed, 'voltage.path', p.ref); note(assumed, 'supply.range', p.ref); }
    for (const p of tells) if (flow.spread(n).some((t) => t.net.pins.some((q) => q.ref !== p.ref && (q.info?.role === 'signal' || q.info?.role === 'power-in')))) { note(assumed, 'voltage.path', p.ref); if (n.pins.some((q) => q.ref !== p.ref && q.info?.role === 'signal')) note(assumed, 'logic.level', p.ref); }
    for (const p of doubtful) if (pushes(p)) { note(assumed, 'voltage.path', p.ref); if (own.length || inputs.length > 1 || n.pins.some((q) => q.info?.role === 'signal' && q.ref !== p.ref)) note(assumed, 'logic.level', p.ref); }
  }
  for (const p of active) if (lookup(p.componentId)?.family === 'regulator') for (const x of flow.netsOf(p.ref).filter((n) => n.pins.some((q) => q.ref === p.ref && (q.info?.role === 'power-in' || q.info?.role === 'power-out'))).flatMap(shaky)) for (const rule of ['power.budget', 'regulator.heat', 'regulator.headroom', 'regulator.output']) note(assumed, rule, x);
  for (const r of doc.rails) if (r.partRef && guess(r.basis) && inUse.has(r.partRef)) { note(assumed, 'power.sources', r.partRef); note(assumed, 'regulator.output', r.partRef); }
  const speaks = new Map<string, Finding[]>(); const listen = (f: Finding, refs: Iterable<string>) => { for (const x of refs) { const l = speaks.get(x); if (l) l.push(f); else speaks.set(x, [f]); } }; for (const f of out) if (f.severity === 'error' || f.severity === 'warning') listen(f, new Set(f.refs));
  for (const p of paths) {
    const bad = p.kind === 'incompatible' ? 'error' as const : 'warning' as const; const covers = (f: Finding) => !p.rest && f.rule !== p.rule && VOLTAGE.has(f.rule) && (f.severity === 'error' || (f.severity === 'warning' && bad === 'warning')) && (f.connections.length ? p.wires.every((w) => setOf(f).has(w)) : /^supply\./.test(f.rule) && p.sink.info?.role === 'power-in');
    const at = known.get(p.wires) ?? new Map<string, { upTo: number; yes: boolean }>(); known.set(p.wires, at); const same = `${p.rest ? 'rest|' : ''}${p.rule}|${bad}|${p.sink.ref}|${p.sink.info?.role === 'power-in'}`; const seen = at.get(same) ?? { upTo: 0, yes: false }; at.set(same, seen); const near = speaks.get(p.sink.ref) ?? []; while (!seen.yes && seen.upTo < near.length) seen.yes = covers(near[seen.upTo++]!); if (seen.yes) continue;
    // Several pins of one part at one source are one problem.
    const k = p.rest ? `rest|${told.size}` : `${p.rule}|${bad}|${p.source?.ref ?? ''}|${p.source?.v ?? ''}|${p.sink.ref}`; const old = told.get(k); if (old) { if (!old.merged.has(p.wires)) { old.merged.add(p.wires); for (const w of p.wires) old.wires.add(w); } for (const r of p.refs) if (!old.refs.has(r)) { old.refs.add(r); listen(old.f, [r]); } continue; }
    push({ rule: p.rule, severity: bad, refs: p.refs, connections: p.wires, title: p.title, explain: p.explain, ...(p.calc ? { calc: p.calc } : {}), inputs: p.source ? [{ label: p.source.what, value: `${p.source.v} V`, basis: p.source.sure ? 'calculated' : 'assumption' }] : [], action: p.action }); const f = out.at(-1)!; const wires = new Set(p.wires); wiresIn.set(f, wires); listen(f, new Set(p.refs)); told.set(k, { f, merged: new Set([p.wires]), wires, refs: new Set(p.refs) });
  }
  for (const x of told.values()) { x.f.connections = [...x.wires]; x.f.refs = [...x.refs]; }

  // The one answer to "how high can the voltage at this pin get": src/core/supply.ts walks from every supply pin back to every source, through everything that conducts. Whatever the rules above said or left out for their own reasons, no part passes here on a label, behind a switch or a resistor, or past a source with a documented higher voltage. A part that a rule above already spoke of at the same severity is not spoken of twice.
  { const spoken = (ref: string, sev: Severity[]) => out.some((f) => (f.rule === 'supply.range' || f.rule === 'voltage.path') && sev.includes(f.severity) && (f.rule === 'voltage.path' ? f.refs.includes(ref) : /* Said about this very part, and not only with it somewhere on the way. */ f.refs[0] === ref));
    for (const v of new Supply(doc, lookup, nets).verdicts()) { look('supply.range'); if (spoken(v.ref, v.severity === 'error' ? ['error'] : ['error', 'warning', 'unknown'])) continue; push({ rule: 'supply.range', severity: v.severity, refs: v.refs, connections: v.connections, title: v.title, explain: v.explain, ...(v.calc ? { calc: v.calc } : {}), inputs: [{ label: 'Highest voltage it stands', value: `${Math.round(v.limit * 100) / 100} V`, basis: 'calculated' }, { label: v.feed.what.slice(0, 80), value: v.feed.top !== undefined ? `up to ${v.feed.top} V` : v.feed.nominal !== undefined ? `called ${v.feed.nominal} V, highest not on record` : 'not on record', basis: v.feed.standing === 'documented' ? 'calculated' : 'unknown' }], action: v.action, ...(v.pin ? { pins: [{ ref: v.ref, pin: v.pin }] } : {}) }); } }

  /* A wired part whose pins nobody documented can do anything on its wires: share an address, drive the same line, or give no power at all. Whatever a rule found stands. What it did not find is no pass. */
  for (const ref of undocumented) for (const rule of checked.keys()) if (!OWN_RECORD.has(rule)) skip(rule, ref);

  const order: Record<Severity, number> = { error: 0, warning: 1, unknown: 2, info: 3 };
  // A small file can make a rule say the same thing thousands of times. The list that is shown is shortened. Whatever decides about a wire or a change works with all of them.
  out.sort((x, y) => order[x.severity] - order[y.severity] || x.id.localeCompare(y.id)); const { list, shown } = gather(out);
  const counts = { error: 0, warning: 0, unknown: 0, info: 0 };
  for (const f of out) counts[f.severity]++;
  const coverage = Object.keys(RULES).map((rule): Coverage => {
    const mine = new Set(out.filter((f) => f.rule === rule).map((f) => f.severity)); const n = checked.get(rule) ?? 0; const left = [...(skipped.get(rule) ?? [])].sort();
    const state: RuleState = mine.has('error') ? 'error' : mine.has('warning') ? 'warning' : mine.has('unknown') ? 'unknown' : left.length || n && !mayClear([], assumed.get(rule)) ? 'not checked' : n ? 'passed' : 'not applicable'; const limited = state === 'passed' ? UNSETTLED[rule] : undefined;
    return { rule, state: limited ? 'not checked' : state, checked: n, skipped: left, assumed: [...(assumed.get(rule) ?? [])].sort(), ...(limited ? { limited } : {}) };
  });
  const report: CheckReport = { engine: ENGINE_VERSION, findings: list, counts, rulesRun: Object.keys(RULES), coverage, notCovered: NOT_COVERED, limits: LIMITS }; FULL.set(report, { all: out, shown }); return report;
}
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;
export { asMa };
