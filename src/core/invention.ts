// Turns a sentence into a structured, reviewable draft without any AI. Everything it adds is marked with where it came from.
import { hazards, HAZARD_SAYS, STANDING } from './hazard.ts';
import { isController, type CatalogPart, type Family, type Pin } from './catalog.ts';
import { names, VARIANT_FAMILIES } from './identity.ts';
import { emptyDoc, type Block, type Claim, type Connection, type Enclosure, type ProjectDoc, type ProjectPart, type Requirement } from './project.ts';

export interface Heard { phrase: string; meaning: string }
export interface Board { id: string; name: string; chosen: boolean; owned: boolean; pro: string[]; con: string[] }
export interface Draft { doc: ProjectDoc; heard: Heard[]; notUnderstood: string[]; decisions: string[]; /** Main boards that could carry this idea. */ boards: Board[] }
/** Answers from the guided start. All of them can be left out. */
export interface Guide { name?: string; budget?: { amount?: number; currency: string }; /** Parts on the shelf that should be used. */ own?: { name: string; componentId?: string }[]; /** The idea without the sentences about parts, limits and money. */ wish?: string; /** The main board, chosen from the candidates. */ board?: string; place?: string; power?: string; limits?: string[]; /** Free parts on the shelf. They are taken before others of the same kind, but never forced in. */ prefer?: string[]; /** The board that carries the design, and other boards that take part, as the owner calls them. */ main?: string; also?: string[]; /** It has to work without a network. */ offline?: boolean }

