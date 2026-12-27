// Sentences that name pins: "Connect GP15 of U1 to Rst of DS1", "Which physical pin is GP4?", "Is GPIO 4 the same as pin 4?".
// The whole message has to be one. A pin is only ever found in the records of its part. When a name fits several pins, or none, that is said and nothing is chosen.
import type { ProjectDoc } from './project.ts';
import { cardsOf, findPin, numbersText, type PinCard } from './pins.ts';
import { count, type Block } from './talk.ts';
import { key, type Lookup } from './wiring.ts';

export interface PinEnd { /** The part, as the sentence calls it. Null when none is named. */ who: string | null; pin: string }
export type PinSentence = { do: 'join'; wires: [PinEnd, PinEnd][] } | { do: 'part'; wires: [PinEnd, PinEnd | null][] } | { do: 'tell'; pins: PinEnd[]; same: boolean };
/** Words that look like a pin even before its part is known. */
const LIKE = /^(?:(?:physical |header |board |connector )?(?:pin|place|leg)(?: (?:no\.?|number))? ?#?\d{1,2}|(?:gpio|gp|io)[ -]?\d{1,2})$/i; const CAPS = /^~?[A-Z0-9][A-Z0-9_+/.-]{0,15}$/;
/** Any message that names a pin by its number. A request that reads only the parts would leave it out without a word. */
export const NAMES_PIN = /\b(?:gpio|gp|io)[ -]?\d{1,2}\b|\bpins? (?:no\.? |number )?#?\d{1,2}\b/i;
const tidy = (t: string) => t.trim().replace(/[\u2019`]/g, "'").replace(/\s+/g, ' ').replace(/[.!?\s]+$/, '').replace(/,? please$/i, ''); const the = (t: string) => t.trim().replace(/^(?:the|my|a|an) /i, '');
const alive = (doc: ProjectDoc) => doc.parts.filter((p) => p.status !== 'rejected');
/** A part by its reference, or by words that fit exactly one name or role. */
export function whose(doc: ProjectDoc, who: string): string[] { const w = the(who).toLowerCase(); const l = alive(doc); const id = l.filter((p) => p.ref.toLowerCase() === w); if (id.length) return [id[0]!.ref]; if (w.length < 3) return []; const hit = (f: (t: string) => boolean) => l.filter((p) => f(p.role.toLowerCase()) || f(p.name.toLowerCase())).map((p) => p.ref); const full = hit((t) => t === w); return full.length ? full : hit((t) => new RegExp(`(?:^|[^a-z0-9])${w.replace(/[^a-z0-9 ]/g, '.')}(?:$|[^a-z0-9])`).test(t)); }

function end(raw: string, doc: ProjectDoc, lookup: Lookup): PinEnd | null {
  const t = raw.trim(); if (!t || t.length > 90) return null; const known = (who: string, pin: string) => { const r = whose(doc, who); return r.length > 0 && (LIKE.test(pin) || r.some((x) => { const f = findPin(pin, cardsOf(doc.parts.find((p) => p.ref === x)!, lookup), x); return f.kind !== 'none'; }) || (CAPS.test(pin) && /\d|[A-Z]{2}/.test(pin) && !whose(doc, pin).length)); };
  const a = /^([A-Za-z]{1,4}\d{1,3})(?:[.:]|'s | )\s*(.+)$/.exec(t); if (a && whose(doc, a[1]!).length === 1 && known(a[1]!, a[2]!)) return { who: a[1]!, pin: a[2]! };
  for (const m of t.matchAll(/ (?:of|on|at|from) /g)) { const [pin, who] = [the(t.slice(0, m.index)), the(t.slice(m.index + m[0].length))]; const bare = pin.replace(/^pin (?=[A-Z])/i, '').replace(/(?<=\S) pin$/i, ''); if (known(who, bare)) return { who, pin: bare }; }
  const p = the(t).replace(/^pin (?=[A-Z])/i, '').replace(/(?<=\S) pin$/i, ''); return LIKE.test(p) || (CAPS.test(p) && /\d|[A-Z]{2}/.test(p) && !whose(doc, p).length) ? { who: null, pin: p } : null;
}
const JOIN = /^(?:(?:please|can you|could you|would you|i want to|i would like to|i'd like to|let's|now|then) )*(?:connect|wire(?: up)?|join|link|hook up|(?:run|draw|add|plan|propose|make|create) (?:a |one )?(?:new )?(?:wire|connection|link)(?= (?:from|between))) (?:from |(between) )?(.+)$/i;
const PART = /^(?:(?:please|can you|could you|would you|i want to|i would like to|i'd like to|let's|now|then) )*(?:(?:disconnect|unplug|unhook|unwire) |(?:remove|delete|take away|take out|cut|undo) (?:the )?(?:wire|connection|link) (?=(?:from|between|at|of|on) ))(?:from |at |of |on |(between) )?(.+)$/i;
/** Reads the message, or gives null when it is not one of these. */
export function pinSentence(input: string, doc: ProjectDoc, lookup: Lookup): PinSentence | null {
  const t = tidy(input); if (t.length > 600) return null;
  for (const [re, what] of [[JOIN, 'join'], [PART, 'part']] as const) {
    const m = re.exec(t); if (!m) continue; const body = m[2]!; const out: [PinEnd, PinEnd | null][] = []; const pieces = m[1] ? [body] : body.split(/\s*[,;]\s*(?:and\s+)?|\s+and\s+/i); let last: (string | null)[] = [null, null]; if (pieces.length > 12) return null;
    for (const p of pieces) { const two = m[1] ? p.split(/ (?:and|to) /i) : p.split(/ (?:to|with|into) /i).length > 1 || what === 'join' ? p.split(/ (?:to|with|into) /i) : p.split(/ from (?=.+ (?:of|on|at) )| from (?=[A-Za-z]{1,4}\d{1,3}[ .:])/i); if (two.length > 2 || (two.length === 1 && what === 'join')) return null; const [a, b] = two.map((x) => end(x, doc, lookup)); if (!a || (two.length === 2 && !b)) return null; if (!out.length && !a.who && !b?.who) return null; const w: (string | null)[] = [a.who ?? last[0]!, b ? b.who ?? last[1]! : null]; last = w; out.push([{ ...a, who: w[0]! }, b ? { ...b, who: w[1]! } : null]); }
    return what === 'join' ? { do: 'join', wires: out as [PinEnd, PinEnd][] } : { do: 'part', wires: out };
  }
  const same = /^(?:is|are) (.+?) (?:really )?(?:the same (?:pin |thing |one )?(?:as|like)|equal to|identical (?:to|with)) (.+?)(?: (?:on|of) (.+))?$/i.exec(t); if (same) { const [a, b] = [the(same[1]!), the(same[2]!)]; if (LIKE.test(a) && LIKE.test(b)) return { do: 'tell', same: true, pins: [{ who: same[3] ?? null, pin: a }, { who: same[3] ?? null, pin: b }] }; }
  const one = /^(?:(?:what|which|where)(?:'s| is| does| can)|explain|describe|tell me about|show me) (.+?)(?: (?:do|used for|for|good for))?$/i.exec(t) ?? /^(?:which|what) (?:physical |header |board )?(?:pin|place|position|number|gpio)(?: number)?(?: on the (?:header|connector|board))? (?:is|has|does) (.+?)(?: (?:have|use))?$/i.exec(t); if (one) { const e = end(one[1]!.replace(/^(?:physical |header )?(?:pin|place|position)(?: number)? (?:is|has) /i, ''), doc, lookup); if (e && (e.who || LIKE.test(e.pin)) && (LIKE.test(e.pin) || CAPS.test(e.pin) || /^[A-Z]/.test(e.pin)) && !whose(doc, e.pin).length) return { do: 'tell', same: false, pins: [e] }; }
  return null;
}

const line = (c: PinCard) => `${c.name}${numbersText(c.numbers) ? ` (${numbersText(c.numbers)})` : ''}`;
/** What is on record about a pin. Two countings that lead to different pins are both shown. */
export function pinBlocks(doc: ProjectDoc, lookup: Lookup, l: { ref: string; words: string }[], same: boolean): Block[] {
  const got = l.map((x) => { const p = doc.parts.find((q) => q.ref === x.ref)!; return { ...x, p, f: findPin(same && /^pin\b/i.test(x.words) ? `physical ${x.words}` : x.words, cardsOf(p, lookup), x.ref) }; });
  const card = (ref: string, c: PinCard): Block => { const at = { ref, pin: c.name }; const w = doc.connections.filter((k) => [k.from, k.to].some((e) => key(e) === key(at))); const src = c.src ? { src: c.src } : {}; const known = { basis: c.basis, ...src }; const n = c.numbers; return { t: 'facts', title: `${c.name} on ${ref}`, ref, rows: [
    ...(n.position ? [{ k: 'Place on the connector', v: `${n.position.n}${n.position.connector ? `, ${n.position.connector}` : ''}`, ...known }] : []), ...(n.package ? [{ k: 'Leg of the package', v: n.package, ...known }] : []), { k: 'GPIO number', v: n.gpio !== null ? String(n.gpio) : c.role === 'signal' ? 'not on record' : 'none, it is no signal', ...(n.gpio !== null ? known : {}) }, ...(n.digital !== null ? [{ k: 'Arduino number', v: String(n.digital), ...known }] : []),
    { k: 'What it can do', v: [c.main, ...c.also].join(', ') }, { k: 'Highest voltage', v: c.most !== null ? `${c.most} V` : c.role === 'signal' ? 'not on record' : c.volts !== null ? `works at ${c.volts} V` : 'not on record' }, { k: 'Wired to', v: w.length ? w.map((k) => { const o = key(k.from) === key(at) ? k.to : k.from; return `${o.ref} ${o.pin}`; }).join(', ') : 'nothing yet' }, ...c.rules.slice(0, 3).map((r) => ({ k: r.kind === 'forbidden' ? 'Do not use' : 'Mind', v: r.text })) ] }; };
  if (same && got.length === 2) { const [a, b] = got as [typeof got[0], typeof got[0]]; if (a.f.kind === 'one' && b.f.kind === 'one') { const eq = a.f.pin.name === b.f.pin.name; const last = a.words.toLowerCase() === b.words.toLowerCase(); return [{ t: 'say', text: `${eq ? (last ? 'Yes.' : 'Yes, on this board both mean the same pin.') : 'No.'} On ${a.ref}, "${a.words}" is ${line(a.f.pin)}, and "${b.words}" is ${line(b.f.pin)}.${eq ? '' : ' The place on the connector is counted with the finger. A program uses the GPIO number.'}` }, card(a.ref, a.f.pin), ...(eq ? [] : [card(b.ref, b.f.pin)])]; } }
  if (same && got.length === 2) { const one = got.find((g) => g.f.kind === 'one'); const other = got.find((g) => g.f.kind === 'which'); if (one?.f.kind === 'one' && other?.f.kind === 'which') { const mine = one.f.pin; const l = other.f.pins.map((x) => x.pin); const hit = l.some((x) => x.name === mine.name); return [{ t: 'say', text: `${hit ? 'Not always.' : 'No.'} On ${one.ref}, "${one.words}" is ${line(mine)}. "${other.words}" can be ${l.slice(0, 4).map(line).join(' or ')}, because this board has more than one row of contacts. A program uses the GPIO number, and a finger counts the places.` }, card(one.ref, mine)]; } }
  return got.flatMap((g): Block[] => { const f = g.f; if (f.kind === 'none') return [{ t: 'say', text: f.ask }]; if (f.kind === 'one') return [{ t: 'say', text: `"${g.words}" on ${g.ref} is ${line(f.pin)}.` }, card(g.ref, f.pin)]; return [{ t: 'say', text: f.same ? f.ask : `"${g.words}" fits ${count(f.pins.length, 'pin')} of ${g.ref}, because boards are counted in several ways. ${f.pins.slice(0, 4).map((x) => line(x.pin)).join('. ')}.` }, ...f.pins.slice(0, 2).map((x) => card(g.ref, x.pin))]; });
}
