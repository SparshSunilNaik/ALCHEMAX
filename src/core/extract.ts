// Finds specifications in the text of a document by fixed rules. No model is involved. Each find keeps the words it came from and the place, and it stays unreviewed until the owner approves it.
import { RATING_UNITS, TRAITS, type RatingKey, type TraitKey } from './catalog.ts';
import { names, VARIANT_FAMILIES } from './identity.ts';

export interface DocBlock { where: string; kind: 'heading' | 'text' | 'row'; text: string; cells?: string[] | undefined }
export type Origin = 'maker' | 'seller' | 'third-party' | 'your-file' | 'you';
export type Method = 'table' | 'text' | 'shop-data' | 'model' | 'by-hand';
export type FactKey = RatingKey | TraitKey | 'dims' | 'interface' | 'i2cAddress';
export interface Fact {
  id: string; key: FactKey; min?: number; typ?: number; max?: number; /** Words, for properties that are not numbers, and "l x w x h" for sizes. */ text?: string; unit: string;
  original: string; conditions: string; limit?: 'absolute' | 'recommended'; where: string; docId: string; origin: Origin; method: Method; status: 'unreviewed' | 'approved' | 'corrected' | 'rejected'; retrieved: string; note?: string;
}
export const FACT_NAMES: Record<FactKey, string> = { supplyV: 'Supply voltage', logicV: 'Logic level', ioMaxV: 'Most a signal pin tolerates', supplyMa: 'Own current', recommendedSupplyMa: 'Recommended supply', usbTotalMa: 'Limit for all USB devices', gpioMaxMa: 'Current per pin', outputV: 'Output voltage', outputMaxMa: 'Rated output current', dropoutV: 'Dropout', efficiencyPct: 'Efficiency', thetaJaCW: 'Thermal resistance', tjMaxC: 'Highest junction temperature', forwardV: 'Forward voltage', forwardMa: 'Highest forward current', resistanceOhm: 'Resistance', capacitanceNf: 'Capacitance', powerW: 'Power', stallMa: 'Stall current', busPullupOhm: 'Pull-ups on board', tempC: 'Working temperature', ...TRAITS, dims: 'Size', interface: 'Interface', i2cAddress: 'I2C address' };
export const isRating = (k: FactKey): k is RatingKey => k in RATING_UNITS; export const isTrait = (k: FactKey): k is TraitKey => k in TRAITS;

