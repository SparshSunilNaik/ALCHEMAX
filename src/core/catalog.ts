// Component catalogue schema. Catalogue entries are data (catalog/*.json); adding a part never needs a code change.
import { z } from 'zod';

/** Where a statement comes from. Every engineering claim in ALCHEMAX carries exactly one of these. */
export const Basis = z.enum(['verified', 'reported', 'user', 'calculated', 'assumption', 'ai', 'unknown']);
export type Basis = z.infer<typeof Basis>;

export const HttpUrl = z.string().max(600).regex(/^https?:\/\/[^\s"'<>]+$/, 'must be a web address');

export const FAMILIES = {
  'esp32-board': 'ESP32 boards',
  'arduino-board': 'Arduino-compatible boards',
  'raspberry-pi': 'Raspberry Pi computers',
  'rp2-board': 'RP2040 / RP2350 boards',
  display: 'Displays',
  button: 'Buttons',
  encoder: 'Rotary encoders',
  sensor: 'Sensors',
  regulator: 'Regulators',
  'level-shifter': 'Logic-level converters',
  connector: 'Connectors',
  passive: 'Resistors and capacitors',
  led: 'LEDs',
  usb: 'USB peripherals',
  fan: 'Fans and cooling',
  motor: 'Small motors and drivers',
  power: 'Power supplies and modules',
  // Added in 1.1, for parts that come from research.
  computer: 'Single-board computers', board: 'Other development boards', camera: 'Cameras', storage: 'Storage', ic: 'Integrated circuits', mechanical: 'Mechanical parts', other: 'Other parts',
} as const;
export const Family = z.enum(Object.keys(FAMILIES) as [keyof typeof FAMILIES, ...(keyof typeof FAMILIES)[]]);
export type Family = z.infer<typeof Family>;

/** Units used by ratings. The key fixes the unit, so a rating can never be stored in the wrong one. */
export const RATING_UNITS = {
  supplyV: 'V', // permitted input supply range at the supply pin
  logicV: 'V', // nominal logic level of the part's I/O (typ)
  ioMaxV: 'V', // absolute or recommended maximum voltage on a signal pin (max)
  supplyMa: 'mA', // own current draw (typ / max)
  recommendedSupplyMa: 'mA', // what the supply should be able to deliver (typ). Never the draw of the part itself
  usbTotalMa: 'mA', // what all USB devices on a computer may draw together (max)
  gpioMaxMa: 'mA', // maximum current per I/O pin (max)
  outputV: 'V', // regulator or supply output (typ, or min/max if adjustable)
  outputMaxMa: 'mA', // regulator or supply rated output current (max)
  dropoutV: 'V', // regulator dropout (max at rated load)
  efficiencyPct: '%', // switching regulator efficiency (typ)
  thetaJaCW: '°C/W', // junction-to-ambient thermal resistance (typ)
  tjMaxC: '°C', // max junction temperature
  forwardV: 'V', // LED forward voltage (typ/max)
  forwardMa: 'mA', // LED max continuous forward current (max)
  resistanceOhm: 'Ω', // value of a resistor (typ). At an LED: the resistor that is built into it
  capacitanceNf: 'nF', // value of a capacitor (typ)
  powerW: 'W', // power rating
  stallMa: 'mA', // motor stall current
  busPullupOhm: 'Ω', // on-board I2C pull-up value
  tempC: '°C', // operating temperature
} as const;
export type RatingKey = keyof typeof RATING_UNITS;

/** Where a figure was read. Kept with the value, so that it can be looked up again years later. */
export const Proof = z.object({
  /** The words of the document, not a summary. */
  quote: z.string().max(400).default(''), where: z.string().max(200).default(''), title: z.string().max(300).default(''),
  origin: z.enum(['maker', 'seller', 'third-party', 'your-file', 'you']), method: z.enum(['table', 'text', 'shop-data', 'model', 'by-hand']), conditions: z.string().max(300).optional(),
  retrieved: z.string().max(40), /** When the owner approved it. */ reviewed: z.string().max(40).optional(),
}).strict();
export type Proof = z.infer<typeof Proof>;

/** Properties that are words, not numbers. They matter when one part is to take the place of another. */
export const TRAITS = { processor: 'Processor', memory: 'Memory', storage: 'Storage', usb: 'USB', network: 'Wired network', wireless: 'Wireless', video: 'Display outputs', camera: 'Camera input', audio: 'Sound', header: 'Pin header', powerInput: 'Power input', powerOutput: 'Power output', expansion: 'Expansion', fit: 'Made for', cooling: 'Cooling', connector: 'Connector', controller: 'Driver chip', resolution: 'Resolution', weight: 'Weight' } as const;
export type TraitKey = keyof typeof TRAITS;
export const Trait = z.object({ text: z.string().min(1).max(300), basis: Basis, src: HttpUrl.optional(), from: Proof.optional() }).strict().refine((t) => t.basis !== 'verified' || !!t.src, { message: 'a verified property needs a source URL' });
export type Trait = z.infer<typeof Trait>;

export const Rating = z
  .object({
    min: z.number().finite().optional(),
    typ: z.number().finite().optional(),
    max: z.number().finite().optional(),
    basis: Basis,
    /** URL of the document the number was read from. Required when basis is "verified". */
    src: HttpUrl.optional(),
    /** What "max" means. An absolute maximum is where damage starts. It is never a value to design for. */
    limit: z.enum(['absolute', 'recommended']).optional(),
    note: z.string().max(400).optional(),
    from: Proof.optional(),
  })
  .strict()
  .refine((r) => r.basis !== 'verified' || !!r.src, { message: 'a verified rating needs a source URL' })
  .refine((r) => r.basis === 'unknown' || r.min !== undefined || r.typ !== undefined || r.max !== undefined, {
    message: 'a rating needs a value unless its basis is unknown',
  })
  .refine((r) => r.min === undefined || r.max === undefined || r.min <= r.max, { message: 'min exceeds max' });
export type Rating = z.infer<typeof Rating>;

/** What a pin can do. */
export const PinFn = z.enum([
  'gpio', 'adc', 'dac', 'pwm', 'touch',
  'i2c-sda', 'i2c-scl', 'spi-sck', 'spi-mosi', 'spi-miso', 'spi-cs',
  'uart-tx', 'uart-rx', 'usb', 'reset', 'enable', 'data', 'clock', 'analog-out', 'control',
]);
export type PinFn = z.infer<typeof PinFn>;

export const Pin = z
  .object({
    /** Name exactly as printed on the board or in the datasheet, unique within the part. */
    name: z.string().min(1).max(40),
    /** Physical position, e.g. "J2-5" or "3". */
    pos: z.string().max(20).optional(),
    role: z.enum(['power-in', 'power-out', 'ground', 'signal', 'passive', 'nc']),
    /** Direction for signal pins. */
    dir: z.enum(['in', 'out', 'io']).optional(),
    fns: z.array(PinFn).max(12).default([]),
    /** Boot strap, input only, used by on-board flash, tied to an LED, and so on. */
    caution: z.string().max(300).optional(),
    /** Boot-strapping pin. */
    strap: z.boolean().optional(),
    /** Must not be used (e.g. wired to flash). */
    reserved: z.boolean().optional(),
    /** Fixed rail voltage for power pins, when documented. */
    volts: z.number().finite().optional(),
    /** A document says that this output pin is held at its voltage by a regulator of the part, whatever feeds the part. Without this, a labelled output pin may only hand on what the part gets. Added in 1.8. */
    regulated: z.boolean().optional(),
    /** Limits of this one pin, where they differ from the rest of the part: supply range of a supply pin, or highest input of a signal pin. */
    minV: z.number().finite().optional(), maxV: z.number().finite().optional(),
    /** This output sets the current by itself and never lets more through than this, in mA. Only what a document says about a constant-current output belongs here, and not what a pin survives. */
    limitMa: z.number().finite().positive().max(100_000).optional(),
    /** This input must not go above the supply of its own part. */
    toSupply: z.boolean().optional(),
  })
  .strict();
export type Pin = z.infer<typeof Pin>;

/** A part that a document asks for next to this one, such as a capacitor at a supply pin. The value is in farads or ohms. */
export const Support = z.object({ kind: z.enum(['capacitor', 'resistor']), /** Each of these pins needs its own. */ pins: z.array(z.string().min(1).max(40)).min(1).max(8), to: z.enum(['ground', 'supply']), min: z.number().positive().optional(), typ: z.number().positive().optional(), /** False when the document only recommends it. */ required: z.boolean(), says: z.string().min(1).max(300), basis: Basis, src: HttpUrl.optional(), from: Proof.optional() }).strict().refine((s) => s.basis !== 'verified' || (!!s.src && !!s.from?.quote), { message: 'a verified supporting part needs a source URL and the words of the document' });
export type Support = z.infer<typeof Support>;

export const CatalogPart = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/),
    family: Family,
    name: z.string().min(2).max(120),
    manufacturer: z.string().min(1).max(80),
    mpn: z.string().min(1).max(80),
    variant: z.string().max(160).default(''),
    revision: z.string().max(80).default('unknown'),
    summary: z.string().max(400),
    sourceUrl: HttpUrl.optional(),
    datasheetUrl: HttpUrl.optional(),
    ratings: z.partialRecord(z.enum(Object.keys(RATING_UNITS) as [RatingKey, ...RatingKey[]]), Rating).default({}),
    interfaces: z.array(z.enum(['gpio', 'i2c', 'spi', 'uart', 'usb', 'hdmi', 'dsi', 'csi', 'pcie', 'ethernet', 'wifi', 'bluetooth', 'analog', 'pwm', '1-wire', 'quadrature'])).default([]),
    /** 7-bit I2C addresses the part can take, default first. */
    i2cAddresses: z.array(z.number().int().min(0x03).max(0x77)).max(16).default([]),
    pins: z.array(Pin).max(120).default([]),
    pinsBasis: Basis.default('unknown'),
    pinsSrc: HttpUrl.optional(),
    /** Millimetres. */
    dims: z
      .object({ l: z.number().positive(), w: z.number().positive(), h: z.number().positive().optional(), basis: Basis, src: HttpUrl.optional(), note: z.string().max(300).optional(), from: Proof.optional() })
      .strict()
      .optional(),
    package: z.string().max(120).default('unknown'),
    availability: z.object({ status: z.enum(['active', 'nrnd', 'eol', 'unknown']), checked: z.string().max(20).optional() }).strict().default({ status: 'unknown' }),
    /** ISO date on which someone last read the sources. */
    lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    confidence: z.enum(['official-docs', 'partial', 'unverified']),
    notes: z.array(z.string().max(400)).max(12).default([]),
    // Added in 1.1. Older records do not have these.
    traits: z.partialRecord(z.enum(Object.keys(TRAITS) as [TraitKey, ...TraitKey[]]), Trait).optional(),
    /** Exact models this part is documented for. Absent means that nobody looked it up. */
    fits: z.object({ models: z.array(z.string().min(1).max(120)).min(1).max(40), basis: Basis, src: HttpUrl.optional(), note: z.string().max(300).optional() }).strict().optional(),
    /** Added in 1.3. Functions that the chip can put on any of its GPIO pins, as the maker writes. Absent means that nothing is known beyond the pin list. */
    routes: z.array(z.object({ jobs: z.array(z.enum(['i2c', 'spi', 'uart', 'pwm'])).min(1), src: HttpUrl, from: Proof }).strict().refine((r) => !!r.from.quote, { message: 'needs the words of the document' })).max(6).optional(),
    /** Added in 1.3. Parts that the maker says have to stand next to this one. Absent means that nobody looked it up, not that none is needed. */
    support: z.array(Support).max(12).optional(),
    // Added in 1.3. The table a pin list was taken from, and approved lines of electrical tables, worded as in the document.
    pinsFrom: Proof.optional(),
    sheet: z.array(z.object({ kind: z.string().max(60), name: z.string().max(160), symbol: z.string().max(40).optional(), value: z.string().max(320), limit: z.enum(['absolute', 'recommended']).optional(), basis: Basis, src: HttpUrl.optional(), from: Proof }).strict()).max(80).optional(),
    research: z.object({ dossierId: z.string().max(60).optional(), documents: z.array(z.object({ title: z.string().max(300), url: HttpUrl.optional(), sha256: z.string().length(64), pages: z.number().int().nullable(), origin: Proof.shape.origin, retrieved: z.string().max(40), revision: z.string().max(80).optional() }).strict()).max(20), approved: z.string().max(40), /** Came with a project file. Nobody on this computer checked it. */ imported: z.literal(true).optional(), /** What the documents did not say. */ missing: z.array(z.string().max(120)).max(30).default([]) }).strict().optional(),
  })
  .strict()
  .refine((p) => new Set(p.pins.map((x) => x.name)).size === p.pins.length, { message: 'pin names must be unique' })
  .refine((p) => p.pinsBasis !== 'verified' || (!!p.pinsSrc && p.pins.length > 0), { message: 'verified pins need a source URL and at least one pin' });
export type CatalogPart = z.infer<typeof CatalogPart>;

export const CatalogFile = z.array(CatalogPart);

export function ratingText(key: RatingKey, r: Rating | undefined): string {
  if (!r || r.basis === 'unknown') return 'unknown';
  const u = RATING_UNITS[key];
  if (r.min !== undefined && r.max !== undefined) return `${r.min} to ${r.max} ${u}`;
  const parts: string[] = [];
  if (r.min !== undefined) parts.push(`min ${r.min} ${u}`);
  if (r.typ !== undefined) parts.push(`${parts.length || r.max !== undefined ? 'typ ' : ''}${r.typ} ${u}`);
  if (r.max !== undefined) parts.push(`max ${r.max} ${u}`);
  return parts.join(', ');
}

const CONTROLLERS: Family[] = ['esp32-board', 'arduino-board', 'raspberry-pi', 'rp2-board', 'computer', 'board'];
/** A board that runs your code and has GPIO. A HAT in the same family does not count. */
export const isController = (p: CatalogPart | undefined): boolean => !!p && CONTROLLERS.includes(p.family) && p.pins.some((x) => x.fns.includes('gpio'));
