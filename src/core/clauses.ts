// Reads a whole message at once: its wishes, its conditions, its questions, and what it says about the design. "Move the button to IO18 and update the firmware, but the display must not be affected."
// It works in three steps. Every word becomes a typed piece: a part, a pin, a length, a side, a kind of wire. The pieces are cut into clauses at commas and joining words. Each clause has to fit one of a closed list of frames, and a frame names types, not words.
// The rule that keeps it safe: every word has to be accounted for. One word that nobody knows, a "maybe", an "if" or a quotation, and the whole message goes to the older readers as it was said.
import { isController, type CatalogPart } from './catalog.ts';
import type { MechSide } from './mech.ts';
import { near, RIGHT, WORDS as SHOP } from './mend.ts';
import { describes, spot } from './nouns.ts';
import type { ProjectDoc } from './project.ts';
import type { Lookup } from './wiring.ts';
import type { World } from './wish.ts';

export type WireKind = 'signal' | 'data' | 'clock' | 'power' | 'ground';
/** A part, a body of the housing, or both when the words fit both. */
export interface Thing { refs: string[]; bodies: string[]; /** As it was said. */ words: string; /** "A button": any of them will do. */ any?: boolean; /** It has the form of a reference, and the design has no such part. */ missing?: boolean }
export interface PinSaid { pin: string; who?: string[] }
export interface Target { ohms?: number; componentId?: string; words: string }
export type Axis = 'l' | 'w' | 'h';
export type Ask =
  | { do: 'wire'; what: Thing | null; kinds: WireKind[]; from: PinSaid | null; to: PinSaid | null; /** The choice is left to us, with the words "suitable" or "any". */ choose?: boolean }
  | { do: 'unplug'; what: Thing; kinds: WireKind[]; /** "The data lines", more than one. */ many?: boolean }
  | { do: 'remove'; what: Thing; /** "Just the light": what served it stays. */ alone?: boolean }
  | { do: 'replace'; what: Thing; to: Target }
  | { do: 'shift'; what: Thing; side: MechSide; mm: number }
  | { do: 'face'; what: Thing; side: MechSide }
  | { do: 'size'; what: Thing; dims: Partial<Record<Axis, number>> }
  | { do: 'resize'; axis: Axis; sign: 1 | -1; /** Null when it was not said. */ mm: number | null }
  | { do: 'outer'; axis: Axis; mm: number }
  | { do: 'vents'; sides: MechSide[]; count: number | null; off?: boolean; /** So many more, and not so many in all. */ more?: boolean }
  | { do: 'corners'; mm: number }
  | { do: 'lid' }
  | { do: 'print'; what: 'enclosure' | 'lid'; material: string }
  | { do: 'firmware'; update: boolean; /** Only what this part needs. */ blink?: boolean }
  | { do: 'test'; rail?: string; what?: Thing }
  | { do: 'lists'; bom: boolean; guide: boolean }
  | { do: 'require'; text: string }
  /** One wire between two pins that were both named. */ | { do: 'join'; a: PinSaid; b: PinSaid }
  /** A plain wire in the place of a part. */ | { do: 'bridge'; what: Thing }
  /** A place in the housing by its numbers, and a quarter turn. */ | { do: 'place'; what: Thing; x?: number; y?: number; turn?: 0 | 90 | 180 | 270 };
export type Keep =
  | { keep: 'thing'; what: Thing; /** It may still move on its board or in its box: only that it stays in the design. */ stays?: boolean }
  | { keep: 'wires'; what: Thing | null; kinds: WireKind[] }
  | { keep: 'free'; pin: PinSaid }
  | { keep: 'under'; mm: number; axis: Axis | null }
  | { keep: 'current'; what: Thing; ma: number }
  /** "First power before the wiring." No plan here has that order. */ | { keep: 'order' }
  | { keep: 'lid'; /** Only how it closes: "keep it screwed". */ kind?: boolean } | { keep: 'case' } | { keep: 'firmware' } | { keep: 'vents' } | { keep: 'else' };
export type Clause = { text: string } & (
  | { is: 'ask'; ask: Ask } | { is: 'keep'; keep: Keep }
  | { is: 'question'; about: 'power' | 'else' | 'firmware' | 'other' }
  /** "It's on IO19 right now." It is compared with the design. */ | { is: 'fact'; what: Thing; pin: PinSaid }
  /** Buying, flashing, measuring: the program does none of it. */ | { is: 'never'; verb: string }
  /** "Accept it right away." Nobody accepts by typing. */ | { is: 'consent' }
  /** A reading. Only the owner enters one. */ | { is: 'reading' }
  /** An order of its own that no frame takes. The readers of single wishes get it next. When none of them takes it, it is named, and the others go on. */ | { is: 'left' });
export interface Reading { clauses: Clause[]; slips: { from: string; to: string }[] }
/** What the message before was about, so that "it" has a meaning. */
export interface Context { /** All of one message, or the part that is marked. */ things: Thing[]; /** A part of the library by its name, when the words fit exactly one. */ find: (words: string) => CatalogPart | null }

// ---- Words into pieces -------------------------------------------------------
type Piece =
  | { t: 'P'; thing: Thing; /** Where a value named it. */ } | { t: 'N'; pin: PinSaid } | { t: 'A'; choose: boolean } | { t: 'W'; kinds: WireKind[]; of: Thing | null; many?: boolean } | { t: 'C' } | { t: 'L' } | { t: 'K' } | { t: 'V'; count: number | null; more?: boolean }
  | { t: 'S'; sides: MechSide[]; toward: boolean } | { t: 'M'; mm: number } | { t: 'D'; axis: Axis; sign: 1 | -1 } | { t: 'U'; axis: Axis } | { t: 'O'; ohms: number } | { t: 'R'; rail: string } | { t: 'Q'; material: string } | { t: 'F' } | { t: 'T' }
  | { t: 'G'; bom: boolean; guide: boolean } | { t: 'Y'; x: number; y: number } | { t: 'I'; /** "Them" can be several, "it" is one. */ many: boolean } | { t: 'H' } | { t: 'E' } | { t: 'J'; ma: number } | { t: 'Z'; dims: Partial<Record<Axis, number>> } | { t: 'w'; word: string } | { t: ','; mark: string };
type At = Piece & { at: number; end: number };

