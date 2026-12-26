// Wishes and limits that people say in passing: no soldering, no batteries, keep it small. Read here, and never called fulfilled without a record that shows it.
import { bomTotal, openLoads, railBudgets } from './budget.ts';
import type { CatalogPart } from './catalog.ts';
import type { ProjectDoc } from './project.ts';
import { asMa } from './units.ts';
import type { Lookup } from './wiring.ts';

export interface Wishes { solder?: boolean; battery?: boolean; beginner?: boolean; compact?: boolean }
export function wishesIn(texts: string[]): Wishes {
  const t = texts.join(' . ').toLowerCase(); const no = (w: string) => new RegExp(`\\b(?:no|avoid|without|not|don't|do not|never|hate|dislike|skip)\\b[^.;]{0,30}\\b${w}`).test(t);
  return { ...(no('solder\\w*') ? { solder: true } : {}), ...(no('batter(?:y|ies)') ? { battery: true } : {}), ...(/\b(?:beginner|never built|first (?:project|time)|new to (?:this|electronics)|easy|simple)\b/.test(t) ? { beginner: true } : {}), ...(/\b(?:compact|small|tiny|pocket)\b/.test(t) ? { compact: true } : {}) };
}

/** A limit in the owner's words, with the part of it that a record can be held against. */
export interface Limit { kind: 'cost' | 'size' | 'battery' | 'solder' | 'current' | 'watts' | 'owned' | 'yours'; text: string; /** "Must", not "nice to have". */ hard: boolean; max?: number; /** Several sides, largest first. */ sides?: number[]; money?: string }
export type Verdict = 'met' | 'failed' | 'unknown' | 'yours';
export interface Judged { limit: Limit; is: Verdict; why: string }
export const VERDICTS: Record<Verdict, string> = { met: 'Met', failed: 'Not met', unknown: 'Cannot be said', yours: 'For you to judge' };
const SOFT = /\b(?:prefer\w*|ideally|if possible|would be nice|nice to have|rather|should|like|maybe|perhaps|as (?:small|compact|cheap) as possible)\b/i;
const MONEY = /(?:(€|\$|£|₹|eur|usd|gbp|inr|rs\.?)\s*(\d[\d ,.]*)|(\d[\d ,.]*)\s*(€|\$|£|₹|eur(?:os?)?|usd|dollars?|gbp|pounds?|inr|rupees?))/i; const CODE: [RegExp, string][] = [[/€|eur/i, 'EUR'], [/\$|usd|dollar/i, 'USD'], [/£|gbp|pound/i, 'GBP'], [/₹|inr|rs|rupee/i, 'INR']];
const mm = (n: string, u: string) => Number(n.replace(',', '.')) * (/^cm/i.test(u) ? 10 : /^in|"/i.test(u) ? 25.4 : 1);
/** Limits in what was said or written down. A sentence without one gives none. */
export function limitsIn(rows: { text: string; hard?: boolean | undefined }[]): Limit[] {
  const out: Limit[] = []; const put = (l: Limit) => { if (!out.some((x) => x.kind === l.kind && (x.kind !== 'yours' || x.text === l.text) && x.max === l.max && String(x.sides) === String(l.sides))) out.push(l); };
  for (const r of rows.slice(0, 200)) { const text = r.text.replace(/\s+/g, ' ').trim().slice(0, 300); const l = text.toLowerCase().replace(/\bcentimet(?:re|er)s?\b/g, 'cm').replace(/\bmillimet(?:re|er)s?\b/g, 'mm'); const hard = r.hard ?? !SOFT.test(l); const no = (w: string) => new RegExp(`\\b(?:no|avoid|without|not|don't|do not|never|hate|dislike|skip)\\b[^.;]{0,30}\\b${w}`).test(l); const most = /\b(?:under|below|less than|at most|max(?:imum)?|within|up to|no more than|(?:not|nothing|no) (?:more|larger|bigger|longer|wider|taller|thicker|higher|deeper|over|above)(?: expensive)?(?: than)?|smaller than|shorter than|limit|budget|spend|cheaper than|fits? (?:in|into))\b/.test(l);
    const m = MONEY.exec(l); if (m && (most || /\bcost|price|pay\b/.test(l))) { const n = Number((m[2] ?? m[3])!.replace(/[ ,](?=\d{3}\b)/g, '').replace(',', '.').replace(/[^\d.]/g, '')); if (Number.isFinite(n) && n > 0) put({ kind: 'cost', text, hard, max: n, money: CODE.find(([re]) => re.test(m[1] ?? m[4]!))?.[1] ?? '' }); }
    const box = /(\d+(?:[.,]\d+)?)\s*(?:x|×|by)\s*(\d+(?:[.,]\d+)?)(?:\s*(?:x|×|by)\s*(\d+(?:[.,]\d+)?))?\s*(mm|cm|inch(?:es)?|in\b|")/.exec(l); const one = /(\d+(?:[.,]\d+)?)\s*(mm|cm|inch(?:es)?|")/.exec(l); if (box) put({ kind: 'size', text, hard, sides: [box[1], box[2], box[3]].filter((x): x is string => !!x).map((x) => mm(x, box[4]!)).sort((a, b) => b - a) }); else if (one && most) put({ kind: 'size', text, hard, sides: [mm(one[1]!, one[2]!)] });
    const amp = /(\d+(?:[.,]\d+)?)\s*(ma|milliamps?|a|amps?)\b/.exec(l); if (amp && most && !m) put({ kind: 'current', text, hard, max: Number(amp[1]!.replace(',', '.')) * (/^m/.test(amp[2]!) ? 1 : 1000) }); const w = /(\d+(?:[.,]\d+)?)\s*(mw|w|watts?)\b/.exec(l); if (w && most) put({ kind: 'watts', text, hard, max: Number(w[1]!.replace(',', '.')) / (w[2] === 'mw' ? 1000 : 1) });
    if (no('batter(?:y|ies)')) put({ kind: 'battery', text, hard }); if (no('solder\\w*')) put({ kind: 'solder', text, hard }); if (/\b(?:only|just) (?:use |with |from )?(?:the )?(?:parts?|things?|components?|what|stuff)?\s*(?:that )?(?:i|we) (?:already )?(?:have|own)\b|\b(?:existing|owned) parts only\b|\bonly (?:my|existing|owned) (?:own )?(?:parts|components)\b|\b(?:without|not|no) buy\w*/.test(l)) put({ kind: 'owned', text, hard });
    if (/\b(?:repairable|serviceable|modular|extend[ai]ble|expandable|upgrad(?:e|ea|a)ble|beginner|easy to|quiet|silent|portable|robust|sturdy|compact|small|tiny|simple|low[- ]power|energy[- ]efficient|cheap|(?:add|extend|expand|upgrade)\b.*\blater)\b/.test(l) && !out.some((x) => x.text === text)) put({ kind: 'yours', text, hard });
  }
  return out.slice(0, 20);
}

/** What a question asks about, as limits with a short name. "Is it under 80 euros?" is about one limit only. */
export function limitsAsked(question: string): Limit[] {
  const q = question.replace(/[?]/g, ' '); const l = limitsIn([{ text: q, hard: true }]).filter((x) => x.kind !== 'yours'); const has = (k: Limit['kind']) => l.some((x) => x.kind === k); if (/\bsolder/i.test(q) && !has('solder')) l.push({ kind: 'solder', text: '', hard: true }); if (/\bbatter(?:y|ies)\b/i.test(q) && !has('battery')) l.push({ kind: 'battery', text: '', hard: true });
  return l.map((x) => ({ ...x, text: x.kind === 'cost' ? `At most ${x.max} ${x.money}`.trim() : x.kind === 'size' ? `${x.sides!.length > 1 ? 'Within' : 'No side longer than'} ${sizes(x.sides!)}` : x.kind === 'current' ? `At most ${mA(x.max!)}` : x.kind === 'watts' ? `At most ${x.max} W` : x.kind === 'solder' ? 'No soldering' : x.kind === 'battery' ? 'No battery' : 'Only parts you have' }));
}

const mA = (n: number) => (n >= 1000 ? `${Math.round(n / 10) / 100} A` : `${Math.round(n * 10) / 10} mA`); const sizes = (l: number[]) => `${l.map((x) => Math.round(x * 10) / 10).join(' × ')} mm`;
/** How a part is joined, as far as its package says. "maybe" means that it can come with or without a soldered header. */
const joins = (s: CatalogPart | undefined): 'plug' | 'maybe' | 'solder' | 'unknown' => { const p = s?.package ?? ''; if (!s || !p || p === 'unknown') return 'unknown'; if (/solder terminals|\bSMT\b|SOT-|TSSOP|\bLGA\b|\bQFN\b|castellated|unpopulated/i.test(p)) return 'solder'; if (/stemma|captive|wall adapter|desktop|plug\b|snap|FPC|standoffs|form factor/i.test(p)) return 'plug'; return /pads|rows|through-hole|TO-\d|DIP|leads?\b|pins/i.test(p) ? 'maybe' : 'unknown'; };
const over = (have: number[], limit: number[]) => { const h = [...have].sort((a, b) => b - a); return limit.length === 1 ? h[0]! > limit[0]! : h.slice(0, limit.length).some((x, i) => x > limit[i]!); };

/** Holds one candidate part against the limits. Only what its record shows is called met. */
export function judgePart(limits: Limit[], s: CatalogPart, owned: boolean, price?: { cost: number; money: string }): Judged[] {
  return limits.flatMap((limit): Judged[] => { const say = (is: Verdict, why: string): Judged[] => [{ limit, is, why }];
    switch (limit.kind) {
      case 'size': { const d = s.dims && s.dims.basis !== 'unknown' ? [s.dims.l, s.dims.w, ...(s.dims.h ? [s.dims.h] : [])] : null; return !d ? say('unknown', 'its size is not on record') : over(d, limit.sides!) ? say('failed', `it is ${sizes(d)}`) : say('met', `it is ${sizes(d)}, and the enclosure comes on top`); }
      case 'current': { const r = s.ratings.supplyMa; const v = r && r.basis !== 'unknown' ? r.max : undefined; const t = r && r.basis !== 'unknown' ? r.typ : undefined; return v !== undefined ? v > limit.max! ? say('failed', `it draws up to ${mA(v)}`) : say('met', `it draws up to ${mA(v)} by itself`) : t !== undefined && t > limit.max! ? say('failed', `it typically draws ${mA(t)}`) : say('unknown', 'its highest current is not on record'); }
      case 'battery': return /\bbatter(?:y|ies)\b|\bli-?po\b|\bli-?ion\b/i.test(`${s.name} ${s.package}`) ? say('failed', 'it is or holds a battery') : [];
      case 'solder': { const j = joins(s); return j === 'solder' ? say('failed', `its record says "${s.package}"`) : j === 'plug' ? say('met', `its record says "${s.package}"`) : say('unknown', 'its record does not say whether it comes ready to plug'); }
      case 'owned': return owned ? say('met', 'it is on the list of your parts') : say('failed', 'it is not on the list of your parts');
      case 'cost': return price === undefined ? say('unknown', 'no price is on record') : price.money && limit.money && price.money !== limit.money ? say('unknown', `its price is in ${price.money}`) : price.cost > limit.max! ? say('failed', `it alone costs ${price.cost}`) : say('unknown', `it costs ${price.cost}, and the rest is on top`);
      default: return []; } });
}
/** One line for a card: what is met, what is not, and what nobody can say. */
export const judgedText = (l: Judged[]): string => (['failed', 'unknown', 'met'] as const).flatMap((v) => { const x = l.filter((j) => j.is === v); return x.length ? [`${v === 'failed' ? 'Not met' : v === 'met' ? 'Met' : 'Cannot be said'}: ${x.map((j) => `"${j.limit.text.replace(/[.\s]+$/, '').slice(0, 70)}", ${j.why}`).join('; ')}`] : []; }).join('. ');

/** Holds the whole design against the limits. */
export function judge(limits: Limit[], doc: ProjectDoc, lookup: Lookup, owned: Set<string>): Judged[] {
  const parts = doc.parts.filter((p) => p.status !== 'rejected'); const spec = (r: string) => lookup(parts.find((p) => p.ref === r)?.componentId); const list = (l: string[]) => `${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}`;
  return limits.map((limit): Judged => { const say = (is: Verdict, why: string): Judged => ({ limit, is, why });
    switch (limit.kind) {
      case 'cost': { const t = bomTotal(doc); const sum = t.minor / 100; if (limit.money && limit.money !== doc.budget.currency) return say('unknown', `The prices of this project are in ${doc.budget.currency}, and no exchange rate is used here.`); return sum > limit.max! ? say('failed', `The prices that are known add up to ${sum} ${doc.budget.currency} already${t.missing.length ? `, without ${list(t.missing)}` : ''}.`) : t.missing.length ? say('unknown', `${t.missing.length === parts.length ? 'No part has a price on record' : `${sum} ${doc.budget.currency} are known, and ${list(t.missing)} ${t.missing.length === 1 ? 'has' : 'have'} no price on record`}. A total cannot be promised.`) : say('met', `All prices on record add up to ${sum} ${doc.budget.currency}. Shipping and tax are not in it.`); }
      case 'size': { const e = doc.enclosure; const big = parts.flatMap((p) => { const d = spec(p.ref)?.dims; return d && d.basis !== 'unknown' && over([d.l, d.w, ...(d.h ? [d.h] : [])], limit.sides!) ? [`${p.ref} (${sizes([d.l, d.w, ...(d.h ? [d.h] : [])])})`] : []; });
        if (e) { const o = [e.inner.l + 2 * e.wall, e.inner.w + 2 * e.wall, e.inner.h + e.floor + e.lid]; return over(o, limit.sides!) ? say('failed', `The planned enclosure is ${sizes(o)} outside.`) : big.length ? say('unknown', `The planned enclosure is ${sizes(o)} outside, but ${list(big)} ${big.length === 1 ? 'is' : 'are'} larger than your limit and not inside it. Whether ${big.length === 1 ? 'it counts' : 'they count'} is for you to say.`) : say('met', `The planned enclosure is ${sizes(o)} outside. It is a plan until it is printed and measured.`); }
        return big.length ? say('failed', `${list(big)} ${big.length === 1 ? 'is' : 'are'} larger than that already.`) : say('unknown', 'No enclosure is planned yet, so the size of the whole is open.'); }
      case 'current': case 'watts': { const rails = railBudgets(doc, lookup).filter((b) => b.rail.source === 'external'); if (!rails.length) return say('unknown', 'No supply is planned yet.'); const open = [...new Set(rails.flatMap(openLoads))]; const sum = rails.reduce((n, b) => n + (limit.kind === 'watts' ? asMa(b.peak) / 1000 * b.rail.volts : asMa(b.peak)), 0); const text = limit.kind === 'watts' ? `${Math.round(sum * 100) / 100} W` : mA(sum); return sum > limit.max! ? say('failed', `The known peaks add up to ${text}${open.length ? ', and more is not known' : ''}.`) : open.length ? say('unknown', `The known peaks add up to ${text}, but the peak of ${list(open)} is not known.`) : say('met', `The documented peaks add up to ${text}. Nothing was measured.`); }
      case 'battery': { const b = parts.filter((p) => /\bbatter(?:y|ies)\b|\bli-?po\b|\bli-?ion\b|\bpower bank\b/i.test(`${p.name} ${p.role}`)); return b.length ? say('failed', `${list(b.map((p) => p.ref))} ${b.length === 1 ? 'is a battery part' : 'are battery parts'}.`) : say('met', 'No part in the list is a battery.'); }
      case 'solder': { const j = parts.map((p) => ({ r: p.ref, j: joins(spec(p.ref)) })); const bad = j.filter((x) => x.j === 'solder').map((x) => x.r); const open = j.filter((x) => x.j === 'maybe' || x.j === 'unknown').map((x) => x.r); return bad.length ? say('failed', `${list(bad)} ${bad.length === 1 ? 'needs' : 'need'} soldering, as far as the package says.`) : open.length ? say('unknown', `It is not on record whether ${list(open)} ${open.length === 1 ? 'comes' : 'come'} ready to plug.`) : say('met', 'Every part has a plug or a connector on record.'); }
      case 'owned': { const miss = parts.filter((p) => !p.componentId || !owned.has(p.componentId)).map((p) => p.ref); return miss.length ? say('failed', `${list(miss)} ${miss.length === 1 ? 'is' : 'are'} not on the list of your parts.`) : say('met', 'Every part is on the list of your parts.'); }
      default: return say('yours', 'No record can show this. Look at it with your own eyes.'); } });
}
