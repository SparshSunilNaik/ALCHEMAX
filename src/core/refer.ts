// What "this", "that display" and "the part I just added" stand for. Every answer is an exact reference of the open project.
// When two parts fit, nobody picks one: the owner is asked.
import { FAMILIES, isController } from './catalog.ts';
import { words } from './identity.ts';
import type { Finding } from './checks.ts';
import type { ProjectDoc } from './project.ts';
import { nounRefs } from './nouns.ts';
import { mentioned, SMALL, spelled, tidy, type World } from './wish.ts';

/** What the conversation has touched so far. Refs only count while they are in the design. */
export interface Said { selected: string | null; /** Newest first. */ spoken: string[]; /** Parts that came in through the last accepted change. */ added: string[]; /** Findings that were shown last. */ findings: string[]; /** The proposal that was shown last. */ proposal: string | null; /** The names in a list the owner was shown. */ options: { id: string; name: string }[]; /** The part that those would replace. */ swap?: string | null; /** A list was shown for this part, and the part has been changed since. */ stale?: string | null; /** What was asked last. */ last?: { kind: string; about: string[]; aim?: string | undefined; topic?: string | undefined; to?: string | undefined }[] }
export const nothingSaid = (): Said => ({ selected: null, spoken: [], added: [], findings: [], proposal: null, options: [] });
export type Found = { kind: 'parts'; refs: string[]; via: 'name' | 'selection' | 'conversation' | 'added' } | { kind: 'which'; refs: string[]; ask: string } | { kind: 'enclosure' } | { kind: 'project' } | { kind: 'none'; phrase: string; ask: string };

const THIS = /^(?:this|this (?:one|part|component|board|module|thing|piece)|the selected (?:one|part|component|board|module))$/i;
const THAT = /^(?:it|that|them|these|those|that (?:one|part|component|board|module|thing)|the (?:same|last) (?:one|part|component)|the (?:one|part|component|board) (?:i|we|you) (?:just )?(?:mentioned|proposed))$/i;
const ADDED = /^the (?:new|last added|newly added) (?:one|part|component|board|module|\w+)$|^the (?:part|component|one|board|display|sensor|module) (?:i|we|you) (?:just |last )?(?:added|chose|picked)$/i;
const WHOLE = /^(?:(?:the|this|my|our|whole|entire|current)\s+)*(?:project|design|device|deck|cyberdeck|invention|prototype|circuit|electronics|everything|thing|gadget|table)$/i;
const CASE = /^(?:(?:the|this|my|our)\s+)*(?:enclosure|housing|case|box|shell)$/i;
/** "The other one" is never the one that was just spoken of. */
const OTHER = /^the other (?:one|part|component|board|module|thing)$/i;
const alive = (doc: ProjectDoc | null) => new Set((doc?.parts ?? []).filter((p) => p.status !== 'rejected').map((p) => p.ref));

