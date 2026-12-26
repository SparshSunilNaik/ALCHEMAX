// Component catalogue schema. Catalogue entries are data (catalog/*.json); adding a part never needs a code change.
import { z } from 'zod';

/** Where a statement comes from. Every engineering claim in ALCHEMAX carries exactly one of these. */
export const Basis = z.enum(['verified', 'user', 'calculated', 'assumption', 'ai', 'unknown']);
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
} as const;
export const Family = z.enum(Object.keys(FAMILIES) as [keyof typeof FAMILIES, ...(keyof typeof FAMILIES)[]]);
export type Family = z.infer<typeof Family>;

/** Units used by ratings. The key fixes the unit, so a rating can never be stored in the wrong one. */
export const RATING_UNITS = {
  supplyV: 'V', // permitted input supply range at the supply pin
  logicV: 'V', // nominal logic level of the part's I/O (typ)
  ioMaxV: 'V', // absolute or recommended maximum voltage on a signal pin (max)
  supplyMa: 'mA', // own current draw (typ / max)
  gpioMaxMa: 'mA', // maximum current per I/O pin (max)
  outputV: 'V', // regulator or supply output (typ, or min/max if adjustable)
  outputMaxMa: 'mA', // regulator or supply rated output current (max)
  dropoutV: 'V', // regulator dropout (max at rated load)
  efficiencyPct: '%', // switching regulator efficiency (typ)
  thetaJaCW: '°C/W', // junction-to-ambient thermal resistance (typ)
  tjMaxC: '°C', // max junction temperature
  forwardV: 'V', // LED forward voltage (typ/max)
  forwardMa: 'mA', // LED max continuous forward current (max)
  resistanceOhm: 'Ω',
  powerW: 'W', // power rating
  stallMa: 'mA', // motor stall current
  busPullupOhm: 'Ω', // on-board I2C pull-up value
  tempC: '°C', // operating temperature
} as const;
export type RatingKey = keyof typeof RATING_UNITS;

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
    /** Limits of this one pin, where they differ from the rest of the part: supply range of a supply pin, or highest input of a signal pin. */
    minV: z.number().finite().optional(), maxV: z.number().finite().optional(),
    /** This input must not go above the supply of its own part. */
    toSupply: z.boolean().optional(),
  })
  .strict();
export type Pin = z.infer<typeof Pin>;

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
      .object({ l: z.number().positive(), w: z.number().positive(), h: z.number().positive().optional(), basis: Basis, src: HttpUrl.optional(), note: z.string().max(300).optional() })
      .strict()
      .optional(),
    package: z.string().max(120).default('unknown'),
    availability: z.object({ status: z.enum(['active', 'nrnd', 'eol', 'unknown']), checked: z.string().max(20).optional() }).strict().default({ status: 'unknown' }),
    /** ISO date on which someone last read the sources. */
    lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    confidence: z.enum(['official-docs', 'partial', 'unverified']),
    notes: z.array(z.string().max(400)).max(12).default([]),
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

const CONTROLLERS: Family[] = ['esp32-board', 'arduino-board', 'raspberry-pi', 'rp2-board'];
/** A board that runs your code and has GPIO. A HAT in the same family does not count. */
export const isController = (p: CatalogPart | undefined): boolean => !!p && CONTROLLERS.includes(p.family) && p.pins.some((x) => x.fns.includes('gpio'));
