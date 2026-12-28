// "Add a button, but do not increase the enclosure size." The second half is no wish of its own. It is a condition on the first, and it must never get lost.
// So conditions are taken out before anything else is read. They travel with the wish, are compared with the design that would come out, and are always named in the answer: kept, broken, or not to be judged by rules.
import { partCurrent } from './budget.ts';
import { judge, limitsIn, type Limit } from './limits.ts';
import type { ProjectDoc, ProjectPart } from './project.ts';
import type { Lookup } from './wiring.ts';

export const TOPICS = ['size', 'current', 'price', 'record', 'battery', 'wiring', 'supply', 'firmware', 'fit', 'part', 'other'] as const;
export interface Condition { /** Word for word. */ text: string; about: (typeof TOPICS)[number]; /** A number with a unit, or a wish such as "no soldering", read the same way as everywhere else. */ limit?: Limit; /** Counts for the whole design and not for what is new. */ whole?: boolean; /** Parts that must stay as they are. */ refs?: string[] }
export interface Outcome { text: string; state: 'kept' | 'broken' | 'open'; says: string }

const VERB = '(?:mak(?:e|ing) (?:it|this|that|them|everything|the [a-z ]{2,30}) (?:any )?(?:bigger|larger|thicker|taller|wider|heavier|slower|longer|louder|more expensive)\\b|(?:us|tak)(?:e|ing) (?:up )?(?:any )?more\\b|(?:draw|need|cost|spend)(?:ing)? (?:any )?more\\b|(?:go|going) (?:over|above|beyond)\\b|(?:grow|get bigger|get larger)(?:ing)?\\b|(?:increas|enlarg|rais|chang|mov|los|rewir)(?:e|ing)\\b|(?:exceed|touch|alter|affect|extend|break|disturb)(?:ing)?\\b)';
const NOT = '(?:(?:please )?(?:do not|don\'t|dont|never|must not|mustn\'t|should not|shouldn\'t|may not|cannot|can\'t|(?:it|this|that|the [a-z]+) (?:must|should|may|can|does|shall)(?: not|n\'t))(?: ever)? )';
const AMOUNT = '\\d+(?:[.,]\\d+)? ?(?:€|euros?\\b|eur\\b|\\$|dollars?\\b|usd\\b|£|pounds?\\b|gbp\\b|₹|rupees?\\b|rs\\b|inr\\b|ma\\b|milli-?amps?\\b|amps?\\b|a\\b|mm\\b|cm\\b|g\\b|grams?\\b|mw\\b|w\\b|watts?\\b)|[€$£₹] ?\\d+(?:[.,]\\d+)?';
const LOW = '(?:under|below|within|less than|no more than|not more than|at most|a maximum of|max(?:imum)?\\.?|up to)';
/** How a condition begins. Taking out, replacing, adding and connecting are wishes and stand in none of these. */
const START = `(?:${NOT}${VERB}|without (?:any )?(?:${VERB}|(?:a )?(?:bigger|larger|extra|more|new) )|(?:just )?(?:as|so) long as |provided (?:that )?|providing (?:that )?|on (?:the )?condition that |only if |but only when |unless |if (?:(?:and only if )?(?:it|that|this|there|they) (?:still )?(?:fits?|stays?|remains?|is|are|does|doesn't|does not|works?|leaves?|keeps?)\\b)|(?:while )?(?:keep|keeping|leave|leaving|stay|staying) (?:(?:it|this|that|them|everything|all|the (?:(?:total|overall|whole) )?(?:cost|price|budget|power|current|size|enclosure|case|box|weight|battery|wiring|wires|firmware|voltage|supply)(?: (?:and|or) (?:the )?[a-z]+|(?: [a-z]+)?))(?: all)? )?(?:${LOW}|the same|as (?:it|they) (?:is|are)|small|cheap|unchanged|battery|portable|alone)|(?:and |but )(?:it|this|that|they|everything|the (?:total|whole|cost|price|size|weight)[a-z ]{0,20}) (?:must|should|has to|have to|needs? to) (?:still )?(?:stay|remain|fit|be|cost|run|work|last|use|draw)\\b|(?:for |costing |using |drawing )?${LOW} (?:${AMOUNT}))`;
const HEAD = new RegExp(`^(?:please )?(?:${START})`, 'i'); const NEXT = new RegExp(`(?:\\s*[,;:(]\\s*|\\s+(?:[-\\u2013\\u2014]\\s+)?)(?:(?:but|and|yet|though|however|just|please|also|then|so)\\s+)*(?=${START})`, 'gi');
/** A new wish ends a condition. */ const WISH = /(?:\s*[,;]\s*(?:(?:and|then|also|please)\s+)*|\s+(?:and then|and also|and|then)\s+)(?=(?:please )?(?:add|remove|replace|swap|connect|disconnect|wire|delete|take|put|attach|leave out|get rid of|show|explain|check|compare|undo)\b)/gi;
const lower = (s: string) => s.toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, ' ').trim();

