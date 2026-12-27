// What a pin is called, and by whom. "Pin 4" can be the fourth place on the connector, the number that a program uses, or the fourth leg of the chip.
// These numbers are kept apart here. None is worked out from another one, and one that no document gives is "not on record".
import type { Basis, CatalogPart, Pin, PinFn } from './catalog.ts';
import type { ProjectPart } from './project.ts';
import { pinsOf, type Lookup } from './wiring.ts';

export const NUMBERINGS = {
  label: { name: 'Name on the board', says: 'As the maker prints or lists it.' },
  position: { name: 'Place on the connector', says: 'Counted on the pin header or plug. It is what you count with your finger, not what a program uses.' },
  gpio: { name: 'GPIO number', says: 'The number that a program uses. It is not the place on the connector.' },
  digital: { name: 'Arduino number', says: 'The number that an Arduino sketch uses. It is not the name of the pin of the chip.' },
  package: { name: 'Leg of the package', says: 'Counted on the chip or transistor itself.' },
  chip: { name: 'Leg of the chip on the board', says: 'Where the line ends at the chip below. Seldom needed for wiring.' },
} as const;
export type Numbering = keyof typeof NUMBERINGS;
export interface PinNumbers { label: string; position: { connector: string | null; n: string } | null; gpio: number | null; digital: number | null; package: string | null; /** No record of the library holds this yet, so it is never shown as if it were known. */ chip: null }
export interface PinRule { kind: 'forbidden' | 'start-up' | 'direction' | 'voltage' | 'shared' | 'note'; text: string }
export interface PinCard { id: string; name: string; numbers: PinNumbers; /** Other names that the document gives for the same pin. */ aliases: string[]; role: Pin['role']; dir: Pin['dir'] | null; main: string; also: string[]; interfaces: string[]; volts: number | null; most: number | null; rules: PinRule[]; basis: Basis; src: string | null; /** Owner typed, maker's document, or a guess. */ status: 'maker’s document' | 'typed in by you' | 'other source' | 'not confirmed' }