const NUM = '[-−–+±]?\\d{1,6}(?:[.,]\\d{1,4})?'; const num = (s: string) => Number(s.replace(/[−–]/g, '-').replace('+', '').replace('±', '').replace(',', '.'));
type Kind = 'V' | 'mA' | 'W' | '°C' | 'Ω' | '%';
const UNIT: Record<Kind, [RegExp, (u: string) => number][]> = {
  V: [[/^mV$/, () => 0.001], [/^(V|VDC|volts?)$/i, () => 1]], mA: [[/^[uµμ]A$/, () => 0.001], [/^mA$/i, () => 1], [/^(A|amps?|amperes?)$/i, () => 1000]], W: [[/^mW$/, () => 0.001], [/^(W|watts?)$/i, () => 1]],
  '°C': [[/^([°º˚]\s?C|℃|deg\.?\s?C)$/i, () => 1]], Ω: [[/^(kΩ|k ?ohms?|kohm)$/i, () => 1000], [/^(Ω|ohms?)$/i, () => 1]], '%': [[/^%$/, () => 1]],
};
const ANY: Record<Kind, string> = { V: 'mV|VDC|V(?![a-zA-Z])|volts?', mA: '[uµμ]A(?![a-zA-Z])|mA(?![a-zA-Z])|A(?![a-zA-Z0-9])|amps?', W: 'mW(?![a-zA-Z])|W(?![a-zA-Z])|watts?', '°C': '[°º˚]\\s?C|℃|deg\\.?\\s?C', Ω: 'kΩ|k ?ohms?|Ω|ohms?', '%': '%' };
const factor = (k: Kind, u: string) => UNIT[k].find(([r]) => r.test(u.trim()))?.[1](u) ?? 1; const round = (n: number) => Number(n.toFixed(4));
export interface Quantity { min?: number; typ?: number; max?: number; unclear?: string }
/** Reads one quantity. "3.3 V to 5 V" is a range, "3.3 V/5 V" is a choice between two and stays unclear. */
export function readQuantity(text: string, k: Kind): Quantity | null {
  const t = text.replace(/\u2212/g, '-').slice(0, 600); const u = `(${ANY[k]})`;
  // "1 235 mA" is one number in many countries, and "1,235 mA" is one in others. Read as 235 or 1.235 it would be far too low, so nobody guesses.
  const split = new RegExp(`(?<![\\w.,])(?:\\d{1,3}(?:[ \\u00a0\\u2007\\u2009\\u202f'’\`´_]\\d{3,})+|[1-9]\\d{0,2}(?:,\\d{3})+|\\d{1,3}(?:\\.\\d{3}){2,})(?:[.,]\\d+)?(?=\\s*(?:${u}|to\\b|and\\b|or\\b|[~～…—–/±-]|\\.{2,3}))[^|;]{0,30}?${u}`, 'i').exec(t); if (split) return { unclear: split[0].trim() };
  const pm = new RegExp(`(${NUM})\\s*${u}?\\s*±\\s*(\\d+(?:\\.\\d+)?)\\s*(%|${ANY[k]})`, 'i').exec(t); if (pm && (pm[2] || pm[4] !== '%')) { const v = num(pm[1]!) * factor(k, pm[2] ?? pm[4]!); const d = pm[4] === '%' ? (v * Number(pm[3])) / 100 : Number(pm[3]) * factor(k, pm[4]!); return { min: round(v - d), typ: round(v), max: round(v + d) }; }
  const range = new RegExp(`(${NUM})\\s*${u}?\\s*(?:to|~|～|\\.{2,3}|…|—|–|-|−|and)\\s*(${NUM})\\s*${u}`, 'i').exec(t);
  if (range) { const f2 = factor(k, range[4]!); const f1 = range[2] ? factor(k, range[2]) : f2; const a = num(range[1]!) * f1; const b = num(range[3]!) * f2; if (a < b) return { min: round(a), max: round(b) }; }
  const either = new RegExp(`(${NUM})\\s*${u}?\\s*(?:/|or|,)\\s*(${NUM})\\s*${u}`, 'i').exec(t); if (either && num(either[1]!) !== num(either[3]!)) return { unclear: either[0]!.trim() };
  const one = new RegExp(`(max(?:imum|\\.)?|up to|≤|<|min(?:imum|\\.)?|≥|>|at least)?\\s*:?\\s*(?:of\\s*)?(${NUM})\\s*${u}(?:\\s*\\(?(max|min|typ)(?:imum|ical|\\.)?)?`, 'i').exec(t); if (!one) return null;
  const v = round(num(one[2]!) * factor(k, one[3]!)); const w = `${one[1] ?? ''} ${one[4] ?? ''}`.toLowerCase(); return /max|up to|≤|</.test(w) ? { max: v } : /min|≥|>|least/.test(w) ? { min: v } : { typ: v };
}
/** Length, width and height in millimetres, as printed. Inches are converted only when nothing else is given. */
export function readSize(text: string): { l: number; w: number; h?: number; inch: boolean } | null {
  const t = text.replace(/,(\d)/g, '.$1').slice(0, 600); const n = '(\\d{1,4}(?:\\.\\d{1,3})?)'; const x = '\\s*(?:\\([lwh]\\))?\\s*[x×*✕]\\s*';
  for (const [unit, f] of [['mm', 1], ['cm', 10], ['(?:in(?:ch(?:es)?)?\\b|"|″|”)', 25.4]] as const) { const m = new RegExp(`${n}\\s*(?:${unit})?${x}${n}\\s*(?:${unit})?(?:${x}${n})?\\s*(?:${unit})`, 'i').exec(t); if (!m) continue; const v = [m[1], m[2], m[3]].map((s) => (s === undefined ? undefined : Number((Number(s) * f).toFixed(2)))); if (v[0]! < 1 || v[1]! < 1 || v[0]! > 3000 || v[1]! > 3000) continue; return { l: v[0]!, w: v[1]!, ...(v[2] ? { h: v[2] } : {}), inch: f === 25.4 }; }
  return null;
}

