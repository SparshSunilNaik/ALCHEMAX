// Reads a described invention: what it should do, what the owner has, what must not be, and what it may cost.
// The result goes through the same drafting rules as the Invention Studio. Nothing is stored here.
import { isController, type CatalogPart } from './catalog.ts';
import { findPart } from './find.ts';
import { ambiguity, type VariantFamily } from './identity.ts';
import { ownedIn, sentences } from './intent.ts';
import { draftInvention, namesBoard, namesWant, wantsComputer, type Draft, type Guide } from './invention.ts';
import { free, type OwnedRow } from './owned.ts';
import { and } from './talk.ts';
import { spelled } from './wish.ts';
import { readMoney } from './numbers.ts';

export interface Idea { text: string; /** What is left when parts, limits and money are taken out. */ wish: string; own: string[]; limits: string[]; reuse: boolean; budget: { amount: number; currency: string } | null }
const MONEY: [RegExp, string][] = [[/€|\beur(?:os?)?\b/i, 'EUR'], [/₹|\brs\b\.?|\brupees?\b|\binr\b/i, 'INR'], [/£|\bgbp\b|\bpounds?\b/i, 'GBP'], [/\$|\busd\b|\bdollars?\b/i, 'USD']];
const COST = /,?\s*\b(?:(?:it )?(?:should|must|may|can) (?:not )?cost |for |with a budget of |my budget is |budget:? )?(?:under|below|less than|at most|no more than|not more than|up to|maximum|max\.?|around|about)?\s*(?:(?:€|₹|£|\$|rs\.?|eur|usd|inr|gbp)\s*(\d+(?:[.,]\d{1,3})*)(?!\d|[.,']\d| \d{3}(?!\d)|\s?(?:m|mn|mio|million|bn|billion)\b)(?:\s?(k|thousand|lakhs?|lacs?|crores?)(?![a-z\d]))?|(?<![\d.,']|\d )(\d+(?:[.,]\d{1,3})*)(?:\s?(k|thousand|lakhs?|lacs?|crores?))?\s*(?:€|₹|£|\$|euros?|eur|dollars?|usd|pounds|gbp|rupees?|inr|rs)(?![a-z\d]))(?: in total| altogether| at most)?/i;
const REUSE = /,?\s*\b(?:(?:and |by )?us(?:e|ing|es) |with |from )?(?:as (?:many|much) (?:of )?(?:my|the) (?:\w+ )?(?:components|parts|things|hardware) (?:i (?:already )?(?:have|own) )?as (?:possible|i can)|(?:mostly |only )?(?:my|the) (?:existing|own|old|spare|available) (?:components|parts|hardware)|(?:only |mostly )?(?:the )?(?:parts|things|components|what) (?:that )?i (?:already )?(?:have|own))\b/i;
const NOT = /,?\s*\b(?:(?:and |but )?(?:it (?:should|must) )?(?:without|not use|not need|have no|no)|(?:i|we) (?:don't|do not) (?:want|need|like)(?: to use)?)\s+(?:any |an? |the )?([a-z][\w -]{1,60}?)(?=\s+(?:and|but|that|which|with|because)\b|[,.;!]|$)/gi;
export function readIdea(raw: string): Idea {
  const text = raw.replace(/\s+/g, ' ').replace(/[’`]/g, "'").trim().slice(0, 2000); const own = ownedIn(text); let wish = text; let budget: Idea['budget'] = null; const limits: string[] = [];
  const c = COST.exec(wish); if (c) { const cur = MONEY.find(([re]) => re.test(c[0]))?.[1]; const w = (c[2] ?? c[4] ?? '').toLowerCase(); const m = readMoney((c[1] ?? c[3])!); const n = m === null ? null : Number((m * (/^(?:k|thousand)$/.test(w) ? 1e3 : /^la/.test(w) ? 1e5 : /^crore/.test(w) ? 1e7 : 1)).toPrecision(12)); /* "At least 100 euros" is no upper limit. */ if (cur && n !== null && n > 0 && !/\b(?:at least|more than|over|above|minimum(?: \w+){0,3}|from)\s*$/i.test(wish.slice(0, c.index)) && !/\bno(?:t)? less than\b/i.test(wish.slice(0, c.index + c[0].length))) { budget = { amount: n, currency: cur }; wish = wish.replace(c[0], ' '); } }
  const reuse = REUSE.test(wish); wish = wish.replace(REUSE, ' ');
  // A sentence that only says what is owned is no part of the idea. "I have an ESP32 and want to build a lamp" is.
  wish = sentences(wish).map((s) => (ownedIn(s).length ? s.replace(/^.*?\b(?:i|we)(?:'ve| have)?\s+(?:already\s+|also\s+|still\s+)?(?:own|have|got|bought)\s+(?:(?!\band (?:i|we|want|would|need)\b)[^.;])*/i, '').replace(/^\s*and\s+/i, '') : s)).join(' ');
  wish = wish.replace(NOT, (_m, what: string) => { limits.push(`No ${what.trim()}.`); return ' '; }).replace(/\s+([,.;])/g, '$1').replace(/([,.;])(?:\s*[,.;])+/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,.;]+/, '').trim();
  return { text, wish, own, limits: limits.slice(0, 8), reuse, budget };
}

/** One part the sentence says is owned, and how well it is known. */
export interface Have { name: string; componentId?: string; board: boolean; linux: boolean }
const linux = (n: string, p?: CatalogPart) => (p ? p.family === 'raspberry-pi' || p.family === 'computer' : /\braspberry pi (?!pico)/i.test(n));
export interface Setup { idea: Idea; have: Have[]; main: string | null; also: string[]; /** Boards the owner has and this idea does not need. */ spare: string[]; /** The main board is one of several that share a name. */ which: VariantFamily | null; guide: Guide }
/** Sorts out which board carries the idea. "board" is an answer: a library id, "name:" with an exact name, or "open". */
export interface Answer { board?: string; /** Other boards that take part. An empty list means none. */ also?: string[]; name?: string }
export function setUp(raw: string, parts: CatalogPart[], owned: OwnedRow[], answer: Answer = {}): Setup {
  const idea = readIdea(raw); const shelf = owned.filter((o) => free(o.doc) > 0);
  const know = (n: string): Have => { const f = findPart(n, parts, owned); const p = f.kind === 'part' ? f.part : undefined; const board = p ? isController(p) : namesBoard(n); return { name: p?.name ?? spelled(n), ...(p ? { componentId: p.id } : {}), board, linux: board && linux(spelled(n), p) }; };
  const have = idea.own.map(know); if (idea.reuse) for (const o of shelf) if (!have.some((h) => h.componentId ? h.componentId === o.doc.componentId : h.name === o.doc.name)) { const h = know(o.doc.name); if (h.board) have.push(h); }
  const big = wantsComputer(idea.wish); const named = namesBoard(idea.wish); const boards = have.filter((h) => h.board); const first = named ? null : boards.find((h) => h.linux === big) ?? boards[0] ?? null;
  const taken = answer.board && answer.board !== 'open' ? answer.board.replace(/^name:/, '') : null; /* Another board was chosen: what the owner has is then spare, or takes part. */ const rest = boards.filter((h) => (taken && answer.also ? h.componentId !== taken && h.name !== taken : h !== first)); const also = big && !named || idea.reuse ? rest.filter((h) => !(named && idea.wish.toLowerCase().includes(h.name.toLowerCase()))).slice(0, 3) : []; const spare = rest.filter((h) => (answer.also ? !answer.also.some((x) => x === h.componentId || x === h.name) : !also.includes(h)));
  const fam = answer.board ? null : ambiguity(first && !first.componentId ? first.name : named ? idea.wish.slice(0, 180) : ''); const which = fam && /^raspberry-pi-(?:\d|zero)/.test(fam.id) ? fam : null;
  const exact = answer.board?.startsWith('name:') ? answer.board.slice(5) : null; const id = answer.board && answer.board !== 'open' && !exact ? answer.board : first?.componentId; const main = exact ?? (id ? null : first?.name ?? null);
  const wish = exact && named ? idea.wish.replace(/\b(?:raspberry )?pi ?(?:\d|zero)?\b/i, exact) : idea.wish; const loose = have.filter((h) => !h.board); const kinds = loose.filter((h) => !h.componentId && namesWant(h.name));
  return { idea, have, main: first?.name ?? null, also: also.map((h) => h.name), spare: spare.map((h) => h.name), which, guide: {
    wish: `${wish}${kinds.length ? ` It has ${and(kinds.map((h) => h.name))}.` : ''}`, ...(answer.name ? { name: answer.name } : {}), ...(idea.budget ? { budget: idea.budget } : {}), ...(main ? { main } : {}), ...(id ? { board: id } : {}), also: answer.also ?? also.map((h) => h.componentId ?? h.name),
    own: loose.filter((h) => !kinds.includes(h)).map((h) => ({ name: h.name, ...(h.componentId ? { componentId: h.componentId } : {}) })), prefer: shelf.map((o) => o.doc.componentId).filter((x): x is string => !!x), limits: idea.limits, offline: idea.limits.some((l) => /internet|wi-?fi|network|cloud|online/i.test(l)),
  } };
}
export function draftIdea(raw: string, parts: CatalogPart[], owned: OwnedRow[], answer: Answer = {}): Draft & { setup: Setup } {
  const setup = setUp(raw, parts, owned, answer); const d = draftInvention(setup.idea.text, parts, setup.guide); if (setup.spare.length) d.decisions.push(`${and(setup.spare)} ${setup.spare.length > 1 ? 'are' : 'is'} not used, because one board can do this alone.`); return { ...d, setup };
}