/** A bare chip or transistor counts its own legs. A board counts places on its connectors. */
const BARE = /\b(?:to-?\d+|sot|[pcs]?dip|t?ssop|soic|so-?\d+|qfn|qfp|dfn|bga)/i; const isBare = (s: CatalogPart | undefined) => !!s && BARE.test(s.package);
const FN: Record<PinFn, string> = { gpio: 'General input or output', adc: 'Analog input', dac: 'Analog output', pwm: 'PWM output', touch: 'Touch input', 'i2c-sda': 'I2C data', 'i2c-scl': 'I2C clock', 'spi-sck': 'SPI clock', 'spi-mosi': 'SPI data out of the controller', 'spi-miso': 'SPI data into the controller', 'spi-cs': 'SPI select', 'uart-tx': 'UART transmit', 'uart-rx': 'UART receive', usb: 'USB', reset: 'Reset', enable: 'Enable', data: 'Data', clock: 'Clock', 'analog-out': 'Analog output', control: 'Control' };
export const fnName = (f: PinFn) => FN[f]; const BUS: Partial<Record<PinFn, string>> = { adc: 'Analog', dac: 'Analog', pwm: 'PWM', 'i2c-sda': 'I2C', 'i2c-scl': 'I2C', 'spi-sck': 'SPI', 'spi-mosi': 'SPI', 'spi-miso': 'SPI', 'spi-cs': 'SPI', 'uart-tx': 'UART', 'uart-rx': 'UART', usb: 'USB', gpio: 'GPIO', 'analog-out': 'Analog', touch: 'Touch' };
const ROLE: Record<Pin['role'], string> = { 'power-in': 'Takes power', 'power-out': 'Gives power', ground: 'Ground', signal: 'Signal', passive: 'Terminal', nc: 'Not connected inside' };
/** The GPIO number, only where the maker's own words give it: in the printed name, or first thing in the note on that pin. */
function gpioOf(x: Pin, s: CatalogPart | undefined): number | null {
  if (x.role !== 'signal') return null; const name = /^(?:GPIO|GP|IO)(\d{1,2})$/i.exec(x.name); if (name) return Number(name[1]); const said = /^GPIO ?(\d{1,2})\b/.exec(x.caution ?? ''); if (said) return Number(said[1]);
  // Some boards print the bare number. That counts only where the record says so.
  return s?.notes.some((n) => /printed as bare GPIO numbers/i.test(n)) && /^\d{1,2}$/.test(x.name) && x.fns.includes('gpio') ? Number(x.name) : null;
}
export function numbersOf(x: Pin, s: CatalogPart | undefined): PinNumbers {
  const m = /^(?:J?([A-Z][A-Z0-9]*?)-|(J\d+)-|([LR]))?(\d+(?:, ?\d+)*)$/i.exec(x.pos ?? ''); const connector = !m ? null : /^J\d+-/.test(x.pos!) ? x.pos!.split('-')[0]! : m[3] ? (m[3].toUpperCase() === 'L' ? 'left side' : 'right side') : m[1] ?? null; const bare = isBare(s); const d = s?.family === 'arduino-board' ? /^~?D(\d{1,2})(?:\/|$)/.exec(x.name) : null;
  return { label: x.name.replace(/\.\d+$/, ''), position: x.pos && !bare ? (m ? { connector, n: m[4]! } : { connector: null, n: x.pos }) : null, gpio: gpioOf(x, s), digital: d ? Number(d[1]) : null, package: bare ? x.pos ?? null : null, chip: null };
}
function rulesOf(x: Pin): PinRule[] {
  const out: PinRule[] = []; const c = x.caution ?? ''; if (x.reserved) out.push({ kind: 'forbidden', text: 'Do not use this pin. The board needs it for itself.' }); if (x.strap) out.push({ kind: 'start-up', text: 'Its level while the board starts decides how the board starts.' });
  if (x.role === 'signal' && x.dir === 'in' && !/input only/i.test(c)) out.push({ kind: 'direction', text: 'Input only.' }); if (x.role === 'signal' && x.dir === 'out') out.push({ kind: 'direction', text: 'Output only. Never join it with another output.' }); if (x.toSupply) out.push({ kind: 'voltage', text: 'It must not get more than the supply of its own part.' });
  if (/^same net as/i.test(c)) out.push({ kind: 'shared', text: c }); else if (c) out.push({ kind: 'note', text: c }); return out;
}
export function cardOf(ref: string, x: Pin, s: CatalogPart | undefined, basis: Basis, src: string | undefined): PinCard {
  const aliases = [...(/\/(?:[A-Z])/.test(x.name) && !/^GND/.test(x.name) ? x.name.replace(/^~/, '').split('/') : []), ...(x.caution?.match(/\b(?:U\d[RT]XD|S_V[PN]|ADC\d_CH\d+|ID_S[DC]|MT(?:MS|DI|DO|CK)|XTAL_\w+)\b/g) ?? []), ...(/^GPIO\d+/.exec(x.caution ?? '') ?? []), ...(/^Same net as (.+?)\.?$/.exec(x.caution ?? '')?.slice(1) ?? [])]; const io = s?.ratings.ioMaxV; const lv = s?.ratings.logicV; const main = x.role !== 'signal' ? ROLE[x.role] : x.fns[0] ? FN[x.fns[0]] : 'Signal';
  return { id: `${ref}:${x.name}`, name: x.name, numbers: numbersOf(x, s), aliases: [...new Set(aliases)].filter((a) => a !== x.name), role: x.role, dir: x.dir ?? null, main, also: x.role === 'signal' ? x.fns.slice(1).map((f) => FN[f]) : [], interfaces: [...new Set(x.fns.flatMap((f) => BUS[f] ?? []))], volts: x.volts ?? (x.role === 'signal' && lv && lv.basis !== 'unknown' ? lv.typ ?? lv.max ?? null : null), most: x.maxV ?? (x.role === 'signal' && io && io.basis !== 'unknown' ? io.max ?? io.typ ?? null : null), rules: rulesOf(x), basis, src: src ?? null, status: basis === 'verified' ? 'maker’s document' : basis === 'user' ? 'typed in by you' : basis === 'reported' ? 'other source' : 'not confirmed' };
}
export const cardsOf = (p: ProjectPart, lookup: Lookup): PinCard[] => { const k = pinsOf(p, lookup); const s = lookup(p.componentId); return k.pins.map((x) => cardOf(p.ref, x, s, k.basis as Basis, k.src)); };
/** All numbers of a pin in one line, each with the name of its counting. */
export const numbersText = (n: PinNumbers): string => [n.position ? `place ${n.position.n}${n.position.connector ? ` on ${n.position.connector}` : ' on the connector'}` : '', n.package ? `leg ${n.package} of the package` : '', n.gpio !== null ? `GPIO ${n.gpio}` : '', n.digital !== null ? `Arduino number ${n.digital}` : ''].filter(Boolean).join(', ');