/** What a line is about. The first match wins, so the narrow meanings stand before the wide ones. */
const RULES: { key: RatingKey; unit: Kind; re: RegExp; not?: RegExp; limit?: 'recommended' }[] = [
  { key: 'usbTotalMa', unit: 'mA', re: /\b(maximum |max\.? )?total usb\b.*\bcurrent\b|usb peripheral current/i },
  { key: 'recommendedSupplyMa', unit: 'mA', re: /recommended (psu|power supply|supply)|(psu|power supply) (current )?capacity|power supply (rated|unit)|supply rated|^input power\b|usb power (source|supply)|power (source|supply) (up to|\()/i, not: /consumption|output/i },
  { key: 'outputMaxMa', unit: 'mA', re: /\b(max(imum)?\.? |rated |nominal |continuous )?(output|load) current\b|\bcurrent output\b/i, not: /per (gpio|i\/o|pin)|quiescent/i },
  { key: 'outputV', unit: 'V', re: /\boutput voltage\b|\bvoltage output\b|\bnominal output\b/i, not: /high|low|\bV?O[HL]\b|swing|logic/i },
  { key: 'stallMa', unit: 'mA', re: /\bstall current\b/i }, { key: 'forwardMa', unit: 'mA', re: /\bforward current\b/i, not: /peak|surge|pulse/i }, { key: 'forwardV', unit: 'V', re: /\bforward voltage\b/i }, { key: 'dropoutV', unit: 'V', re: /\bdrop-?out( voltage)?\b/i },
  { key: 'gpioMaxMa', unit: 'mA', re: /\b(dc )?(current|drive strength)\b.*\bper (gpio|i\/?o)?\s*(pin|gpio)\b|\bper-pin\b.*\bcurrent\b|\bsafe current\b/i },
  { key: 'supplyMa', unit: 'mA', re: /\b(operating|working|supply|average|typical|normal|rated|active|board|input)?\s*current( consumption| draw|\b)|\bcurrent consumption\b|\bpower consumption\b|\bdraws\b/i, not: /\boutput|sleep|stand-?by|quiescent|shut-?down|recommended|capacity|\bpsu\b|leakage|sink|source|per (pin|gpio)|charg|surge|usb peripheral|short|sensing|limit|\bldo\b|regulator|max(imum)? current/i },
  { key: 'logicV', unit: 'V', re: /\b(logic|signal|gpio|i\/?o)\s*(level|voltage|pins?\b.*volt)|\bvoltage\b.*\b(gpio|i\/o)\b|\blogic\b.*\bvoltage\b/i, not: /\b(high|low)[- ]level (in|out)put|\bV[IO][HL]\b|supply/i },
  { key: 'supplyV', unit: 'V', re: /\brequires? an? \d+(\.\d+)?\s?V (dc )?(supply|power)|\b(operating|supply|working|input|power supply|rated|nominal|module|recommended)\s*(supply\s*)?voltage\b|\bvoltage\s*(supply|range|input)\b|\bpower supply\b|^\s*(V(DD|CC|IN|BUS|SYS)\w*)\b|^input power\b|^power input\b|\bpower (in|input)\b|^(input|power|spec|voltage)\s*$|\bvia micro usb\b/i, not: /\boutput|charg|battery|reverse|logic (high|low)|\b(high|low)[- ]level|\bV?[IO][HL]\b|panel driving|isolation|ripple|threshold|mains|\bac\b|recommended (psu|power supply)|we recommend|capacity/i },
  { key: 'tempC', unit: '°C', re: /\b(operating|working|ambient|functional|use)\s*(ambient\s*)?(temperature|temp\b)|\btemperature range\b|\bT_?A\b/i, not: /storage|solder|reflow|junction|accuracy|measur|sensor range|sensing/i },
  { key: 'tjMaxC', unit: '°C', re: /\bjunction temperature\b/i }, { key: 'powerW', unit: 'W', re: /\b(rated |maximum |max\.? |power )?(power|consumption|dissipation)\b/i, not: /supply (unit|adapter)|poe|recommend/i },
];
const TRAIT_RULES: { key: TraitKey; re: RegExp; need?: RegExp }[] = [
  { key: 'powerInput', re: /\b(micro|mini)[- ]?usb\b.*\b(power|supply|source|5\s?V)|\busb[- ]?(type[- ]?)?c\b.*\b(power|supply|5\s?V)|\bpower\b.*\b(usb|jack|header|terminal|barrel)|^input power\b|^power input\b/i, need: /usb|jack|barrel|terminal|header|poe/i },
  { key: 'powerOutput', re: /\boutput (connector|plug)\b/i }, { key: 'processor', re: /^(processor|cpu|soc|mcu|microcontroller|chip(set)?|core)\b\s*[:|]|\b(single|dual|quad|octa)[- ]core\b|\bcortex-?\s?[amr]\d+|\bxtensa\b|\brisc-v\b/i },
  { key: 'memory', re: /^(memory|ram|sram)\b\s*[:|]|\b\d+(\.\d+)?\s?(gb|mb|kb)\s*(of\s*)?(lpddr\d?x?|ddr\d|sdram|sram|psram|ram)\b/i }, { key: 'storage', re: /\bmicro\s?-?sd\b.*\b(card|slot|port|format|socket)|\bemmc\b|^(flash|storage|sd card)\b(?!.*temp).*[:|]|\bm\.2\b|\b\d+\s?(mb|gb)\s*(quad |spi |on-?board )*flash\b/i },
  { key: 'usb', re: /\b(\d|one|two|four)\s*[x×]?\s*(×\s*)?usb\s*[23]|\busb\s*[23](\.\d)?\s*(ports?|interface|host|otg)|\busb[- ]?(otg|host)\b/i }, { key: 'network', re: /^(?!.*power over).*(\bethernet\b|\brj-?45\b)/i }, { key: 'wireless', re: /\bwi-?fi\b|\bwireless lan\b|\b802\.11|\bbluetooth\b/i },
  { key: 'video', re: /\bhdmi\b|\bdsi\b|\bdisplay ?port\b|\bcomposite video\b/i }, { key: 'camera', re: /\bcsi\b|\bcamera (port|connector|interface)\b/i }, { key: 'audio', re: /\baudio\b|\bstereo\b/i }, { key: 'header', re: /\b\d{2}[- ]pins?\b.*\b(gpio|header)\b|\b(gpio|header)\b.*\b\d{2}[- ]pins?\b/i },
  { key: 'expansion', re: /\bpcie\b|\bpci express\b|\bqwiic\b|\bstemma\b|\bgrove connector/i }, { key: 'controller', re: /\b(driver|controller|display driver|driver ic|drive ic|control chip)\b\s*(chip|ic)?\s*[:|]|\b(ssd13\d\d|sh1106|st77\d\d|ili9\d{3})\b/i }, { key: 'resolution', re: /^resolution\b|\b\d{2,4}\s*[x×]\s*\d{2,4}\s*(pixels?|px|dots)?\b.*\b(resolution|pixels?)|\bresolution\b.*\d{2,4}\s*[x×]\s*\d{2,4}/i },
  { key: 'cooling', re: /\bheat ?sink\b|\bactive cooler\b|\bfan (connector|header)\b/i }, { key: 'connector', re: /^connector\b\s*[:|]/i }, { key: 'weight', re: /^(net |unit |gross )?weight\b/i, need: /\d\s*(g|kg|oz)\b/i }, { key: 'fit', re: /^(category|compatible with|compatibility|suitable for|supported (boards|devices))\b/i },
];
const FACES: [string, RegExp][] = [['i2c', /\b(i2c|i²c|iic|twi)\b/i], ['spi', /\bspi\b/i], ['uart', /\buarts?\b/i], ['usb', /\busb\b/i], ['hdmi', /\bhdmi\b/i], ['dsi', /\bdsi\b/i], ['csi', /\bcsi\b/i], ['pcie', /\bpcie\b|\bpci express\b/i], ['ethernet', /\bethernet\b/i], ['wifi', /\bwi-?fi\b|\bwireless lan\b|\b802\.11/i], ['bluetooth', /\bbluetooth\b/i], ['gpio', /\bgpios?\b/i], ['pwm', /\bpwm\b/i], ['analog', /\badcs?\b/i], ['1-wire', /\b1-wire\b/i]];
const NOISE = /^(add to|buy now|sign (in|up)|log ?in|copyright|©|subscribe|follow|share|wish ?list|in stock|out of stock|qty|quantity|review|you may also|related|customers also|see also|frequently bought|home\s*>)/i;
/** Boilerplate that repeats on each page of a shop or manual, or a passage about another product. */
const isAside = (b: DocBlock) => NOISE.test(b.text) || /related products|you may also|similar products|customers|reviews?$|share this|newsletter|shopping cart|selection guide|comparison|package content/i.test(b.where);

export interface ExtractInput { docId: string; model: string; title: string; blocks: DocBlock[]; origin: Origin; retrieved: string; shop?: { name?: string | undefined; brand?: string | undefined; mpn?: string | undefined; sku?: string | undefined; description?: string | undefined } | null | undefined }
export interface Extracted { scope: 'single' | 'shared' | 'none'; facts: Fact[]; notes: string[] }

const absolute = (s: string) => /absolute[- ]maximum|maximum ratings|damage/i.test(s); const recommended = (s: string) => /recommended (operating )?conditions|recommended (operating )?range/i.test(s);
/** Other models of the same family. A sentence about one of them says nothing about ours. */
const siblingsOf = (model: string) => VARIANT_FAMILIES.filter((f) => f.options.some((o) => names(model, o.name))).flatMap((f) => f.options.map((o) => o.name)).concat(VARIANT_FAMILIES.flatMap((f) => (/raspberry pi/i.test(model) && /^Raspberry Pi/.test(f.title) ? f.options.map((o) => o.name) : []))).filter((n, i, a) => a.indexOf(n) === i && !names(model, n));

export function extract(inp: ExtractInput): Extracted {
  const facts: Fact[] = []; const seen = new Set<string>(); const notes: string[] = []; const rivals = siblingsOf(inp.model); const head = [inp.title, inp.shop?.name ?? '', ...inp.blocks.filter((b) => b.kind === 'heading' || b.where === 'page 1').slice(0, 6).map((b) => b.text)];
  // A page about exactly this product may be read as a whole. On a page about many, only rows and sections with its name count.
  const about = head.some((h) => names(h, inp.model)) || (!!inp.shop?.mpn && names(inp.shop.mpn, inp.model)); const rivalTitle = rivals.some((r) => names(inp.title, r)) && !names(inp.title, inp.model); const scope: Extracted['scope'] = about && !rivalTitle ? 'single' : inp.blocks.some((b) => names(b.text, inp.model)) ? 'shared' : 'none';
  if (scope === 'none') return { scope, facts, notes: ['This document does not name the exact model, so nothing was read from it automatically. You can still enter values by hand and cite it.'] };
  const add = (f: Omit<Fact, 'id' | 'docId' | 'origin' | 'status' | 'retrieved' | 'original' | 'where' | 'conditions'> & { conditions?: string }, b: DocBlock, original = b.text) => {
    const same = `${f.key}|${f.min}|${f.typ}|${f.max}|${f.text?.toLowerCase()}|${f.limit ?? ''}`; if (seen.has(same) || facts.length >= 120) return; seen.add(same);
    const { conditions, ...rest } = f; facts.push({ id: `f${facts.length + 1}`, ...rest, original: original.slice(0, 400), conditions: (conditions ?? '').slice(0, 300), where: b.where.slice(0, 200), docId: inp.docId, origin: inp.origin, status: 'unreviewed', retrieved: inp.retrieved });
  };
  const rating = (key: RatingKey, unit: Kind, value: string, b: DocBlock, method: Method, o: { limit?: 'absolute' | 'recommended' | undefined; conditions?: string; original?: string } = {}) => {
    const q = readQuantity(value, unit); if (!q) return; const base = { key, unit: RATING_UNITS[key], method, ...(o.conditions ? { conditions: o.conditions } : {}) };
    if (q.unclear) return add({ ...base, text: q.unclear, note: 'This can be read in more than one way. Enter the value that applies to your part.' }, b, o.original);
    if (q.min === undefined && q.typ === undefined && q.max === undefined) return; const v = { ...q }; if (key === 'supplyMa' && v.min !== undefined && v.max === undefined && v.typ === undefined) return;
    if ((key === 'outputMaxMa' || key === 'gpioMaxMa' || key === 'usbTotalMa' || key === 'forwardMa') && v.typ !== undefined && v.max === undefined) { v.max = v.typ; delete v.typ; }
    if (key === 'recommendedSupplyMa') { const n = v.typ ?? v.max ?? v.min; if (n === undefined || n < 50) return; delete v.min; delete v.max; v.typ = n; }
    add({ ...base, ...v, ...(o.limit ? { limit: o.limit } : {}) }, b, o.original);
  };

  // Lines that return on page after page are headers and footers.
  const shape = (t: string) => t.replace(/\d+/g, '#').replace(/[^a-z#]+/gi, ' ').trim().toLowerCase().split(' ').sort().join(' '); const often = new Map<string, number>(); if (inp.blocks.some((b) => b.where === 'page 4')) for (const b of inp.blocks) if (b.text.length < 160) { const k = shape(b.text); often.set(k, (often.get(k) ?? 0) + 1); }
  const running = (b: DocBlock) => /^page /.test(b.where) && (often.get(shape(b.text)) ?? 0) >= Math.max(3, Number(inp.blocks.at(-1)?.where.slice(5) ?? 0) / 6); const dull = (t: string) => /\.{5,}|trademark|registered|licensing|all rights reserved|copyright|©/i.test(t);
  const long = Number(/^page (\d+)$/.exec(inp.blocks.at(-1)?.where ?? '')?.[1] ?? 0) > 40; const perTrait = new Map<string, number>();
  let headers: { cells: string[]; at: number } | null = null; let limit: 'absolute' | 'recommended' | undefined; let sectionPage = '';
  // "All models require ..." in the middle of a paragraph speaks about ours as well. Each sentence is judged alone.
  const blocks = scope === 'shared' ? inp.blocks.flatMap((b) => (b.kind === 'text' && b.text.length > 80 && /\ball models\b/i.test(b.text) ? [b, ...b.text.split(/(?<=[a-z)]\.)\s+(?=[A-Z])/).filter((t) => /^all models\b/i.test(t)).map((text) => ({ ...b, text }))] : [b])) : inp.blocks;
  blocks.forEach((b, i) => {
    const place = `${b.where} ${b.kind === 'heading' ? b.text : ''}`;
    if (absolute(b.text) && b.text.length < 160) { limit = 'absolute'; sectionPage = b.where; } else if ((recommended(b.text) || /electrical characteristics|dc characteristics|features|specifications?$/i.test(b.text)) && b.text.length < 160) { limit = recommended(b.text) ? 'recommended' : undefined; sectionPage = b.where; } else if (limit && b.kind === 'heading') limit = undefined;
    if (absolute(b.where)) limit = 'absolute'; else if (recommended(b.where)) limit = 'recommended';
    // A limit heading holds for its own page and the next one, not for the rest of a long document.
    if (limit && /^page \d+$/.test(b.where) && /^page \d+$/.test(sectionPage) && Number(b.where.slice(5)) - Number(sectionPage.slice(5)) > 1) limit = undefined;
    if (isAside(b) || running(b) || dull(b.text)) return;
    const row = b.kind === 'row' && b.cells ? b.cells : null;
    // A manual of hundreds of pages repeats every word somewhere. Only its opening pages and its rating tables are read.
    const page = Number(/^page (\d+)$/.exec(b.where)?.[1] ?? 0); const deep = long && page > 14; if (deep && !row) return;
    if (row && row.length >= 3 && row.filter((c) => c && !/\d/.test(c)).length >= Math.max(2, row.length - 1)) { headers = { cells: row, at: i }; if (!row.some((c) => names(c, inp.model))) return; }
    const mine = names(b.text, inp.model) || /^all (models|versions)\b/i.test(b.text); const theirs = rivals.some((r) => names(b.text, r)); const inSection = names(place, inp.model);
    if (theirs && !(row && row[0] && names(row[0], inp.model))) return; if (scope === 'shared' && !mine && !inSection) return;

    // One product per row, properties as columns.
    const h = headers as { cells: string[]; at: number } | null;
    if (row && h && i - h.at < 60 && row[0] && names(row[0], inp.model) && row.length <= h.cells.length + 1) { row.slice(1).forEach((c, j) => { const label = h.cells[j + 1]; if (!label || !c) return; for (const r of RULES) if (r.re.test(label) && !r.not?.test(label)) { rating(r.key, r.unit, r.key === 'supplyMa' && /typical|active/i.test(label) ? c.replace(/^\s*(up to|max\.?)/i, '') : c, b, 'table', { original: `${label}: ${c}`, conditions: `Row "${row[0]}"` }); break; } }); return; }
    if (scope === 'shared' && !inSection && !(row && names(row[0] ?? '', inp.model)) && b.text.length > 220) return;

    const colon = /^([^:|]{2,60})\s*[:|]\s*(.+)$/.exec(b.text); const label = (row ? row[0]! : colon?.[1] ?? '').replace(/\s*:\s*$/, ''); const unitCell = row && row.length > 2 && /^(m?V|[uµμm]?A|m?W|[°º˚]\s?C|℃|k?Ω|%|mm)$/.test(row.at(-1)!.trim()); const inLabel = /[([]\s*(m?V|[uµμm]?A|m?W|[°º˚]\s?C|℃|k?Ω|%|mm)\s*[)\]]\s*$/.exec(label)?.[1];
    let value = row ? (unitCell ? `${row.slice(1, -1).join(' | ')} ${row.at(-1)}` : row.slice(1).join(' | ')) : colon?.[2] ?? b.text; if (inLabel && !new RegExp(`${inLabel.replace(/[°º˚]/, '[°º˚]')}`).test(value)) value = `${value} ${inLabel}`; const line = b.text.length <= 420 ? b.text : ''; if (!line) return;
    // Datasheet rows: symbol, name, condition, min, typ, max, unit.
    if (row && row.length >= 3 && h && i - h.at < 80) {
      const col = (re: RegExp) => h.cells.findIndex((c) => re.test(c.trim())); const [a, t, z] = [col(/^min(imum|\.)?$/i), col(/^(typ(ical|\.)?|nom(inal)?)$/i), col(/^max(imum|\.)?$/i)];
      if ((a >= 0 || z >= 0) && row.length === h.cells.length) { const r = RULES.find((x) => x.re.test(row.slice(0, Math.max(1, Math.min(...[a, t, z].filter((n) => n > 0)))).join(' ')) && !x.not?.test(row.slice(0, 2).join(' '))); const u = row.at(-1)!; if (r && new RegExp(`^(${ANY[r.unit]})$`, 'i').test(u)) { const get = (n: number) => { const m = n >= 0 ? new RegExp(`^${NUM}$`).exec(row[n]!.trim()) : null; return m ? round(num(m[0]) * factor(r.unit, u)) : undefined; }; const v = { min: get(a), typ: get(t), max: get(z) }; if (v.min !== undefined || v.typ !== undefined || v.max !== undefined) { add({ key: r.key, unit: RATING_UNITS[r.key], method: 'table', ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)), ...(limit ? { limit } : {}), ...(/^V[A-Z]{2,}\w*$/.test(row[0]!.trim()) && r.key === 'supplyV' ? { conditions: `Pin ${row[0]!.trim()}` } : {}) }, b); return; } } }
    }
    if (deep) return;
    const size = /dimension|\bsize\b|outline|footprint|\bmeasures\b|\bmm\b/i.test(line) && !/pitch|hole|diagonal|active area|screen size|display size|viewing|package content|\bvat\b/i.test(line) ? readSize(inLabel ? value : line) : null;
    if (size) add({ key: 'dims', unit: 'mm', text: [size.l, size.w, size.h].filter((x) => x !== undefined).join(' x '), method: row ? 'table' : 'text', ...(size.inch ? { note: 'Converted from inches.' } : {}) }, b);
    const subject = label || line; if (/^(V\w{1,6}|T_?A|I\w{1,5})\s*=/.test(line)) return; // test conditions
    const pin = /^V(DD|CC|IN|BUS|SYS|BAT|IO|DDA|DDIO|CCIO)\w*$/i.exec(label.trim())?.[0];
    for (const r of RULES) {
      if (!r.re.test(subject) && !(row && row[1] && r.re.test(row[1]) && !/\d/.test(row[1]))) continue; if (r.not?.test(label ? `${label} ${row?.[1] && !/\d/.test(row[1]) ? row[1] : ''}` : line)) continue;
      const before = facts.length; rating(r.key, r.unit, value, b, row ? 'table' : 'text', { ...(pin ? { conditions: `Pin ${pin}` } : {}), limit: r.key === 'supplyV' || r.key === 'tempC' || r.key === 'ioMaxV' ? limit : undefined });
      // "5V/2.5A DC via micro USB" states a voltage and what the supply must deliver.
      if (facts.length > before && !/^(recommendedSupplyMa|supplyV)$/.test(r.key)) break;
    }
    const short = line.length <= 260; if (!short || (theirs && !row)) return; const clean = (label && value ? `${label}: ${value}` : line).replace(/\s*\|\s*/g, ', ').slice(0, 300);
    if (/\?$|^note\b|^warning\b|we recommend|you'll need|not included|optional/i.test(line)) return;
    if (scope === 'shared' || deep || (row && row.length > 5) || /getting started/i.test(b.where)) return; if (!row && !colon && (line.length > 160 || (/^page /.test(b.where) && line.length > 90))) return;
    for (const t of TRAIT_RULES) if (t.re.test(line) && (!t.need || t.need.test(line)) && (perTrait.get(t.key) ?? 0) < 4 && !(t.key === 'controller' && /figure|slave|\bfollowing\b/i.test(line)) && perTrait.set(t.key, (perTrait.get(t.key) ?? 0) + 1)) add({ key: t.key, unit: '', text: (row || colon) && label.length > 1 ? value.replace(/\s*\|\s*/g, ', ').slice(0, 300) : clean, method: row ? 'table' : 'text' }, b);
    for (const [k, re] of FACES) if (re.test(line) && !(k === 'usb' && /power|supply|cable/i.test(line)) && !(k === 'dsi' && /no dsi/i.test(line))) add({ key: 'interface', unit: '', text: k, method: row ? 'table' : 'text' }, b);
    const adr = /\baddress\b/i.test(line) ? [...line.matchAll(/0x([0-9a-f]{2})\b/gi)].slice(0, 8) : []; for (const m of adr) { const n = parseInt(m[1]!, 16); const wide = n > 0x77; if (n >= 3 && (!wide || n % 2 === 0)) add({ key: 'i2cAddress', unit: '', text: `0x${(wide ? n >> 1 : n).toString(16).toUpperCase().padStart(2, '0')}`, method: row ? 'table' : 'text', ...(wide ? { note: `Printed as ${m[0]}, which is the 8-bit form of the same address.` } : {}) }, b); }
  });
  const seenModel = new Set<string>(); for (const b of inp.blocks) for (const r of rivals) if (names(b.text, r)) seenModel.add(r); if (seenModel.size && scope === 'single') notes.push(`The page also mentions ${[...seenModel].slice(0, 3).join(', ')}. Lines about ${seenModel.size === 1 ? 'it' : 'them'} were left out.`);
  if (scope === 'shared') notes.push('This document covers several products. Only rows and sections that name the exact model were used.');
  if (!facts.length) notes.push('No specification was recognised. The document may still contain what you need: open it and enter values by hand.');
  return { scope, facts, notes };
}

export interface Conflict { key: FactKey; facts: string[]; says: string }
const show = (f: Fact) => f.text ?? [f.min !== undefined ? `min ${f.min}` : '', f.typ !== undefined ? `${f.typ}` : '', f.max !== undefined ? `max ${f.max}` : ''].filter(Boolean).join(', ') + (f.unit ? ` ${f.unit}` : '');
export const factText = (f: Fact): string => (f.text !== undefined ? `${f.text}${f.key === 'dims' ? ' mm' : ''}` : f.min !== undefined && f.max !== undefined ? `${f.min} to ${f.max} ${f.unit}${f.typ !== undefined ? `, typical ${f.typ} ${f.unit}` : ''}` : f.min !== undefined ? `at least ${f.min} ${f.unit}` : f.max !== undefined ? `at most ${f.max} ${f.unit}${f.typ !== undefined ? `, typical ${f.typ} ${f.unit}` : ''}` : `${f.typ} ${f.unit}`);
/** Statements that cannot both hold. They are shown side by side, and nothing is chosen for the owner. */
export function conflicts(facts: Fact[]): Conflict[] {
  const out: Conflict[] = []; const open = facts.filter((f) => f.status !== 'rejected' && (isRating(f.key) || f.key === 'dims'));
  for (const key of new Set(open.map((f) => f.key))) for (const limit of ['absolute', 'other'] as const) {
    const all = open.filter((f) => f.key === key && (f.limit === 'absolute') === (limit === 'absolute') && (f.text === undefined || key === 'dims')); for (const pin of new Set(all.map((f) => /^Pin /.test(f.conditions) ? f.conditions : ''))) {
    const list = all.filter((f) => (/^Pin /.test(f.conditions) ? f.conditions : '') === pin); if (list.length < 2) continue;
    const vals = (['min', 'typ', 'max'] as const).map((k) => new Set(list.map((f) => f[k]).filter((v) => v !== undefined))); const dims = key === 'dims' ? list.map((f) => (f.text ?? '').split(' x ').map(Number)) : [];
    const far = dims.some((a) => dims.some((b) => [0, 1].some((i) => Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 0.6))); const cross = list.some((a) => a.typ !== undefined && list.some((b) => (b.max !== undefined && a.typ! > b.max) || (b.min !== undefined && a.typ! < b.min)));
    if (key === 'dims' ? far : vals.some((v) => v.size > 1) || cross) out.push({ key, facts: list.map((f) => f.id), says: `${FACT_NAMES[key]}: ${[...new Set(list.map(show))].join(' against ')}` });
  } }
  return out;
}
/** What has to be known before a part of this kind can be judged. Whatever is missing stays unknown in the project too. */
export function needed(family: string): FactKey[] { return ['passive', 'button', 'encoder', 'connector', 'mechanical'].includes(family) ? ['dims'] : family === 'led' ? ['forwardV', 'forwardMa'] : family === 'power' ? ['outputV', 'outputMaxMa', 'dims'] : family === 'regulator' ? ['supplyV', 'outputV', 'outputMaxMa'] : family === 'fan' || family === 'motor' ? ['supplyV', 'supplyMa', 'dims'] : ['raspberry-pi', 'computer'].includes(family) ? ['supplyV', 'supplyMa', 'recommendedSupplyMa', 'logicV', 'powerInput', 'dims', 'tempC'] : ['supplyV', 'logicV', 'supplyMa', 'dims', 'tempC']; }
