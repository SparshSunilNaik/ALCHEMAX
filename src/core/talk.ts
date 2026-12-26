// What a conversation is made of. An answer is a list of blocks, and every block says where its content comes from.
import type { Basis } from './catalog.ts';
import type { Severity } from './checks.ts';
import type { PLACES } from './intent.ts';

export interface Cell { v: string; basis?: Basis; src?: string }
export interface Choice { id: string; name: string; note?: string }
/** What a button does. A sentence never does any of this by itself. */
export type Act =
  | { act: 'say'; text: string } | { act: 'part'; ref: string } | { act: 'open'; place: (typeof PLACES)[number]; ref?: string } | { act: 'go'; to: string }
  | { act: 'undo' | 'redo'; /** The design it was offered for. When that has changed, nothing happens. */ version: number } | { act: 'restore'; revision: number } | { act: 'web'; words: string } | { act: 'job'; job: 'validate' | 'budget' }
  | { act: 'reading'; name: string; value: number; unit: string } | { act: 'own'; items: { name: string; componentId?: string }[] } | { act: 'remember'; kind: MemoryKind; text: string };
export interface Button { label: string; do: Act; main?: boolean }
export type Block =
  | { t: 'say'; text: string; /** Written by a model. Nobody has checked it. */ model?: string; verify?: string[] }
  | { t: 'facts'; title: string; rows: (Cell & { k: string })[]; note?: string; ref?: string }
  | { t: 'table'; title: string; cols: string[]; rows: { name: string; cells: Cell[] }[]; note?: string }
  | { t: 'rails'; title: string; rails: { name: string; volts: string; typ: string; peak: string; limit: string; /** Percent of the limit that the known peak takes. */ share: number | null; open: string[]; fit: 'over' | 'open' | 'fits' | 'empty'; error?: string }[]; note: string }
  | { t: 'findings'; title: string; items: { id: string; severity: Severity; title: string; explain: string; action: string; refs: string[] }[]; more?: number; note?: string }
  | { t: 'list'; title: string; items: { text: string; note?: string; ref?: string; tone?: 'good' | 'bad' | 'open' }[]; more?: number; note?: string; ordered?: boolean }
  | { t: 'changes'; title: string; rows: { title: string; was: string; now: string; tone?: 'better' | 'worse' | 'neutral' }[]; more?: number; note?: string }
  | { t: 'hits'; title: string; items: { title: string; url: string; site: string; by: string; exact: boolean }[]; note: string; words: string }
  | { t: 'proposal'; id: string; title: string }
  | { t: 'draft'; id: string }
  | { t: 'ways'; id: string }
  | { t: 'memory' }
  | { t: 'go'; /** Opened by the window as soon as the answer arrives. */ to: Act }
  | { t: 'ask'; text: string; options: Choice[] }
  | { t: 'do'; buttons: Button[] };

export const MEMORY_KINDS = { preference: 'What you prefer', constraint: 'A limit you set', rejected: 'Decided against', decision: 'Decided', question: 'Still open', note: 'Note' } as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;
/** Blocks are kept in the database. A long list ends with the number of what is left out. */
export const cut = <T>(l: T[], n: number): { items: T[]; more?: number } => (l.length > n ? { items: l.slice(0, n), more: l.length - n } : { items: l });
export const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