export type PinFound = { kind: 'one'; pin: PinCard; by: Numbering | 'function' } | { kind: 'which'; pins: { pin: PinCard; by: Numbering | 'function' }[]; /** They do the same, so that any of them will do. */ same: boolean; ask: string } | { kind: 'none'; ask: string };
/** Finds a pin by what somebody calls it. When the words fit two countings with different pins, it asks and does not choose. */
export function findPin(words: string, cards: PinCard[], part: string): PinFound {
  const t = words.trim().replace(/\s+/g, ' '); if (!cards.length) return { kind: 'none', ask: `The pins of ${part} are not on record, so nobody can say which one "${t}" is. Add them from its datasheet.` };
  const hit: { pin: PinCard; by: Numbering | 'function' }[] = []; const add = (by: Numbering | 'function', f: (c: PinCard) => boolean) => { for (const c of cards) if (f(c) && !hit.some((h) => h.pin.name === c.name)) hit.push({ pin: c, by }); }; const l = t.toLowerCase(); const same = (a: string, b: string) => a.toLowerCase().replace(/^~/, '') === b.toLowerCase().replace(/^~/, '');
  const place = /^(?:(?:physical|header|board|connector) )?(?:pin|place|position|pos)(?: (?:no\.?|number|#))? ?(\d{1,2})(?: (?:on|of) (?:the )?(j\d+|header|connector|left(?: side)?|right(?: side)?))?$/.exec(l); const gpio = /^(?:gpio|gp|io|bcm)[ -]?(?:pin )?(\d{1,2})$/.exec(l); const dig = /^(?:d|digital (?:pin )?|arduino (?:pin )?)(\d{1,2})$/.exec(l); const exactPlace = /^(?:physical|header|board|connector) |^(?:place|position|pos)\b/.test(l) || !!place?.[2]; const leg = /^(?:leg|package pin|chip pin) ?(\d{1,2})$/.exec(l); const conn = /^(j\d+|[a-z]+)-(\d{1,2})$/.exec(l);
  const at = (c: PinCard, n: string, on?: string) => !!c.numbers.position && c.numbers.position.n === n && (!on || on === 'header' || on === 'connector' || (c.numbers.position.connector ?? '').toLowerCase().startsWith(on));
  if (gpio) { add('gpio', (c) => c.numbers.gpio === Number(gpio[1])); if (!hit.length && cards.some((c) => c.numbers.gpio !== null || c.numbers.digital !== null)) return { kind: 'none', ask: `No pin on ${part} is documented as GPIO ${gpio[1]}.` }; }
  else if (leg) add('package', (c) => c.numbers.package === leg[1]); else if (conn && cards.some((c) => c.numbers.position?.connector?.toLowerCase() === conn[1])) add('position', (c) => at(c, conn[2]!, conn[1]!));
  else if (place) { add('position', (c) => at(c, place[1]!, place[2])); add('package', (c) => c.numbers.package === place[1]); if (!exactPlace) { add('label', (c) => c.numbers.label === place[1]); add('gpio', (c) => c.numbers.gpio === Number(place[1])); add('digital', (c) => c.numbers.digital === Number(place[1])); } }
  else { add('label', (c) => same(c.name, t)); if (!hit.length) { add('label', (c) => same(c.numbers.label, t) || c.aliases.some((a) => same(a, t))); if (dig) add('digital', (c) => c.numbers.digital === Number(dig[1])); if (/^\d{1,2}$/.test(t)) { add('position', (c) => at(c, t)); add('package', (c) => c.numbers.package === t); add('gpio', (c) => c.numbers.gpio === Number(t)); add('digital', (c) => c.numbers.digital === Number(t)); } } else if (/^\d{1,2}$/.test(t)) { add('position', (c) => at(c, t)); add('package', (c) => c.numbers.package === t); }
    if (!hit.length) { const role = /^(?:gnd|ground|minus|negative)$/.test(l) ? 'ground' : /^(?:vcc|vin|power|supply|plus|positive)$/.test(l) ? 'power-in' : null; if (role) add('function', (c) => c.role === role); const f = /^(?:i2c )?sda$|^i2c data$/.test(l) ? FN['i2c-sda'] : /^(?:i2c )?scl$|^i2c clock$/.test(l) ? FN['i2c-scl'] : /^tx$|^uart tx$/.test(l) ? FN['uart-tx'] : /^rx$|^uart rx$/.test(l) ? FN['uart-rx'] : null; if (f) add('function', (c) => c.main === f || c.also.includes(f)); } }
  if (!hit.length) return { kind: 'none', ask: `${part} has no pin on record that is called "${t.slice(0, 60)}".` }; if (hit.length === 1) return { kind: 'one', ...hit[0]! };
  const alike = hit.every((h) => h.pin.role === hit[0]!.pin.role && h.pin.role !== 'signal' && h.pin.numbers.label === hit[0]!.pin.numbers.label); return { kind: 'which', pins: hit, same: alike, ask: alike ? `${part} has ${hit.length} pins called ${hit[0]!.pin.numbers.label}. They do the same.` : `"${t.slice(0, 60)}" fits ${hit.length} pins of ${part}. Which one do you mean?` };
}
/** Two boards can use one name for different places. Swapping the board under the same wires is then a mistake. */
export function sameNameElsewhere(a: PinCard[], b: PinCard[]): { name: string; a: string; b: string }[] { return a.flatMap((x) => { const y = b.find((q) => q.name === x.name); return y && x.numbers.position && y.numbers.position && (x.numbers.position.n !== y.numbers.position.n || x.numbers.position.connector !== y.numbers.position.connector) ? [{ name: x.name, a: numbersText(x.numbers), b: numbersText(y.numbers) }] : []; }); }
