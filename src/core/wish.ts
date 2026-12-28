// Reads what somebody wants to do, in their own words, and names the steps that do it. Fixed rules, no model.
// It never decides anything: every wish leads to a page where the next step is taken by a person.
import { FAMILIES, isController, type CatalogPart } from './catalog.ts';
import { exactVariant, searchLibrary, words } from './identity.ts';
import { identify } from './owned.ts';
import type { ProjectDoc } from './project.ts';
import type { Place } from './readiness.ts';
import { shortName } from './replace.ts';

export type Do =
  | { kind: 'replace'; ref: string; want: string; componentId: string | null; own: boolean } | { kind: 'own'; name: string } | { kind: 'find'; words: string } | { kind: 'idea'; text: string }
  | { kind: 'place'; at: Place } | { kind: 'part'; ref: string; tool?: string; then?: 'measure' | 'note' } | { kind: 'job'; job: 'validate' | 'budget' | 'enclosure' };
export interface Wish { id: string; label: string; hint: string; do: Do }
export interface World { doc: ProjectDoc | null; parts: CatalogPart[]; /** How the table names the parts. */ labels?: { ref: string; label: string }[] }

export const tidy = (s: string) => s.replace(/^[\s,:]+|[\s,;:.?!]+$/g, '').replace(/^(?:(?:an?|the|my|our|your|one|this|that|existing|old|new|another|some)\s+)+/i, '').replace(/\s+(?:here|now|please|then|too|as well|in (?:my|the|this) (?:project|design|cyberdeck|deck)|for (?:my|the|this) (?:project|design|cyberdeck|deck)|on (?:my|the) (?:desk|shelf)|at home)$/i, '').replace(/^[\s,:]+|[\s,;:.?!]+$/g, '').slice(0, 120);
/** "Pi 5" is how people say it. The library writes "Raspberry Pi 5". */
export const spelled = (s: string) => s.replace(/^\s*(?:rpi|pi)(?=[\s\d])\s*/i, 'Raspberry Pi ').replace(/\brpi\b/i, 'Raspberry Pi').replace(/^raspberry\s*pi\b/i, 'Raspberry Pi')
  // "Raspberry Pi 3, the B plus one" is the way people read the name off the board.
  .replace(/^(Raspberry Pi \d)[,\s]+(?:the )?(?:(model )?([ab])[\s-]*(plus\b|\+)|(model )?(b)\b)(?:\s+one)?/i, (_m, pi: string, _x, l1: string | undefined, plus: string | undefined, _y, l2: string | undefined) => `${pi} Model ${(l1 ?? l2 ?? '').toUpperCase()}${plus ? '+' : ''}`).trim();
export const SMALL = new Set(['the', 'a', 'an', 'my', 'of', 'for', 'in', 'on', 'main', 'part', 'board', 'component', 'with', 'by', 'and', 'to', 'it', 'this', 'that', 'some', 'i', 'is']);

/** Which parts of the design a phrase means. Several, when it fits several. */
export function mentioned(phrase: string, w: World): string[] {
  const parts = (w.doc?.parts ?? []).filter((p) => p.status !== 'rejected'); const refs = parts.filter((p) => new RegExp(`\\b${p.ref}\\b`, 'i').test(phrase)).map((p) => p.ref); if (refs.length) return refs;
  const q = words(spelled(tidy(phrase))).filter((x) => !SMALL.has(x)); if (!q.length) return []; const spec = (id: string | undefined) => w.parts.find((x) => x.id === id);
  const score = parts.map((p) => { const label = w.labels?.find((l) => l.ref === p.ref)?.label ?? ''; const s = spec(p.componentId); /* "Active Cooler for Raspberry Pi 5" is a cooler, not a Pi 5. */ const name = new Set(words(`${p.name.replace(/\s+for\s.*$/i, '')} ${label}`)); const wide = new Set([...name, ...words(`${p.role.replace(/\s+(?:for|of|from)\s.*$/i, '')} ${s ? `${FAMILIES[s.family]} ${s.manufacturer}` : ''} ${s?.family === 'fan' ? 'cooler' : ''} ${s?.family === 'power' ? 'supply psu adapter' : ''}`)]); return { ref: p.ref, n: q.every((x) => name.has(x)) ? 2 : q.every((x) => wide.has(x)) ? 1 : 0 }; });
  const best = Math.max(0, ...score.map((x) => x.n)); return best ? score.filter((x) => (q.length === 1 ? x.n > 0 : x.n === best)).map((x) => x.ref) : [];
}

