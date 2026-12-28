// What a conversation is made of. An answer is a list of blocks, and every block says where its content comes from.
import type { Basis } from './catalog.ts';
import type { Severity } from './checks.ts';
import type { PLACES } from './intent.ts';
import type { SimResult } from './sim.ts';

export interface Cell { v: string; basis?: Basis; src?: string; /** Where exactly it was read: document, place, wording, day. */ how?: string }
export interface Choice { id: string; name: string; note?: string }
/** What a button does. A sentence never does any of this by itself. */
export type Act =
  | { act: 'say'; text: string } | { act: 'part'; ref: string } | { act: 'open'; place: (typeof PLACES)[number]; ref?: string; /** A tab of the wiring page. */ tab?: WiringTab } | { act: 'go'; to: string }
  | { act: 'undo' | 'redo'; /** The design it was offered for. When that has changed, nothing happens. */ version: number } | { act: 'restore'; revision: number; version?: number } | { act: 'web'; words: string; /** Who may receive them. Filled in by the server from the card that was shown. */ to?: string[] } | { act: 'job'; job: 'validate' | 'budget' }
  | { act: 'reading'; name: string; value: number; unit: string } | { act: 'own'; items: { name: string; componentId?: string; quantity?: number }[] } | { act: 'remember'; kind: MemoryKind; text: string };
export const WIRING_TABS = ['diagram', 'table', 'talk', 'power', 'sim', 'compare', 'steps'] as const;
export type WiringTab = (typeof WIRING_TABS)[number];
export interface Button { label: string; do: Act; main?: boolean }
export type Block =
  | { t: 'say'; text: string; /** Written by a model. Nobody has checked it. */ model?: string; verify?: string[] }
  | { t: 'facts'; title: string; rows: (Cell & { k: string })[]; note?: string; ref?: string }
  | { t: 'table'; title: string; cols: string[]; rows: { name: string; cells: Cell[] }[]; note?: string }
  | { t: 'rails'; title: string; rails: { name: string; volts: string; typ: string; peak: string; limit: string; /** Percent of the limit that the known peak takes. */ share: number | null; open: string[]; fit: 'over' | 'open' | 'fits' | 'empty'; error?: string }[]; note: string }
  /** A result of the simulator over time or against a value. */
  | { t: 'plot'; title: string; r: Pick<SimResult, 'series' | 'xLabel' | 'xUnit' | 'xLog'>; note: string }
  | { t: 'findings'; title: string; items: { id: string; severity: Severity; title: string; explain: string; action: string; refs: string[] }[]; more?: number; note?: string }
  | { t: 'list'; title: string; /** The list offers parts in place of this one. */ swap?: string; items: { text: string; note?: string; ref?: string; /** Library id, so that "the second one" has a meaning. */ part?: string; /** Stored result that can be opened. */ evidence?: string; tone?: 'good' | 'bad' | 'open' }[]; more?: number; note?: string; ordered?: boolean }
  | { t: 'changes'; title: string; rows: { title: string; was: string; now: string; tone?: 'better' | 'worse' | 'neutral' }[]; more?: number; note?: string }
  | { t: 'hits'; title: string; items: { title: string; url: string; site: string; by: string; exact: boolean }[]; note: string; words: string }
  | { t: 'proposal'; id: string; title: string; /** The request it came from, to work it out again when the design has moved on. */ again?: string }
  | { t: 'ideas'; items: { id: string; title: string; does: string; why: string; level: string; have: { what: string; by: string }[]; more: string[]; optional: string[]; skills: string[]; limits: string[]; unknown: string[]; first: string; /** The sentence that becomes a draft when it is chosen. */ text: string }[] }
  | { t: 'draft'; id: string }
  /** A request that waits for the owner to hand it over. Nothing has been sent. */
  | { t: 'handoff'; client: string; words: string }
  /** A task that was prepared from this conversation. */
  | { t: 'task'; id: string }
  | { t: 'memory' }
  | { t: 'go'; /** Opened by the window as soon as the answer arrives. */ to: Act }
  | { t: 'ask'; text: string; options: Choice[] }
  /** Words that would leave this computer. The owner can change them before anything is sent. */
  | { t: 'terms'; words: string; /** Services that would receive them. */ to: string[] }
  | { t: 'do'; buttons: Button[] };

export const MEMORY_KINDS = { preference: 'What you prefer', constraint: 'A limit you set', rejected: 'Decided against', decision: 'Decided', question: 'Still open', note: 'Note' } as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;
/** What kind of statement a sentence is. The owner can change it afterwards. */
export const memoryKind = (t: string): MemoryKind => (/\?\s*$/.test(t) ? 'question' : /\b(?:don't want|do not want|never|hate|dislike|avoid|decided against|not use|no more)\b/i.test(t) ? 'rejected' : /\b(?:must|at most|no more than|under|below|limit|budget|maximum|only have|cannot|can't)\b/i.test(t) ? 'constraint' : /\b(?:prefer|like|love|rather|always|favou?rite)\b/i.test(t) ? 'preference' : /\b(?:decided|we use|i chose|settled)\b/i.test(t) ? 'decision' : 'note');
const PLAIN = new Set('the and for with that this from have want must should will can not don never use using any part parts board boards module modules device project design raspberry prefer always like more less than only one two all when what'.split(' ')); const terms = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => (w.length > 3 || /\d/.test(w) && w.length > 2) && !PLAIN.has(w)).map((w) => w.replace(/s$/, '')));
/** Statements that speak of the parts at hand. A limit is always worth a look when something changes. */
export function reminders<T extends { kind: MemoryKind; text: string }>(lines: T[], names: string[], max = 3): T[] { const about = terms(names.join(' ')); const hit = (l: T) => [...terms(l.text)].some((w) => about.has(w)); return [...lines.filter((l) => l.kind !== 'question' && hit(l)), ...lines.filter((l) => l.kind === 'constraint' && !hit(l))].slice(0, max); }
/** Blocks are kept in the database. A long list ends with the number of what is left out. */
export const cut = <T>(l: T[], n: number): { items: T[]; more?: number } => (l.length > n ? { items: l.slice(0, n), more: l.length - n } : { items: l });
export const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What stands behind an answer, read from what it holds and never from the words of the question. A danger that no rule recognised must not look as if somebody had checked it. */
export function standing(blocks: Block[]): string { const has = (...t: Block['t'][]) => blocks.some((b) => t.includes(b.t)); return has('findings') ? 'The electrical rules ran for this answer. They only know what is on record, and finding nothing would not make the circuit safe.' : has('proposal') ? 'The electrical rules run on the proposal before you decide. Look at what they say about each wire.' : 'No electrical check stands behind this answer. It does not say that anything may be connected.'; }
/** The title of the list that answers what somebody asked beside a change, such as "but do not make it larger". */
export const TERMS = 'Your conditions';
/** That list is only known when all changes are worked out, so it is written last. It answers half of the sentence, so it is read first. */
export function termsFirst<M extends { role: string; blocks: Block[] }>(l: M[]): M[] {
  const out: M[] = []; let from = 0; for (const m of l) { if (m.role === 'owner') { out.push(m); from = out.length; } else if (m.blocks.length === 1 && m.blocks[0]!.t === 'list' && m.blocks[0]!.title === TERMS) out.splice(from++, 0, m); else out.push(m); } return out;
}