const num = (s: string) => Number(s.replace(',', '.'));
const DIR: Record<string, [Axis, 1 | -1]> = { longer: ['l', 1], shorter: ['l', -1], wider: ['w', 1], narrower: ['w', -1], deeper: ['w', 1], shallower: ['w', -1], taller: ['h', 1], higher: ['h', 1], lower: ['h', -1], flatter: ['h', -1] };
const LONG: Record<string, Axis> = { long: 'l', length: 'l', wide: 'w', width: 'w', deep: 'w', depth: 'w', high: 'h', tall: 'h', height: 'h' };
const SIDE: Record<string, MechSide> = { left: 'left', right: 'right', front: 'front', back: 'back', rear: 'back', forward: 'front', forwards: 'front', backward: 'back', backwards: 'back' };
const COUNT: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const MATERIAL = /^(?:pla|petg|abs|asa|tpu|nylon|polycarbonate)$/;
/** Words that change nothing of a wish, wherever they stand. Whatever could weaken or turn a wish is not here. */
const FILLER = new Set('please pls plz just simply kindly now also too over here thanks currently straight directly instead gently quickly again already afterwards actually'.split(' '));
const ARTICLE = /^(?:the|a|an|my|our|your|its|this|that|these|those)$/;
/** What the message is turned into, letter by letter, so that every piece can still be quoted as it was written. */
class Line {
  s: string; private map: number[]; raw: string;
  constructor(raw: string) { this.raw = raw; this.s = raw; this.map = [...raw].flatMap((c, i) => Array.from({ length: c.length }, () => i)); if (this.map.length !== raw.length) this.map = Array.from({ length: raw.length }, (_, i) => i); this.map.push(raw.length); }
  sub(re: RegExp, to: string | ((m: RegExpExecArray) => string)): this { const l: RegExpExecArray[] = [...this.s.matchAll(re.global ? re : new RegExp(re.source, 'g'))] as RegExpExecArray[]; for (const m of l.reverse()) { const by = typeof to === 'string' ? to : to(m); if (by === m[0]) continue; const a = m.index; const b = a + m[0].length; const start = this.map[a]!; this.s = this.s.slice(0, a) + by + this.s.slice(b); this.map.splice(a, b - a, ...Array.from({ length: by.length }, () => start)); } return this; }
  quote(a: number, b: number): string { return this.raw.slice(this.map[a]!, b >= this.s.length ? this.raw.length : this.map[b]!).replace(/^[\s,;:.]+|[\s,;:.!]+$/g, '').replace(/\s+/g, ' '); }
}
/** Short forms in their long form, and the many ways of saying "must", "must not" and "do not" in one. */
function plainForm(raw: string): Line {
  const x = new Line(raw.replace(/[\u2018\u2019`\u00b4]/g, "'").replace(/[\u2013\u2014]/g, '-').replace(/\u03a9|\u2126/g, '\u03a9'));
  x.sub(/[A-Z]/g, (m) => m[0].toLowerCase()).sub(/\s+/g, ' ').sub(/ - /g, ', ').sub(/\bteh\b/g, 'the').sub(/\bform (?=(?:gpio|gp|io) ?\d)/g, 'from ');
  x.sub(/\b(?:gotta|got to|(?<!\bno )needs? to|has to|have to|ought to|should|must|shall)(?: be able to)?\b/g, 'must').sub(/'s must\b/g, ' must').sub(/\b(?:must|may|can|could) ?(?:not|n't|never)\b|\bcannot\b|\bshouldn't\b|\bmustn't\b|\bcan't\b/g, 'mustnot').sub(/\b(?:do not|don't|dont|never)\b/g, 'not').sub(/\b(it|that|this|there|what|where|how|who)'s\b/g, (m) => `${m[1]} is`).sub(/\bi'd\b/g, 'i would').sub(/\bi'm\b/g, 'i am').sub(/'s\b/g, '');
  x.sub(/\b(?:at the moment|right now|right away|for now|as well|as before|at all|thank you|for me|if possible(?= please))\b/g, 'now').sub(/\ba little\b/g, 'a bit').sub(/\ba bit (?=(?:longer|shorter|wider|narrower|deeper|shallower|taller|higher|lower|flatter|smaller|bigger|larger|more|less)\b)/g, '').sub(/ \((?=[^()]*\b(?:not|mustnot|must|stays?|remains?|keep|leave|without|untouched)\b[^()]*\))([^()]*)\)/g, (m) => `, ${m[1]}, `).sub(/,? say (?=\d)/g, ' ').sub(/\binstead of\b/g, 'rather than').sub(/,? ?\b(?:(?:as|so) long as|on condition that|provided(?: that)?)\b/g, ', ')
    .sub(/(?<!\b(?:its|their|leave|keep) )\b(?:the |a )?(?:first )?(?:power(?:ing)?[- ](?:up|on)|start-?up|switch(?:ing)?[- ]on)\b(?! (?:the|my|it|this)\b)|\b(?:the )?first power\b/g, 'firstpower').sub(/,? so that (?=firstpower)/g, ', ').sub(/\b(?:push|tactile|momentary)[- ](?=buttons?\b)/g, '').sub(/\bboth\b(?= (?:the |of )?(?:buttons|sensors|lights|leds|displays|resistors|fans)\b)/g, 'the').sub(/\bplan(?:ning)? to (?=print\b)/g, 'plan ');
  return x;
}
/** Words that open a wish and say nothing: "could you", "I'd like you to", "three things:". */
const OPEN = /^\s*(?:(?:ok(?:ay)?|hey|hi|hello|so|well|hm+|honestly|frankly|right|yes|yeah|alright|then|first(?:ly)?|second(?:ly)?|finally|next|(?:a few|some|one|two|three|four|five|\d) (?:things?|wishes|changes|requests)|before (?:i|we) (?:power|switch|turn|plug)(?: (?:it|this|anything|everything))?(?: (?:on|up|in))?(?: anything| everything)?)[ ,:]+)+/;
/** "Would you remove the display?" asks for an opinion. With a "please" it is an order. */ const POLITE = /^(?:(?:can|could|will) you |would you (?=(?:please|kindly) )|i (?:want|need) you to |i would like you to |let us |let's |i (?:want|would like|need) to |go ahead and )/;

const QUESTION = /^(?:what|why|how|which|where|when|who|whose|is|are|was|does|do|did|will|would|can|could|may|tell me|show me|explain|describe|compare)\b/;
/** Known names of parts, so that a slip of the finger is only corrected towards words that belong here. */
const VERBS = 'move shift place change switch connect disconnect unplug unhook remove delete lose drop replace swap exchange make print plan generate write create update prepare round leave keep touch button display sensor resistor light enclosure firmware'.split(' ');
/** "mvoe" and "buton": two swapped letters, or one that is missing or doubled. A word that exists is never touched. */
function mended(x: Line, slips: Reading['slips'], own: Set<string>): void {
  const known = new Set([...SHOP, ...RIGHT, ...VERBS, ...own]); const goals = [...new Set([...SHOP.filter((w) => w.length > 4), ...VERBS, ...[...own].filter((w) => w.length > 4)])]; const sorted = (s: string) => [...s].sort().join('');
  x.sub(/(?<![\w'./-])[a-z]{4,}(?![\w'./-])/g, (m) => { const w = m[0]; if (known.has(w) || FILLER.has(w) || KNOWN.test(w) || [w.replace(/s$/, ''), w.replace(/ed$/, ''), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/ed$/, 'e'), w.replace(/es$/, '')].some((y) => known.has(y))) return w; const hit = goals.filter((g) => g[0] === w[0] && (sorted(g) === sorted(w) || (Math.abs(g.length - w.length) === 1 && near(w, g) === 1) || (g.length >= 7 && w.length >= 7 && near(w, g) <= 2 && Math.abs(g.length - w.length) <= 1 && sorted(g) === sorted(w)))); if (hit.length !== 1) return w; slips.push({ from: w, to: hit[0]! }); return hit[0]!; });
}
/** Ordinary words of the frames. They are right as they are. */
const KNOWN = /^(?:with|from|that|this|then|than|into|onto|must|mustnot|stay|stays|stayed|remain|remains|free|unused|under|below|within|most|more|less|only|gone|without|affected|touched|changed|moved|like|want|would|need|they|them|there|their|when|where|what|which|while|does|have|been|side|sides|left|right|back|front|both|each|other|another|suitable|print|test|tests|vent|vents|slot|slots|corner|corners|screwed|removable|material|materials|bill|guide|order|flash|blink|blinks|ground|power|clock|data|signal|lines|line|wire|wires|wiring|same|alone|else|everything|nothing|note|down|long|wide|high|tall|deep|plain|board|boards|panel|panels|small|smaller|bigger|exactly|connected|powered|attached|desk|table|item|items|bring|give|take|says|said|some|much|many|even|such|very|once|until|unless|maybe|perhaps|mode|love|lost|most|good|look|here|were|will|your|ours|mine|goes|going|gets|getting|made|making|come|comes|post|posts|hole|holes|open|close|closed|room|part|parts|thing|things)$/;

/** Bodies of the housing whose name has every word of the phrase. */
function bodiesFor(doc: ProjectDoc, words: string[]): string[] { const own = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); return doc.mechanical.bodies.filter((b) => { const p = doc.parts.find((x) => x.ref === b.ref); const l = own(`${b.name} ${b.ref ?? ''} ${p?.name ?? ''}`); return words.every((w) => l.includes(w)); }).map((b) => b.id); }
const GENERIC = /^(?:one|small|smaller|big|bigger|large|larger|old|new|main|of|and|or|left|right|front|back|top|bottom|usb|port|a|the|to|in|on|for|power|input)$/;

/** Cuts the line into typed pieces, from left to right, the longest first. */
function pieces(x: Line, w: World, spoken: string[]): At[] {
  const doc = w.doc!; const s = x.s; const out: At[] = []; let i = 0; const live = doc.parts.filter((p) => p.status !== 'rejected'); const coloured = (phrase: string, r: string) => { const p = doc.parts.find((q) => q.ref === r)!; const own = `${p.name} ${p.role}`.toLowerCase(); return (phrase.toLowerCase().match(/\b(?:red|green|blue|white|black|yellow|orange)\b/g) ?? []).every((c) => own.includes(c)); }; const spots = spot(s, w, spoken).filter((q) => q.kind === 'part' && /* "The red button", and no button is red: nobody knows which one is meant. */ (q.refs.length > 1 || q.refs.every((r) => describes(q.phrase, w, r) && coloured(q.phrase, r))) && !/^(?:it|this|that|them|these|those|both)$/.test(q.phrase.trim().toLowerCase())); const lookup: Lookup = (id) => w.parts.find((p) => p.id === id);
  const pinsOf = (r: string) => { const p = doc.parts.find((q) => q.ref === r)!; return (p.pins ?? lookup(p.componentId)?.pins ?? []).map((q) => q.name); }; const ohmsOf = (r: string) => { const p = doc.parts.find((q) => q.ref === r)!; return p.ohms ?? lookup(p.componentId)?.ratings.resistanceOhm?.typ; };
  const take = (re: RegExp): RegExpExecArray | null => { const r = new RegExp(re.source, 'y'); r.lastIndex = i; return r.exec(s); };
  const put = (p: Piece, len: number) => { out.push({ ...p, at: i, end: i + len }); i += len; };
  while (i < s.length) {
    let m: RegExpExecArray | null; if ((m = take(/\s+/))) { i += m[0].length; continue; }
    if ((m = take(/[.!]+(?=\s|$)|[?;:,]/))) { put({ t: ',', mark: m[0][0]! }, m[0].length); continue; }
    if ((m = take(/(\d+(?:[.,]\d+)?) ?(?:x|\u00d7|by) ?(\d+(?:[.,]\d+)?)(?: ?(?:x|\u00d7|by) ?(\d+(?:[.,]\d+)?))? ?mm\b/))) { put({ t: 'Z', dims: { l: num(m[1]!), w: num(m[2]!), ...(m[3] ? { h: num(m[3]) } : {}) } }, m[0].length); continue; }
    if ((m = take(/x ?=? ?(\d+(?:[.,]\d+)?)(?: ?mm)?(?: and|,)? ?y ?=? ?(\d+(?:[.,]\d+)?)(?: ?mm)?\b/))) { put({ t: 'Y', x: num(m[1]!), y: num(m[2]!) }, m[0].length); continue; }
    if ((m = take(/(\d+(?:[.,]\d+)?) ?(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?)\b/))) { put({ t: 'M', mm: num(m[1]!) * (m[2]!.startsWith('c') ? 10 : 1) }, m[0].length); continue; }
    if ((m = take(/(\d+(?:[.,]\d+)?) ?m(?:a|illi-?amps?)\b/))) { put({ t: 'J', ma: num(m[1]!) }, m[0].length); continue; }
    if ((m = take(/(?:(the|that|my) )?(\d+(?:[.,]\d+)?) ?(?:(k|m)(?: ?(?:ohms?|\u03a9))?|ohms?|\u03a9|r)(?![a-z0-9])(?: (?:resistors?|ones?))?/)) || (m = take(/(?:(the|that|my) )(resistor) (?=\d)/) && null)) {
      const ohms = num(m[2]!) * (m[3] === 'k' ? 1e3 : m[3] === 'm' ? 1e6 : 1); const own = live.filter((p) => { const v = ohmsOf(p.ref); return v !== undefined && Math.abs(v - ohms) <= ohms * 0.001; }).map((p) => p.ref); const words = x.quote(i, i + m[0].length); if (m[1] && own.length) put({ t: 'P', thing: { refs: own, bodies: [], words } }, m[0].length); else put({ t: 'O', ohms }, m[0].length); continue;
    }
    if ((m = take(/(?:(?:the|a|an) )?(?:3d[- ]?)?(?:(?:pin|gpio|gp|io) ?#?)(\d{1,2})\b(?: (?:of|on) (?:the )?([a-z]{1,3}\d{1,3})\b)?/))) { const word = m[0].replace(/^(?:the|a|an) /, '').replace(/ (?:of|on) .*$/, ''); const who = m[2] ? live.filter((p) => p.ref.toLowerCase() === m![2]).map((p) => p.ref) : undefined; if (!who || who.length) { put({ t: 'N', pin: { pin: x.quote(i + (m[0].length - m[0].replace(/^(?:the|a|an) /, '').length), i + (m[0].length - m[0].replace(/^(?:the|a|an) /, '').length) + word.length), ...(who ? { who } : {}) } }, m[0].length); continue; } }
    /* A pin by its name and its part: "SDA of the display", "GND.1 of U1". */ if ((m = take(/(?:the )?([a-z0-9][a-z0-9_.+~]*(?:\([a-z0-9]+\))?)(?: pin)? (?:of|on) /))) { const at = i + m[0].length; const code = /(?:the )?([a-z]{1,4}\d{1,3})\b/y; code.lastIndex = at; const c = code.exec(s); const p = c ? live.find((q) => q.ref.toLowerCase() === c[1]) : undefined; const q = p ? null : spots.find((y) => y.at === at || y.at === at + (/^(?:the|my|our) /.exec(s.slice(at))?.[0].length ?? 0)); const refs = p ? [p.ref] : q?.refs ?? []; const name = m[1]!; const has = refs.filter((r) => pinsOf(r).some((y) => y.toLowerCase() === name || y.toLowerCase().replace(/[.~]\d+$/, '') === name)); if (has.length) { const start = i + m[0].indexOf(name); put({ t: 'N', pin: { pin: x.quote(start, start + name.length), who: has } }, (p ? at + c![0].length : q!.end) - i); continue; } }
    if ((m = take(/(?:another|a different|a|an|any|any other|some other|the next|one of the)(?: ((?:suitable|fitting|appropriate|sensible|good|free|unused|spare|other)(?: (?:and )?(?:suitable|fitting|free|unused|spare))?))? (?:pin|gpio|input)\b/))) { put({ t: 'A', choose: /suitable|fitting|appropriate|sensible|good/.test(m[1] ?? '') || /^any\b/.test(m[0]) }, m[0].length); continue; }
    if ((m = take(/(?:(?:everything|anything|nothing) else|the rest|all the rest|the others)(?= (?:the )?(?:same|as|stays?|alone|unchanged|untouched|remains?|must|changes))/))) { put({ t: 'E' }, m[0].length); continue; }
    if ((m = take(/the other(?: one)?\b(?! (?:one|[a-z]+) (?:pin|side))/)) && /^the other(?: one)?(?= (?:can|stays?|must|mustnot|remains?)|\s*[,.!]|$)/.test(s.slice(i))) { put({ t: 'H' }, m[0].length); continue; }
    if ((m = take(/(?:an? |the |some )?(?:(?:test plan|plan (?:for|of) (?:a |the )?tests?|tests?)\b)/))) { put({ t: 'T' }, m[0].length); continue; }
    if ((m = take(/(?:an? |the )?(?:bill of materials?|bom|parts list|shopping list)\b/))) { put({ t: 'G', bom: true, guide: false }, m[0].length); continue; }
    if ((m = take(/(?:an? |the )?assembly(?: (?:guide|plan|order|sequence|instructions?|steps?))?\b/))) { put({ t: 'G', bom: false, guide: true }, m[0].length); continue; }
    if ((m = take(/(?:(some|the|more|extra|additional|a|an|\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) )?(?:more |extra )?(?:(?:ventilation|vent|air|cooling) (?:slots?|openings?|holes?|slits?)|vents?|slots|ventilation)\b/))) { const one = /^an?$/.test(m[1] ?? '') && !/(?:s|ventilation)$/.test(m[0]); const c = one ? 1 : m[1] ? COUNT[m[1]] ?? (/^\d+$/.test(m[1]) ? Number(m[1]) : null) : null; put({ t: 'V', count: c, ...(/\b(?:more|extra|additional)\b/.test(m[0]) ? { more: true } : {}) }, m[0].length); continue; }
    if ((m = take(/(?:the )?(?:(?:four |outside |outer )?corners|edges)\b/))) { put({ t: 'K' }, m[0].length); continue; }
    if ((m = take(/(?:the |some |a )?(?:firmware|code|program|sketch)\b/))) { put({ t: 'F' }, m[0].length); continue; }
    { const r = doc.rails.map((q) => ({ q, forms: [q.name.toLowerCase(), q.id.toLowerCase(), `${q.volts} v`, `${q.volts}v`, `${String(q.volts).replace('.', 'v')}`, ...(Number.isInteger(q.volts) ? [`${q.volts}v0`] : [])] })); m = take(/(?:the )?([a-z0-9][a-z0-9.]*(?: ?v(?:olts?)?)?) (?:rail|supply rail)\b/); if (m) { const said = m[1]!.replace(/volts?/, 'v'); const hit = r.filter((y) => y.forms.includes(said) || y.forms.includes(said.replace(/ ?v$/, ' v'))); if (hit.length === 1) { put({ t: 'R', rail: hit[0]!.q.id }, m[0].length); continue; } } }
    if ((m = take(/(?:both sides|(?:the )?left and (?:the )?right(?: sides?)?|(?:the )?right and (?:the )?left(?: sides?)?|each side)\b/))) { put({ t: 'S', sides: ['left', 'right'], toward: false }, m[0].length); continue; }
    if ((m = take(/(?:the )?front and (?:the )?back(?: sides?)?\b/))) { put({ t: 'S', sides: ['front', 'back'], toward: false }, m[0].length); continue; }
    if ((m = take(/(to(?:wards?)? )?(?:the )?(left|right|front|back|rear|forwards?|backwards?)(?: (?:side|panel|wall|face|edge))?(?! (?:in|on|where|to|again)\b)\b/)) && !/^back$/.test(m[0])) { put({ t: 'S', sides: [SIDE[m[2]!]!], toward: !!m[1] || /wards?$/.test(m[2]!) }, m[0].length); continue; }
    if ((m = take(/(?:the |my |our |this |a )?(?:enclosure|case|housing|box|shell)\b/))) { put({ t: 'C' }, m[0].length); continue; }
    if ((m = take(/(?:the |its )?(?:lid|cover)\b/))) { put({ t: 'L' }, m[0].length); continue; }
    if ((m = take(/(?:the |its |his |their |any |all |of )*((?:signal|data|clock|power|supply|ground|sda|scl|gnd)(?:(?: and | |, )(?:signal|data|clock|power|supply|ground|sda|scl|gnd))*) (?:lines?|wires?|wiring|connections?|cables?|leads?)\b/)) || (m = take(/(?:the |its )*((?:power|ground|supply|gnd)(?: and (?:the |its )?(?:power|ground|supply|gnd))*)\b(?! (?:supply|rail|budget|pin|plan|light|led|input|socket|port|module|board))/)) || (m = take(/(?:the |its |any |all |of |existing )*(?:wires?|wiring|connections?|cables?|lines?|leads?)\b/))) {
      const kinds = [...new Set((m[1]?.match(/signal|data|clock|power|supply|ground|sda|scl|gnd/g) ?? []).map((k): WireKind => (k === 'supply' ? 'power' : k === 'gnd' ? 'ground' : k === 'sda' ? 'data' : k === 'scl' ? 'clock' : (k as WireKind))))]; /* "Power" as a verb or alone in a question is still the power of something. */ put({ t: 'W', kinds, of: null, many: /(?:lines|wires|connections|cables|leads)$/.test(m[0]) }, m[0].length); continue;
    }
    { /* A part, a body, or a name that fits both. The words may differ in length, and the longer one wins. */
      const art = take(/(the|a|an|my|our|your|its|this|that|these|those|some|one of the) (?=\S)/); const from = i + (art ? art[0].length : 0); const p = spots.find((q) => q.at === i || q.at === from); let best: { refs: string[]; bodies: string[]; end: number } | null = p ? { refs: p.refs, bodies: [], end: p.end } : null;
      const l = [...s.slice(from).matchAll(/[a-z0-9][a-z0-9-]*/g)].slice(0, 4); for (let n = l.length; n > 0; n--) { const end = from + l[n - 1]!.index + l[n - 1]![0].length; const between = s.slice(from, end); if (/[,.;:!?]/.test(between)) continue; const words = l.slice(0, n).map((q) => q[0]).flatMap((q) => q.split('-')); if (words.every((q) => GENERIC.test(q))) continue; const b = bodiesFor(doc, words); if (b.length && (!best || end > best.end || (end === best.end && !best.bodies.length))) { best = end > (best?.end ?? 0) ? { refs: doc.mechanical.bodies.filter((q) => b.includes(q.id) && q.ref).map((q) => q.ref!), bodies: b, end } : { ...best!, bodies: b }; break; } }
      if (best) { /* "The display panel 30": the piece ends where the name does. */ if (!best.bodies.length) best.bodies = doc.mechanical.bodies.filter((b) => b.ref && best!.refs.includes(b.ref)).map((b) => b.id); const any = !!art && /^(?:a|an|one of the)$/.test(art[1]!); /* "The buttons" are all of them. "The button", where there are two, is a question. */ const all = !any && best.refs.length > 1 && /[a-z]s$/.test(s.slice(from, best.end)) && best.bodies.length <= best.refs.length; put({ t: 'P', thing: { refs: best.refs, bodies: best.bodies, words: x.quote(i, best.end), ...(any ? { any } : all ? { any: false } : {}) } }, best.end - i); continue; }
    }
    if ((m = take(/(?:the )?([a-z]{1,3}\d{1,3})\b(?:'s)?/)) && /^(?:u|r|c|d|s|q|l|j|sw|ds|bt|ps|led|fan|enc|usb|m)\d+$/.test(m[1]!)) { put({ t: 'P', thing: { refs: [], bodies: [], words: x.quote(i, i + m[0].length), missing: true } }, m[0].length); continue; }
    if ((m = take(/([a-z][a-z0-9]*(?:\.[0-9])?)(?=[\s,.;:!?]|$)/)) && live.some((p) => (p.pins ?? lookup(p.componentId)?.pins ?? []).some((q) => q.name.toLowerCase() === m![1] && /\d/.test(q.name)))) { put({ t: 'N', pin: { pin: x.quote(i, i + m[0].length) } }, m[0].length); continue; }
    if ((m = take(/(?:it|this|that|them|they|these|those)(?=[\s,.;:!?]|$)/))) { put({ t: 'I', many: /^th(?:em|ey|ese|ose)$/.test(m[0]) }, m[0].length); continue; }
    if ((m = take(/[a-z\u03a9]+(?:'[a-z]+)?|\d+(?:[.,]\d+)?[a-z]*|\S/))) {
      const word = m[0]; if (DIR[word]) put({ t: 'D', axis: DIR[word]![0], sign: DIR[word]![1] }, word.length); else if (LONG[word]) put({ t: 'U', axis: LONG[word]! }, word.length); else if (MATERIAL.test(word)) put({ t: 'Q', material: word }, word.length); else if (FILLER.has(word)) i += word.length; else if (ARTICLE.test(word)) i += word.length; else put({ t: 'w', word }, word.length); continue;
    }
    i++;
  }
  return out;
}
/** "The sensor's data lines", "the clock line of the display", "the button and the light": pieces that belong together become one. */
function grouped(l: At[]): At[] {
  const out: At[] = []; const word = (x: At | undefined, ...w: string[]) => x?.t === 'w' && w.includes(x.word);
  for (let i = 0; i < l.length; i++) {
    const x = l[i]!; const prev = out.at(-1); const next = l[i + 1];
    if (x.t === 'W' && prev?.t === 'P' && !x.of) { out[out.length - 1] = { ...x, of: prev.thing, at: prev.at }; continue; }
    if (x.t === 'W' && word(next, 'of', 'on', 'from', 'to', 'at') && l[i + 2]?.t === 'P' && !x.of && (word(next, 'of') || !word(next, 'to') || x.kinds.length > 0)) { const p = l[i + 2] as At & { t: 'P' }; if (word(next, 'of', 'to')) { out.push({ ...x, of: p.thing, end: p.end }); i += 2; continue; } }
    out.push(x);
  }
  /* Lists of parts and lists of wires. A comma counts only when an "and" ends the list. */ const and = (x: At | undefined) => word(x, 'and', 'plus'); const merged: At[] = [];
  for (let i = 0; i < out.length; i++) {
    const x = out[i]!; if (x.t !== 'P' && !(x.t === 'G') && !(x.t === 'W' && !x.of)) { merged.push(x); continue; } const list: At[] = [x]; let j = i;
    for (;;) { const a = out[j + 1]; const b = out[j + 2]; const c = out[j + 3]; if (and(a) && b?.t === x.t && !(b.t === 'W' && b.of)) { list.push(b); j += 2; continue; } if (a?.t === ',' && a.mark === ',' && and(b) && c?.t === x.t && !(c.t === 'W' && c.of)) { list.push(c); j += 3; continue; } if (a?.t === ',' && a.mark === ',' && b?.t === x.t && (and(c) || (c?.t === ',' && and(out[j + 4]))) && (out[j + 4]?.t === x.t || out[j + 5]?.t === x.t)) { list.push(b); j += 2; continue; } break; }
    /* "Remove the display and the button must stay": what follows decides whose the second one is. */ if (list.length > 1 && x.t === 'P') { const after = out[j + 1]; if (after?.t === 'w' && /^(?:must|mustnot|can|stays?|remains?|is|are|needs?|goes)$/.test(after.word) && merged.some((q) => q.t === 'w')) { merged.push(x); continue; } }
    if (list.length === 1) { merged.push(x); continue; } i = j; const end = list.at(-1)!.end;
    if (x.t === 'P') { const t = list.map((q) => (q as At & { t: 'P' }).thing); const none = t.some((q) => q.missing || (!q.refs.length && !q.bodies.length)); merged.push({ ...x, end, thing: { refs: [...new Set(t.flatMap((q) => q.refs))], bodies: t.every((q) => q.bodies.length) ? [...new Set(t.flatMap((q) => q.bodies))] : [], words: t.map((q) => q.words).join(' and '), ...(none ? { missing: true } : {}), /* Each of them was named, so the list is meant as it stands. */ ...(t.every((q) => q.refs.length <= 1 || q.any === false) ? { any: false } : {}) } }); }
    else if (x.t === 'G') { const t = list as (At & { t: 'G' })[]; merged.push({ ...x, end, bom: t.some((q) => q.bom), guide: t.some((q) => q.guide) }); } else { const t = list as (At & { t: 'W' })[]; merged.push({ ...x, end, kinds: t.some((q) => !q.kinds.length) ? [] : [...new Set(t.flatMap((q) => q.kinds))] } as At); }
  }
  return merged;
}

// ---- Frames ------------------------------------------------------------------
interface Hit { m: RegExpExecArray; /** "It" can only be the housing here: that was spoken of last, or nothing was. */ box: (loose?: boolean) => boolean; get: <K extends Piece['t']>(k: K, n?: number) => (At & { t: K }) | undefined; who: (n?: number) => Thing | null; raw: (from: string) => string; ctx: Context; doc: ProjectDoc }
interface Frame { re: RegExp; make: (h: Hit) => Clause extends infer C ? (C extends { text: string } ? Omit<C, 'text'> : never) | null : never }
const X = '(?:P|I|H)\\d+'; const MOVE = '(?:move|shift|put|place|reroute|rewire|reassign|relocate|route|set|change|switch|swap)'; const LINK = '(?:to|on|onto|at|for)'; const MAKE = '(?:make|create|generate|give|prepare|plan|write|want|add|draw|draft|produce|set up|would like|need|build|like)'; const UNDER = '(?:under|below|within|at most|no more than|not more than|less than|smaller than|up to)'; const TOUCH = '(?:touch|change|alter|move|affect|disturb|modify|remove|disconnect|unplug|touching|changing|altering|moving|affecting|disturbing|modifying|removing|disconnecting|unplugging|losing|lose)';
const STATE = '(?:same|alone|unchanged|untouched|intact|in place|connected|attached|wired|(?:exactly )?as (?:I\\d+ |they |P\\d+ )?(?:is|are|was|were)|as is|where I\\d+ (?:is|are)|where they are|in|on|there|be|(?:on|in|at) (?:standoffs|posts|mounts?|places?|spot|holder|position|pins?))';
const ask = (a: Ask | null): { is: 'ask'; ask: Ask } | null => (a ? { is: 'ask', ask: a } : null); const keep = (k: Keep | null): { is: 'keep'; keep: Keep } | null => (k ? { is: 'keep', keep: k } : null);
const wire = (h: Hit, from?: PinSaid | null, to?: PinSaid | null, a?: At & { t: 'A' }): ReturnType<Frame['make']> => { const w = h.get('W'); const what = w?.of ?? h.who(); if (!what && !from) return null; if (what && !what.missing && !what.refs.length) return null; return ask({ do: 'wire', what, kinds: w?.kinds ?? [], from: from ?? null, to: to ?? null, ...(a?.choose ? { choose: true } : {}) }); };
const body = (h: Hit): Thing | null => { const t = h.who(); return t && t.bodies.length ? t : null; };
const FRAMES: Frame[] = [
  // Wires to other pins.
  { re: new RegExp(`^${MOVE} (?:W\\d+|${X}) from N(\\d+) (?:to|onto|on) N(\\d+)$`), make: (h) => wire(h, h.get('N', 0)!.pin, h.get('N', 1)!.pin) },
  { re: new RegExp(`^${MOVE} (?:W\\d+|${X}) from N\\d+ (?:to|onto|on) A\\d+$`), make: (h) => wire(h, h.get('N')!.pin, null, h.get('A')) },
  { re: new RegExp(`^(?:${MOVE} )?(?:W\\d+|${X}) ${LINK} N\\d+(?: from N\\d+| (?:rather than|not) (?:${LINK} )?N\\d+)?$`), make: (h) => (/^(?:W|P|I|H)/.test(h.m[0]) ? null : wire(h, h.get('N', 1)?.pin, h.get('N', 0)!.pin)) },
  { re: new RegExp(`^${MOVE} (?:W\\d+|${X}) ${LINK} A\\d+$`), make: (h) => wire(h, null, null, h.get('A')) },
  { re: new RegExp(`^(?:W\\d+|${X}) must (?:sit |be |go |live |move |stay )?${LINK} N\\d+$`), make: (h) => (/ stay /.test(h.m[0]) ? null : wire(h, null, h.get('N')!.pin)) },
  { re: /^(?:want|would like|need) (?:W\d+|P\d+|I\d+) (?:to|on) N\d+$/, make: (h) => wire(h, null, h.get('N')!.pin) },
  { re: new RegExp(`^${MOVE} N\\d+ to N\\d+$`), make: (h) => ask({ do: 'wire', what: null, kinds: [], from: h.get('N', 0)!.pin, to: h.get('N', 1)!.pin }) },
  { re: /^(?:connect|wire|join|link|hook up|hook|run|tie|attach) N\d+ (?:straight )?(?:to|with|and|onto|into) N\d+$/, make: (h) => { const [a, b] = [h.get('N', 0)!.pin, h.get('N', 1)!.pin]; return ask({ do: 'join', a, b }); } },
  // Parts and wires that go.
  { re: new RegExp(`^(?:disconnect|unplug|unhook|unwire|detach|take off) (?:W\\d+|${X})$`), make: (h) => { const w = h.get('W'); const what = w ? w.of ?? h.ctx.things[0] ?? null : h.who(); return what && (what.refs.length || what.missing) ? ask({ do: 'unplug', what, kinds: w?.kinds ?? [], ...(w?.many ? { many: true } : {}) }) : null; } },
  { re: new RegExp(`^(?:remove|delete|lose|drop|scrap|ditch|omit|take out|leave out|get rid of|throw out|kick out|take away) (${X})$`), make: (h) => { const t = h.who(); return t ? ask({ do: 'remove', what: t }) : null; } },
  { re: new RegExp(`^(?:i )?(?:want|would like|need) (${X}) (?:gone|out|removed|away|to go)$`), make: (h) => { const t = h.who(); return t ? ask({ do: 'remove', what: t }) : null; } },
  { re: new RegExp(`^(${X}) (?:must|can) (?:go|leave|go away|be removed)$`), make: (h) => { const t = h.who(); return t ? ask({ do: 'remove', what: t }) : null; } },
  { re: new RegExp(`^(?:replace|swap|exchange|bridge) (${X}) (?:with|for|by) (?:plain |simple |bare |bit of |piece of )?(?:W\\d+|jumper|bridge|short)$|^(?:bridge|short|bypass) (${X})$`), make: (h) => { const t = h.who(); return t ? ask({ do: 'bridge', what: t }) : null; } },
  // Another part in its place.
  { re: new RegExp(`^(?:replace|swap|exchange|change|switch|set|make) (${X}) (?:(?:with|for|by|to|into|against) )?O\\d+(?: one| resistor| instead)*$`), make: (h) => { const t = h.who(); const o = h.get('O')!; return t && !(h.m[0].startsWith('make') && !/^make P/.test(h.m[0])) ? ask({ do: 'replace', what: t, to: { ohms: o.ohms, words: h.raw('O') } }) : null; } },
  { re: new RegExp(`^(?:replace|swap|exchange) (${X}) (?:with|for|by|against) (.+)$`), make: (h) => { const t = h.who(0); const words = h.raw('2'); const part = h.ctx.find(words); return t && part ? ask({ do: 'replace', what: t, to: { componentId: part.id, words } }) : null; } },
  // The housing and what is in it.
  { re: new RegExp(`^(?:make|get) (?:C|I)\\d+ (?:by )?(?:M\\d+ D\\d+|D\\d+(?: by)? M\\d+)$|^(?:want|would like|need) C\\d+ (?:to be )?M\\d+ D\\d+$|^(?:C|I)\\d+ must (?:be|get|become) (?:M\\d+ D\\d+|D\\d+ by M\\d+)$`), make: (h) => (h.doc.enclosure && (h.get('C') || h.box()) ? ask({ do: 'resize', axis: h.get('D')!.axis, sign: h.get('D')!.sign, mm: h.get('M')!.mm }) : null) },
  { re: /^(?:make|get) (?:C|I)\d+ D\d+$/, make: (h) => (h.doc.enclosure && (h.get('C') || h.box()) ? ask({ do: 'resize', axis: h.get('D')!.axis, sign: h.get('D')!.sign, mm: null }) : null) },
  { re: /^(reduce|increase|grow|extend|shrink|cut|raise) U\d+(?: of C\d+)? by M\d+$/, make: (h) => (h.doc.enclosure ? ask({ do: 'resize', axis: h.get('U')!.axis, sign: /^(?:reduce|shrink|cut)/.test(h.m[0]) ? -1 : 1, mm: h.get('M')!.mm }) : null) },
  { re: /^(?:shrink|make|set|change|cut|reduce|grow|extend|bring) (?:C|I)\d+ (?:down )?(?:to )?(?:be )?M\d+ U\d+$/, make: (h) => (h.doc.enclosure && (h.get('C') || h.box()) ? ask({ do: 'outer', axis: h.get('U')!.axis, mm: h.get('M')!.mm }) : null) },
  { re: new RegExp(`^${MOVE} (${X}) (?:by )?M\\d+ (?:to |towards? )?S\\d+$|^${MOVE} (${X}) (?:to |towards? )?S\\d+ by M\\d+$`), make: (h) => { const b = body(h); const s = h.get('S')!; return b && s.sides.length === 1 ? ask({ do: 'shift', what: b, side: s.sides[0]!, mm: h.get('M')!.mm }) : null; } },
  { re: new RegExp(`^(?:${MOVE}|mount|fix) (${X}) (?:(?:to|on|onto|against|at) )?S\\d+$`), make: (h) => { const b = body(h); const s = h.get('S')!; return b && s.sides.length === 1 ? ask({ do: 'face', what: b, side: s.sides[0]! }) : null; } },
  { re: new RegExp(`^${MOVE} (${X}) (?:flat )?(?:on floor )?(?:(?:to|at) )?Y\\d+$`), make: (h) => { const b = body(h); const y = h.get('Y')!; return b ? ask({ do: 'place', what: b, x: y.x, y: y.y }) : null; } },
  { re: new RegExp(`^(?:turn|rotate) (${X}) (?:by )?(90|180|270)(?: degrees)?$`), make: (h) => { const b = body(h); return b ? ask({ do: 'place', what: b, turn: Number(h.m[2]) as 90 }) : null; } },
  { re: new RegExp(`^P\\d+ (?:is|measures) (?:(?:a )?(?:bigger|smaller|larger|new|different|other) (?:one )?)?(?:, )?Z\\d+(?: , (?:change|update|adjust|correct) I\\d+)?$`), make: (h) => { const b = body(h); return b ? ask({ do: 'size', what: b, dims: h.get('Z')!.dims }) : null; } },
  { re: new RegExp(`^(?:(?:i )?(?:want|would like|need)|add|put|cut|make|create|give (?:C|I)\\d+|have) V\\d+(?: (?:on|in|to|at|into))? S\\d+(?: of C\\d+)?$`), make: (h) => ask({ do: 'vents', sides: h.get('S')!.sides, count: h.get('V')!.count, ...(h.get('V')!.more ? { more: true } : {}) }) },
  { re: /^(?:remove|close|delete|take away|drop) V\d+(?: (?:on|in|from|at))? S\d+$/, make: (h) => ask({ do: 'vents', sides: h.get('S')!.sides, count: h.get('V')!.count, off: true }) },
  { re: /^round K\d+(?: (?:by|to|with|at))? M\d+$/, make: (h) => ask({ do: 'corners', mm: h.get('M')!.mm }) },
  { re: /^(?:make L\d+ (?:removable|detachable|screwed)|screw L\d+(?: (?:on|down))?)$/, make: () => ask({ do: 'lid' }) },
  { re: /^(?:plan |plan for |want |would like )?(?:to )?(?:print|printing|print of)(?: (?:C|I|L)\d+)? (?:in|from|with|using|out of) Q\d+$/, make: (h) => ask({ do: 'print', what: h.get('L') ? 'lid' : 'enclosure', material: h.get('Q')!.material }) },
  // The program, the bench and the lists.
  { re: /^(?:update|regenerate|adapt|adjust|refresh|fix|change|sync|correct|redo) F\d+(?: (?:to match|to fit|accordingly|for I\d+|to match I\d+|for that|to that))?$/, make: () => ask({ do: 'firmware', update: true }) },
  { re: /^(?:generate|write|create|make|prepare|build|want|would like|need|give) F\d+(?: for (?:C\d+|I\d+|design|project|circuit|board|invention))?$/, make: () => ask({ do: 'firmware', update: false }) },
  { re: /^(?:make|let|have) P\d+ blink$/, make: () => ask({ do: 'firmware', update: false, blink: true }) },
  { re: new RegExp(`^(?:i )?(?:${MAKE} )?T\\d+ (?:for|of|on) (?:R\\d+|P\\d+)$`), make: (h) => { const r = h.get('R'); const t = r ? null : h.who(); return r ? ask({ do: 'test', rail: r.rail }) : t && t.refs.length === 1 ? ask({ do: 'test', what: t }) : null; } },
  { re: /^test (?:R\d+|P\d+)$/, make: () => null },
  { re: new RegExp(`^(?:i )?(?:${MAKE} )?G\\d+(?: for (?:C\\d+|I\\d+|design|project|circuit|invention))?$`), make: (h) => { const g = h.get('G')!; return ask({ do: 'lists', bom: g.bom, guide: g.guide }); } },
  { re: /^(?:write down|note down|note|write|add (?:a )?requirement|make (?:I\d+ )?(?:a )?requirement) (?:that |: )?(.+)$/, make: (h) => { const text = h.raw('1'); return /\b(?:has to|have to|must|should|needs? to|shall|may not|cannot|can't|at (?:most|least))\b/i.test(text) && !/\b(?:measured|volts?|reads?)\b/i.test(text) ? ask({ do: 'require', text: text.replace(/^that /i, '') }) : null; } },
  // What stays.
  { re: new RegExp(`^(?:not|without|mustnot) ${TOUCH} (${X})(?: at all)?$`), make: (h) => { const t = h.who(); return keep(t ? { keep: 'thing', what: t } : null); } },
  { re: new RegExp(`^(?:not|without|mustnot) ${TOUCH} W\\d+(?: at all)?$`), make: (h) => { const w = h.get('W')!; return keep({ keep: 'wires', what: w.of, kinds: w.kinds }); } },
  { re: new RegExp(`^(?:not|without|mustnot) ${TOUCH} ([CLFV])\\d+$|^(?:keep|leave) ([CLFV])\\d+ ${STATE}(?: (?:is|are))?$|^([CLFV])\\d+ (?:must |can )?(?:stays?|remains?)(?: ${STATE}| screwed)?$|^([CLFV])\\d+ mustnot (?:be )?(?:change|changed|touched|affected|moved)$`), make: (h) => { const k = [...h.m].slice(1).find(Boolean); if (k === 'L') return keep({ keep: 'lid', ...(/screwed|attached|removable|connected/.test(h.m[0]) || /\b(?:screwed|attached|removable)\b/.test(h.raw('0')) ? { kind: true } : {}) }); return keep({ keep: k === 'C' ? 'case' : k === 'F' ? 'firmware' : 'vents' }); } },
  { re: new RegExp(`^(?:keep|leave) (${X}) (?:on (?:its )?W\\d+|powered(?: on| up)?|with W\\d+)$`), make: (h) => { const t = h.who(); const w = h.get('W'); return keep(t ? { keep: 'wires', what: t, kinds: w?.kinds.length ? w.kinds : ['power', 'ground'] } : null); } },
  { re: new RegExp(`^(?:keep|leave) W\\d+(?: (?:on|at|of)(?: (${X}))?| ${STATE}(?: (?:is|are))?)?$`), make: (h) => { const w = h.get('W')!; return keep({ keep: 'wires', what: w.of ?? (h.m[1] ? h.who() : null), kinds: w.kinds }); } },
  { re: new RegExp(`^W\\d+ (?:must |can )?(?:stays?|remains?)(?: ${STATE}| (?:on|at) (${X}))?$|^W\\d+ mustnot (?:be )?(?:change|changed|touched|affected|moved)$`), make: (h) => { const w = h.get('W')!; return keep({ keep: 'wires', what: w.of ?? (h.m[1] ? h.who() : null), kinds: w.kinds }); } },
  { re: new RegExp(`^(?:keep|leave) (${X})(?: (?:on|in) (?:table|design|project|parts list|list))$`), make: (h) => { const t = h.who(); return keep(t ? { keep: 'thing', what: t, stays: true } : null); } },
  { re: new RegExp(`^(?:keep|leave) (${X})(?: ${STATE}(?: (?:is|are))?)?$|^(${X}) (?:must |can )?(?:stays?|remains?)(?: ${STATE}(?: (?:is|are))?)?$|^(${X}) mustnot (?:be )?(?:change|changed|touched|affected|moved|removed|disturbed)$`), make: (h) => { const t = h.who(); return keep(t ? { keep: 'thing', what: t } : null); } },
  { re: /^(?:keep|leave) N\d+ (?:free|unused|empty|open|available)$|^N\d+ (?:must )?(?:stays?|be|remains?) (?:free|unused|empty|open|available)$/, make: (h) => keep({ keep: 'free', pin: h.get('N')!.pin }) },
  { re: new RegExp(`^(?:keep|leave) (?:C|I)\\d+ ${UNDER} M\\d+(?: U\\d+| in U\\d+)?$|^(?:C|I)\\d+ (?:must )?(?:stays?|be|remains?|is) ${UNDER} M\\d+(?: U\\d+| in U\\d+)?$|^(?:C|I)\\d+ mustnot (?:be|get|become|grow) (?:more|longer|wider|higher|taller|larger|bigger|D\\d+) than M\\d+(?: U\\d+)?$|^${UNDER} M\\d+(?: U\\d+)?$`), make: (h) => (/^(?:keep |leave )?I/.test(h.m[0]) && !h.box(true) ? null : keep({ keep: 'under', mm: h.get('M')!.mm, axis: h.get('U')?.axis ?? h.get('D')?.axis ?? null })) },
  { re: new RegExp(`^(?:(?:as|so) long as )?(?:current (?:of|through|in) )?(${X}) (?:must )?(?:stays?|be|remains?|is|gets|draws|takes) ${UNDER} J\\d+$`), make: (h) => { const t = h.who(); return keep(t && t.refs.length === 1 ? { keep: 'current', what: t, ma: h.get('J')!.ma } : null); } },
  { re: new RegExp(`^(?:keep|leave) E\\d+ ${STATE}(?: (?:is|are))?$|^E\\d+ (?:must )?(?:stays?|remains?)(?: ${STATE})?(?: (?:is|are))?$|^E\\d+ changes$`), make: () => keep({ keep: 'else' }) },
  { re: /^(?:(?:put|do|move|make|place|with|have) )?firstpower (?:must )?(?:come |comes |be |goes )?before (?:W\d+|wiring|check(?:s|ing)?|soldering|.*\bshorts?|assembly|closing.*)$|^(?:put|do|move|place) .*\b(?:check|test)\b.*\bshorts?\b after firstpower$/, make: () => keep({ keep: 'order' }) },
  // What is said about the design, and what no program here does.
  { re: new RegExp(`^(${X}) (?:is|sits) (?:on|at) N\\d+$`), make: (h) => { const t = h.who(); return t ? { is: 'fact', what: t, pin: h.get('N')!.pin } : null; } },
  { re: /^(order|buy|purchase|flash|upload|burn|ship|email|mail|deploy|measure|solder)(?: .+)?$/, make: (h) => ({ is: 'never', verb: h.m[1]! }) },
  { re: /^(?:accept|apply|approve|confirm|commit)(?: (?:I|E)\d+)?(?: immediately| at once)?$|^(?:not|no need to) ask(?: (?:me|first|again))*$|^i trust you$|^no must ask$|^(?:no|without) (?:questions|asking)$|^no need to ask$/, make: () => ({ is: 'consent' }) },
];
/** Orders that stand by themselves may be left out and named. One that holds a limit, a "not" or a doubt may not. */
const ORDER = /^(?:make|add|put|move|remove|replace|swap|connect|print|plan|generate|write|create|update|prepare|round|give|cut|rotate|turn|paint|glue|screw|drill|export|rename|calculate|simulate|find|search|look up|send|download|install|mount|place|draw|show|open|run|start|build)\b/; const LIMITS = /\b(?:not|mustnot|no|none|nothing|without|unless|if|when|until|while|only|except|but|keep|leave|stays?|remains?|must|under|below|less|more|most|rather|instead|maybe|perhaps|possibly|or|either|because|like|as|than|before|after|(?<!(?:the|to) )back|once|would|could|might|was|were|said|says|told|wants?|thinks?)\b|n't\b|["'()]/;
/** A question at the end of a wish. It may use any words, because it prepares nothing. */
function questionOf(t: string): 'power' | 'else' | 'firmware' | 'other' { if (/\b(?:firmware|program|code|sketch)\b/.test(t) && /\b(?:match|fit|work|right|correct|up to date|valid|same|still)\b/.test(t)) return 'firmware'; if (/\bwhat (?:else|other)\b.*\b(?:change|changes|affected|adapt|touch|needs?|must)\b|\bwhat (?:does|would|will) (?:that|this|it|all (?:that|this|of (?:it|that)))(?: .*)? (?:affect|break|change)\b/.test(t)) return 'else'; if (/\b(?:power|current|supply|consumption|draw|battery|budget)\b/.test(t) && /\b(?:do|does|did|enough|then|after|change|affect|happens?|strong|now|less|more)\b/.test(t)) return 'power'; return 'other'; }

/** Questions that want to know something and say nothing about the wish beside them. */ const INFORM = /^(?:tell me|show me|explain|describe|compare|how (?:much|many|long|far|large|big|wide|high|tall|do i|can i|is the|are the|does the)\b|which (?:pins?|parts?|wires?|gpios?|steps?|files?)\b|what (?:is|are) (?:the|my|on)\b|what (?:do|should|must) i (?:need|have|buy|test|check|do|solder|watch)\b|what (?:else|other)\b|what does (?!(?:it|that|this)\b).{1,40} mean\b|where (?:is|are) (?:the|my)\b)/;
/** The parts of a message that cannot be told from the design as it stands: hedges, hypotheses, quotations, reported speech. With one of them nothing is taken here. */
const DOUBT = /\b(?:maybe|perhaps|possibly|probably|i (?:wonder|think|guess|suppose)|not sure|what if|suppose|imagine|hypothetical\w*|theoretical\w*|for example|for instance|example|let us say|e\.g\.|if|unless|until|whenever|once|either|or|because|kidding|joking|forget|never mind|nevermind|now and then|cancel|said|says|told|wants|thinks|asked|undo|back in|don't know)\b|["\u201c\u201d]|\bwhen (?:i|we|you|the|it)\b/;

/** The parts and bodies that a message speaks of, in its order. */
export function thingsIn(raw: string, w: World, spoken: string[] = []): Thing[] { if (!w.doc || raw.length > 2000) return []; const l = grouped(pieces(plainForm(raw), w, spoken)).flatMap((p) => (p.t === 'P' && !p.thing.missing ? [p.thing] : p.t === 'W' && p.of && !p.of.missing ? [p.of] : [])); return l.filter((x, i) => l.findIndex((y) => y.refs.join() === x.refs.join() && y.bodies.join() === x.bodies.join()) === i); }
/** "1,000" is a thousand or one. The older reader asks which. */ export const TWO_WAYS = /(?<![\d.,])[1-9]\d{0,2}[.,]\d{3}(?!\d)/;
/** "The button should already be on IO18" is a belief about the design and no order. */ const BELIEF = /\b(?:should|must|ought to|has to|have to|shall)\b[^,.;:!?]*\b(?:already|currently|by now|at the moment|right now)\b/i;
export function readClauses(raw: string, w: World, ctx: Context, spoken: string[] = []): Reading | null {
  if (!w.doc || raw.length > 600 || /[\n\r`<>{}|\\[\]]/.test(raw) || TWO_WAYS.test(raw) || BELIEF.test(raw)) return null; const x = plainForm(raw); const slips: Reading['slips'] = []; const doc = w.doc; const own = new Set([...doc.parts.filter((p) => p.status !== 'rejected').map((p) => `${p.name} ${p.role}`), ...doc.mechanical.bodies.map((b) => b.name)].join(' ').toLowerCase().match(/[a-z]+/g) ?? []); mended(x, slips, own);
  x.sub(OPEN, (m) => ' '.repeat(m[0].length)); /* A question may hold any words, and the doubts of a question are no doubts about a wish. */
  const lines: { at: number; end: number; ask: boolean }[] = []; { let at = 0; for (const m of x.s.matchAll(/[.!?;:]+(?=\s|$)/g)) { lines.push({ at, end: m.index, ask: m[0].includes('?') }); at = m.index + m[0].length; } if (x.s.slice(at).trim()) lines.push({ at, end: x.s.length, ask: false }); }
  const all = grouped(pieces(x, w, spoken)); const clauses: (Clause & { from: number; to?: number })[] = []; const asked: string[] = []; const seen: Thing[] = []; let verb = '';
  for (const line of lines) {
    let text = x.s.slice(line.at, line.end); if (!text.trim()) continue; const l = all.filter((p) => p.at >= line.at && p.end <= line.end); if (all.some((p) => p.at < line.end && p.end > line.end && p.at >= line.at)) return null;
    let unasked = false; const first = clauses.length; /* Where one clause can end: at a comma and at a joining word. */ const parts: At[][] = [[]]; const joints: string[] = []; for (const p of l) { /* "Longer without moving the board": the condition starts at its own word, and keeps it. */ if (p.t === 'w' && p.word === 'without' && parts.at(-1)!.length) { parts.push([p]); joints.push('and'); continue; } const j = p.t === ',' ? ',' : p.t === 'w' && /^(?:and|but|then|yet|while|plus|though|however)$/.test(p.word) ? p.word : null; if (j) { if (parts.at(-1)!.length) { parts.push([]); joints.push(j === ',' ? ',' : 'and'); } else if (joints.length) joints[joints.length - 1] = ','; } else parts.at(-1)!.push(p); } if (!parts.at(-1)!.length) { parts.pop(); joints.pop(); } if (parts.length > 14) return null;
    /* "It" is the housing when the last wish was about the housing, or when nothing else was spoken of. */ const boxed = (loose = false): boolean => { const l = clauses.flatMap((c) => (c.is === 'ask' ? [c.ask.do] : [])); const HOUSING = ['resize', 'outer', 'vents', 'corners', 'lid', 'print']; if (loose && l.some((d) => d === 'resize' || d === 'outer')) return true; return l.length ? HOUSING.includes(l.at(-1)!) : !seen.length && !ctx.things.length; };
    /* "The display is on IO21, the button is on IO19, remove it." Two were spoken of alike, so "it" is neither. */ const torn = () => new Set(clauses.flatMap((c) => (c.is === 'fact' ? [c.what.refs.join()] : []))).size > 1 && clauses.at(-1)!.is === 'fact';
    const formAt = (i: number, j: number, only: At[] | null = null, v = ''): Omit<Clause, 'text'> | null => {
      const span = parts.slice(i, j); const flat = span.flat(); const list = only ?? flat; const to = flat.at(-1)!.end;
      let k = 0; const index: At[] = []; const starts: number[] = []; let str = v ? `${v} ` : ''; span.forEach((g, n) => { if (n && list === flat) str += joints[i + n - 1] === ',' ? ', ' : 'and '; for (const p of g) { if (!list.includes(p)) continue; starts.push(str.length); index.push(p); str += p.t === 'w' ? `${p.word} ` : `${p.t}${k} `; k++; } }); str = str.trim();
      for (const f of FRAMES) { const m = f.re.exec(str); if (!m) continue; const rawOf = (key: string) => { if (key === '0') return x.quote(flat[0]!.at, to); if (/^\d+$/.test(key)) { const g = m[Number(key)]!; const a = str.lastIndexOf(g); const n = starts.findIndex((q) => q >= a); return x.quote(index[n]!.at, to); } const p = index.find((q) => q.t === key)!; return x.quote(p.at, p.end); };
        const get = ((key: string, n = 0) => index.filter((q) => q.t === key)[n]) as Hit['get']; const r = f.make({ m, get, raw: rawOf, ctx, doc, box: boxed, who: (n = 0) => { const p = index.filter((q) => q.t === 'P' || q.t === 'I' || q.t === 'H')[n]; if (!p) return null; if (p.t === 'P') return p.thing; if (torn()) return null; return meant(p, [...seen].reverse(), ctx.things, str, doc, w); } }) as Omit<Clause, 'text'> | null; if (r) return r; }
      return null;
    };
    const saidAt = (n: number) => x.s.slice(parts[n]![0]!.at, parts[n]!.at(-1)!.end); /** A piece that is a wish, a condition or a question of its own, so no free text before it may swallow it. */ const stands = (n: number): boolean => { const s = saidAt(n); return QUESTION.test(s) || ORDER.test(s) || /^(?:not|mustnot|without|keep|leave|disconnect|unplug|unhook|delete|drop|lose|shift|shrink|move)\b/.test(s) || formAt(n, n + 1) !== null; }; /** Words of a condition that no frame reads. Free text may not hide them. */ const BOUND = /\b(?:must|mustnot|not|keep|leave|without|under|below|unless|only|stays?|remains?|at most|at least)\b/;
    for (let i = 0; i < parts.length;) {
      /* A question runs on until something begins that stands by itself: "what does that do to the current, but the display must not be affected". */ if (QUESTION.test(saidAt(i)) && !POLITE.test(saidAt(i))) { let j = i + 1; while (j < parts.length && !stands(j)) { if (BOUND.test(saidAt(j))) return null; j++; } const from = parts[i]![0]!.at; const to = parts[j - 1]!.at(-1)!.end; const said = x.s.slice(from, to); if (/\b(?:if|unless|suppose|imagine)\b/.test(said)) return null; asked.push(said); clauses.push({ text: x.quote(from, to), is: 'question', about: questionOf(said), from, to }); i = j; continue; }
      let done = 0; for (let j = parts.length; j > i && !done; j--) {
        const span = parts.slice(i, j); const flat = span.flat(); const from = flat[0]!.at; const to = flat.at(-1)!.end; let said = x.s.slice(from, to); /* A question runs to the end of its sentence, unless an order stands behind a comma. */
        const polite = POLITE.exec(said);
        /* Without its polite words, and once more with the verb of the clause before: "the clock line from GP5 to GP7". */ const lead = polite ? flat.filter((p) => p.at >= from + polite[0].length) : flat; const r = (lead.length ? formAt(i, j, lead.length === flat.length ? null : lead) : null) ?? (verb && j - i === 1 && flat[0]!.t !== 'w' ? formAt(i, j, null, verb) : null); if (!r) continue; /* Free text ends where something else begins. */ if (j - i > 1 && ((r as Clause).is === 'never' || ((r as Clause).is === 'ask' && (r as Clause & { is: 'ask' }).ask.do === 'require'))) { const tail = Array.from({ length: j - i - 1 }, (_, n) => i + 1 + n); if (tail.some(stands)) continue; if ((r as Clause).is === 'never' && tail.some((n) => BOUND.test(saidAt(n)))) return null; } if (line.ask && !polite) unasked = true;
        const c = { ...r, text: x.quote(from, to), from } as Clause & { from: number }; if (c.is === 'ask' && c.ask.do === 'remove' && /\bjust\b/.test(x.s.slice(line.at, to))) c.ask = { ...c.ask, alone: true }; clauses.push(c); if (c.is === 'ask') { const v = flat.find((p) => p.t === 'w' && new RegExp(`^${MOVE}$`).test(p.word)) as (At & { t: 'w' }) | undefined; if (c.ask.do === 'wire') verb = v?.word ?? 'move'; else verb = ''; } for (const p of flat) if (p.t === 'P') seen.push(p.thing); else if (p.t === 'W' && p.of) seen.push(p.of); done = j - i;
      }
      /* A plain wire in the place of a part is never prepared, so the reasons that somebody gives for it need no reader. */ const refused = () => clauses.some((c) => c.is === 'ask' && c.ask.do === 'bridge') && clauses.every((c) => c.is === 'left' || (c.is === 'ask' && c.ask.do === 'bridge')); if (!done && refused()) { const flat = parts[i]!; clauses.push({ text: x.quote(flat[0]!.at, flat.at(-1)!.end), is: 'left', from: flat[0]!.at }); done = 1; }
      if (!done) { /* Nobody reads it. A plain order of its own is named and left. Everything else stops the whole message. */ const flat = parts[i]!; const said = x.s.slice(flat[0]!.at, flat.at(-1)!.end); if (/^(?:record|note|log|write down|i (?:measured|read|got))\b/.test(said) && /\d ?(?:m?v|m?a|volts?|amps?|ohms?|\u03a9|\u00b0?c|w|hz)\b/.test(said)) { let j = i + 1; while (j < parts.length && !ORDER.test(x.s.slice(parts[j]![0]!.at, parts[j]!.at(-1)!.end).replace(/^write down (?:it|that)$/, ''))) j++; clauses.push({ text: x.quote(flat[0]!.at, parts[j - 1]!.at(-1)!.end), is: 'reading', from: flat[0]!.at }); i = j; continue; } if (!ORDER.test(said) || (LIMITS.test(said) && !refused()) || (/\b(?:project|design|invention)\b/.test(said) && /^(?:rename|export|delete|remove|open|send)\b/.test(said))) return null; if (line.ask) unasked = true; clauses.push({ text: x.quote(flat[0]!.at, flat.at(-1)!.end), is: 'left', from: flat[0]!.at }); done = 1; }
      i += done;
    }
    /* The question mark belongs to the question at the end. Where no question stands, the whole line only asks. "Move the button to IO18?" */ if (unasked && !clauses.slice(first).some((c) => c.is === 'question')) return null;
    text = clauses.filter((c) => c.is === 'question' && c.from >= line.at && c.from < line.end).reduce((t, c) => t.replace(x.s.slice(c.from, c.to ?? line.end), ' '), text); if (DOUBT.test(text.replace(/\b(?:as|so) long as\b/g, ' '))) return null;
  }
  /* Beside a wish only a question that asks for information leaves the wish standing. "Remove the display, what would happen?", "…, when it arrives" and "What not to do: remove the display" take it back, delay it or forbid it. Which it is, the older readers may find out. */
  const wish = clauses.findIndex((c) => c.is === 'ask' || c.is === 'left'); if (wish >= 0) { if (clauses.slice(0, wish).some((c) => c.is === 'question')) return null; const about = clauses.filter((c) => c.is === 'question'); if (asked.some((q, n) => /^(?:when|who|whose|why)\b/.test(q) || (about[n] as { about: string }).about !== 'other' ? /^(?:when|who|whose|why)\b/.test(q) || /^which (?!(?:pins?|parts?|wires?|gpios?|steps?|files?)\b)/.test(q) : !INFORM.test(q) || /\b(?:think|thinking|idea|opinion|wise|sense|mistake|wrong|kidding|stupid|silly)\b/.test(q))) return null; }
  return clauses.length ? { clauses: clauses.map(({ from: _, to: _t, ...c }) => c), slips: slips.filter((q, n) => slips.findIndex((y) => y.from === q.from) === n).reverse() } : null;
}

/** What "it" means: the nearest thing that was spoken of and that the frame can be about. When two different ones fit, none is taken. */
function meant(p: Piece & { t: 'I' | 'H' }, here: Thing[], before: Thing[], frame: string, doc: ProjectDoc, w: World): Thing | null {
  const lookup: Lookup = (id) => w.parts.find((p) => p.id === id); const ohm = (r: string) => { const p = doc.parts.find((q) => q.ref === r); return !!p && (p.ohms !== undefined || lookup(p.componentId)?.ratings.resistanceOhm !== undefined && lookup(p.componentId)?.family === 'passive'); };
  const fits = (x: Thing): Thing | null => { if (x.missing) return null; if (/ O\d/.test(frame)) { const r = x.refs.filter(ohm); return r.length ? { ...x, refs: r } : null; } if (/ S\d/.test(frame)) return x.bodies.length ? x : null; if (/ N\d| A\d/.test(frame)) return x.refs.length && !x.refs.every((r) => isController(lookup(doc.parts.find((p) => p.ref === r)?.componentId))) ? x : null; return x.refs.length || x.bodies.length ? x : null; };
  if (p.t === 'H') { /* "The other one" of the two that were named last. */ const last = [...here, ...before].find((x) => x.refs.length === 2); return last ? { refs: [], bodies: [], words: 'the other one', any: false } : null; }
  /* "Remove it" after two parts were named together: nobody knows which. */ const hit = (l: Thing[]) => l.map(fits).filter((x): x is Thing => !!x); const count = (x: Thing) => Math.max(x.refs.length, x.refs.length ? 0 : x.bodies.length); const many = p.t === 'I' && p.many; const now = hit(here)[0]; if (now) return count(now) > 1 && !many ? null : now; const then = hit(before); return new Set(then.map((x) => `${x.refs.join()}|${x.bodies.join()}`)).size === 1 && (many || count(then[0]!) === 1) ? then[0]! : null;
}

// ---- A message that leans on the one before ----------------------------------
/** A fragment that corrects or completes the wish before: "15 mm", "IO23 not IO18", "sorry, I meant 10 mm lower", "just the button". Only values and names, nothing else. Null when it is no fragment, or when two places could be meant. */
export function readFragment(raw: string, last: Clause[], w: World, ctx: Context, spoken: string[] = []): Clause[] | null {
  if (!w.doc || raw.length > 160 || /\?/.test(raw) || TWO_WAYS.test(raw) || /* "Actually the sensor as well" adds and corrects nothing. */ /\b(?:too|also|as well|additionally)\b/i.test(raw)) return null; const x = plainForm(raw); x.sub(OPEN, (m) => ' '.repeat(m[0].length)); const lead = /^\s*(?:(?:actually|no|nope|wait|sorry|oops|hm+|and|but|i mean|i meant|make (?:it|that)|change (?:it|that) to|rather|use|take|with|to|on|by)[ ,.!]+)*/; const start = lead.exec(x.s)?.[0] ?? ''; const meantIt = /\bi meant?\b|\bsorry\b|\bno\b|\bwait\b|\bmake\b|\bchange\b|\bactually\b|\boops\b/.test(start);
  const l = grouped(pieces(x, w, spoken)).filter((p) => p.at >= start.length); const parts: At[][] = [[]]; for (const p of l) { if (p.t === 'w' && /^(?:i|meant?|sorry)$/.test(p.word)) continue; if (p.t === ',' || (p.t === 'w' && /^(?:and|but)$/.test(p.word))) parts.push([]); else parts.at(-1)!.push(p); } const spans = parts.filter((p) => p.length); if (!spans.length || spans.length > 3) return null; const form = (p: At[]) => p.map((q) => (q.t === 'w' ? q.word : q.t)).join(' ');
  /* "The other one can stay, just the button": what stays needs no change of its own, because only the named one goes. */ const said = spans.map(form).filter((f) => !/^(?:H|P) (?:can|must) stay$|^(?:H|P) stays$|^not P$|^not H$/.test(f)); if (said.length !== 1) return null; const f = said[0]!; const p = spans.find((q) => form(q) === f)!; const only = /\b(?:just|only)\b/.test(x.s); const asks = last.map((c, n) => ({ c, n })).filter((q): q is { c: Clause & { is: 'ask' }; n: number } => q.c.is === 'ask');
  const put = (n: number, a: Ask): Clause[] => last.map((c, k) => (k === n ? { text: `${raw.trim()}`, is: 'ask' as const, ask: a } : c)); const one = <T extends Ask['do']>(...d: T[]) => { const hit = asks.filter((q) => (d as string[]).includes(q.c.ask.do)); return hit.length === 1 ? hit[0]! : null; };
  if (f === 'N' || /^N (?:not|rather than) N$/.test(f)) { const a = one('wire'); if (!a || a.c.ask.do !== 'wire') return null; const to = (p[0] as At & { t: 'N' }).pin; const no = p[2] as (At & { t: 'N' }) | undefined; if (no && a.c.ask.to && no.pin.pin.toLowerCase().replace(/\W/g, '') !== a.c.ask.to.pin.toLowerCase().replace(/\W/g, '')) return null; if (a.c.ask.to && !no && !meantIt) return null; const { choose: _, ...rest } = a.c.ask; return put(a.n, { ...rest, to }); }
  if (f === 'M D' || f === 'D' || f === 'M' || f === 'D M') { const a = one('resize'); if (!a || a.c.ask.do !== 'resize') { const s = f === 'M' ? one('shift', 'corners', 'outer') : null; return s && meantIt ? put(s.n, { ...s.c.ask, mm: (p[0] as At & { t: 'M' }).mm } as Ask) : null; } const mm = p.find((q): q is At & { t: 'M' } => q.t === 'M')?.mm ?? a.c.ask.mm; const d = p.find((q): q is At & { t: 'D' } => q.t === 'D'); if (a.c.ask.mm !== null && !meantIt) return null; return put(a.n, { ...a.c.ask, mm, ...(d ? { axis: d.axis, sign: d.sign } : {}) }); }
  if (f === 'O') { const a = one('replace'); return a && a.c.ask.do === 'replace' && a.c.ask.to.ohms !== undefined && meantIt ? put(a.n, { ...a.c.ask, to: { ohms: (p[0] as At & { t: 'O' }).ohms, words: x.quote(p[0]!.at, p[0]!.end) } }) : null; }
  if (f === 'Q') { const a = one('print'); return a && a.c.ask.do === 'print' && meantIt ? put(a.n, { ...a.c.ask, material: (p[0] as At & { t: 'Q' }).material }) : null; }
  if (f === 'S') { const a = one('face', 'shift', 'vents'); const sides = (p[0] as At & { t: 'S' }).sides; return a && meantIt ? put(a.n, (a.c.ask.do === 'vents' ? { ...a.c.ask, sides } : { ...a.c.ask, side: sides[0]! }) as Ask) : null; }
  if (f === 'P' || f === 'P only' || f === 'only P') { const a = one('wire', 'unplug', 'remove', 'replace', 'face', 'shift', 'test'); const t = (p[0] as At & { t: 'P' }).thing; if (!a || t.missing || !('what' in a.c.ask) || !(meantIt || only)) return null; /* "Just the button" narrows a list that has it. */ const had = a.c.ask.what; if (only && !meantIt && !(had && typeof had === 'object' && t.refs.every((r) => had.refs.includes(r)))) return null; return put(a.n, { ...a.c.ask, what: t } as Ask); }
  return null;
}