/** What the condition is about, from its words. What is not on this short list is never called kept. */
export function read(said: string): Condition {
  const text = said.trim().replace(/^[,;:\s]+|[\s,;]+$/g, '').replace(/^(?:(?:and|but|yet|though|however|please) )+/i, ''); const t = lower(text); const base = { text, ...(/\b(?:total|overall|altogether|whole|everything|project|design|all)\b/.test(t) ? { whole: true } : {}) }; const limit = limitsIn([{ text, hard: true }]).find((l) => l.kind !== 'yours');
  if (limit) return { ...base, about: limit.kind === 'cost' ? 'price' : limit.kind === 'current' ? 'current' : 'record', limit };
  if (/\d ?(?:mm|cm|m?w|watts?|g|grams?|v|volts?|%|hours?|h|days?|weeks?|seconds?|minutes?)\b/.test(t)) return { ...base, about: 'other' };
  if (/\bbatter(?:y|ies)\b/.test(t)) return { ...base, about: 'battery' }; if (/\bfits?\b/.test(t)) return { ...base, about: 'fit' };
  if (/\b(?:wires?|wiring|connections?|pins?)\b/.test(t)) return { ...base, about: 'wiring' }; if (/\b(?:firmware|code|program|software|sketch)\b/.test(t)) return { ...base, about: 'firmware' };
  if (/\b(?:size|enclosure|case|box|housing|bigger|larger|thicker|taller|wider|footprint|dimensions?|small)\b/.test(t)) return { ...base, about: 'size' }; if (/\b(?:supply|supplies|rails?|voltages?)\b/.test(t)) return { ...base, about: 'supply' };
  return { ...base, about: 'other' };
}
/** A new condition inside a condition: "... and keep the fan". */ const OWN = /^(?:please )?(?:keep|keeping|leave|leaving|do not|don't|dont|does not|doesn't|never|without|must not|mustn't|not |no |it |they |everything )/i;
/** What the things after "and" or "or" share with the first one: "do not touch", "without making it", "keep it under". */
const HEAD_OF = new RegExp(`^(?:but |and |please )*(?:${NOT}(?:be )?[a-z]+(?: up)?|without (?:any |[a-z]+ing )?|(?:keep|keeping|leave|leaving)|(?:so|as) long as|provided(?: that)?|[a-z]+ (?:must|should|has to|have to|needs? to)(?: still)?(?: [a-z]+)?)(?: (?:it|this|that|them|everything))?(?: ${LOW})?`, 'i');
const FILLER = /^(?:please|thanks?(?: you)?|ok(?:ay)?|at all|either|so on|etc\.?|all that|the like|too|as well|though|yet)$/i;
/** One condition for each thing that it is about. Were the first one judged and the others not, a limit would be lost and look as if it had been kept. */
export function subjects(said: string): Condition[] {
  const text = said.trim().replace(/^[,;:\s]+|[\s,;]+$/g, ''); if (/\b(?:between|from) \d/i.test(text)) return [read(text)]; const l = text.split(/\s*,\s+(?:(?:and|or|nor|but) )?|\s+(?:and|or|nor|but)\s+/i).map((x) => x.trim()).filter((x) => x && !FILLER.test(x)); if (l.length < 2) return [read(l[0] ?? text)];
  /* "Keep the wiring and the size the same": the end belongs to both. */ const same = /^(?:keep|keeping|leave|leaving)\b/i.test(text) ? / (?:the same|as (?:it is|they are)|unchanged|alone)$/i.exec(l.at(-1)!)?.[0] : undefined; if (same && !l[0]!.toLowerCase().endsWith(same.toLowerCase())) l[0] += same;
  const head = (HEAD_OF.exec(l[0]!)?.[0] ?? '').trim(); const out = [read(l[0]!)]; for (const x of l.slice(1)) out.push(read(OWN.test(x) || !head ? x : `${head} ${x}`)); return out.filter((x, i) => out.findIndex((y) => y.text === x.text) === i);
}
interface Piece { kind: 'wish' | 'condition'; from: number; to: number }
/** One sentence, cut into wishes and conditions. Nothing is dropped except the word that joins two pieces. */
function pieces(line: string): Piece[] {
  const out: Piece[] = [{ kind: HEAD.test(line) ? 'condition' : 'wish', from: 0, to: line.length }]; const last = () => out[out.length - 1]!;
  const marks = [...[...line.matchAll(NEXT)].map((m) => ({ at: m.index, end: m.index + m[0].length, kind: 'condition' as const, hard: /[^\s]/.test(m[0]) || /^(?:and|but) /i.test(line.slice(m.index + m[0].length)) })), ...[...line.matchAll(WISH)].map((m) => ({ at: m.index, end: m.index + m[0].length, kind: 'wish' as const, hard: true })), /* "If it fits, a second button too": a comma ends a condition at the beginning. */ ...(out[0]!.kind === 'condition' ? [...line.matchAll(/,\s+(?=\S)/g)].slice(0, 1).map((m) => ({ at: m.index, end: m.index + m[0].length, kind: 'wish' as const, hard: true })) : [])].sort((a, b) => a.at - b.at || (a.kind === 'condition' ? -1 : 1));
  for (const m of marks) { const l = last(); if (m.at <= l.from || (l.kind === 'condition' && !m.hard) || (l.kind === 'wish' && m.kind === 'wish')) continue; l.to = m.at; out.push({ kind: m.kind, from: m.end, to: line.length }); }
  return out;
}
/** The wish without its conditions, and the conditions word for word. Everything that was said is in one of the two. */
export function conditions(text: string): { rest: string; conditions: Condition[] } {
  if (text.length > 2000) return { rest: text, conditions: [] }; const rest: string[] = []; const got: Condition[] = [];
  /* A number such as 2.5 is no end of a sentence. */ for (const s of text.replace(/[\u2018\u2019`]/g, "'").split(/(?<=[.!?])\s+|\n+/).filter((x) => x.trim())) {
    const end = /[.!?]+\s*$/.exec(s)?.[0] ?? ''; const line = s.slice(0, s.length - end.length).trim(); const l = pieces(line); const wish = l.filter((p) => p.kind === 'wish').map((p) => line.slice(p.from, p.to).trim()).filter(Boolean);
    for (const p of l) if (p.kind === 'condition' && line.slice(p.from, p.to).trim()) got.push(...subjects(line.slice(p.from, p.to))); if (wish.length) rest.push(wish.join(' and ') + end.trim());
  }
  return { rest: rest.join(' '), conditions: got };
}

const dims = (d: ProjectDoc) => { const e = d.enclosure; return e ? [e.inner.l + 2 * e.wall, e.inner.w + 2 * e.wall, e.inner.h + e.floor + e.lid] : null; }; const live = (d: ProjectDoc) => d.parts.filter((p) => p.status !== 'rejected'); const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`); const num = (x: number) => String(Math.round(x * 100) / 100);
const wires = (d: ProjectDoc, only?: string[]) => new Map(d.connections.filter((c) => { const on = live(d).map((p) => p.ref); return on.includes(c.from.ref) && on.includes(c.to.ref) && (!only || only.includes(c.from.ref) || only.includes(c.to.ref)); }).map((c) => [c.id, JSON.stringify([c.from, c.to, c.signal])]));
/** Compares one condition with the design as it is and as it would be. Kept is only said when the records prove it. */
export function weigh(l: Condition, a: ProjectDoc, b: ProjectDoc, lookup: Lookup, owned: Set<string> = new Set()): Outcome {
  const say = (state: Outcome['state'], says: string): Outcome => ({ text: l.text, state, says }); const fresh = live(b).filter((p) => { const o = a.parts.find((x) => x.ref === p.ref && x.status !== 'rejected'); return !o || o.componentId !== p.componentId || o.qty !== p.qty; }); const names = (x: ProjectPart[]) => and(x.map((p) => p.ref)); const added = (x: ProjectPart) => { const o = a.parts.find((q) => q.ref === x.ref && q.status !== 'rejected'); return o && o.componentId === x.componentId ? x.qty - o.qty : x.qty; };
  /* What counts for the whole design is judged as it is everywhere else. What was so before is not the fault of this change. */ const judged = (): Outcome => { const [x, y] = [judge([l.limit!], a, lookup, owned)[0]!, judge([l.limit!], b, lookup, owned)[0]!]; return y.is === 'met' ? say('kept', y.why) : y.is !== 'failed' ? say('open', y.why) : x.is === 'failed' ? say('open', `It is not met now either. ${y.why}`) : say('broken', y.why); }; const max = l.limit?.max ?? 0;
  switch (l.about) {
    case 'record': return judged();
    case 'size': { const [x, y] = [dims(a), dims(b)]; if (!x || !y) return say('open', 'No enclosure is on record, so its size cannot be compared.'); if (y.some((v, i) => v > x[i]! + 1e-6)) return say('broken', `The enclosure would grow from ${x.map(num).join(' × ')} to ${y.map(num).join(' × ')} mm.`); return fresh.length ? say('open', `The size of the enclosure on record is not changed. Whether ${names(fresh)} ${fresh.length > 1 ? 'fit' : 'fits'} in it has not been worked out.`) : say('kept', 'The size of the enclosure on record is not changed.'); }
    case 'fit': return say('open', 'Whether everything fits has not been worked out. Look at the sizes and place the new part before you accept.');
    case 'current': {
      if (l.whole || !fresh.length) return judged();
      let sum = 0; const missing: string[] = []; for (const p of fresh) { const c = partCurrent(p, lookup); if (c.peak === null || !c.peakKnown || c.basis === 'assumption') missing.push(p.ref); if (c.peak !== null) sum += (c.peak / 1000) * Math.max(0, added(p)); }
      if (sum > max + 1e-9) return say('broken', `${names(fresh)} can take ${num(sum)} mA, and you allowed ${num(max)} mA.`); return missing.length ? say('open', `No complete current figure is on record for ${and(missing)}, so nobody can say whether it stays below ${num(max)} mA.`) : say('kept', `${names(fresh)} can take ${num(sum)} mA at most.`);
    }
    case 'price': {
      if (l.whole || !fresh.length) return judged(); const money = b.budget.currency; if (l.limit!.money && l.limit!.money !== money) return say('open', `The prices of this project are in ${money}, and no exchange rate is used here.`);
      const missing = fresh.filter((p) => p.unitCost === undefined); const s = fresh.reduce((x, p) => x + (p.unitCost ?? 0) * Math.max(0, added(p)), 0); return s > max ? say('broken', `${names(fresh)} would cost ${num(s)} ${money}.`) : missing.length ? say('open', `No price is on record for ${names(missing)}.`) : say('kept', `${names(fresh)} would cost ${num(s)} ${money}.`);
    }
    case 'supply': return JSON.stringify(a.rails) === JSON.stringify(b.rails) ? say('kept', 'No supply on record is changed. What hangs on it can still need more current.') : say('broken', 'A supply on record would be changed.');
    case 'firmware': return JSON.stringify(a.firmware) === JSON.stringify(b.firmware) ? say('open', 'The firmware settings are not changed. Whether the program still fits the new design has to be tried.') : say('broken', 'The firmware settings would be changed.');
    case 'wiring': case 'part': {
      const refs = l.refs?.length ? l.refs : undefined; const [x, y] = [wires(a, refs), wires(b, refs)]; const gone = [...x].filter(([k, v]) => y.get(k) !== v).length; const more = [...y].filter(([k]) => !x.has(k)).length; const other = refs?.filter((r) => JSON.stringify(a.parts.find((p) => p.ref === r)) !== JSON.stringify(b.parts.find((p) => p.ref === r))) ?? []; const what = refs ? and(refs) : 'the wiring';
      if (other.length || gone) return say('broken', other.length ? `${and(other)} would be changed.` : `${gone} of the wires ${refs ? `of ${what}` : 'that are there'} would be changed or taken away.`); return more && refs ? say('broken', `${more} new ${more === 1 ? 'wire' : 'wires'} would go to ${what}.`) : say('kept', refs ? `${what} and its wires stay as they are.` : 'All wires that are there stay as they are.');
    }
    case 'battery': return say('open', 'How long a battery lasts, and whether it is enough, is not worked out here. Compare the power budget with your battery.');
    default: return say('open', 'No rule can judge this. Check it yourself before you accept.');
  }
}