const NUM: Record<string, number> = { a: 1, an: 1, one: 1, single: 1, two: 2, dual: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

interface Want { key: string; re: RegExp; alt?: RegExp; meaning: string; family?: Family; pick?: RegExp; ref: string; label: string; block: Block['kind']; countable?: boolean; bus?: 'i2c' | 'gpio' | 'pwm' | 'spi' | 'hdmi' | 'usb' | '1-wire' | 'driver' }
const WANTS: Want[] = [
  { key: 'oled', re: /\boled\b(?: display| screen)?/i, meaning: 'A small OLED display', family: 'display', pick: /oled|ssd1306/i, ref: 'DS', label: 'OLED display', block: 'display', bus: 'i2c' },
  { key: 'touch', re: /\btouch ?(?:screen|display)\b/i, meaning: 'A touch display', family: 'display', pick: /touch display/i, ref: 'DS', label: 'Touch display', block: 'display' },
  { key: 'tft', re: /\b(?:tft|colou?r (?:lcd|display|screen))\b/i, meaning: 'A small colour display', family: 'display', pick: /tft/i, ref: 'DS', label: 'Colour TFT', block: 'display', bus: 'spi' },
  { key: 'eink', re: /\be-?(?:ink|paper)\b/i, meaning: 'An e-paper display', ref: 'DS', label: 'E-paper display', block: 'display' },
  { key: 'monitor', re: /\b(?:hdmi (?:display|screen|monitor)|(?:external|computer|desktop|pc|hdmi) monitor)\b/i, meaning: 'An HDMI display', family: 'display', pick: /hdmi/i, ref: 'DS', label: 'HDMI display', block: 'display', bus: 'hdmi' },
  { key: 'encoder', re: /\b(?:rotary encoders?|encoders?|knobs?|dials?)\b/i, meaning: 'A rotary encoder', family: 'encoder', pick: /pec11|bourns/i, ref: 'ENC', label: 'Rotary encoder', block: 'input', countable: true, bus: 'gpio' },
  { key: 'button', re: /\b(?:push ?)?(?:buttons?|switches|keys)\b/i, meaning: 'Push buttons', family: 'button', pick: /b3f|tactile/i, ref: 'SW', label: 'Button', block: 'input', countable: true, bus: 'gpio' },
  { key: 'keyboard', re: /\bkeyboards?\b/i, meaning: 'A keyboard', family: 'usb', pick: /keyboard/i, ref: 'KB', label: 'USB keyboard', block: 'input', bus: 'usb' },
  { key: 'env', re: /\b(?:temperature|humidity|pressure|weather|climate|bme280|thermometers?|thermostats?)\b/i, meaning: 'Temperature, humidity and pressure sensing', family: 'sensor', pick: /bme280/i, ref: 'U', label: 'Climate sensor', block: 'sensor', bus: 'i2c' },
  { key: 'imu', re: /\b(?:motion|imu|accelerometer|gyro(?:scope)?|tilt|gesture|step counter|mpu-?6050)\b/i, meaning: 'Motion sensing', family: 'sensor', pick: /mpu-?6050/i, ref: 'U', label: 'Motion sensor', block: 'sensor', bus: 'i2c' },
  { key: 'light', re: /\b(?:ambient light|light sensor|brightness|lux|(?:gets?|is|turns?|when) (?:dark|bright)|darkness|daylight|at (?:dusk|dawn|night))\b/i, meaning: 'Light sensing', family: 'sensor', pick: /bh1750|light/i, ref: 'U', label: 'Light sensor', block: 'sensor', bus: 'i2c' },
  { key: 'probe', re: /\b(?:ds18b20|temperature probe|liquid temperature|waterproof (?:temperature|probe))\b/i, meaning: 'A 1-Wire temperature probe', family: 'sensor', pick: /ds18b20/i, ref: 'U', label: '1-Wire thermometer', block: 'sensor', bus: '1-wire' },
  { key: 'soil', re: /\b(?:(?:how )?(?:damp|wet|dry|moist)(?:ness)?(?: is| are)?(?: the)?(?: my)? (?:soil|earth|ground|plants?|pots?)|soil(?: moisture| dampness| humidity)?|moisture)\b/i, meaning: 'Sensing how damp the soil is', ref: 'U', label: 'Soil moisture sensor', block: 'sensor' },
  { key: 'distance', re: /\b(?:distance|ultrasonic|range ?finder|obstacle|lidar|proximity)\b/i, meaning: 'Distance sensing', ref: 'U', label: 'Distance sensor', block: 'sensor' },
  { key: 'gps', re: /\b(?:gps|gnss|location tracking)\b/i, meaning: 'Position from satellites', ref: 'U', label: 'GNSS receiver', block: 'sensor' },
  { key: 'presence', re: /\b(?:presence|pir|occupied|(?:some(?:one|body)|i|we|people|visitors?) (?:sits?|am sitting|is sitting|enters?|leaves?|comes?|walks?|is (?:near|there|home)))\b/i, meaning: 'Noticing that somebody is there', ref: 'U', label: 'Presence sensor', block: 'sensor' },
  { key: 'line', re: /\bfollow(?:s|ing)? (?:a |the )?(?:\w+ )?line\b|\bline[- ]follow\w*/i, meaning: 'Seeing a line on the ground', ref: 'U', label: 'Line sensor', block: 'sensor' },
  { key: 'mic', re: /\b(?:microphone|voice|listen)\b/i, meaning: 'Sound input', ref: 'MK', label: 'Microphone', block: 'sensor' },
  { key: 'camera', re: /\bcameras?\b/i, meaning: 'A camera', ref: 'CAM', label: 'Camera', block: 'sensor' },
  { key: 'speaker', re: /\b(?:speakers?|buzzers?|audio|sound output|music|beep(?:s|ing)?|chimes?|rings?|alarm)\b/i, meaning: 'Sound output', ref: 'LS', label: 'Speaker or buzzer', block: 'actuator' },
  { key: 'lamp', re: /\b(?:lamps?|night ?lights?|(?:light|led) strips?|mood lights?|lights? up)\b/i, meaning: 'A light source, kind not settled', ref: 'LA', label: 'Light source', block: 'actuator' },
  { key: 'led', re: /\b(?:status )?(?:leds?|indicator lights?)\b/i, meaning: 'Indicator LEDs', family: 'led', pick: /wp7113/i, ref: 'D', label: 'Status LED', block: 'actuator', countable: true, bus: 'gpio' },
  { key: 'servo', re: /\bservos?(?: motors?)?\b/i, meaning: 'Hobby servos', family: 'motor', pick: /servo|fs90/i, ref: 'M', label: 'Servo', block: 'actuator', countable: true, bus: 'pwm' },
  { key: 'motor', re: /\b(?:dc motors?|(?<!servo )motors?|wheels?)\b/i, alt: /\b(?:drive train|robot car|rover|robot\b[^.;]{0,30}\b(?:follows?|drives?|moves?|rolls?))\b/i, meaning: 'Brushed motors', family: 'motor', pick: /gearmotor|micro metal/i, ref: 'M', label: 'Gearmotor', block: 'actuator', countable: true, bus: 'driver' },
  { key: 'relay', re: /\b(?:relays?|mains|appliance|230 ?v|110 ?v|240 ?v)\b/i, meaning: 'Switching an external load', ref: 'K', label: 'Switched load', block: 'actuator' },
  { key: 'fan', re: /\b(?:fans?|active cooling)\b/i, meaning: 'Active cooling', family: 'fan', pick: /noctua|nf-a4/i, ref: 'M', label: 'Fan', block: 'cooling' },
];
/** Words that ask for a full computer. */
/** "My computer's status" is something to show. It does not ask for a computer inside the device. */
export const wantsComputer = (t: string) => /\b(?:linux|desktop os|browser|camera|computer|cyberdeck|machine learning|video|terminal)\b/i.test(JOBS.reduce((x, j) => x.replace(j.re, ' '), t));
export const namesBoard = (t: string) => COMPUTE.some((c) => c.re.test(spell(t))) || VARIANT_FAMILIES.some((f) => /^raspberry-pi-(?:\d|zero)/.test(f.id) && f.match.test(spell(t)));
export const namesWant = (t: string) => WANTS.some((w) => w.re.test(t));
const COMPUTE: { re: RegExp; pick: RegExp; label: string }[] = [
  { re: /\besp32[- ]?s3\b/i, pick: /esp32-?s3/i, label: 'an ESP32-S3 board' },
  { re: /\besp32[- ]?c3\b/i, pick: /esp32-?c3/i, label: 'an ESP32-C3 board' },
  { re: /\besp32\b/i, pick: /devkitc v4|esp32-devkitc(?!.*s3)/i, label: 'an ESP32 board' },
  { re: /\b(?:raspberry )?pi (?:zero|0)(?: 2)?(?: w)?\b/i, pick: /zero 2/i, label: 'a Raspberry Pi Zero 2 W' },
  { re: /\braspberry pi pico ?2\b|\bpico ?2\b|\brp2350\b/i, pick: /pico 2/i, label: 'a Raspberry Pi Pico 2' },
  { re: /\bpico\b|\brp2040\b/i, pick: /pico(?! 2)/i, label: 'a Raspberry Pi Pico' },
  { re: /\braspberry pi\b|\bpi ?5\b/i, pick: /raspberry pi 5/i, label: 'a Raspberry Pi 5' },
  { re: /\barduino\b|\buno\b/i, pick: /uno r3/i, label: 'an Arduino UNO R3' },
];
const COMMS: { re: RegExp; label: string; id: string }[] = [
  { re: /\bwi-?fi\b|\binternet\b|\bcloud\b|\bmqtt\b|\bweb (?:page|server|interface)\b/i, label: 'Wi-Fi', id: 'wifi' },
  { re: /\bbluetooth\b|\bble\b/i, label: 'Bluetooth', id: 'bluetooth' },
  { re: /\bethernet\b/i, label: 'Ethernet', id: 'ethernet' },
  { re: /\blora(?:wan)?\b/i, label: 'LoRa radio', id: 'lora' },
];
const FORMS: { re: RegExp; label: string; note: string }[] = [
  { re: /\bdesk(?:top)?\b|\bbedside\b|\btable\b/i, label: 'It sits on a desk', note: 'Stable base, cable exits at the back.' },
  { re: /\bwearable\b|\bwrist\b|\bwatch\b|\bbadge\b/i, label: 'It is worn on the body', note: 'Low mass, rounded edges, and no surface hot to the touch.' },
  { re: /\bhand-?held\b|\bportable\b|\bpocket\b/i, label: 'It is held in the hand', note: 'Needs strain relief and drop tolerance.' },
  { re: /\bwall[- ]?mount(?:ed)?\b/i, label: 'It hangs on a wall', note: 'Keyhole mounts, cable exit down or behind.' },
  { re: /\boutdoors?\b|\bgarden\b|\bwaterproof\b|\bgreenhouse\b/i, label: 'It lives outdoors or near water', note: 'Sealing and condensation need their own design work.' },
  { re: /\brack\b|\bcyberdeck\b/i, label: 'It is a self-contained deck', note: 'Serviceable panels and accessible connectors.' },
];

/** What a device does, when that needs more than one part. "Shows the weather" needs a display and a network, but no sensor. */
interface Job { key: string; re: RegExp; meaning: string; text: string; screen?: true; net?: string; open?: string; software?: string }
const SHOWS = String.raw`\b(?:shows?|showing|displays?|displaying|tells?(?: me)?|see|glance at|reads? out)\b[^.;]{0,60}?\b`;
const JOBS: Job[] = [
  { key: 'time', re: new RegExp(`${SHOWS}(?:time(?! ?(?:lapse|line|r))|date|hours?)\\b|\\b(?:desk |wall |alarm )?clocks?\\b`, 'i'), meaning: 'Shows the time', text: 'Shows the time.', screen: true, open: 'Where the time comes from: a network, or a clock chip with its own small battery.', software: 'The time is kept inside the device and corrected from its source, so a short outage does not show.' },
  { key: 'forecast', re: new RegExp(`${SHOWS}(?:weather|forecast)\\b|\\bweather (?:forecast|report|service)\\b`, 'i'), meaning: 'Shows the weather from a service', text: 'Shows the weather.', screen: true, net: 'the weather comes from a service', open: 'Whether the weather is fetched from a service or measured in the room. This draft fetches it. Measuring needs a sensor.', software: 'Weather data is fetched now and then, and its age is shown.' },
  { key: 'host', re: /\b(?:(?:my|the|a) )?(?:computer|pc|laptop|desktop computer|mac|server)(?:'s|s'|s)? (?:status|state|load|temperature|cpu|memory|health|stats|usage)\b|\b(?:status|state|load|cpu|stats) of (?:my|the) (?:computer|pc|laptop|mac|server)\b/i, meaning: 'Shows figures of your computer', text: "Shows the status of the owner's computer.", screen: true, net: 'the figures come from your computer', open: 'Which figures of the computer it shows, and whether they arrive over the network or over USB.', software: 'A small program on the computer sends its figures. The device only receives them and never sends commands back.' },
  { key: 'notes', re: new RegExp(`${SHOWS}(?:messages?|notifications?|e-?mails?|calendar|appointments?|tasks?|news|prices?)\\b`, 'i'), meaning: 'Shows messages or dates from elsewhere', text: 'Shows messages or dates from another service.', screen: true, net: 'the contents come from another service', open: 'Which service the messages or dates come from, and how the device signs in to it.' },
  { key: 'timer', re: /\b(?:too long|timers?|remind(?:s|er|ers)?(?: me)?|every (?:hour|day|\d+ \w+)|after (?:an?|\d+) (?:hour|minute|second)s?)\b/i, meaning: 'Acts after a time', text: 'Acts after a time has passed.', open: 'After how long it acts, and what makes it start again.', software: 'Waiting never blocks the rest of the program.' },
];
const spell = (t: string) => t.replace(/\brpi\b/gi, 'Raspberry Pi').replace(/(?<!raspberry\s)\bpi\s*(?=\d|zero\b|pico\b)/gi, 'Raspberry Pi ');
/** A board from a family whose members are easily mixed up. "spec" stays empty when the library does not have the exact one. */
function boardFamily(text: string, catalog: CatalogPart[]): { name: string; spec: CatalogPart | undefined; options: string[] } | null {
  for (const f of VARIANT_FAMILIES) { if (!f.options.some((o) => /raspberry pi (\d|zero|pico)/i.test(o.name)) || !f.match.test(text)) continue; const o = [...f.options].sort((a, b) => b.name.length - a.name.length).find((x) => names(text, x.name)); if (o) return { name: o.name, spec: catalog.find((p) => isController(p) && names(p.name, o.name) && names(o.name, p.name)), options: [] }; return { name: f.title, spec: undefined, options: f.options.map((x) => x.name) }; }
  return null;
}
const runsLinux = (p: CatalogPart) => p.family === 'raspberry-pi' || p.family === 'computer';
/** Main boards from the library against what the idea needs. Facts only: radio, operating system, analog inputs, pins, and whether it is on the shelf. */
function boardsFor(idea: string, heavy: boolean, radio: boolean, catalog: CatalogPart[], chosen: string | undefined, linuxNamed: boolean, own: Set<string>, addons: CatalogPart[]): Board[] {
  const analog = /\b(?:analog|potentiometers?|soil|moisture|joystick)\b/i.test(idea);
  /* The Raspberry Pi 3 is in the library for people who have one. Who names it sees all its models, and for a new build the later boards are shown. */ const three = VARIANT_FAMILIES.find((f) => f.id === 'raspberry-pi-3')!; const asked = three.match.test(idea); const older = (p: CatalogPart) => three.options.some((o) => o.name === p.name);
  const all = catalog.filter((p) => isController(p) && (!older(p) || asked || p.id === chosen || own.has(p.id))).map((p) => {
    const has = (i: string) => p.interfaces.includes(i as never); const linux = runsLinux(p); const pro: string[] = []; const con: string[] = [];
    for (const x of addons) if (x.fits && linux && !x.fits.models.some((m) => names(p.name, m))) con.push(`${x.name} is not made for it`); if (linux) (heavy ? pro : con).push(heavy ? (linuxNamed ? 'Runs Linux, like the board you named' : 'Runs Linux, which a screen with a desktop, a browser or video needs') : 'Runs Linux, so it starts slowly and has to be shut down'); else if (heavy) con.push('Runs no desktop, browser or large screen'); else pro.push('Starts at once and does one job');
    if (radio) (has('wifi') || has('bluetooth') ? pro : con).push(has('wifi') || has('bluetooth') ? 'Radio on the board' : 'No radio on the board'); if (analog) (has('analog') ? pro : con).push(has('analog') ? 'Has analog inputs' : 'No analog inputs'); if (!p.pins.length) con.push('Its pins are not in the library');
    return { b: { id: p.id, name: p.name, chosen: p.id === chosen, owned: own.has(p.id), pro, con }, rank: (p.id === chosen ? 100 : 0) + (own.has(p.id) ? 10 : 0) + (older(p) ? 5 : 0) + pro.length - 3 * con.length, family: p.family, older: older(p) };
  }).sort((a, b) => b.rank - a.rank || a.b.name.localeCompare(b.b.name));
  // Two of a kind at most, so that the choice shows different ways of doing it.
  const n = new Map<string, number>(); return all.filter((x) => { const k = (n.get(x.family) ?? 0) + 1; n.set(x.family, k); return k <= 2 || x.older || x.b.chosen || x.b.owned; }).slice(0, 5).map((x) => x.b);
}

const SCREEN = /\b(?:(?:status|small|tiny|little|info|information|front) )?(?:displays?|screens?)\b/i;
const countFrom = (text: string, m: RegExpMatchArray): number => {
  const before = text.slice(0, m.index).split(/[\s,]+/).filter(Boolean).slice(-3).reverse();
  for (const w of before) {
    const t = w.toLowerCase().replace(/[^\w]/g, '');
    if (/^\d{1,2}$/.test(t)) return Math.max(1, Math.min(16, Number(t)));
    if (t in NUM && !['a', 'an'].includes(t)) return NUM[t]!;
    if (/^(and|with|plus|a|an)$/.test(t)) return 1;
  }
  return 1;
};

export interface PinAllocation { need: string; pin: Pin; why: string }
/** Hands out documented pins. Boot-strap, reserved and cautioned pins are left alone while anything else is free. */
export class PinPool {
  used = new Set<string>();
  spec: CatalogPart;
  constructor(spec: CatalogPart) { this.spec = spec; }
  private order(pred: (p: Pin) => boolean): Pin[] {
    const c = this.spec.pins.filter((p) => p.role === 'signal' && !p.reserved && !this.used.has(p.name) && pred(p));
    const cost = (p: Pin) => (p.strap ? 100 : 0) + (p.caution ? 10 : 0) + (p.fns.some((f) => f.startsWith('uart')) ? 4 : 0) + (p.fns.includes('usb') ? 20 : 0) + (p.fns.some((f) => f.startsWith('i2c')) ? 2 : 0) + (p.fns.includes('adc') ? 1 : 0);
    return c.map((p, i) => ({ p, i })).sort((a, b) => cost(a.p) - cost(b.p) || a.i - b.i).map((x) => x.p);
  }
  take(p: Pin) { this.used.add(p.name); return p; }
  gpio(output = false): Pin | undefined {
    const p = this.order((x) => (x.fns.includes('gpio') || x.fns.length === 0) && !(output && x.dir === 'in') && !(x.dir === 'in' && !output && x.caution !== undefined))[0]
      ?? this.order((x) => x.fns.includes('gpio') && !(output && x.dir === 'in'))[0];
    return p && this.take(p);
  }
  pwm(): Pin | undefined { const p = this.order((x) => x.fns.includes('pwm') && x.dir !== 'in')[0]; return p ? this.take(p) : this.gpio(true); }
  i2c(): { sda: Pin; scl: Pin; why: string } | undefined {
    const num = (p: Pin) => Number(/(\d+)/.exec(p.name)?.[1] ?? -1);
    const free = this.order((p) => p.dir !== 'in');
    const sda = free.filter((p) => p.fns.includes('i2c-sda')).sort((a, b) => Number(!!a.strap) - Number(!!b.strap));
    for (const s of sda) {
      const c = free.find((p) => p !== s && p.fns.includes('i2c-scl') && Math.abs(num(p) - num(s)) === 1) ?? (sda.length === 1 ? free.find((p) => p.fns.includes('i2c-scl') && p !== s) : undefined);
      if (c) return { sda: this.take(s), scl: this.take(c), why: 'documented I2C pins of this board' };
    }
    const g = (n: number) => free.find((p) => num(p) === n && /^(?:gpio|io)?\s?\d+/i.test(p.name) && !p.strap && !p.caution);
    const [a, b] = this.spec.family === 'esp32-board' ? [g(21) ?? g(8), g(22) ?? g(9)] : [undefined, undefined];
    if (a && b) return { sda: this.take(a), scl: this.take(b), why: 'ESP32 can route I2C to any free GPIO; these are the usual ones' };
    if (this.spec.family !== 'esp32-board') return undefined;
    const x = this.gpio(true); const y = this.gpio(true);
    return x && y ? { sda: x, scl: y, why: 'ESP32 can route I2C to any free GPIO' } : undefined;
  }
}

export function pinRail(spec: CatalogPart, volts: number): Pin | undefined {
  return spec.pins.find((p) => p.role === 'power-out' && p.volts === volts && !/ref/i.test(p.name)) ?? spec.pins.find((p) => (p.role === 'power-out' || p.role === 'power-in') && p.volts === volts);
}

/** Words before a name that turn it into its opposite. "Not only" is none of them. */
const AGAINST = /\b(not|no|without|never|neither|nor|anything but|anything except|except|excluding|other than|apart from|(?:do|does|did|would|should|must|can|could|is|are)(?:n['’]?t| not)|isn['’]?t|can['’]?t|cannot|instead of|rather than|avoid|hate|dislike)(?:\s+(?:a|an|the|any|my|be|being|it|to|have|having|own|need|needs|want|like|use|using|used|with|around|on|based|build|built|run|running|runs|powered|by|from|in|for|another|old|really|that|is|mind|care|about|necessarily|made|of|more|at|all|depend|rely|require|requires|kind|sort))*\s*$/i;
/** What the idea says it is not. These words choose nothing, and they are shown as heard. */
function setAside(idea: string): { idea: string; out: { phrase: string; name: string; mind: boolean; re: RegExp }[] } {
  const out: { phrase: string; name: string; mind: boolean; re: RegExp }[] = []; const all: [RegExp, string, boolean][] = [...COMPUTE.map((c): [RegExp, string, boolean] => [c.re, c.label, true]), ...[...COMMS, ...FORMS].map((c): [RegExp, string, boolean] => [c.re, c.label, false]), [CELLS, 'a battery', false], [USB_FED, 'USB power', false]];
  const l = all.flatMap(([re, name, board]) => [...idea.matchAll(new RegExp(re.source, 'gi'))].map((m) => ({ re, name, board, at: m.index, end: m.index + m[0].length, word: m[0] }))).sort((a, b) => a.at - b.at || b.end - a.end); let t = idea; let last: { end: number; no: string; board: boolean } | null = null;
  for (const m of l) {
    const before = idea.slice(0, m.at).split(/[.;!?,]|\bbut\b(?! not\b)(?<!\banything but)/i).at(-1)!; const after = idea.slice(m.end); const near = AGAINST.exec(before); const between = last ? idea.slice(last.end, m.at) : '';
    // "Without an ESP32, a Pico or an Arduino" is one no for the whole list. A list that ends in "and" is none.
    /* A comma carries the no only from board to board, or from one feature to the next. "Without a battery, an ESP32 or a Pico is fine" allows both boards. */ const allowed = /^[^.;!?]{0,50}?\b(?:(?:is|are|would be|will be) (?:fine|ok(?:ay)?|good|great|enough|welcome|possible)|will do|would do|as (?:the|a|its|my) (?:board|brain|controller|computer))\b/i.test(after); const boardsOnly = /^no$/i.test(last?.no ?? '') && l.filter((x) => x.at >= m.at && x.at < m.end + 40).every((x) => x.board); const goes = last && m.at < last.end || last && (last.board === m.board || /^\s*(?:or|nor)\b/i.test(between) || !(m.board && (allowed || boardsOnly))) && /^[\s,]*(?:(?:or|nor)\b\s*)?(?:(?:a|an|the|any)\s+)?$/i.test(between) && (/\b(?:or|nor)\b/i.test(between) || /^(?:\s+(?!and\b|with\b|but\b)[\w-]+){0,2}?(?:\s*,\s*(?:(?:a|an|the|any)\s+)?[\w -]{2,25}){0,4}?\s*,?\s*\b(?:or|nor)\b/i.test(after)); const off = /^\s*(?:is|are) (?:forbidden|banned|excluded|out\b|not allowed|not an option|no option|off the table)/i.test(after);
    // "It cannot run without a battery" asks for one. "Warn me when there is no Wi-Fi" is about an event. "I have never used an ESP32" is about the person.
    const need = !!near && (/\b(?:not|cannot|never|nothing|useless|impossible|\w+n['\u2019]?t)\b[^,.;]{0,40}\bwithout\b[^,.;]{0,12}$/i.test(before) || /\b(?:when(?:ever)?|if|while|until|once|as soon as|in case)\b[^,.;]{0,40}$/i.test(before) && !/\bwithout\b|\b(?:want|like|use|need|have to)\b/i.test(near[0]) && (/\b(?:there(?:'s| is| are)|is|are|has|finds?|gets?|sees?)\b[^,.;]{0,12}$/i.test(before.slice(0, near.index + 12)) || /^\s*(?:is|are|was|comes?|can be)\b/i.test(after)) || /\bnever\b.{0,12}\b(?:used|built|tried|had|owned|programmed)\b/i.test(before) || /\bhave\b/i.test(near[0]) && !/\bhave to\b/i.test(near[0]) && /^\s*(?:yet|left|at hand|here|right now|at the moment)\b/i.test(after));
    if (!off && !goes && (!near || need)) { last = null; continue; } const no: string = near && !need ? near[0].trim() : last?.no ?? 'no'; last = { end: m.end, no, board: m.board }; if (!out.some((o) => o.re === m.re)) out.push({ phrase: off ? idea.slice(m.at, m.end + 24).trim() : `${no} ${m.word}`.replace(/\s+/g, ' ').slice(0, 120), name: m.name, mind: /\b(?:mind|necessarily|need|have to|depend)\b/i.test(no), re: m.re }); t = t.slice(0, m.at) + ' '.repeat(m.end - m.at) + t.slice(m.end);
  }
  return { idea: t, out };
}
const CELLS = /\b(?:battery|batteries|li-?po|li-?ion|rechargeable|cordless)\b/i; const USB_FED = /\busb[- ]?(?:c )?powered\b|\bpowered (?:by|over|from) usb\b/i;

const CURRENCY: [RegExp, string][] = [[/^(?:₹|rs\.?|inr|rupees?)$/i, 'INR'], [/^(?:\$|usd|dollars?)$/i, 'USD'], [/^(?:€|eur|euros?)$/i, 'EUR'], [/^(?:£|gbp|pounds?)$/i, 'GBP']];
/** An upper limit for the cost, as the idea states it: "under ₹2,000", "for less than 30 euros". */
export function moneyIn(text: string): { amount: number; currency: string; words: string[] } | null {
  const m = /\b(under|below|less than|at most|no more than|not more than|max(?:imum)?(?: of)?|up to|within|budget(?: of| is|:)?)\s+(?:(₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?(₹|rs\.?|inr|rupees?|\$|usd|dollars?|€|eur|euros?|£|gbp|pounds?))(?!\w|[.,]\d)/i.exec(text.replace(/\u00a0/g, ' ')); if (!m) return null;
  const sign = m[2] ?? m[7]!; const currency = CURRENCY.find(([re]) => re.test(sign))?.[1]; const amount = Number(`${(m[3] ?? m[5]!).replaceAll(',', '')}.${m[4] ?? m[6] ?? '0'}`); if (!currency || !Number.isFinite(amount) || amount <= 0 || amount > 1e9) return null; return { amount, currency, words: m[1]!.toLowerCase().split(/\s+/) };
}
export function draftInvention(text: string, catalog: CatalogPart[], opts: Guide = {}): Draft {
  const goal = text.trim().slice(0, 2000); const doc = emptyDoc(opts.name?.trim() || titleFrom(opts.wish ?? goal), goal);
  // Answers to the questions are read by the same rules as the idea itself.
  const whole = spell([opts.wish ?? goal, opts.main ? `It is built around a ${opts.main}` : '', opts.place, opts.power].filter((x): x is string => !!x?.trim()).map((x) => x.trim().replace(/[.\s]+$/, '')).join('. ')); const aside = setAside(whole); const idea = aside.idea; const banned = (c: CatalogPart) => aside.out.some((o) => COMPUTE.some((x) => x.re === o.re && (x.pick.test(`${c.name} ${c.mpn}`) || x.re.test(c.name)))); const shelf = new Set([...(opts.own ?? []).map((o) => o.componentId), ...(opts.prefer ?? [])].filter((x): x is string => !!x));
  /* "For under ₹2,000": a limit on the cost that stands in the idea itself. Only an amount with its currency beside it is read, and nothing is assumed about one without. */ const money = opts.budget ? null : moneyIn(goal); if (opts.budget) doc.budget = opts.budget; else if (money) doc.budget = { amount: money.amount, currency: money.currency };
  const heard: Heard[] = []; const decisions: string[] = []; const missing: string[] = [];
  let rn = 0;
  const req = (t: string, kind: Requirement['kind'], basis: Requirement['basis'], priority: Requirement['priority'] = 'must', note?: string) => { doc.requirements.push({ id: `r${++rn}`, text: t, kind, basis, priority, status: 'proposed', ...(note ? { note } : {}) }); };
  let cn = 0;
  const claim = (list: Claim[], t: string, basis: Claim['basis'], note?: string) => { list.push({ id: `c${++cn}`, text: t, basis, status: 'proposed', ...(note ? { note } : {}) }); };
  const find = (f: Family, re: RegExp) => { const fit = catalog.filter((c) => c.family === f && re.test(`${c.name} ${c.mpn}`)); return fit.find((c) => shelf.has(c.id)) ?? fit[0]; };

  for (const o of aside.out) heard.push({ phrase: o.phrase, meaning: o.mind ? `Not a must, so ${o.name.replace(/^It (?:is|sits|hangs|lives) /, '')} is not planned` : `Left out: ${o.name.replace(/^It (?:is|sits|hangs|lives) /, '')}` });
  if (goal) req(goal, 'goal', 'user'); for (const l of opts.limits ?? []) if (l.trim()) req(l.trim().slice(0, 400), 'constraint', 'user', 'must', 'A limit you set at the start.');

  // Compute
  const comms = COMMS.filter((c) => c.re.test(idea));
  const jobs = JOBS.filter((j) => j.re.test(idea)); /* What a phrase about a function contains, such as "computer", names no part. */ const rest = [...idea].map((ch, i) => (jobs.some((j) => { const m = j.re.exec(idea)!; return i >= m.index && i < m.index + m[0].length; }) ? ' ' : ch)).join('');
  for (const c of comms) { const p = c.re.exec(idea)![0]; heard.push({ phrase: p, meaning: `Connectivity over ${c.label}` }); req(`Connects over ${c.label}.`, 'functional', 'user'); }
  for (const j of jobs) { heard.push({ phrase: j.re.exec(idea)![0].split(/,\s*|\s+and\s+/).at(-1)!, meaning: j.meaning }); req(j.text, 'functional', 'user'); if (j.open && !(j.key === 'time' && (comms.some((c) => c.id === 'wifi') || jobs.some((x) => x.net)))) claim(doc.unknowns, j.open, 'unknown'); }
  const net = jobs.filter((j) => j.net); if (net.length && opts.offline) claim(doc.unknowns, `It should work without a network, but ${net.map((j) => j.net).join(', and ')}. One of the two has to change.`, 'unknown');
  else if (net.length && !comms.some((c) => ['wifi', 'ethernet'].includes(c.id))) { comms.push(COMMS[0]!); req('Connects over Wi-Fi.', 'functional', 'assumption', 'must', `Follows from what it does: ${net.map((j) => j.net).join(', and ')}.`); decisions.push(`A network connection was added, because ${net.map((j) => j.net).join(', and ')}.`); }
  const kin = boardFamily(idea, catalog); const asked = COMPUTE.find((c) => c.re.test(idea)); const picked = opts.board ? catalog.find((c) => c.id === opts.board && isController(c)) : undefined; const boards = (opts.own ?? []).map((o) => catalog.find((c) => c.id === o.componentId)).filter((c): c is CatalogPart => !!c && isController(c) && !banned(c));
  // "My old Raspberry Pi" with one on the shelf means that one, not the newest model.
  const anyPi = !!asked && asked.pick.test('Raspberry Pi 5') && !/\bpi ?5\b/i.test(idea) && !kin; const shelfPi = anyPi ? boards.find((c) => c.family === 'raspberry-pi') : undefined; const named = anyPi && (shelfPi || (opts.own ?? []).some((o) => !o.componentId && /raspberry pi (?!pico)/i.test(o.name))) ? undefined : asked; const mine = shelfPi ?? (anyPi && !named ? undefined : boards[0]);
  const senses = /\b(?:measures?|measuring|senses?|sensing|detects?|detecting|monitors?|monitoring|tracks?|tracking|watch(?:es)?|notices?)\b/i.exec(idea);
  const grasped = !!asked || comms.length > 0 || jobs.length > 0 || SCREEN.test(idea) || WANTS.some((w) => w.re.test(idea) || w.alt?.test(idea)) || /\b(?:cyberdeck|computer|robot|rover|clock|lamp|console|controller|terminal|firmware|microcontroller)\b/i.test(idea);
  const heavy = wantsComputer(rest);
  /* Several models of one Raspberry Pi in the library do not say which one the owner has. To pick one, or one of another generation, would be a guess. */ const several = (l: string[]) => { const have = catalog.filter((c) => isController(c) && l.some((o) => names(c.name, o))); return !have.length || (have.length > 1 && have.every((c) => c.family === 'raspberry-pi')); };
  let mcu: CatalogPart | undefined; let open: string | undefined; const unsettled = (opts.own ?? []).find((o) => !o.componentId && boardFamily(o.name, catalog)); const anyOwn = anyPi && !shelfPi && !unsettled && /\b(?:my|old|spare|existing|own|lying around)\b[^.;,]{0,24}\braspberry pi\b/i.test(idea) ? { name: 'Raspberry Pi', spec: undefined, options: ['Raspberry Pi 5', 'Raspberry Pi 4', 'Raspberry Pi 3', 'Raspberry Pi Zero'] } : null; const either = kin ?? (!named && !picked && !mine && unsettled ? boardFamily(unsettled.name, catalog) : null) ?? anyOwn;
  if (picked) { mcu = picked; decisions.push(`You chose ${mcu.name} as the main board.`); req(`Built around ${mcu.name}.`, 'electrical', 'user');
  } else if (either && (either.spec || !either.options.length || either === anyOwn || several(either.options))) {
    // The exact board is known by name, or nobody can say which member of the family it is. Another board never takes its place.
    mcu = either.spec; heard.push({ phrase: either.name, meaning: either.options.length ? 'The main board, model not settled' : `Built around a ${either.name}` }); req(`Built around a ${either.name}.`, 'electrical', 'user');
    if (!mcu) { open = either.name; decisions.push(either.options.length ? `You named a ${either.name}. There are several, so none was chosen for you.` : `You named the ${either.name}. Your library has no documents of it yet, so its pins and power needs are left open.`); claim(doc.unknowns, either.options.length ? `Which ${either.name} it is: ${either.options.join(', ')}.` : `Pins, power needs and size of the ${either.name}. Its documents have not been read yet.`, 'unknown'); }
  } else if (mine && !named) { mcu = mine; if (shelfPi) heard.push({ phrase: /\braspberry pi\b/i.exec(idea)?.[0] ?? 'Raspberry Pi', meaning: `The ${mcu.name} you own` }); decisions.push(`${mcu.name} is the main board, because you have one.`);
  } else if (named) {
    mcu = catalog.find((c) => isController(c) && named.pick.test(`${c.name} ${c.mpn}`));
    heard.push({ phrase: named.re.exec(idea)![0], meaning: `Built around ${named.label}` });
    req(`Built around ${named.label}.`, 'electrical', 'user');
    if (mcu) decisions.push(`You named ${named.label}. I picked the exact board ${mcu.name}, because ratings and pinouts belong to exact boards. Change it if yours differs.`); if (kin?.options.length) claim(doc.unknowns, `Which ${kin.name} it is: ${kin.options.join(', ')}.`, 'unknown');
  } else if (grasped) {
    const re = heavy ? /raspberry pi 5/i : comms.some((c) => c.id === 'wifi' || c.id === 'bluetooth') ? /devkitc v4|esp32-devkitc(?!.*s3)/i : /pico(?! 2)/i;
    const radio = comms.some((c) => c.id === 'wifi' || c.id === 'bluetooth'); for (const r of [re, ...(aside.out.length ? heavy ? [] : radio ? [/pico w/i, /esp32-devkitc/i] : [/pico(?! 2)/i, /uno r3/i, /esp32-devkitc/i] : [])]) { mcu = catalog.find((c) => isController(c) && !banned(c) && r.test(`${c.name} ${c.mpn}`)); if (mcu) break; }
    if (mcu) decisions.push(`You did not name a controller. ${mcu.name} is assumed because ${heavy ? 'this needs a full operating system' : comms.length ? 'it has radio built in' : 'nothing here needs a radio'}.`);
  }
  const mcuBasis = named || picked || kin ? 'user' as const : 'assumption' as const;
  const parts: ProjectPart[] = doc.parts;
  const refs = new Map<string, number>();
  const nextRef = (p: string) => { const n = (refs.get(p) ?? 0) + 1; refs.set(p, n); return `${p}${n}`; };
  const addPart = (o: { prefix: string; name: string; role: string; spec: CatalogPart | undefined; rail?: string | undefined; basis: ProjectPart['basis']; note?: string; ohms?: number }): ProjectPart => {
    const p: ProjectPart = { ref: nextRef(o.prefix), name: o.name, role: o.role, qty: 1, currentBasis: 'unknown', costBasis: 'unknown', basis: o.basis, status: 'proposed', x: 0, y: 0, ...(o.spec ? { componentId: o.spec.id } : {}), ...(o.rail ? { railId: o.rail } : {}), ...(o.note ? { note: o.note } : {}), ...(o.ohms ? { ohms: o.ohms } : {}) };
    parts.push(p); return p;
  };

  // Rails
  const isPi = mcu?.family === 'raspberry-pi' || (!!open && /raspberry pi (?!pico)/i.test(open));
  const usb = USB_FED.exec(idea);
  const battery = CELLS.exec(idea);
  if (usb) { heard.push({ phrase: usb[0], meaning: 'Power over USB' }); req('Runs from a USB supply.', 'electrical', 'user'); }
  if (battery) { heard.push({ phrase: battery[0], meaning: 'Battery power, planned for a later phase' }); req('Runs from a battery in its final form.', 'electrical', 'user', 'should', 'Postponed. The first prototype is bench or USB powered.'); decisions.push('You asked for a battery. The draft starts with an external supply and keeps the battery as a separate, reviewed step.'); }
  const rec = mcu?.ratings.recommendedSupplyMa?.typ; const want5 = rec ?? (isPi || open ? undefined : 500);
  doc.rails.push({ id: 'v5', name: '5 V input', volts: 5, ...(want5 ? { maxMa: want5 } : {}), source: 'external', conversion: 'none', basis: 'assumption', note: rec ? `Assumes a supply as strong as the maker recommends for ${mcu!.name}.` : isPi || open ? 'How strong the supply has to be is not known for this board yet.' : 'Assumes a basic USB port at 500 mA. Raise this if you use a stronger supply.' });
  let u1: ProjectPart | undefined;
  if (mcu) {
    u1 = addPart({ prefix: 'U', name: mcu.name, role: 'Main controller', spec: mcu, rail: 'v5', basis: mcuBasis });
    const r33 = pinRail(mcu, 3.3);
    if (r33) doc.rails.push({ id: 'v33', name: '3.3 V logic', volts: 3.3, source: 'regulator', inputRailId: 'v5', partRef: u1.ref, conversion: isPi || mcu.family === 'rp2-board' ? 'switching' : 'linear', basis: 'assumption', note: 'Made by the regulator on the controller board. The converter type is assumed; check the board schematic.' });
    doc.targetHardware = mcu.name;
  } else if (open) { u1 = addPart({ prefix: 'U', name: open, role: 'Main controller', spec: undefined, rail: 'v5', basis: 'user' }); doc.targetHardware = open;
  } else if (!grasped) { decisions.push('Nothing in this text names a part or a function I know, so no hardware was chosen. Say what it should sense, show, move or connect to.'); claim(doc.unknowns, 'What the device senses, shows, moves or connects to.', 'unknown');
  } else { missing.push('controller'); addPart({ prefix: 'U', name: 'Controller, not chosen', role: 'Main controller', spec: undefined, rail: 'v5', basis: 'unknown' }); u1 = parts[0]; }
  const logicRail = doc.rails.some((r) => r.id === 'v33') ? 'v33' : 'v5';

  // Everything else that was asked for
  interface Item { want: Want; part: ProjectPart; spec: CatalogPart | undefined }
  const items: Item[] = [];
  // "A display" without a kind: a small status display unless the project runs a desktop.
  const plainScreen = WANTS.some((w) => w.family === 'display' && w.re.test(idea)) || WANTS.find((w) => w.key === 'eink')!.re.test(idea) ? null : /\b(?:no|without)\s+(?:an? |any |the )?(?:\w+ )?$/i.test(rest.slice(0, SCREEN.exec(rest)?.index ?? 0)) ? null : SCREEN.exec(rest); const needScreen = !plainScreen && jobs.some((j) => j.screen) && !WANTS.some((w) => w.block === 'display' && w.re.test(idea));
  const screenKey = needScreen ? 'oled' : plainScreen && (isPi && !/^(?:status|small|tiny|little)/i.test(plainScreen[0]) ? 'touch' : 'oled');
  if (plainScreen) { decisions.push(`You asked for "${plainScreen[0]}" without saying which kind. ${screenKey === 'oled' ? 'A small I2C OLED' : 'A touch display'} is assumed.`); claim(doc.unknowns, 'Size and kind of the display.', 'unknown'); }
  if (needScreen) { decisions.push('It shows something, so it needs a display. A small I2C OLED is assumed.'); claim(doc.unknowns, 'Size and kind of the display.', 'unknown'); }
  // "It has no display" is a decision of the owner, also when the rest of the idea would need one.
  const denied = [...text.matchAll(/\b(?:it )?(?:has|have|with|needs?|wants?) no ([^.;,]{2,60})|\bwithout (?:an? |any |the )?([^.;,]{2,60})/gi)].map((m) => (m[1] ?? m[2])!); const bars = (w: Want) => denied.some((d) => w.re.test(d) || w.alt?.test(d) || w.family === 'display' && SCREEN.test(d)); let told = false;
  for (const w of WANTS) {
    if (denied.length && bars(w)) { if ((w.key === screenKey && (needScreen || plainScreen) || w.re.test(idea)) && !told) { told = true; decisions.push(`You said it has no ${denied.find((d) => w.re.test(d) || w.alt?.test(d) || SCREEN.test(d))!.trim()}, so none is in the draft.${needScreen ? ' It is still open how it shows its result.' : ''}`); } continue; }
    const m = idea.match(w.re) ?? (w.alt && idea.match(w.alt)) ?? (w.key === screenKey ? plainScreen ?? (needScreen ? jobs.find((j) => j.screen)!.re.exec(idea) : null) : null);
    if (!m) continue;
    if (w.key === 'env' && jobs.some((j) => j.key === 'forecast' || j.key === 'host') && !w.re.test(rest)) continue;
    if (w.key === 'env' && WANTS.find((x) => x.key === 'probe')!.re.test(idea) && !/humidity|pressure|weather|climate/i.test(idea)) continue;
    if (w.key === 'button' && /\bkeyboard keys\b/i.test(idea)) continue;
    const n = w.countable ? countFrom(idea, m) : 1;
    if (!needScreen || w.key !== screenKey) heard.push({ phrase: `${n > 1 ? `${n} ` : ''}${m[0]}`, meaning: n > 1 ? `${w.meaning}, ${n} of them` : w.meaning });
    req(n > 1 ? `Has ${n} × ${w.label.toLowerCase()}.` : `Has: ${w.label.toLowerCase()}.`, 'functional', 'user');
    const spec = w.family && w.pick ? find(w.family, w.pick) : undefined;
    if (!spec) missing.push(w.label.toLowerCase());
    for (let i = 0; i < n; i++) {
      const rail = w.bus === 'pwm' || w.key === 'fan' || w.bus === 'hdmi' || w.bus === 'usb' || w.key === 'touch' ? 'v5' : ['button', 'encoder', 'led'].includes(w.key) || w.bus === 'driver' ? undefined : logicRail;
      items.push({ want: w, spec, part: addPart({ prefix: w.ref, name: spec?.name ?? `${w.label}, not chosen`, role: n > 1 ? `${w.label} ${i + 1}` : w.label, spec, rail, basis: spec ? 'assumption' : 'unknown', ...(spec ? {} : { note: 'No catalogue part matches yet. Research one and add it.' }) }) });
    }
  }
  // Parts from the shelf that the idea did not mention, but the owner wants in it.
  for (const o of opts.own ?? []) { const spec = catalog.find((c) => c.id === o.componentId); if (spec ? parts.some((p) => p.componentId === spec.id) : open === o.name || parts.some((p) => p.name === o.name)) continue; addPart({ prefix: spec && ['display', 'button', 'encoder', 'led', 'fan', 'motor', 'power', 'passive', 'connector'].includes(spec.family) ? { display: 'DS', button: 'SW', encoder: 'ENC', led: 'D', fan: 'FAN', motor: 'M', power: 'PS', passive: 'R', connector: 'J' }[spec.family as 'display'] : 'U', name: spec?.name ?? o.name, role: 'From your shelf', spec, basis: 'user', note: 'You want to use it. What it does here is still open.' }); claim(doc.unknowns, `What ${spec?.name ?? o.name} does in this design.`, 'unknown'); }
  if (shelf.size) { const got = parts.filter((p) => p.componentId && shelf.has(p.componentId)); if (got.length) decisions.push(`From your shelf: ${[...new Set(got.map((p) => p.name))].join(', ')}.`); }
  // A second board beside the main one. It takes over what a computer does badly, and how the two talk stays open.
  for (const n of opts.also ?? []) {
    const c = COMPUTE.find((x) => x.re.test(spell(n))); const spec = catalog.find((x) => x.id === n) ?? (c && !boardFamily(spell(n), catalog) ? catalog.find((x) => isController(x) && c.pick.test(`${x.name} ${x.mpn}`)) : undefined); if (spec && parts.some((p) => p.componentId === spec.id)) continue; const small = !!spec && !runsLinux(spec);
    const p = addPart({ prefix: 'U', name: spec?.name ?? n, role: isPi && small ? 'Controls and small displays' : 'Second board', spec, basis: 'user', note: 'You have one and want to use it.' }); heard.push({ phrase: n, meaning: isPi && small ? 'A second board for knobs, keys and lights' : 'A second board' });
    decisions.push(isPi && small ? `${u1?.name ?? 'The computer'} runs the main program. ${p.name} takes the knobs, keys and lights, because it starts at once and reads them without delay.` : `${p.name} is in the draft because you want to use it.`); claim(doc.unknowns, `How ${p.ref} and ${u1?.ref ?? 'the main board'} exchange data, over a USB cable or over serial wires, and how ${p.ref} gets its power.`, 'unknown'); if (spec && isPi && small) claim(doc.architecture.electrical, `A USB cable from ${u1?.name ?? 'the computer'} to ${spec.name} would carry data and power at once. Whether the port gives enough current has to be checked.`, 'assumption');
  }
  if (isPi && /\bcyberdeck\b/i.test(idea)) {
    if (!parts.some((p) => /^DS/.test(p.ref)) && !denied.some((d) => SCREEN.test(d))) { addPart({ prefix: 'DS', name: 'Main display, not chosen', role: 'Main display', spec: undefined, basis: 'unknown', note: 'A deck needs one. Size, connector and supply are open.' }); missing.push('main display'); }
    if (!parts.some((p) => /^KB/.test(p.ref))) { addPart({ prefix: 'KB', name: 'Keyboard, not chosen', role: 'Keyboard', spec: undefined, basis: 'unknown', note: 'A deck needs one. It may be a finished USB keyboard.' }); missing.push('keyboard'); }
    if (parts.some((p) => p.role === 'Main display' || p.role === 'Keyboard')) decisions.push('A deck needs a display and a keyboard. What you did not name is in the draft as an open place.');
  }
  if (/\b(?:small|compact|tiny|slim)\b/i.test(opts.wish ?? '')) { req('Stays small.', 'mechanical', 'user', 'should', 'No size was given, so nothing can be checked against it yet.'); claim(doc.unknowns, 'How small it has to be, in millimetres.', 'unknown'); }
  const drives = items.filter((i) => i.want.bus === 'driver');
  if (drives.length) {
    const drv = find('motor', /drv8833/i);
    for (let k = 0; k < Math.ceil(drives.length / 2); k++) addPart({ prefix: 'U', name: drv?.name ?? 'Motor driver, not chosen', role: 'Motor driver', spec: drv, basis: drv ? 'assumption' : 'unknown', note: 'Motors need their own supply. Its voltage is still open.' });
    claim(doc.unknowns, 'Motor supply voltage and stall current are not settled. The driver and the supply both depend on them.', 'unknown');
  }

  // Wiring, only where pins are documented on both sides
  let k = 0;
  const conn = (a: ProjectPart, ap: string, b: ProjectPart, bp: string, signal: Connection['signal'], net: string | undefined, note?: string) => { doc.connections.push({ id: `w${++k}`, from: { ref: a.ref, pin: ap }, to: { ref: b.ref, pin: bp }, signal, status: 'provisional', basis: 'assumption', ...(net ? { net } : {}), ...(note ? { note } : {}) }); };
  const pinBy = (s: CatalogPart | undefined, f: (p: Pin) => boolean) => s?.pins.find(f);
  if (mcu?.pins.length && u1) {
    const pool = new PinPool(mcu); const U = u1;
    const gnd = pinBy(mcu, (p) => p.role === 'ground'); const v33 = pinRail(mcu, 3.3); const v5 = pinRail(mcu, 5) ?? pinBy(mcu, (p) => p.role === 'power-out' && (p.volts ?? 0) >= 4.5);
    let bus: ReturnType<PinPool['i2c']>;
    for (const it of items) {
      const { spec, part, want } = it;
      if (!spec?.pins.length || !gnd) continue;
      const g = pinBy(spec, (p) => p.role === 'ground'); const vin = pinBy(spec, (p) => p.role === 'power-in');
      if (want.bus === 'i2c') {
        const sda = pinBy(spec, (p) => p.fns.includes('i2c-sda')); const scl = pinBy(spec, (p) => p.fns.includes('i2c-scl'));
        bus ??= pool.i2c();
        if (!bus || !sda || !scl) { claim(doc.unknowns, `${part.ref} could not be placed on an I2C bus from documented pins alone.`, 'unknown'); continue; }
        if (g) conn(U, gnd.name, part, g.name, 'ground', 'GND'); if (vin && v33) conn(U, v33.name, part, vin.name, 'power', '3V3');
        conn(U, bus.sda.name, part, sda.name, 'i2c', 'SDA', `Uses ${bus.why}.`); conn(U, bus.scl.name, part, scl.name, 'i2c', 'SCL');
      } else if (want.key === 'button') {
        const p = pool.gpio(); const ps = spec.pins.filter((x) => x.role === 'passive');
        if (p && ps.length >= 2) { conn(U, p.name, part, ps[0]!.name, 'gpio', `BTN${part.ref.slice(2)}`, 'Pressed reads low. Enable the internal pull-up in firmware.'); conn(U, gnd.name, part, ps.at(-1)!.name, 'ground', 'GND'); }
      } else if (want.key === 'encoder') {
        const by = (n: RegExp) => spec.pins.find((x) => n.test(x.name)); const A = by(/^(?:pin |terminal )?A\b/i), B = by(/^(?:pin |terminal )?B\b/i), C = by(/^(?:pin |terminal )?C\b/i), D = by(/^(?:pin |switch |terminal )?(?:D|1)\b/i), E = by(/^(?:pin |switch |terminal )?(?:E|2)\b/i);
        const pa = pool.gpio(), pb = pool.gpio(), ps = pool.gpio();
        if (A && B && C && pa && pb) { conn(U, pa.name, part, A.name, 'gpio', `${part.ref}_A`, 'Enable the internal pull-up in firmware.'); conn(U, pb.name, part, B.name, 'gpio', `${part.ref}_B`); conn(U, gnd.name, part, C.name, 'ground', 'GND'); }
        if (D && E && ps) { conn(U, ps.name, part, D.name, 'gpio', `${part.ref}_SW`); conn(U, gnd.name, part, E.name, 'ground', 'GND'); }
      } else if (want.key === 'led') {
        const res = catalog.find((c) => c.family === 'passive' && c.ratings.resistanceOhm?.typ === 330); const p = pool.gpio(true); const a = pinBy(spec, (x) => /^(a|anode|\+)/i.test(x.name)); const c = pinBy(spec, (x) => /^(k|c|cathode|-)/i.test(x.name));
        if (p && a && c && res?.pins.length === 2) { const r = addPart({ prefix: 'R', name: res.name, role: `Limits current of ${part.ref}`, spec: res, basis: 'assumption', ohms: 330 }); conn(U, p.name, r, res.pins[0]!.name, 'gpio', part.ref); conn(r, res.pins[1]!.name, part, a.name, 'gpio', `${part.ref}_A`); conn(U, gnd.name, part, c.name, 'ground', 'GND'); }
      } else if (want.bus === 'pwm') {
        const s = pinBy(spec, (x) => x.role === 'signal'); const p = pool.pwm();
        if (s && p && g && vin && v5) { conn(U, p.name, part, s.name, 'pwm', `${part.ref}_PWM`); conn(U, gnd.name, part, g.name, 'ground', 'GND'); conn(U, v5.name, part, vin.name, 'power', '5V', 'Fine for one small unloaded servo. Give servos their own 5 V supply as soon as they do work.'); }
      } else if (want.bus === '1-wire') {
        const s = pinBy(spec, (x) => x.role === 'signal'); const p = pool.gpio(true); const r = catalog.find((c) => c.family === 'passive' && (c.ratings.resistanceOhm?.typ ?? 0) >= 4600 && (c.ratings.resistanceOhm?.typ ?? 0) <= 4800);
        if (s && p && g && vin && v33) { conn(U, p.name, part, s.name, 'gpio', 'OW'); conn(U, gnd.name, part, g.name, 'ground', 'GND'); conn(U, v33.name, part, vin.name, 'power', '3V3'); if (r?.pins.length === 2) { const R = addPart({ prefix: 'R', name: r.name, role: '1-Wire pull-up', spec: r, basis: 'assumption', ohms: r.ratings.resistanceOhm!.typ! }); conn(U, v33.name, R, r.pins[0]!.name, 'power', '3V3'); conn(U, p.name, R, r.pins[1]!.name, 'gpio', 'OW'); } }
      }
    }
  }
  const unwired = parts.filter((p) => p !== u1 && !doc.connections.some((c) => c.from.ref === p.ref || c.to.ref === p.ref));
  if (unwired.length) claim(doc.unknowns, `Connections for ${unwired.map((p) => p.ref).join(', ')} are not planned yet, because ${unwired.length > 1 ? 'their' : 'its'} interface or pinout is not settled.`, 'unknown');
  for (const m of missing) claim(doc.unknowns, `No exact part chosen for: ${m}.`, 'unknown');

  if (/\bcyberdeck\b/i.test(idea) && !isPi) claim(doc.unknowns, `Which computer runs the deck itself. ${mcu?.name ?? 'The controller'} can handle controls and small displays, not a desktop.`, 'unknown');
  if (/\b(?:portable|hand-?held|pocket|wearable|outdoors?)\b/i.test(idea) && !battery && !usb) claim(doc.unknowns, 'How it is powered away from a wall socket.', 'unknown');
  if (grasped && !doc.budget.amount) claim(doc.unknowns, 'What it may cost. No price is entered yet.', 'unknown');

  // A voltage that was named and that nothing here has is said, not forgotten.
  for (const v of new Set([...whole.matchAll(/(?<![\w.,])(\d{1,4}(?:[.,]\d{1,2})?)\s*v(?:olts?|dc|ac)?\b/gi)].map((m) => Number(m[1]!.replace(',', '.'))))) if (v > 0 && !doc.rails.some((r) => Math.abs(r.volts - v) < 0.05)) claim(doc.unknowns, v > 50 ? `You named ${v} V. Nothing here is planned at that voltage, and nobody should build it from a draft like this.` : `You named ${v} V. No supply of this draft has it. What needs ${v} V, and where does it come from?`, 'unknown');

  // Form and mechanics
  for (const f of FORMS) { const m = f.re.exec(idea); if (m) { heard.push({ phrase: m[0], meaning: f.label }); req(`${f.label}.`, 'mechanical', 'user', 'should', f.note); } }
  const mech = doc.architecture.mechanical;
  claim(mech, 'A two-part printed enclosure: a tray that carries the boards on standoffs, and a lid with the user controls.', 'assumption');
  claim(mech, 'Screws into printed bosses or brass inserts, so it can be opened again for repair.', 'assumption');
  claim(mech, 'Fit gap between printed parts of 0.3 mm per side until a test print says otherwise.', 'assumption');
  for (const p of parts) { const s = catalog.find((c) => c.id === p.componentId); if (s && !['passive', 'led'].includes(s.family) && !doc.envelope.some((e) => e.item === s.name)) doc.envelope.push({ id: `e${doc.envelope.length + 1}`, item: s.name, dims: s.dims && s.dims.basis !== 'unknown' ? { l: s.dims.l, w: s.dims.w, ...(s.dims.h ? { h: s.dims.h } : {}) } : {}, basis: s.dims?.src ? s.dims.basis : 'unknown', ...(s.dims?.src ? { source: s.dims.src } : {}) }); }
  doc.enclosure = suggestEnclosure(doc, catalog);

  // Electrical and software architecture
  const el = doc.architecture.electrical;
  claim(el, `${doc.rails[0]!.name} feeds the controller board. ${logicRail === 'v33' ? 'Its on-board regulator makes 3.3 V for the small modules.' : ''}`.trim(), 'assumption');
  if (items.some((i) => i.want.bus === 'i2c')) claim(el, 'Displays and sensors share one I2C bus with two signal wires.', 'assumption');
  if (items.some((i) => ['button', 'encoder'].includes(i.want.key))) claim(el, 'Buttons and encoders switch to ground, using the pull-ups inside the controller.', 'assumption');
  if (isPi) claim(el, 'Raspberry Pi GPIO is 3.3 V only and has no analog inputs.', 'assumption', 'See the linked board documentation in Components.');
  const sw = doc.architecture.software;
  const linux = isPi;
  claim(sw, linux ? 'Raspberry Pi OS with a small service per hardware concern and one user-facing application.' : 'One main loop that never blocks: read inputs, update state, draw, talk to the network.', 'assumption');
  claim(sw, linux ? 'Hardware access sits behind a thin module, so the application also runs on a laptop without hardware.' : 'Input decoding and state logic stay free of board calls, so they can be compiled and tested on this computer.', 'assumption');
  if (items.some((i) => ['button', 'encoder'].includes(i.want.key))) claim(sw, 'Inputs are debounced in software with a window of about 10 ms.', 'assumption');
  for (const j of jobs) if (j.software) claim(sw, j.software, 'assumption');
  if (comms.length) claim(sw, 'The device keeps working when the network is down, and reconnects with growing pauses. Credentials live in a separate file that is never committed.', 'assumption');
  doc.firmware = linux ? null : { framework: 'pio-arduino', board: mcu?.id ?? '' };

  // Risks
  let kn = 0;
  const risk = (title: string, area: ProjectDoc['risks'][number]['area'], likelihood: number, impact: number, mitigation: string) => { doc.risks.push({ id: `k${++kn}`, title, area, likelihood, impact, mitigation, status: 'open', basis: 'assumption' }); };
  for (const h of hazards([goal, whole, opts.name, ...(opts.limits ?? []), ...(opts.own ?? []).map((o) => o.name)]).reverse()) { risk(h === 'battery' ? 'The idea works on lithium cells' : 'The idea involves a voltage that can kill', 'safety', 4, 5, HAZARD_SAYS[h]); decisions.unshift(HAZARD_SAYS[h]); }
  risk('A danger that no rule here recognised', 'safety', 2, 5, STANDING);
  risk('The board on the desk is a different variant from the one in the catalogue', 'electrical', 3, 4, 'Compare the silkscreen and pinout with the documented part before wiring.');
  if (comms.some((c) => c.id === 'wifi')) risk('Radio bursts pull the 3.3 V rail low and reset the board', 'electrical', 3, 3, 'Keep the supply above the peak budget, use short thick USB cables, and add bulk capacitance near the board.');
  if (battery) risk('Lithium battery fire or damage', 'safety', 2, 5, 'Keep the battery out of the first prototype. Later use a protected pack and a finished charger module, with a separate review.');
  if (items.some((i) => i.want.key === 'relay')) risk('Contact with mains voltage', 'safety', 2, 5, 'Do not build mains switching yourself. Use a certified smart plug or an enclosed certified module.');
  if (drives.length || items.some((i) => i.want.key === 'servo')) risk('Motor stall current browns out the logic supply', 'electrical', 4, 3, 'Separate motor supply with a shared ground, and bulk capacitance at the driver.');
  if (missing.length) risk('Some parts are not chosen, so budget and pins may change', 'supply', 4, 2, 'Settle these before the first order.');
  risk('Printed enclosure does not fit the real parts', 'mechanical', 3, 2, 'Measure the real parts, enter the numbers, and print only the connector wall first.');

  // Validation and assembly
  let vn = 0;
  const chk = (t: string, method: ProjectDoc['checks'][number]['method'], expected?: string) => { doc.checks.push({ id: `v${++vn}`, text: t, method, status: 'pending', ...(expected ? { expected } : {}) }); };
  chk('Board variant and pin labels match the documentation', 'inspection');
  chk('Electrical rules show no errors', 'calculation', 'Zero errors, and every "unknown" either resolved or accepted.');
  if (!linux) { chk('Input logic passes its tests on this computer', 'tool'); chk('Firmware compiles for the exact board', 'tool'); }
  chk('No short between supply and ground, power off', 'measurement', 'Well above 100 Ω after capacitors have charged.');
  chk('3.3 V rail under load', 'measurement', '3.3 V ± 5 %');
  chk('Current with everything on', 'measurement', 'Near the typical figure in the power budget.');
  if (items.some((i) => i.want.bus === 'i2c')) chk('I2C scan finds exactly the expected addresses', 'measurement');
  for (const i of items.filter((x) => ['button', 'encoder'].includes(x.want.key)).slice(0, 1)) chk(`Each ${i.want.label.toLowerCase()} gives one event per action`, 'measurement');
  if (comms.length) chk('Device recovers by itself after the network is switched off and on', 'measurement');
  const st = (title: string, detail: string, extra: { warning?: string; verify?: string } = {}) => { doc.steps.push({ id: `s${doc.steps.length + 1}`, title, detail, done: false, ...extra }); };
  st('Gather and identify the parts', 'Compare every board with its documentation. Photograph the labels.', { verify: 'Each part number matches the parts list.' });
  st('Bring up the controller alone', 'Power it over USB and run a blink sketch, with nothing else connected.', { verify: 'The board is recognised and the LED blinks.' });
  st('Add one module at a time', 'Follow the generated wiring steps. Test each module with a small example before adding the next.', { warning: 'Disconnect power before changing wires.', verify: 'Each module works alone and together with the earlier ones.' });
  st('Measure and record', 'Measure rail voltage and current, and enter them in Experiments.', { verify: 'Values lie near the budget.' });
  st('Fit it into the enclosure', 'Print a test piece first. Then mount the boards on standoffs.', { verify: 'All connectors are reachable and no wire is pinched.' });

  layout(doc, items, u1, comms.map((c) => c.label), catalog);
  doc.intendedUse = FORMS.filter((f) => f.re.test(idea)).map((f) => f.label).join('. ');
  for (const p of parts) { const s = catalog.find((c) => c.id === p.componentId); const url = s?.datasheetUrl ?? s?.sourceUrl; if (url && !doc.references.some((r) => r.url === url)) doc.references.push({ id: `f${doc.references.length + 1}`, title: `${s!.name} documentation`, url }); }
  const notUnderstood = leftovers(spell(opts.wish ?? goal), heard).filter((w) => !(money && money.words.includes(w.toLowerCase())));
  // What a device should measure is its purpose. If no sensor came out of that, it is the first thing to settle, not a footnote.
  if (senses && !items.some((i) => i.want.block === 'sensor')) claim(doc.unknowns, `What exactly it should measure, and with which sensor.${notUnderstood.length ? ` These words were not recognised: ${notUnderstood.join(', ')}.` : ''}`, 'unknown'); else  if (notUnderstood.length) claim(doc.unknowns, `What these words mean for the design: ${notUnderstood.join(', ')}.`, 'unknown');
  return { doc, heard, notUnderstood, decisions, boards: grasped || picked || mine ? boardsFor(idea, heavy || isPi || /\b(?:touch ?(?:screen|display)|hdmi|keyboards?|kiosk|media player|desktop)\b/i.test(idea), comms.some((c) => c.id === 'wifi' || c.id === 'bluetooth'), catalog, mcu?.id, isPi && !heavy, shelf, [...new Set(items.flatMap((i) => (i.spec ? [i.spec] : [])))]) : [] };
}

function titleFrom(whole: string) {
  // "I want to use my old Pi to measure the soil": the purpose names the thing, not the part it is made from.
  const use = /\b(?:use|using|turn|put|take|reuse)\b[^.;]*?\b(?:to|for|into|as)\s+(?:an?\s+)?([^.;]{4,})/i.exec(whole); const idea = use ? `build ${use[1]!}` : whole;
  const m = /\b(?:want|build|make|need|create|design)\s+(?:me\s+)?(?:an?|the|some|to build an?|to make an?)?\s*([^.,;]+?)(?:\s+(?:with|that|which|for|using|so|to)\b|[.,;]|$)/i.exec(idea);
  const t = (m?.[1] ?? idea.split(/[.,;\n]| (?:with|that|which|for|using) /)[0] ?? '').trim().replace(/^(?:an?|the)\s+/i, '').split(/\s+/).slice(0, 6).join(' ').replace(/(?:\s+(?:of|the|my|our|and|or|is|are|an?|to|in|on|at|with|for|from|how|what))+$/i, '');
  // "Something that shows my calendar" is named by what it does.
  if (/^(?:some)?(?:thing|device|gadget)$/i.test(t)) { const x = /\b(?:something|thing|device|gadget)\s+(?:that|which|to)\s+([^.,;]{4,60})/i.exec(whole)?.[1]?.trim().split(/\s+/).slice(0, 6).join(' '); if (x) return x[0]!.toUpperCase() + x.slice(1); }
  return t ? t[0]!.toUpperCase() + t.slice(1) : 'Untitled invention';
}
const COMMON = new Set('station measure measures measuring sense senses detect detects monitor monitors track tracks turn old new front panel portable i want a an the to with and or that which for my it is of on in at by from can so should would like build make create design device gadget thing has have using use some small little simple physical display screen show shows showing display turns long owns very much many deck reminder something when where into as be me our we this these those using plus also need needs one two three four five six seven eight real time live project machine system sensor sensors robot room run runs running work works home house put'.split(' '));
function leftovers(idea: string, heard: Heard[]) {
  const taken = new Set(heard.flatMap((h) => h.phrase.toLowerCase().split(/[^\w-]+/)));
  return [...new Set(idea.toLowerCase().split(/[^\w-]+/).filter((w) => w.length > 3 && !COMMON.has(w) && !taken.has(w)))].slice(0, 10);
}

function layout(doc: ProjectDoc, items: { want: Want; part: ProjectPart }[], u1: ProjectPart | undefined, comms: string[], catalog: CatalogPart[]) {
  const B = doc.blocks; const L = doc.links; let l = 0;
  const link = (from: string, to: string, kind: 'power' | 'data' | 'mechanical', label = '') => L.push({ id: `l${++l}`, from, to, kind, label });
  B.push({ id: 'b_power', label: doc.rails[0]!.name, kind: 'power', x: 360, y: 20, basis: 'assumption' });
  B.push({ id: 'b_core', label: u1?.name ?? 'Controller', kind: 'compute', x: 360, y: 170, basis: u1?.basis ?? 'unknown', ...(u1 ? { partRef: u1.ref } : {}) });
  link('b_power', 'b_core', 'power', '5 V');
  const left: typeof items = [], right: typeof items = [];
  const groups = new Map<string, { want: Want; parts: ProjectPart[] }>();
  for (const i of items) { const g = groups.get(i.want.key); if (g) g.parts.push(i.part); else groups.set(i.want.key, { want: i.want, parts: [i.part] }); }
  let li = 0, ri = 0;
  for (const g of groups.values()) {
    const inp = ['input', 'sensor'].includes(g.want.block); const id = `b_${g.want.key}`;
    B.push({ id, label: g.parts.length > 1 ? `${g.parts.length} × ${g.want.label.toLowerCase()}` : g.want.label, kind: g.want.block, x: inp ? 40 : 680, y: 40 + (inp ? li++ : ri++) * 110, partRef: g.parts[0]!.ref, basis: g.parts[0]!.basis });
    const lab = g.want.bus === 'i2c' ? 'I2C' : g.want.bus === 'pwm' ? 'PWM' : g.want.bus === 'gpio' ? 'GPIO' : g.want.bus === 'driver' ? 'via driver' : g.want.bus?.toUpperCase() ?? 'open';
    if (inp) link(id, 'b_core', 'data', lab); else link('b_core', id, 'data', lab);
  }
  comms.forEach((c, i) => { B.push({ id: `b_net${i}`, label: c, kind: 'comms', x: 360 + (i - (comms.length - 1) / 2) * 190, y: 330, basis: 'user' }); link('b_core', `b_net${i}`, 'data'); });
  void left; void right;
  arrangeParts(doc, catalog);
}

/** Lays parts out for the wiring diagram: controller in the middle column, the rest on both sides. */
export function arrangeParts(doc: ProjectDoc, catalog: CatalogPart[]) {
  const pins = (p: ProjectPart) => new Set(doc.connections.flatMap((c) => [c.from, c.to]).filter((e) => e.ref === p.ref).map((e) => e.pin)).size;
  const h = (p: ProjectPart) => 64 + Math.max(1, pins(p)) * 22;
  const main = doc.parts.find((p) => isController(catalog.find((c) => c.id === p.componentId))) ?? doc.parts[0];
  if (!main) return;
  main.x = 400; main.y = 40; const y = [40, 40];
  doc.parts.filter((p) => p !== main).forEach((p) => { const s = y[0]! <= y[1]! ? 0 : 1; p.x = s ? 800 : 0; p.y = y[s]!; y[s]! += h(p) + 28; });
}

/** A first enclosure around the largest board. Every number stays an assumption until the user measures it. */
export function suggestEnclosure(doc: ProjectDoc, catalog: CatalogPart[]): Enclosure | null {
  const boards = doc.parts.map((p) => catalog.find((c) => c.id === p.componentId)).filter((c): c is CatalogPart => !!c?.dims && c.dims.basis !== 'unknown' && (isController(c)));
  const b = boards.sort((x, y) => y.dims!.l * y.dims!.w - x.dims!.l * x.dims!.w)[0];
  if (!b?.dims) return null;
  const l = Math.max(b.dims.l, b.dims.w); const w = Math.min(b.dims.l, b.dims.w); const m = 10;
  return {
    inner: { l: Math.ceil(l + 2 * m), w: Math.ceil(w + 2 * m), h: 32 }, wall: 2.4, floor: 2.4, lid: 2.4, fitGap: 0.3, fitGapBasis: 'assumption',
    boards: [{ id: 'main', name: b.name, l, w, x: m, y: m, standoff: 5, postD: 6, holeD: 2.2, holes: [{ x: 3.5, y: 3.5 }, { x: l - 3.5, y: 3.5 }, { x: 3.5, y: w - 3.5 }, { x: l - 3.5, y: w - 3.5 }], basis: 'assumption' }],
    cutouts: [{ id: 'usb', name: 'USB cable', side: 'left', shape: 'rect', x: w / 2 + m, y: 9, w: 13, h: 8, basis: 'assumption' }],
    vents: { side: 'back', count: 5, slotW: 2, slotH: 14, pitch: 5 }, basis: 'assumption',
    note: 'Generated around the board outline. Mounting-hole and connector positions are placeholders: measure your board and correct them before printing.',
  };
}
