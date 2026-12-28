// The door between the text of a document and a number. A line is let through only when every part of it is understood: what is measured, each number, its unit, what the number means and whose it is. Whatever is left over is a reason to show the line as it is printed, for the owner to read. Nothing here looks for signs of trouble: it looks for proof.
import type { DocBlock } from './extract.ts';
import type { RatingKey } from './catalog.ts';

const UNIT = String.raw`(?:mV|VDC|V|volts?|[uµμ]A|mA|A|amps?|mW|W|watts?|[°º˚]\s?C|℃|kΩ|k ?ohms?|Ω|ohms?|%)`; const N = String.raw`[+\-−–±]?\s?\d{1,6}(?:[.,]\d{1,4})?`;
const WORD = String.raw`(?:max(?:imum|\.)?|min(?:imum|\.)?|typ(?:ical|ically|\.)?|nom(?:inal|\.)?|up to|at least|at most|less than|more than|above|over|below|≤|≥|<|>|about|approx(?:imately|\.)?|~)`;
/** One quantity and nothing else: "3.0 V to 3.6 V", "5 V ± 5 %", "max. 20 mA", "3.3 V DC". */
const QUANTITY = new RegExp(String.raw`^\(?(?:${WORD}\s*:?\s*)?${N}\s*${UNIT}?\s*(?:(?:to|~|～|\.{2,3}|…|—|–|-|−|and)\s*${N}\s*${UNIT}?|±\s*\d+(?:\.\d+)?\s*${UNIT})?\s*(?:DC)?\s*\(?(?:${WORD})?\)?\.?$`, 'i');
const BLANK = /^[\s\-–—−.…*]*$|^n\/?a$/i; const ONLY_UNIT = new RegExp(String.raw`^[([]?${UNIT}(?:\s?DC)?[)\]]?$`, 'i');
/** "VDD", "IF", "T_A", "VF [2]": the sign for a quantity. */ const SIGN = /^(?:[VIPTR]|θ|Θ)[A-Za-z_,()/]{0,9}\d?[A-Za-z]{0,3}\s*(?:[([]\s*(?:notes?\s*)?\d(?:\s*,\s*\d)*\s*[)\]])?$/;
/** "VIN = 5 V", "TA = 25 °C, IO ≤ 1 A": what the value was measured at. */ const CONDITION = new RegExp(String.raw`(?:\b(?:at|for|with|when)\s+)?(?:\b[A-Za-z][\w∆()/-]{0,9}\s*(?:=|≤|≥|<|>)\s*${N}\s*${UNIT}?(?:\s*(?:to|~|…|–|-)\s*${N}\s*${UNIT}?)?|(?:\bat\s+|@\s*)${N}\s*${UNIT})(?![\w])`, 'gi');
const MARK = /\s*(?:[([]\s*(?:notes?\s*)?\d(?:\s*,\s*\d)*\s*[)\]]|[*†‡]+)\s*$/i;