export function refer(phrase: string, w: World, said: Said): Found {
  const t = phrase.trim().replace(/[.?!]+$/, ''); const here = alive(w.doc); const live = (l: (string | null)[]) => [...new Set(l.filter((x): x is string => !!x && here.has(x)))];
  const nameOf = (r: string) => { const p = w.doc!.parts.find((x) => x.ref === r)!; return `${r} (${w.labels?.find((l) => l.ref === r)?.label ?? p.name})`; };
  if (CASE.test(t)) return { kind: 'enclosure' }; if (WHOLE.test(t)) return { kind: 'project' };
  const [picked] = live([said.selected]); const spoken = live(said.spoken);
  if (ADDED.test(t)) { const a = live(said.added); return a.length === 1 ? { kind: 'parts', refs: a, via: 'added' } : a.length ? { kind: 'which', refs: a, ask: 'Several parts came in with the last change. Which one do you mean?' } : { kind: 'none', phrase: t, ask: 'I do not know of a part that was added last. Pick it on the table or give its name.' }; }
  if (THIS.test(t)) { if (picked) return { kind: 'parts', refs: [picked], via: 'selection' }; if (spoken.length === 1 || (spoken.length && t.toLowerCase() === 'this')) return { kind: 'parts', refs: [spoken[0]!], via: 'conversation' }; return { kind: 'none', phrase: t, ask: 'Which part do you mean? Pick it on the table or give its name.' }; }
  if (OTHER.test(t)) { const now = spoken[0] ?? picked; const kind = (r: string) => { const p = w.doc!.parts.find((x) => x.ref === r); return w.parts.find((x) => x.id === p?.componentId)?.family; }; const like = now ? [...here].filter((r) => r !== now && kind(now) !== undefined && kind(r) === kind(now)) : []; if (like.length === 1 && spoken.length < 2) return { kind: 'parts', refs: like, via: 'conversation' }; const l = [...new Set([...like, ...spoken.slice(1)])]; return l.length ? { kind: 'which', refs: l.slice(0, 6), ask: 'Which one is the other one?' } : { kind: 'none', phrase: t, ask: 'Which part do you mean? Pick it on the table or give its name.' }; }
  /* After two parts in one breath, "the last one" is not the first of them. */ if (/^(?:that |the )?last (?:one|part|component)$/i.test(t) && spoken.length > 1) return { kind: 'which', refs: spoken.slice(0, 6), ask: 'Which one do you mean by "the last one"?' };
  if (THAT.test(t)) { const first = spoken[0] ?? picked; return first ? { kind: 'parts', refs: [first], via: spoken[0] ? 'conversation' : 'selection' } : { kind: 'none', phrase: t, ask: 'Which part do you mean? Pick it on the table or give its name.' }; }
  const bare = spelled(tidy(t)); let hits = mentioned(t, w); const points = /^(?:this|that)\s/i.test(t);
  // "The SSD1306 display" is said of a part whose record writes the number elsewhere. One strong word is enough when nothing else has it.
  if (!hits.length) for (const x of words(bare).filter((y) => /\d/.test(y) && y.length > 3)) { const h = mentioned(x, w); if (h.length === 1) { hits = h; break; } }
  // "The big computer" has no such name anywhere, but there may be only one computer.
  if (!hits.length) { const plain = bare.replace(/^(?:(?:big|large|little|small|tiny|old|new|main|other|whole|existing|current)\s+)+/i, ''); if (plain !== bare && plain) hits = mentioned(plain, w); }
  // "The fan", "that second screen": everyday words for a kind of part.
  if (hits.length !== 1) { const n = nounRefs(t, w, spoken); if (n.length === 1 || (n.length && !hits.length)) hits = n; }
  if (!hits.length) return { kind: 'none', phrase: bare, ask: `This design has no part that is called "${bare.slice(0, 80)}".` };
  if (hits.length === 1) return { kind: 'parts', refs: hits, via: 'name' };
  // The same exact part several times, "the buttons", or two parts named as two: all of them are meant.
  const many = /(?:s|es)$/i.test(bare.split(' ').at(-1) ?? '') && !/(?:ss|us|is|lens|keys?board)$/i.test(bare) || /\b(?:both|all|every|two|three)\b/i.test(t); if (many && !points) return { kind: 'parts', refs: hits, via: 'name' };
  if (picked && hits.includes(picked)) return { kind: 'parts', refs: [picked], via: 'selection' }; const talked = spoken.filter((r) => hits.includes(r)); if (points && talked.length) return { kind: 'parts', refs: [talked[0]!], via: 'conversation' };
  // A name that is the start of one label and only appears somewhere in the other belongs to the first.
  const q = words(bare).filter((x) => !SMALL.has(x)); const full = hits.filter((r) => { const p = w.doc!.parts.find((x) => x.ref === r)!; const l = words(p.name.replace(/\s*\([^)]*\)/g, '')); return q.length > 1 && q.every((x, i) => l[i] === x); }); if (full.length === 1) return { kind: 'parts', refs: full, via: 'name' };
  // "My Raspberry Pi" is the computer, not the keyboard by the same maker.
  const kind = hits.filter((r) => { const s = w.parts.find((x) => x.id === w.doc!.parts.find((p) => p.ref === r)?.componentId); const l = s ? words(FAMILIES[s.family]) : []; return q.length > 0 && q.every((x) => l.includes(x)); }); const boards = kind.filter((r) => { const s = w.parts.find((x) => x.id === w.doc!.parts.find((p) => p.ref === r)?.componentId); return !!s && isController(s); }); const only = kind.length === 1 ? kind : boards; if (only.length === 1) return { kind: 'parts', refs: only, via: 'name' };
  return { kind: 'which', refs: hits.slice(0, 6), ask: `${hits.length} parts fit "${bare.slice(0, 60)}": ${hits.slice(0, 6).map(nameOf).join(', ')}. Which one do you mean?` };
}

