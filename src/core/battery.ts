// Whether a part is a battery, by what its record says and what the owner calls it. An answer that nobody can give is no "no".
import type { CatalogPart } from './catalog.ts';

/** Whether a part is or holds a battery: yes, no, or nobody can tell. Only a kind of part that is something else by its record is a no. */
export const CELL = /\bbatter(?:y|ies)\b|\bakku\w*|\baccumulators?\b|\bli-?po(?:ly)?\b|\bli-?ion\b|\blithium\b|\blifepo4?\b|\bni-?(?:mh|cd)\b|\blead[- ]acid\b|\bpower ?banks?\b|(?<![\w-])\d?(?:cr|br)-?\d{3,5}[a-z]?\b|(?<![\w-])\d?(?:lr|sr|fr|hr)-?(?:0?3|0?6|14|20|41|43|44|54|55|60|61|621|626|754|927|936|1130)\b|\b(?:eneloop|energizer|duracell)\b|\bl9[12]\b|\bpp3\b|\b6f22\b|\b(?:\d ?s ?\d ?p|[1-6] ?s) (?:pack|battery|lipo)\b|\b(?:lp|icr|inr|ncr)\d{4,6}\b|\b(?:18650|21700|14500|26650|16340)\b|\b(?:aaa?|9 ?v|coin|dry) (?:cells?|blocks?|holders?)\b|(?<![\w-])(?:c|d|button) cells?\b|\b\d ?[x×] ?aaa?\b|\bcells?\b|(?<![\w.-])\d[\d.,]*\s?(?:m?ah|wh)\b|\baa{1,2}a?\b|\balkaline\b|\brechargeable\b|\bpower ?(?:pack|core)s?\b|\bportable (?:charger|power)\b/i; const ROUND_IT = /\b(?:charg(?:er|ing)|gauge|monitor|protection|management|bms|balancer|connector|cable|clip)\b/i;
/** What says for certain that a supply hangs on the mains: one of these words, and no word beside it that is not on the second list. "USB power pack" and "Portable charger" are no such names. */
export const MAINS = /\b(?:wall|mains|adapt[eo]rs?|bench|desktop|power supply|psu|ac[ /-]dc)\b/i; const BESIDE = new Set('usb usb-c c a type power supply supplies adapter adaptor adapters wall mains plug bench desktop lab laboratory psu ac dc ac/dc ac-dc in out to the for with and official unit output outputs input pd delivery eu us uk fixed variable regulated linear switching switched isolated'.split(' '));
/** Words that have "cell" or "battery" in them and are none. They are taken out before anything is looked for. */
const bare = (t: string) => t.replace(/\b(?:batter(?:y|ies)|cells?)[- ](?:free|less)\b|\b(?:solar|load|photo|peltier|fuel gauge|fuel) cells?\b|\bcell ?phones?\b|\bcr\d{4} (?:dividers?|resistors?|capacitors?|chips?)\b|\bwithout (?:a )?batter(?:y|ies)\b/gi, ' ');
/** Names of supplies that hold their voltage by themselves, whatever is inside: a USB port, and a power bank behind its own converter. */
export const HELD = /\busb\b|\bpower ?banks?\b/i;
/** Whether a name speaks of a battery at all, with the same exceptions as below. A charger or a holder is named so too: this only says that a battery is in play. */
export const namesCell = (...names: (string | undefined)[]): boolean => CELL.test(bare(names.filter(Boolean).join(' ')));
export const cell = (name: string, s: CatalogPart | undefined): 'yes' | 'no' | 'open' => {
  const t = bare(`${name} ${s?.name ?? ''} ${s?.package ?? ''}`); if (CELL.test(t)) return ROUND_IT.test(t) ? 'open' : 'yes'; if (!s) return 'open';
  if (s.family === 'power') { /* What the owner calls it can be anything. The record has to say it. */ const of = s.name; if (!MAINS.test(of)) return 'open'; const known = new Set(`${s.manufacturer} ${s.mpn} ${s.id}`.toLowerCase().split(/[^a-z0-9/-]+/)); return of.toLowerCase().split(/[^a-z0-9/.-]+/).every((w) => !w || BESIDE.has(w) || known.has(w) || /^[\d.]+(?:v|a|w|ma)?$/.test(w) || /^(?:v|a|w|ma|raspberry|pi)$/.test(w)) ? 'no' : 'open'; }
  return ['other', 'usb'].includes(s.family) && (!s.pins.length || s.pins.some((p) => p.role === 'power-out')) ? 'open' : 'no';
};
