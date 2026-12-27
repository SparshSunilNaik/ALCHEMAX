// A session is one piece of work that one provider does for one project: what was asked, what it may do, how much of that is used up, and what came out.
// Whoever does the work, the states and the limits are the same. A session gives nobody more rights than are written in it.
import { z } from 'zod';

export const SESSION_STATES = {
  ready: ['pending', 'Waiting to be started'], active: ['running', 'Working'], paused: ['pending', 'Paused by you'], asking: ['warning', 'Waiting for your answer'],
  done: ['pass', 'Finished'], failed: ['fail', 'Failed'], cancelled: ['cancelled', 'Stopped by you'], expired: ['skipped', 'Ran out of time'], interrupted: ['fail', 'Interrupted'],
} as const satisfies Record<string, readonly [string, string]>;
export type SessionState = keyof typeof SESSION_STATES;
/** What may follow on what. A finished session never starts again, so an old permission cannot come back to life. */
export const NEXT: Record<SessionState, SessionState[]> = {
  ready: ['active', 'failed', 'cancelled', 'expired', 'interrupted'], active: ['paused', 'asking', 'done', 'failed', 'cancelled', 'expired', 'interrupted'], paused: ['active', 'asking', 'cancelled', 'expired', 'interrupted'], asking: ['active', 'paused', 'cancelled', 'expired', 'interrupted', 'failed'],
  done: [], failed: [], cancelled: [], expired: [], interrupted: [],
};
export const OPEN: SessionState[] = (Object.keys(NEXT) as SessionState[]).filter((s) => NEXT[s].length > 0);
export const isOpen = (s: SessionState) => NEXT[s].length > 0;

/** What a session may do besides reading its own project. Everything that is not here is refused. */
export const SCOPES = {
  propose: ['Propose changes', 'They wait until you accept them'], calculate: ['Calculate and check', 'Results are stored as evidence with their level'],
  owned: ['See your parts', 'Names, quantity and condition, without places and prices'], research: ['Look up parts', 'It may search the copied lists and the web with its own search, and hand in what it found. That stays unchecked until you look at it'],
} as const;
export const Scope = z.object({ propose: z.boolean().default(true), calculate: z.boolean().default(true), owned: z.boolean().default(false), research: z.boolean().default(false) }).strict();
export type Scope = z.infer<typeof Scope>;

/** Limits that nobody can get around by asking again. */
export const BUDGETS = {
  calls: { label: 'Tool calls', def: 40, max: 200 }, steps: { label: 'Steps of a local model', def: 12, max: 40 }, minutes: { label: 'Minutes of work', def: 30, max: 240 }, retries: { label: 'Second attempts', def: 2, max: 10 },
  research: { label: 'Searches', def: 5, max: 30 }, context: { label: 'Characters it may read', def: 200_000, max: 2_000_000 }, artifacts: { label: 'Stored results', def: 10, max: 50 }, proposals: { label: 'Proposals', def: 3, max: 10 },
} as const;
export type Limit = keyof typeof BUDGETS; export const LIMIT_KEYS = Object.keys(BUDGETS) as Limit[];
/** Time is measured by the clock, the others are counted. */
export type Counted = Exclude<Limit, 'minutes'>; export const COUNTED = LIMIT_KEYS.filter((k): k is Counted => k !== 'minutes');
export const Budget = z.object(Object.fromEntries(LIMIT_KEYS.map((k) => [k, z.number().int().min(k === 'minutes' || k === 'calls' ? 1 : 0).max(BUDGETS[k].max).default(BUDGETS[k].def)])) as { [K in Limit]: z.ZodDefault<z.ZodNumber> }).strict();
export type Budget = z.infer<typeof Budget>;
export type Used = Record<Counted, number>;

export const LOG_KINDS = ['state', 'call', 'note', 'ask', 'answer', 'proposal', 'evidence', 'refused'] as const;
export interface SessionLine { seq: number; at: string; kind: (typeof LOG_KINDS)[number]; tool: string | null; ok: boolean; text: string; ref: string | null; ms: number | null }
export interface SessionRow {
  id: string; projectId: string; threadId: string | null; provider: string; model: string | null; title: string; request: string; scope: Scope; budget: Budget; used: Used; state: SessionState; /** Why it is in this state, in one sentence. */ says: string;
  /** Version of the design when it was made, and the one the provider has read last. */ baseVersion: number; seenVersion: number | null; /** What it said about itself when it connected. Only a claim. */ client: string | null; /** Is that program connected right now? */ connected: boolean; question: { text: string; options: string[] } | null; result: { summary: string; open: string[] } | null;
  created: string; started: string | null; /** The work has to end by then. */ until: string | null; finished: string | null; proposals: string[];
}