/** "That warning" is the one shown last, or the only one there is. */
export function referFinding(text: string, all: Finding[], said: Said, refs: string[] = []): { one: Finding | null; several: Finding[] } {
  const low = text.toLowerCase(); const sev = /\bwarnings?\b/.test(low) ? 'warning' : /\berrors?\b/.test(low) ? 'error' : /\bunknowns?\b/.test(low) ? 'unknown' : null; const plural = /\b(?:warnings|errors|findings|unknowns|problems)\b/.test(low);
  const pool = all.filter((f) => f.severity !== 'info' && (!sev || f.severity === sev) && (!refs.length || f.refs.some((r) => refs.includes(r)))); if (plural) return { one: null, several: pool };
  if (/\b(?:that|this|the)\b/.test(low) && !refs.length) { const last = pool.filter((f) => said.findings.includes(f.id)); if (last.length === 1) return { one: last[0]!, several: last }; }
  return { one: pool.length === 1 ? pool[0]! : null, several: pool };
}
/** An answer to a question that offered choices: its name, its place in the list, or a word that only one of them has. */
/** "The second one", "the smaller option": a place in the list that was shown last. */
export const PICKED = /^(?:the )?(?:option |number )?(first|second|third|fourth|fifth|last|cheaper|cheapest|smaller|smallest|larger|largest|bigger|biggest|[1-5])(?: (?:one|option|part))?$/i;
export function choose(text: string, options: { id: string; name: string }[]): string | null {
  // What people read off a board and say around it: "it says Model B plus on it", "the plain B one", "the one with 4 gigs".
  const plain = /\b(?:plain|normal|ordinary|regular|standard)\b/i.test(text) && !options.some((o) => /\b(?:plain|normal|ordinary|regular|standard)\b/i.test(o.name)); const t = text.trim().toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:(?:i think|well|ok|oh|um|so)[, ]+)*(?:it|the (?:board|label|print|back|chip)|mine|that)(?:'s| is| says| reads| shows| has)(?: (?:printed|written|labelled|marked|called))? /, '').replace(/ (?:(?:is )?(?:printed |written |stamped )?on (?:it|the (?:board|back|front|label|chip))|i think|i guess|for sure)$/, '').replace(/\b(\d+) ?(?:gigs?|gigabytes?)\b/g, '$1gb').replace(/\b(?:plain|normal|ordinary|regular|standard) /g, (m) => (plain ? '' : m)).replace(/^the (.{1,30}) one$/, (_m, x: string) => (PICKED.test(`the ${x} one`) ? `the ${x} one` : x)); if (!t || !options.length) return null; const same = options.find((o) => o.id.toLowerCase() === t || o.name.toLowerCase() === t); if (same) return same.id;
  const nth = /^(?:the |option |number |#)?\s*(first|second|third|fourth|fifth|last|1|2|3|4|5)(?:st|nd|rd|th)?(?: (?:one|option))?$/.exec(t)?.[1]; if (nth) { const i = nth === 'last' ? options.length - 1 : ({ first: 0, second: 1, third: 2, fourth: 3, fifth: 4 } as Record<string, number>)[nth] ?? Number(nth) - 1; return options[i]?.id ?? null; }
  const q = words(tidy(t)).filter((x) => !SMALL.has(x) || x === 'a' || x === 'b'); if (!q.length) return null; const fit = options.filter((o) => { const n = words(o.name); return q.every((x) => n.includes(x)); }); if (fit.length === 1) return fit[0]!.id;
  // "3 Model B" is also inside "3 Model B+". The one without extra words is meant.
  const exact = fit.filter((o) => { const n = words(o.name).filter((x) => !SMALL.has(x) || x === 'a' || x === 'b'); return n.length === q.length || !n.some((x) => x === 'plus' && !q.includes('plus')); }); return exact.length === 1 && (plain || fit.length < options.length || q.length > 1) ? exact[0]!.id : null;
}