/** The words that may stand in the name of a line besides the quantity itself. A word that is not here, such as "reverse", "peak" or "battery", makes it another quantity. */
const PLAIN = 'the a an of for dc is in rated nominal typical typ max maximum min minimum range value values module board device chip product ic • - – ·';
const NAMES: Partial<Record<RatingKey, { must: RegExp; may: string }>> = {
  supplyV: { must: /voltage|^input$|^power$|supply|input|^\s*$|^v(?:dd|cc|in|bus|sys)\w*$/i, may: 'operating working supply input power recommended voltage voltages requires main usb internal domain domains' }, ioMaxV: { must: /voltage/i, may: 'voltage on any pin pins input i/o io gpio signal digital logic to respect with ground gnd' }, logicV: { must: /logic|i\/?o|gpio|signal/i, may: 'logic signal gpio i/o io level levels voltage operating' },
  supplyMa: { must: /current|consumption|draw/i, may: 'operating working supply average normal active current consumption draw power input own bare-board bare' }, recommendedSupplyMa: { must: /recommended|supply|capacity|source/i, may: 'recommended psu power supply current capacity input source usb unit adapter' }, usbTotalMa: { must: /usb/i, may: 'total usb peripheral peripherals current draw all devices' }, gpioMaxMa: { must: /pin|gpio|i\/?o/i, may: 'current per pin gpio i/o io output drive strength safe each' },
  outputV: { must: /output/i, may: 'output voltage regulated' }, outputMaxMa: { must: /output|load/i, may: 'output load current continuous' }, dropoutV: { must: /drop-?out/i, may: 'dropout drop-out drop out voltage low ldo' }, efficiencyPct: { must: /efficiency/i, may: 'efficiency' }, thetaJaCW: { must: /thermal/i, may: 'thermal resistance junction to ambient junction-to-ambient' },
  tjMaxC: { must: /junction/i, may: 'junction temperature operating' }, forwardV: { must: /forward/i, may: 'forward voltage' }, forwardMa: { must: /forward/i, may: 'forward current continuous' }, stallMa: { must: /stall/i, may: 'stall current' }, tempC: { must: /temp|^t_?a$/i, may: 'operating working ambient functional use temperature temp free-air recommended specified' }, powerW: { must: /power|consumption|dissipation/i, may: 'power consumption dissipation total' },
};
/** A name that says itself whether to work with the value. */ const WORKS = /operating|working|recommended|nominal|functional|specified|rated/i;

/** Where damage starts, these words say nothing new. */ const DAMAGE = /[([,;]?\s*\b(?:abs(?:olute)?\.?\s*max(?:imum|\.)?(?:\s+ratings?)?|(?:never|do not|must not)\s+(?:be\s+)?exceed(?:ed)?|limits?|surge|load[ -]dump|transients?|non-?operating|survival|absolute)(?![a-z])\.?\s*[)\]]?/gi;

