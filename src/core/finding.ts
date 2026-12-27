// Something that an AI program found in a document and handed in. It is a claim about a source until ALCHEMAX has opened that source itself and seen the words there.
// Even then it is no specification. That takes a review by the owner, as for every other document.
import { z } from 'zod';
import { RATING_UNITS } from './catalog.ts';
import { FACT_NAMES, isRating, readQuantity, type DocBlock, type FactKey } from './extract.ts';
import { names } from './identity.ts';

export const FINDING_STATES = {
  waiting: ['pending', 'Not checked', 'Nobody has opened the source yet.'], found: ['pass', 'The words are there', 'ALCHEMAX has opened the source and seen these words. Whether they mean what the program says is for you to judge.'],
  missing: ['fail', 'The words are not there', 'ALCHEMAX has opened the source and did not find these words.'], unreachable: ['warning', 'The source did not open', 'Nothing is known about it.'],
} as const satisfies Record<string, readonly [string, string, string]>;
export type FindingState = keyof typeof FINDING_STATES;
const KEYS = Object.keys(FACT_NAMES) as [FactKey, ...FactKey[]];
export const NewFinding = z.object({
  name: z.string().trim().min(2).max(120).describe('The exact model that the document is about, as its maker writes it'), url: z.string().max(600).describe('The address where the words stand'), title: z.string().trim().min(2).max(200).describe('The title of the page or document'),
  quote: z.string().trim().min(12).max(600).describe('The words, copied exactly. No summary and no translation'), property: z.enum(KEYS).optional().describe('What the words are about, if they state a value'), retrieved: z.iso.date().describe('The day on which you read it, such as 2026-05-31'),
}).strict();
export type NewFinding = z.infer<typeof NewFinding>;
export interface Finding extends Omit<NewFinding, 'property'> { id: string; projectId: string; sessionId: string | null; /** Which program handed it in. */ provider: string; property: FactKey | null; state: FindingState; says: string; /** The value as rules read it out of the words. Never what a program says it is. */ value: string | null; origin: string | null; checked: string | null; dossierId: string | null; created: string }

/** A raised digit is a power or a footnote and never one more digit of the number before it. */
const norm = (s: string) => s.replace(/[\u00b9\u00b2\u00b3\u2070\u2074-\u2079]+/g, (m) => `^${m.normalize('NFKC')}`).normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019\u201c\u201d"'`]/g, '').replace(/[|\s\u00ad]+/g, ' ').trim(); const flat = (s: string) => norm(s).toLowerCase();
/** The value in a quote. It has to be the same as in the whole statement around it, so that nobody can leave the beginning of a range away. */
export function quoted(text: string, quote: string, kind: Parameters<typeof readQuantity>[1]): ReturnType<typeof readQuantity> {
  const t = text.replace(/\s+/g, ' ').trim(); const q = quote.replace(/\s+/g, ' ').trim(); const low = t.toLowerCase(); const i = low.length === t.length ? low.indexOf(q.toLowerCase()) : -1; if (i < 0 || !q) return null;
  let a = 0; for (const m of t.slice(0, i).matchAll(/[.;!?]\s/g)) a = m.index + 2; const z = /[.;!?](\s|$)/.exec(t.slice(i + q.length - 1)); const whole = t.slice(a, z ? i + q.length + z.index : t.length); const v = readQuantity(t.slice(i, i + q.length), kind); return v && JSON.stringify(v) === JSON.stringify(readQuantity(whole, kind)) ? v : null;
}
/** Fractions, powers and "for each MHz". The rules read plain numbers only. */
const ODD = /\^|\d\s*\/\s*\d|\b(?:m?A|m?V|m?W|[uµ]A)\s*\/\s*[A-Za-z]/;
const plain = (n: number) => String(Number(n.toFixed(4)));
/** Looks for the words in a document that was opened just now. They may run over the end of a line, but nothing may be left out between them. */
export function lookFor(d: { title: string; blocks: DocBlock[] }, f: { quote: string; name: string; property: FactKey | null }): { state: 'found' | 'missing'; says: string; value: string | null } {
  const parts = d.blocks.map((b) => flat(b.text)).filter(Boolean); const all = parts.join(' '); const q = flat(f.quote); const at = all.indexOf(q);
  // A part of a number or a word is not the same words: "5 mA" stands inside of "35 mA".
  const edge = (i: number) => i < 0 || i >= all.length || !/[\p{L}\p{N}.,]/u.test(all[i]!) || (/[.,]/.test(all[i]!) && !/[\p{N}]/u.test(all[i + (i < at ? -1 : 1)] ?? ' ')); const there = at >= 0 && edge(at - 1) && edge(at + q.length);
  // The same holds for "-0.3 V", "1/2 A", "1 235 mA" and "5 mA/MHz": without the sign, the slash or the digits before it, the value is another one.
  const torn = there && ((/^\d/.test(q) && /(?:[-+±~<>≤≥/^×]\s?|\d )$/.test(all.slice(Math.max(0, at - 3), at))) || /^\s?[/^×]/.test(all.slice(at + q.length)) || (/\d$/.test(q) && /^ \d{3}(?!\d)/.test(all.slice(at + q.length))));
  if (torn) return { state: 'missing', says: 'The quote begins or ends in the middle of a value, so it says something else than the document. The whole statement is needed.', value: null };
  if (!there) return { state: 'missing', says: 'The words are not in this document as they were quoted.', value: null };
  const named = names(d.title, f.name) || d.blocks.some((b) => names(b.text, f.name)); let value: string | null = null; let more = '';
  if (f.property && isRating(f.property)) { const unit = RATING_UNITS[f.property]; const kind = unit === 'V' || unit === 'mA' || unit === 'W' || unit === '°C' || unit === 'Ω' || unit === '%' ? unit : null; /* The lines that the quote stands in, as they are written. */ let n = 0; const around = d.blocks.map((b) => norm(b.text)).filter(Boolean).filter((b) => { const a = n; n += b.length + 1; return a < at + q.length && a + b.length > at; }).join(' '); const v = kind && !ODD.test(norm(f.quote)) ? quoted(around, norm(f.quote), kind) : null; if (v && !v.unclear) value = v.min !== undefined && v.max !== undefined ? `${plain(v.min)} to ${plain(v.max)} ${unit}` : v.max !== undefined ? `at most ${plain(v.max)} ${unit}` : v.min !== undefined ? `at least ${plain(v.min)} ${unit}` : v.typ !== undefined ? `${plain(v.typ)} ${unit}` : null; if (!value) more = ` They state no clear value for "${FACT_NAMES[f.property].toLowerCase()}".`; }
  return { state: 'found', says: `The words are in the document. ${named ? `It also names ${f.name}.` : `But it never names ${f.name}, so it may be about another part.`}${more}`, value };
}
