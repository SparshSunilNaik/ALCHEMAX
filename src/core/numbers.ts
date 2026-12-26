// Numbers as people write them. "1,000" is a thousand to some and one to others, so a value is only read when it can mean one thing.
/** A number with an optional fraction, or one with groups of digits. Not one that goes on from something before it, such as the 700 of "4 700", the 3 of "1e3" or the 5 of "-5". */
export const NUMBER = "(?<![\\w.,'/+*^~\u2212\u2013-]|\\d )\\d+(?:[.,]\\d+)*";
/** Ways of writing that people who know electronics use: 3V3, 4k7, 330R, 10k. */
export const spelledOut = (t: string): string => t.replace(/μ/g, 'µ').replace(/\bohm(s?)\b/gi, 'ohm$1').replace(/(\d\s?[kKM]?)ohm(s?)\b/gi, '$1ohm$2').replace(/(\d\s?)v\b/g, '$1V').replace(/\bvolt(s?)\b/gi, 'volt$1').replace(/(?<![\w.,])(\d{1,3})V(\d{1,2})(?!\w)/g, '$1.$2 V').replace(/(?<![\w.,])(\d{1,4})([kKM])(\d{1,2})(?!\w)(?:\s*(?:ohms?|Ω))?/g, '$1.$3 $2ohm').replace(/(?<![\w.,])(\d{1,4})R(\d{1,2})(?!\w)(?:\s*(?:ohms?|Ω))?/g, '$1.$2 ohm').replace(/(?<![\w.,])(\d+(?:[.,]\d+)?)\s?R(?!\w)/g, '$1 ohm').replace(/(?<![\w.,])(\d+(?:[.,]\d+)?)\s?([kKM])(?!\w)(?!\s*(?:ohms?|Ω))/g, '$1 $2ohm');
/** Three digits after a sign can be thousands or a fraction. "0.250" and "12.5" have one meaning. */
export const twoMeanings = (s: string): boolean => /^[1-9]\d{0,2}[.,]\d{3}$/.test(s);
export function readNumber(s: string): number | null {
  if (twoMeanings(s)) return null; const signs = s.replace(/\d/g, ''); if (!signs) return Number(s); const last = signs.at(-1)!; const same = [...signs].every((c) => c === last);
  // One sign is the fraction. The same sign more than once can only be groups. With two kinds, the last one is the fraction.
  const v = signs.length === 1 ? Number(s.replace(',', '.')) : same ? (/^\d{1,3}(?:[.,]\d{2,3})*[.,]\d{3}$/.test(s) ? Number(s.replace(/[.,]/g, '')) : NaN) : [...signs.slice(0, -1)].every((c) => c === signs[0] && c !== last) ? Number(s.slice(0, s.lastIndexOf(last)).replace(/[.,]/g, '') + '.' + s.slice(s.lastIndexOf(last) + 1)) : NaN; return Number.isFinite(v) ? v : null;
}
/** Money has no third digit after the sign, so three digits are always thousands. */
export const readMoney = (s: string): number | null => (twoMeanings(s) ? Number(s.replace(/[.,]/, '')) : readNumber(s));