export interface Read { key: RatingKey; min?: number | undefined; typ?: number | undefined; max?: number | undefined; limit?: 'absolute' | 'recommended' | undefined }
export interface Seen {
  block: DocBlock; /** The name that a column has, when a line is a product and a column a quantity. */ name?: string | undefined; /** The numbers were found under the headings Min, Typ and Max. */ columns: boolean;
  /** Something above the line says what kind of values follow. */ titled: boolean; /** A heading says that the column holds the value. */ valued: boolean; /** Which cell stands under the heading Conditions, or -1. */ conditions: number; /** The name of the part, whose words may stand in a line. */ model: string; /** A cell that only names this part. */ ours: (t: string) => boolean;
}
export interface Admitted { why: string | null; conditions: string }
const see = 'Look at the page.'; const no = (why: string, conditions = ''): Admitted => ({ why, conditions });
/** Why the numbers of a line cannot be taken over, or null, and under what conditions they hold. */
export function admit(r: Read, s: Seen): Admitted {
  const rule = NAMES[r.key]; if (!rule) return no(`Nobody has taught the program to read this kind of value for certain. ${see}`); const conditions: string[] = []; const strip = (t: string) => t.replace(CONDITION, (m) => { conditions.push(m.trim().replace(/^at\s+|^@\s*/i, '')); return ' '; }).replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
  /* A line of text is a name and a value, with a colon between them or with nothing. */ let cells = s.block.kind === 'row' && s.block.cells ? s.block.cells : null; if (s.name !== undefined) cells = [s.name, s.block.text];
  if (!cells) { const t = s.block.text.trim(); const m = /^([^:|]{2,60}?)\s*:\s*(.+)$/.exec(t) ?? new RegExp(String.raw`^([^\d:|=]{2,60}?)\s+((?:${WORD}\s*)?${N}\s*${UNIT}.*)$`, 'i').exec(t); if (!m) return no(`This stands in a sentence, and a program does not read sentences for certain. ${see}`); cells = [m[1]!, m[2]!]; }
  const name: string[] = []; const values: string[] = []; let unit = ''; let signs = 0;
  for (const [k, raw] of cells.entries()) {
    if (k === s.conditions) { if (!BLANK.test(raw)) conditions.push(raw.trim()); continue; } if (s.ours(raw)) continue; const c = (r.limit === 'absolute' ? raw.replace(DAMAGE, ' ') : raw).replace(MARK, '').trim(); if (BLANK.test(c)) continue; if (k && ONLY_UNIT.test(c)) { unit = c; continue; } if (k && QUANTITY.test(c)) { values.push(c); continue; }
    if (SIGN.test(c) && (k || cells.length > 2)) { signs++; if (r.key === 'supplyV' && /^V(?:DD|CC|IN|BUS|SYS|BAT|IO)/i.test(c)) conditions.push(`Pin ${c}`); continue; }
    const t = strip(c); if (!t || SIGN.test(t) && k) continue; if (QUANTITY.test(t) && k) { values.push(t); continue; } if (/\d/.test(t.replace(/\([^)]*\)/g, (x) => (ONLY_UNIT.test(x) ? '' : x)).replace(new RegExp(s.model.replace(/[^A-Za-z0-9 ]/g, '\\$&'), 'gi'), ' '))) return no(`"${t.slice(0, 60)}" holds a number whose meaning is not clear. ${see}`); name.push(t);
  }
  /* What is measured. */ const said = name.join(' ').replace(/[([]([^)\]]*)[)\]]/g, (x, y: string) => { if (ONLY_UNIT.test(x)) { unit ||= y; return ' '; } return SIGN.test(y.trim()) ? ' ' : ` ${y} `; }).replace(/\s*:\s*$/, ''); const may = new Set(`${PLAIN} ${rule.may} ${s.model.toLowerCase().replace(/[^a-z0-9]+/g, ' ')}`.split(' '));
  if (!said.trim() && !signs && !SIGN.test(cells[0]!.trim())) return no(`Nothing here names what was measured. ${see}`); if (said.trim() && !rule.must.test(said)) return no(`"${said.slice(0, 60)}" is not certain to be this value. ${see}`);
  const odd = said.replace(/[,;.]/g, ' ').split(/\s+/).filter((w) => { const l = w.toLowerCase(); return w && !may.has(l) && !may.has(l.replace(/[^a-z0-9]/g, '')) && !/^(?:[VIPTR][A-Z_]{1,6}\d?|[VT]_?[a-z]{1,3})$/.test(w); }); if (odd.length) return no(`The name of this line says "${odd.slice(0, 4).join(' ')}", so it can be about something else. ${see}`);
  /* Each number, and nothing besides. */ const got = [r.min, r.typ, r.max].filter((x) => x !== undefined); if (!values.length) return no(`No number stands alone in this line. ${see}`);
  if (s.columns ? values.length !== got.length : values.length !== 1) return no(`This line has ${values.length} numbers, and it is not certain what each of them means. ${see}`); if (!unit && !new RegExp(UNIT, 'i').test(values.join(' '))) return no(`This line has no unit. ${see}`);
  /* What a single number means. */ if (!s.columns && got.length === 1 && r.limit !== 'absolute' && (signs > 0 || conditions.some((c) => !c.startsWith('Pin '))) && cells.length > 2 && !s.valued && !new RegExp(String.raw`(?:^|[\s(])${WORD}`, 'i').test(`${values[0]} ${said}`)) return no(`Nothing says whether this is the lowest, the usual or the highest value. ${see}`);
  if (r.min !== undefined && r.max !== undefined && r.min > r.max || r.typ !== undefined && (r.typ < (r.min ?? -Infinity) || r.typ > (r.max ?? Infinity))) return no(`These numbers exclude each other. ${see}`);
  /* Whether to work with it. */ if (['supplyV', 'ioMaxV', 'tempC'].includes(r.key) && !r.limit && !s.titled && !WORKS.test(said)) return no(`Nothing says whether this is a value to work with or one where damage starts. ${see}`);
  return { why: null, conditions: [...new Set(conditions)].join(', ').slice(0, 300) };
}
