// "What would happen to the LED if I bridge R1?" The question is about a circuit that nobody has drawn. The rules judge the drawing, so without this file they would answer about another circuit, and the answer would look calm.
// What somebody supposes is taken out of the sentence once, before any answer. Then there are two ways only: the supposed circuit is built and the rules run over it, or the answer says first that this was not compared.
import { bridged, guards, holds, isWire, worse } from './consequence.ts';
import type { Spot } from './nouns.ts';
import type { ProjectDoc } from './project.ts';
import type { Block } from './talk.ts';
import type { Lookup } from './wiring.ts';

const DID = '(?:bridged|bypassed|shorted|short-?circuited|soldered|desoldered|removed|left out|left off|taken out|took out|took off|cut|snipped|broke|burnt|burned|lost|forgot(?:ten)?|omitted|skipped|swapped|replaced|exchanged|reversed|flipped|turned (?:round|around)|wired|connected|joined|tied|hooked|plugged|unplugged|disconnected|put|added|fitted|installed|used|chose|changed|set|doubled|halved|raised|lowered|fed|powered)';
const WHO = "(?:i|we|you|he|she|they|someone|somebody|anyone|anybody|nobody|no one|my [a-z]+|the (?:last|previous) [a-z]+)";
/** "Check if the design is ok" asks whether, and "if possible" is a manner of speaking. Neither supposes anything. */
const WHETHER = /\b(?:check|see|tell(?: me| us)?|say|know|knows|ask|asked|wonder(?:ing)?|find out|sure|verify|test|look|determine|show(?: me)?|calculate|judge|decide|clear|matters?|care|explain)\s+$/i;
const MANNER = /^(?:if )?(?:(?:it(?:'s| is)?|that(?:'s| is)?) )?(?:possible|so\b|any\b|needed|necessary|not\b(?! )|ok\b|okay\b|fine\b|(?:you|we) (?:can|could|may|want|like|know|have (?:time|to)|please|would|do(?:n't| not) mind|think)\b|there (?:is|are|'s) (?:(?:a|an|any|some) )?(?:problems?|errors?|issues?|warnings?|mistakes?|risks?|dangers?|conflicts?|anything|something)\b|(?:it|everything|all|this|that|the (?:design|circuit|wiring|project|power|supply|board)) (?:is|are|looks?|works?|fits?|will work|can work|would work)(?: (?:ok(?:ay)?|fine|right|good|safe|correct|well|enough))?\s*$|i (?:accept|apply|approve|agree|say yes|go ahead|take (?:it|this|that)|do (?:it|this|that))\b|(?:i |we |you )?(?:accept|apply|approve)\w*\b)/i;
const STARTS: RegExp[] = [
  /(?<=\b(?:ok|okay|fine|bad|problem|safe|alright|matter) )that\s+(?=(?:i|we|the|my|r\d)\b)/gi,
  /\b(?=(?:bridging|bypassing|shorting|(?:to |i |we )(?:bridge|bypass|short(?: out)?)|(?:a |the )?(?:dead |hard )?short (?:at|across|over)) (?:the |my )?(?:[a-z]{1,3}\d+|resistor|fuse|diode)\b)/gi,
  /\b(?:even |only |but |and )?if\s+/gi, /\b(?:as if|as though|assuming|suppose|supposing|imagine|given that|provided(?: that)?|in case|unless)\s+/gi, new RegExp(`\\b(?:when|once|after|whenever|as soon as)\\s+(?=${WHO}\\b|(?:the |my )?[a-z]*\\d|(?:the|my) \\w+ (?:is|are|was|were|has|goes|gets) )`, 'gi'),
  /\bwithout\s+(?!(?:a )?(?:doubt|problems?|errors?|issues?|asking|further|words?)\b)/gi, /\bwith no\s+/gi, /\bhaving no\s+/gi,
  new RegExp(`\\bwith\\s+(?=(?:(?!\\bwith\\b)[^,.;?!]){1,50}?\\b(?:bridged|bypassed|shorted|removed|missing|gone|absent|reversed|flipped|disconnected|unplugged|swapped|replaced|left out|taken out|not (?:fitted|connected|there|soldered)|in place of|instead of)\\b)`, 'gi'),
  /\bwith\s+(?=(?:the |my |a |an )?(?:r\d+|resistor)\s*(?:=|at|of|being|set|as|is)\s*\d)/gi, /\bwith\s+(?=(?:only |just )?(?:a |an )?\d+(?:[.,]\d+)?\s*[kKmM]?\s*(?:ohms?|Ω)\b(?! (?:at|and) \d))/gi,
  /\b(?=(?:direct(?:ly)?|straight) (?:at|to|on|onto|into|from|across|between|behind)\b)/gi, /\bfor\s+(?=(?:\d+|two|three|four|five|six|ten|twenty|a hundred|another|an extra|more)\s+(?!v\b|volts?|ma\b|a\b|amps?|w\b|watts?|hours?|days?|weeks?|months?|years?|minutes?|seconds?|mm|cm|people|errors?|things?|reasons?)[a-z])/gi,
  new RegExp(`(?:^|[.;!?,]\\s+|\\b(?:and|but|because|since|so)\\s+)(?=(?:oh |ok |hi |hello |well |now )?${WHO}(?:'ve|'d)?\\s+(?:(?:have|had|has|just|already|also|accidentally|by accident|then|now|simply|really)\\s+)*${DID}\\b)`, 'gi'),
  /(?:^|[.;!?,]\s+|\b(?:and|but|because|since)\s+)(?=(?:my|the|our)?\s*(?:r\d+|resistor)\s+(?:is|has|was|measures)\s+(?:now |only |actually |really |just )*\d)/gi, /(?:^|[.;!?,]\s+)(?=(?!(?:what|which|who|nothing|something|anything|why|how)\b)(?:the |my )?\w+(?: \w+)? (?:is|are|was|were|got) (?:now |already |not )?(?:bridged|bypassed|shorted|removed|missing|gone|reversed|disconnected|unplugged|left out|broken|burnt)\b)/gi,
];
export interface Supposed { /** Word for word. */ text: string; at: number; end: number }
/** Everything in a message that describes another circuit than the one on record. */
export function supposed(text: string): Supposed[] {
  const t = text.slice(0, 2000).replace(/[\u2018\u2019`]/g, "'"); const out: Supposed[] = [];
  for (const re of STARTS) for (const m of t.matchAll(re)) {
    const lead = /^[.;!?,\s]+|^(?:and|but|because|since|so)\s+/i.exec(m[0]); const at = m.index + (lead && !/\w/.test(m[0].replace(lead[0], '').trim()) && !/^(?:if|with|when|as|un|in|given|prov|supp|imag|ass|hav|even|only|once|after)/i.test(m[0].trim()) ? m[0].length : lead && /^[.;!?,\s]/.test(m[0]) ? lead[0].length : 0); const body = t.slice(m.index + m[0].length); const isIf = /\bif\s+$/i.test(m[0]) && !/as if/i.test(m[0]);
    if (isIf && (WHETHER.test(t.slice(0, m.index)) || MANNER.test(body.split(/[,;.!?](?:\s|$)/)[0]!))) continue; if (/^(?:it|this|that)\s*$/i.test(body.split(/[,;.!?](?:\s|$)/)[0]!) && !isIf) continue;
    const stop = /[;!?]|[.,](?=\s|$)/.exec(body); const end = m.index + m[0].length + (stop ? stop.index : body.length); if (end - at > 2) out.push({ text: t.slice(at, end).trim(), at, end });
  }
  /* One inside another is the same one. */ return out.filter((x, i) => !out.some((y, k) => k !== i && y.at <= x.at && y.end >= x.end && (y.end - y.at > x.end - x.at || k < i))).sort((a, b) => a.at - b.at).slice(0, 6);
}

const JOINED = /\b(?:bridg\w*|bypass\w*|short(?:s|ed|ing|-?circuit\w*)?|jumper(?:ed|s)?)\b|\b(?:wire|jumper|solder\w*|link|foil)\b.{0,20}\b(?:across|over|in place of|instead of)\b/i;
const ABSENT = /\b(?:without|no|gone|missing|absent|left (?:out|off)|leav\w+ (?:out|off)|removed?|remov\w+|not (?:fitted|there|soldered|installed|connected|in)|nobody (?:fitted|soldered|installed)|(?:take|took|taken|taking) (?:out|off|away)|forg[eo]t\w*|omit\w*|skip\w*|lost|unplug\w*|desolder\w*|were not|was not|isn't|wasn't|disconnect\w*|snipped|burnt|burned|broken|broke)\b/i;
const VALUE = /(?<![\w.])(\d+(?:[.,]\d+)?)\s*([kKmM])?\s*(?:ohms?\b|Ω|\u2126)|(?<![\w.])(\d+(?:[.,]\d+)?)\s?([kKR])\b/;
const PIN = /\b(?:gp(?:io)?\s?\d+|io\s?\d+|pin\s+\w+|sda|scl|mosi|miso|sck|gnd|ground|vcc|vin|3v3|5v|plus|minus|supply|rail|usb|battery|\d+(?:[.,]\d+)?\s?v(?:olts?)?)\b/i;
interface Built { doc: ProjectDoc; what: string; refs: string[]; joined: boolean; gone: boolean }
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** The circuit that a supposition describes, or null when it says more than can be built from the records. Nothing is guessed. */
function build(doc: ProjectDoc, s: string, spots: Spot[], lookup: Lookup): Built | null {
  const refs = [...new Set(spots.filter((x) => x.kind === 'part').flatMap((x) => x.refs))]; const live = doc.parts.filter((p) => p.status !== 'rejected'); const resistors = live.filter((p) => /\bresist/i.test(`${lookup(p.componentId)?.name ?? ''} ${p.name}`) && !/\bphoto|thermist/i.test(p.name)); const v = VALUE.exec(s);
  if (v && !JOINED.test(s) && !/\b(?:without|and|or)\b/i.test(s)) { const ref = refs.length === 1 ? refs[0]! : !refs.length && resistors.length === 1 && /\bresistor|ohm|Ω/i.test(s) ? resistors[0]!.ref : null; if (!ref || !resistors.some((p) => p.ref === ref)) return null; const u = v[2] ?? v[4] ?? ''; const ohms = Number((v[1] ?? v[3])!.replace(',', '.')) * (/k/i.test(u) ? 1e3 : u === 'M' ? 1e6 : u === 'm' ? 1e-3 : 1); if (!(ohms > 0)) { const b = bridged(doc, ref, lookup); return b && { doc: b, what: `a wire in place of ${ref}`, refs: [ref], joined: true, gone: false }; } return { doc: { ...doc, parts: doc.parts.map((p) => (p.ref === ref ? { ...p, ohms } : p)) }, what: `${v[0].trim()} for ${ref}`, refs: [ref], joined: false, gone: false }; }
  const swap = /\b(?:replac\w*|swap\w*|chang\w*|exchang\w*)\b.*?\b(?:with|by|for|to|against)\s+(.+)$/i.exec(s); const same = /\b(?:is|was|were|being|becomes?|became)\s+(?!not\b)([a-z0 -]+)$/i.exec(s); const join = JOINED.test(s) || !!swap && isWire(swap[1]!) || !!same && isWire(same[1]!) && !/\bnothing\b/i.test(same[1]!); if (swap && !isWire(swap[1]!) || !refs.length) return null; /* A pin or a voltage in the same breath is another wire, and that one cannot be built from these words. */ if (PIN.test(s)) return null; if (/\b(?:not|n't|never)\b.{0,12}\b(?:bridg|short|bypass|remov|skip|forg)/i.test(s)) return null;
  if (join) { let d: ProjectDoc | null = doc; for (const r of refs) d = d && bridged(d, r, lookup); return d && { doc: d, what: `${refs.length > 1 ? 'wires' : 'a wire'} in place of ${and(refs)}`, refs, joined: true, gone: false }; }
  if (ABSENT.test(s)) return { doc: { ...doc, parts: doc.parts.map((p) => (refs.includes(p.ref) ? { ...p, status: 'rejected' as const } : p)), connections: doc.connections.filter((c) => !refs.includes(c.from.ref) && !refs.includes(c.to.ref)) }, what: `no ${and(refs)}`, refs, joined: false, gone: true };
  return null;
}
/** What the rules say about the supposed circuit. Null when one of the suppositions cannot be built. It changes nothing and prepares nothing. */
export function imagine(doc: ProjectDoc, l: Supposed[], find: (s: string) => Spot[], lookup: Lookup): { blocks: Block[]; refs: string[] } | null {
  let d = doc; const all: Built[] = []; for (const x of l) { const b = build(d, x.text, find(x.text), lookup); if (!b) return null; d = b.doc; all.push(b); } if (!all.length) return null;
  const refs = [...new Set(all.flatMap((b) => b.refs))]; const kept = all.filter((b) => b.joined || b.gone).flatMap((b) => b.refs).filter((r) => guards(doc, r, lookup)); const what = and(all.map((b) => b.what)); const found = worse(doc, d, lookup); /* A part that is not there leaves a gap, and people close a gap with a wire. */ const closed = holds(doc, all.filter((b) => b.gone).flatMap((b) => b.refs).filter((r) => !kept.includes(r)), lookup);
  const blocks: Block[] = kept.length ? [{ t: 'say', text: `No. ${and(kept)} ${kept.length > 1 ? 'are' : 'is'} there for the moment when something goes wrong. Without ${kept.length > 1 ? 'them' : 'it'} that moment ends in heat, damage or fire, and the circuit seems to work all the same until then.` }] : [];
  blocks.push({ t: 'say', text: `${found.some((f) => f.severity === 'error') ? 'Not good. ' : ''}You asked about the design with ${what}. ${closed.length ? 'It depends on what is there instead. With a wire it is dangerous, as the list below says. With an open gap, ' : ''}${closed.length ? (found.length ? 'the rules report something new.' : 'no current takes this way, and the rules report nothing new. That is no permission.') : found.length ? 'The rules then report something new.' : 'The rules then report nothing new. That does not prove that it is safe: they do not know everything that a part is there for.'} This was worked out from your wiring, and nothing was changed.` });
  if (found.length) blocks.push({ t: 'list', title: `With ${what}`, items: found.slice(0, 6).map((f) => ({ text: f.title, note: `${f.explain} ${f.action}`.slice(0, 600), tone: 'bad' as const })), ...(found.length > 6 ? { more: found.length - 6 } : {}) });
  if (closed.length) blocks.push({ t: 'list', title: 'And if somebody closes the gap with a wire', items: closed.slice(0, 6).map((text) => ({ text, tone: 'bad' as const })) }); return { blocks, refs };
}
/** The sentence that stands before an answer about the drawing, when the question was about something else. */
export const asDrawn = (l: Supposed[]): string => `This is about the design as it is drawn. I did not compare: ${and(l.map((x) => `"${x.text}"`))}.`;
