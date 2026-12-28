// Which exact part is meant? Names of electronic parts differ by one letter and mean another board, so nothing here guesses.
import type { CatalogPart } from './catalog.ts';

/** Names are short. Whatever is longer comes from a page or a file, and only its beginning is looked at, so that nobody can keep the patterns busy. */
const NAME_MAX = 200; const TEXT_MAX = 800;
const bare = (w: string) => { let a = 0; let z = w.length; while (a < z && w[a] === '.') a++; while (z > a && w[z - 1] === '.') z--; return w.slice(a, z); };
/** Splits a name into words that can be compared. "3B+" and "3 Model B Plus" end up alike. */
export function words(s0: string): string[] {
  // The same names are split again and again while one message is read. A copy is given out, so that nobody can change what is kept.
  const s = s0.slice(0, TEXT_MAX); const had = split.get(s); if (had) return [...had];
  const l = s.toLowerCase().normalize('NFKD').slice(0, TEXT_MAX).replace(/[®™©]/g, ' ').replace(/([a-z0-9])\s*\+(?![a-z0-9])/g, '$1 plus ').replace(/(\d)[.,](\d)/g, '$1.$2').replace(/\b(\d)([ab])\b/g, '$1 $2').replace(/\besp32[\s-]?([a-z]\d)/g, 'esp32 $1').replace(/(\d)\s*(inch(es)?|")/g, '$1 inch ').replace(/(\d)\s+(v|mm|gb|mb|ma|mhz|ghz)\b/g, '$1$2').replace(/[^a-z0-9.]+/g, ' ').split(' ').map(bare).filter(Boolean).slice(0, 60);
  if (split.size >= 3000) split.clear(); split.set(s, l); return [...l];
}
const split = new Map<string, string[]>();
const FILLER = new Set(['the', 'a', 'an', 'for', 'with', 'and', 'of', 'buy', 'model', 'board', 'module', 'development', 'dev', 'kit', 'inch', 'new', 'official', 'compatible', 'v', 'low', 'voltage']);
const GENERIC = new Set(['development', 'dev', 'kit', 'board', 'module', 'compatible']);
const core = (w: string[]) => w.filter((x) => !FILLER.has(x) || x === 'a');
/** Words that decide which product it is: anything with a digit, and the short letters after one, or after "Pico" and "Zero". */
const decisive = (w: string[]) => w.filter((x, i) => /\d/.test(x) || x === 'plus' || (x.length <= 2 && /^[a-z]+$/.test(x) && (/\d/.test(w[i - 1] ?? '') || /^wh?$|^h$/.test(x) && /^(?:pico|zero)$/.test(w[i - 1] ?? ''))) || /^(mini|zero|pro|lite|max|nano|pico)$/.test(x));

/** Does this text name exactly this model? "Raspberry Pi 3 Model B" does not name "Raspberry Pi 3 Model B+", and the other way round. */
export function names(text: string, model: string): boolean {
  const t = core(words(text)); const m = core(words(model)); if (!m.length) return false;
  for (let i = 0; i + m.length <= t.length; i++) {
    if (!m.every((x, j) => t[i + j] === x)) continue; const next = t[i + m.length];
    if (next === 'plus' && m.at(-1) !== 'plus') continue; if (next !== undefined && /\d$/.test(m.at(-1)!) && /^([a-z]|zero|pico)$/.test(next)) continue; if (next !== undefined && /^[0-9]?w$/.test(next) && !/w$/.test(m.at(-1)!)) continue;
    if (next !== undefined && /^\d/.test(next) && /^(zero|pico|nano|mini|uno|mega)$/.test(m.at(-1)!)) continue;
    return true;
  }
  return false;
}
/** 0 to 120. "exact" only when the name says neither less nor more than the question. "lacks" lists model words of the question that the name does not have. */
export function match(query: string, name: string, more = ''): { score: number; exact: boolean; lacks: string[] } {
  const none = { score: 0, exact: false, lacks: [] }; const raw = words(query); const q = core(raw); const n = core(words(name)); if (!q.length) return none; const extra = new Set(words(more)); const squash = n.join('');
  const has = (x: string) => n.includes(x) || (x.length > 3 && squash.includes(x)); const key = decisive(q); const lacks = key.filter((x) => !has(x)); const got = key.filter(has);
  // Without its model number a product is a different one. Only a long number that does match makes the rest worth showing.
  if (lacks.length && (!got.some((x) => x.length > 3) || lacks.some((x) => x.length < 3 && !extra.has(x)))) return none;
  // "Pi 3" is not "USB 3": a single digit only counts next to the word it belongs to.
  for (const [i, x] of q.entries()) if (/^\d$/.test(x) && i > 0 && !n.some((y, j) => y === x && n[j - 1] === q[i - 1])) return none;
  let hit = 0; for (const x of q) hit += has(x) ? 1 : extra.has(x) || (x.length > 3 && [...extra].some((y) => y.startsWith(x))) ? 0.55 : 0; const cover = hit / q.length; if (cover < 0.5) return none;
  const beyond = n.filter((x) => !q.includes(x)); const odd = decisive(n).filter((x) => !q.includes(x) && !q.join('').includes(x) && !got.some((y) => y.length > 4 && x.startsWith(y)) && !/^\d+[gm]b$/.test(x)); const lead = q.every((x, i) => n[i] === x); const all = new Set(words(name)); const exact = !lacks.length && key.length > 0 && cover === 1 && !beyond.length && raw.every((x) => !GENERIC.has(x) || all.has(x));
  return { score: Math.max(1, Math.round(100 * cover - Math.min(30, 3 * beyond.length) - Math.min(30, 10 * odd.length) - 10 * Math.min(1, lacks.length) + (lead ? 6 : 0) + (exact ? 20 : 0))), exact, lacks: lacks.filter((x) => !extra.has(x)) };
}
const PLUGS: [string, RegExp][] = [['USB-C', /usb[\s-]*(type[\s-]*)?c\b|\btype[\s-]c\b/i], ['micro USB', /micro[\s-]*usb/i], ['mini USB', /mini[\s-]*usb/i], ['a barrel plug', /barrel|\bdc[\s-](jack|plug)\b/i], ['screw terminals', /screw terminal/i]];
/** Which plugs a text speaks of. Empty when it names none. */
export const plugsIn = (t: string): string[] => PLUGS.filter(([, re]) => re.test(t)).map(([n]) => n);

export interface LocalHit { part: CatalogPart; score: number; exact: boolean; related: boolean }
/** Library search. Parts whose name lacks a decisive word of the question are shown as related, never as the answer. */
export function searchLibrary(query: string, parts: CatalogPart[], kind: (p: CatalogPart) => string): LocalHit[] {
  const q = core(words(query)); if (!q.length) return parts.map((part) => ({ part, score: 0, exact: false, related: false }));
  return parts.flatMap((part) => { const name = `${part.manufacturer} ${part.name}`; const more = `${part.mpn} ${part.variant} ${kind(part)} ${part.summary} ${part.interfaces.join(' ')} ${Object.values(part.traits ?? {}).map((t) => t?.text ?? '').join(' ')}`; const m = [match(query, part.name, `${name} ${more}`), match(query, name, more), match(query, part.mpn, `${name} ${more}`)].sort((a, b) => b.score - a.score)[0]!; if (m.score > 0 && !m.lacks.length) return [{ part, score: m.score, exact: m.exact, related: false }];
    const all = new Set(words(`${name} ${more}`)); const some = q.filter((x) => all.has(x) || (x.length > 3 && [...all].some((y) => y.startsWith(x)))).length / q.length; return some === 1 || (some >= 0.6 && q.length > 1) ? [{ part, score: Math.round(some * 40), exact: false, related: some < 1 || decisive(q).length > 0 }] : []; })
    .sort((a, b) => Number(a.related) - Number(b.related) || Number(b.exact) - Number(a.exact) || b.score - a.score || a.part.name.localeCompare(b.part.name));
}

export interface Variant { name: string; tell: string; url?: string }
export interface VariantFamily { id: string; title: string; maker: string; match: RegExp; /** Names that are already exact. */ how: string; source: string; options: Variant[] }
const PI = 'https://www.raspberrypi.com/products/'; const PI_CODES = 'https://www.raspberrypi.com/documentation/computers/raspberry-pi.html';
const ASK_PI = 'Read the name printed on the board. On a running board, the command "cat /proc/cpuinfo" shows a revision code that settles it.';
/** Families whose members are easily mixed up. What tells them apart comes from the maker's own pages. */
export const VARIANT_FAMILIES: VariantFamily[] = [
  { id: 'raspberry-pi-3', title: 'Raspberry Pi 3', maker: 'Raspberry Pi', match: /\braspberry\s*pi\s*3(?!\d)|\brpi\s*3(?!\d)|^\s*pi\s*3(?!\d)/i, how: ASK_PI, source: PI_CODES, options: [
    { name: 'Raspberry Pi 3 Model B', tell: 'Four USB ports and Ethernet up to 100 Mbit/s. Revision codes a02082, a22082, a32082, a52082 and a22083.', url: `${PI}raspberry-pi-3-model-b/` },
    { name: 'Raspberry Pi 3 Model B+', tell: 'Four USB ports, faster Ethernet and 5 GHz Wi-Fi. The name on the board ends with a plus. Revision codes a020d3 and a020d4.', url: `${PI}raspberry-pi-3-model-b-plus/` },
    { name: 'Raspberry Pi 3 Model A+', tell: 'One USB port, no Ethernet socket and 512 MB of memory. Revision code 9020e0.', url: `${PI}raspberry-pi-3-model-a-plus/` } ] },
  { id: 'raspberry-pi-4', title: 'Raspberry Pi 4', maker: 'Raspberry Pi', match: /\braspberry\s*pi\s*4(?!\d)|\brpi\s*4(?!\d)|^\s*pi\s*4(?!\d)/i, how: ASK_PI, source: PI_CODES, options: [
    { name: 'Raspberry Pi 4 Model B', tell: 'A bare board with two micro HDMI sockets and USB-C for power. Sold with different amounts of memory.', url: `${PI}raspberry-pi-4-model-b/` },
    { name: 'Raspberry Pi 400', tell: 'The same generation built into a keyboard.', url: `${PI}raspberry-pi-400/` } ] },
  { id: 'raspberry-pi-zero', title: 'Raspberry Pi Zero', maker: 'Raspberry Pi', match: /\braspberry\s*pi\s*zero\b|\brpi\s*zero\b|^\s*pi\s*zero\b/i, how: ASK_PI, source: PI_CODES, options: [
    { name: 'Raspberry Pi Zero 2 W', tell: 'Four processor cores and wireless. The board says Zero 2 W.', url: `${PI}raspberry-pi-zero-2-w/` },
    { name: 'Raspberry Pi Zero W', tell: 'One processor core and wireless.', url: `${PI}raspberry-pi-zero-w/` },
    { name: 'Raspberry Pi Zero', tell: 'One processor core and no wireless.', url: `${PI}raspberry-pi-zero/` } ] },
  { id: 'raspberry-pi-camera', title: 'Raspberry Pi camera', maker: 'Raspberry Pi', match: /\b(raspberry\s*pi|rpi|pi)\b.*\bcamera\b|\bcamera\b.*\b(raspberry\s*pi|rpi)\b/i, how: 'Read the name on the camera board. The sensor name (IMX708, IMX219, IMX477, IMX296) tells them apart as well.', source: 'https://www.raspberrypi.com/documentation/accessories/camera.html', options: [
    { name: 'Raspberry Pi Camera Module 3', tell: 'IMX708 sensor with autofocus. Standard and wide versions, each with or without an infrared filter.', url: `${PI}camera-module-3/` },
    { name: 'Raspberry Pi Camera Module 2', tell: 'IMX219 sensor, 8 megapixels.', url: `${PI}camera-module-v2/` },
    { name: 'Raspberry Pi High Quality Camera', tell: 'IMX477 sensor with a mount for separate lenses.', url: `${PI}raspberry-pi-high-quality-camera/` },
    { name: 'Raspberry Pi Global Shutter Camera', tell: 'IMX296 sensor for fast movement, with a lens mount.', url: `${PI}raspberry-pi-global-shutter-camera/` } ] },
  { id: 'raspberry-pi-pico', title: 'Raspberry Pi Pico', maker: 'Raspberry Pi', match: /\braspberry\s*pi\s*pico\b|^\s*pico\b/i, how: 'The name is printed on the board. A metal box near the end opposite the USB socket means that it has wireless.', source: 'https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html', options: [
    { name: 'Raspberry Pi Pico', tell: 'RP2040, no wireless.', url: `${PI}raspberry-pi-pico/` }, { name: 'Raspberry Pi Pico W', tell: 'RP2040 with wireless.', url: `${PI}raspberry-pi-pico/` },
    { name: 'Raspberry Pi Pico 2', tell: 'RP2350, no wireless.', url: `${PI}raspberry-pi-pico-2/` }, { name: 'Raspberry Pi Pico 2 W', tell: 'RP2350 with wireless.', url: `${PI}raspberry-pi-pico-2/` } ] },
  { id: 'esp32-s3-board', title: 'ESP32-S3 board', maker: '', match: /\besp32[\s-]*s3\b/i, how: 'Many makers sell boards with this chip, and their pins differ. The name is on the board. The metal module carries its own number, such as ESP32-S3-WROOM-1 N8R8, which gives flash and memory.', source: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/', options: [
    { name: 'ESP32-S3-DevKitC-1', tell: 'By Espressif, with a WROOM-1 module. Versions 1.0 and 1.1 use different pins for the light on the board.', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html' },
    { name: 'ESP32-S3-DevKitM-1', tell: 'By Espressif, smaller, with a MINI-1 module.', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitm-1/user_guide.html' } ] },
  { id: 'esp32-board', title: 'ESP32 board', maker: '', match: /^\s*(?:an?\s+|my\s+)?esp[\s-]?32(?:[\s-]*(?:dev(?:kit)?|development|board|module|kit|wi-?fi))*\s*$/i, how: 'ESP32 is the name of the chip and of a whole family. Boards by different makers have different pins. Read the name on the board and the number on the metal module, such as ESP32-WROOM-32E.', source: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/', options: [
    { name: 'ESP32-DevKitC V4', tell: 'By Espressif, two rows of 19 pins and a WROOM or WROVER module.', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html' },
    { name: 'ESP32-S3-DevKitC-1', tell: 'By Espressif, with the newer ESP32-S3 chip and two USB sockets.', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html' },
    { name: 'ESP32-C3-DevKitM-1', tell: 'By Espressif, with the smaller ESP32-C3 chip.', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html' } ] },
  { id: 'ssd1306-096', title: '0.96 inch OLED display', maker: '', match: /\bssd1306\b|\b0?[.,]96\b.*\b(oled|display)\b|\boled\b.*\b0?[.,]96\b/i, how: 'SSD1306 is the driver chip, not the board. Count the pins: modules with 4 pins usually speak I2C only, modules with 7 pins speak SPI or both. Supply voltage and pin order differ between makers, so find out who made yours.', source: 'https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf', options: [
    { name: 'Adafruit 326', tell: 'Monochrome 0.96 inch 128x64 OLED by Adafruit. It is in the library.' }, { name: 'Waveshare 0.96inch OLED', tell: 'By Waveshare, several versions with different pin headers.', url: 'https://www.waveshare.com/0.96inch-oled-b.htm' } ] },
];
/** The families a question may refer to, unless it already names one exact member. */
export function ambiguity(text: string): VariantFamily | null { const query = text.slice(0, NAME_MAX); const f = VARIANT_FAMILIES.find((x) => x.match.test(query.trim())); if (!f) return null; const full = /^\s*pi\b/i.test(query) ? `raspberry ${query.trim()}` : query.replace(/\brpi\b/i, 'raspberry pi'); return f.options.some((o) => names(full, o.name)) ? null : f; }
/** The exact family member a question names, if it names one. */
export function exactVariant(text: string): (Variant & { maker: string }) | null { const query = text.slice(0, NAME_MAX); const full = /^\s*pi\b/i.test(query) ? `raspberry ${query.trim()}` : query.replace(/\brpi\b/i, 'raspberry pi'); for (const f of VARIANT_FAMILIES) if (f.match.test(query.trim())) { const o = [...f.options].sort((a, b) => b.name.length - a.name.length).find((x) => names(full, x.name)); if (o) return { ...o, maker: f.maker }; } return null; }