const PRONOUN = /^(?:it|that|this|them|one|that one|this one)$/i;
const OWN = /\b(?:i|we)(?:'ve| have)?\s+(?:already\s+|also\s+|still\s+)?(?:own|have|got|bought)\s+(?!to\b|no\b|not\b|a (?:question|problem|idea)\b|an idea\b)(.+?)(?=[.?!;,]\s|[.?!;,]*$|\s+(?:and|but|so|at home|lying)\b)/i;
const SWAPS: [RegExp, 0 | 1][] = [ // The number says whether the old part comes first.
  [/\breplace\s+(.+?)\s+(?:with|by)\s+(.+)$/i, 1], [/\b(?:swap|switch|change|exchange|upgrade|downgrade)\s+(?:from\s+)?(.+?)\s+(?:for|to|with|against)\s+(.+)$/i, 1],
  [/\buse\s+(.+?)\s+(?:instead of|in place of|rather than|to replace|as (?:a )?replacement for)\s+(.+)$/i, 0], [/\bcan\s+(.+?)\s+(?:replace|stand in for|do the job of)\s+(.+)$/i, 0], [/(?:^|\b(?:if|with|put|try)\s+)(.+?)\s+(?:instead of|in place of)\s+(.+)$/i, 0],
];
/** Which part goes and which one comes, as the sentence names them. */
export function readSwap(s: string): { older: string; newer: string } | null {
  const t = s.replace(/^\s*(?:what (?:if|happens (?:if|when))|how about|what about|suppose)\s+(?:(?:i|we)\s+)?(?:(?:put|take|try|had|took|tried)\s+)?/i, '').replace(/[.?!]+$/, '')
    /* The word that asks for it is no part of the name: "Can I put a wire" is about a wire. */ .replace(/^(?:please\s+)?(?:(?:can|could|may|should|shall)\s+(?:i|we|you)\s+|i(?:'d| would)? (?:want|like) to\s+|let(?:'s| us)\s+)?(?:please\s+|just\s+|simply\s+)?(?:put|place|fit|mount|install|insert)\s+(?=.+?\s(?:instead of|in place of)\s)/i, '');
  for (const [re, first] of SWAPS) { const m = re.exec(t); if (m) return first ? { older: m[1]!, newer: m[2]! } : { older: m[2]!, newer: m[1]! }; } return null;
}
const SHELF = /^(?:something|anything|parts?|one|what|things?|components?)\b.*\b(?:have|own|got|shelf|home)\b|^what i (?:have|own)/i;

export function wishes(text: string, w: World): Wish[] {
  const out: Wish[] = []; const put = (id: string, label: string, hint: string, d: Do) => { if (!out.some((x) => x.id === id)) out.push({ id, label, hint, do: d }); };
  const t = text.replace(/\s+/g, ' ').replace(/[’`]/g, "'").trim().slice(0, 400); if (t.length < 3) return out; const said = t.split(/(?<=[a-z0-9)][.?!])\s+(?=\S)/i); const low = t.toLowerCase();
  const name = (ref: string) => { const p = w.doc!.parts.find((x) => x.ref === ref)!; return `${ref}, ${shortName(p.name)}`; };
  const mine = OWN.exec(t); const owned = mine ? spelled(tidy(mine[1]!)) : ''; const nounOf = (s: string) => { const c = tidy(s); return PRONOUN.test(c) || PRONOUN.test(s.trim()) ? owned : spelled(c); };

  for (const s of said) {
    const pair = readSwap(s); if (!pair) continue; const { older, newer } = pair;
    if (SHELF.test(tidy(newer))) { put('shelf', 'See which parts you own could take a place in this design', 'Your list against the design', { kind: 'place', at: { to: '/components/owned/project' } }); continue; }
    const refs = mentioned(older, w); const want = nounOf(newer); if (!want || !w.doc) continue; const id = identify(want, w.parts); const step = id.kind === 'exact' ? 'Shows every consequence' : id.kind === 'which' ? 'First: which model exactly' : exactVariant(want) ? 'First: read its documents' : 'First: find its documents'; const own = !!mine || /\b(?:my|mine)\b/i.test(newer) || /\bi (?:have|own)\b/i.test(newer);
    for (const ref of refs.slice(0, 3)) put(`replace:${ref}`, `See what changes with ${want} instead of ${name(ref)}`, step, { kind: 'replace', ref, want, componentId: id.kind === 'exact' ? id.part.id : null, own });
    if (!refs.length) put('find', `Look up ${want}`, 'This design has no such part to replace', { kind: 'find', words: want });
  }
  const only = /\b(?:replace|swap out|find (?:a|an) (?:alternative|replacement) (?:for|to))\s+(.+)$/i.exec(t.replace(/[.?!]+$/, '')); if (only && !out.length) for (const ref of mentioned(only[1]!, w).slice(0, 3)) put(`replace:${ref}`, `Replace ${name(ref)}`, 'Choose what takes its place', { kind: 'place', at: { to: `/components/replace/${ref}` } });
  if (owned && !PRONOUN.test(owned)) put('own', `Write down that you own ${owned}`, identify(owned, w.parts).kind === 'which' ? 'Asks which model, and you may leave it open' : 'Your parts', { kind: 'own', name: owned });

  if (/\bwhat (?:can|could) i (?:build|make)\b/.test(low)) put('builds', 'See what you can build with the parts you own', 'Your parts', { kind: 'place', at: { to: '/components/owned/builds' } });
  if (/\b(?:what|which)\b.*\b(?:still|need to buy|do i need|am i missing|missing parts?)\b|\bshopping list\b|\bwhat parts? .*\b(?:missing|need)\b/.test(low) && !/\brequire|unknown/.test(low)) put('needs', 'See which parts you still need', 'Your list against the design', { kind: 'place', at: { to: '/components/owned/project' } });
  if (w.doc && /\bwhat(?:'s| is)? next\b|\bnext steps?\b|\bwhat (?:should|do|can) i do\b|\bwhere (?:was|were|did) (?:i|we)\b|\bhow far\b|\bwhere (?:does|do) .*stand\b/.test(low)) put('next', 'See what to do next and where the project stands', 'Worked out from its records', { kind: 'place', at: { tab: '' } });
  if (/\b(?:check|validate|verify|test)\b.*\b(?:design|wiring|circuit|connections|electronics|project)\b/.test(low) && w.doc) put('validate', 'Check the design with the electrical rules', 'Records the result', { kind: 'job', job: 'validate' });
  if (/^(?:i (?:want|would like|'d like) to |i'd like to |let's |help me (?:to )?)?(?:build|make|design|invent|create|start)\s+(?:an?|the|my|some)\s+(?!enclosure|case|housing|revision|backup|note)\S+/i.test(t)) put('idea', 'Start a new project from this idea', 'A draft that you look through first', { kind: 'idea', text: t });

  if (w.doc && !out.some((x) => x.id.startsWith('replace'))) {
    const ACTS: [RegExp, string, { tool?: string; then?: 'measure' | 'note' }][] = [
      [/\b(?:datasheet|data sheet|specs?|specifications?|ratings?)\b/, 'Specifications', { tool: 'datasheet' }], [/\b(?:pins?|pinout|gpio)\b/, 'Pins', { tool: 'pins' }], [/\b(?:measure|record a (?:reading|measurement)|reading)\b/, 'Record a measurement', { tool: 'readings', then: 'measure' }], [/\bnote\b/, 'Add a note', { then: 'note' }],
      [/\b(?:power|current|consumption|draws?|milliamps?|budget)\b/, 'Power', { tool: 'power' }], [/\b(?:alternatives?|compare)\b/, 'Compare alternatives', { tool: 'parts' }] ];
    const act = ACTS.find(([re]) => re.test(low)); if (act) { const rest = low.replace(act[0], ' ').replace(/^(?:please |can you |could you )?(?:show|open|see|find|get|add|tell|give|what|which|how|where|look at|let)\b(?: me)?/, ' ').replace(/\b(?:is|are|does|do|much|many|to|has|have|use|of|for|on|from|about|need|the)\b/g, ' '); const refs = mentioned(rest, w); for (const ref of refs.slice(0, 3)) put(`${act[1]}:${ref}`, `${act[1]} of ${name(ref)}`, 'On the table', { kind: 'part', ref, ...act[2] }); if (!refs.length && act[1] === 'Power') put('power', 'Look at the power budget', 'Typical and peak current of every rail', { kind: 'place', at: { tool: 'power' } }); }
    if (/\bfirmware\b/.test(low) && w.doc.parts.some((p) => isController(w.parts.find((x) => x.id === p.componentId)))) put('firmware', 'Open the firmware', 'Pin names come from your connections', { kind: 'place', at: { to: '/firmware' } });
  }
  const look = /^(?:please )?(?:find|search(?: for)?|look (?:up|for)|research|import|add|get|datasheet (?:of|for)|do you (?:have|know))\s+(.{2,})$/i.exec(t.replace(/[.?!]+$/, '')); if (look && !out.length) { const q = spelled(tidy(look[1]!)); const known = searchLibrary(q, w.parts, (p) => FAMILIES[p.family]).find((h) => h.exact); if (known) put('open', `Open ${known.part.name}`, 'In your library', { kind: 'place', at: { to: `/components/${known.part.id}` } }); else if (q) put('find', `Look up ${q}`, 'In your library and with makers and shops', { kind: 'find', words: q }); }
  return out.slice(0, 6);
}

export interface Entry { id: string; label: string; hint: string; /** Other words that should find it. */ more?: string; /** What is closer to the work at hand wins a tie. */ boost?: number }
/** One search over everything that has a name. Whole words first, then beginnings, then the rest. No kind may crowd out the others. */
export function rank<T extends Entry>(q: string, all: T[], max = 14, each = 5): T[] {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return []; const seen = new Map<string, number>();
  const score = (x: T) => { const a = x.label.toLowerCase(); const b = `${x.hint} ${x.more ?? ''}`.toLowerCase(); let n = 0; for (const k of w) { const i = a.indexOf(k); const word = i === 0 || (i > 0 && /[^a-z0-9]/.test(a[i - 1]!)); if (i >= 0) n += word ? (/^([^a-z0-9]|$)/.test(a.slice(i + k.length)) ? 12 : 9) : 4; else if (b.includes(k)) n += ` ${b}`.includes(` ${k}`) ? 6 : 2; else return 0; } return n / w.length + (a.startsWith(w.join(' ')) ? 6 : 0) - Math.min(3, a.length / 40) + (x.boost ?? 0); };
  return all.map((x) => ({ x, n: score(x) })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n).filter(({ x }) => { const n = (seen.get(x.hint) ?? 0) + 1; seen.set(x.hint, n); return n <= each; }).slice(0, max).map((y) => y.x);
}
