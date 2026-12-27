// A plan is data: which registered tools run, in which order, and what the result is worth when one of them fails.
// A step can only wait for steps above it, so a plan cannot contain a loop.
import { z } from 'zod';

export const CLASSES = {
  read: { name: 'Read', says: 'Looks at stored data.' }, research: { name: 'Research', says: 'Looks for documents. It may contact other sites.' }, calculation: { name: 'Calculated', says: 'Worked out from stored data. It may keep the result as evidence.' }, simulation: { name: 'Simulated', says: 'Worked out with a simplified model. It is no measurement.' },
  suggestion: { name: 'Suggested', says: 'A language model on this computer wrote it. Nobody has checked it.' }, proposal: { name: 'Proposed', says: 'Prepares a change. The design stays as it is until you decide.' }, approved: { name: 'Approved', says: 'Changes something, and only runs from a button that you press.' }, report: { name: 'Reported', says: 'Tells the owner how a task is going, or ends it. It never touches a design.' }, entry: { name: 'Entered as a suggestion', says: 'Writes an unapproved entry into the design, marked as made by an AI client. You approve or delete it.' },
} as const;
export type StepClass = keyof typeof CLASSES;
/** What one message may use at most. */
export const PLAN_MAX = 16; export const MODEL_CALLS = 6; export const AT_ONCE = 4; export const RUN_MS = 240_000; export const PARALLEL = 2;

const StepId = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
export const PlanStep = z.object({
  id: StepId, tool: z.string().regex(/^[a-z][a-z0-9_]{1,60}$/), title: z.string().min(1).max(160),
  /** Values, or { "$from": "step.path" } for something an earlier step found. */
  input: z.record(z.string(), z.unknown()).default({}), needs: z.array(StepId).max(PLAN_MAX).default([]),
  /** Without this step the whole answer is worth nothing. */
  essential: z.boolean().default(true), /** Shown in the conversation. Steps that only feed others stay in the list of steps. */ show: z.boolean().default(true),
}).strict();
export type PlanStep = z.infer<typeof PlanStep>;
export const Plan = z.object({ goal: z.string().min(1).max(200), steps: z.array(PlanStep).min(1).max(PLAN_MAX) }).strict().superRefine((p, c) => {
  const above = new Set<string>(); p.steps.forEach((s, i) => { if (above.has(s.id)) c.addIssue({ code: 'custom', message: `Step "${s.id}" appears twice`, path: ['steps', i, 'id'] }); for (const n of s.needs) if (!above.has(n)) c.addIssue({ code: 'custom', message: `Step "${s.id}" waits for "${n}", which does not come before it`, path: ['steps', i, 'needs'] });
    for (const f of links(s.input)) if (!s.needs.includes(f.split('.')[0]!)) c.addIssue({ code: 'custom', message: `Step "${s.id}" uses "${f}" without waiting for it`, path: ['steps', i, 'input'] }); above.add(s.id); });
});
export type Plan = z.infer<typeof Plan>;
export type PlanInput = z.input<typeof Plan>;

const link = (v: unknown): string | null => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && typeof (v as { $from?: unknown }).$from === 'string' ? (v as { $from: string }).$from : null);
function links(v: unknown): string[] { const l = link(v); if (l) return [l]; return v && typeof v === 'object' ? Object.values(v).flatMap(links) : []; }
/** Puts the results of earlier steps in place of the links. A path that leads nowhere is an error and never an empty value. */
export function fill(v: unknown, results: Map<string, unknown>): unknown {
  const l = link(v); if (l) { const [id, ...path] = l.split('.'); let x = results.get(id!); for (const k of path) x = x && typeof x === 'object' && Object.hasOwn(x, k) ? (x as Record<string, unknown>)[k] : undefined; if (x === undefined) throw new PlanError(`The step before did not give "${path.join('.') || id}".`); return x; }
  if (Array.isArray(v)) return v.map((x) => fill(x, results)); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, results)])); return v;
}
export class PlanError extends Error {}

export type StepState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped' | 'cancelled';
export type RunState = 'running' | 'done' | 'partial' | 'failed' | 'cancelled' | 'interrupted';
export interface StepRecord { id: string; tool: string; title: string; class: StepClass; state: StepState; /** What came out, or why nothing did. */ says: string; tries: number; ms: number; essential: boolean; tasks: string[]; evidence: string[] }
export const RUN_NAMES: Record<RunState, string> = { running: 'Working', done: 'Done', partial: 'Done in part', failed: 'Not done', cancelled: 'Cancelled', interrupted: 'Interrupted' };
/** What a finished run may be called. A failed essential step is never talked away. */
export function outcome(steps: Pick<StepRecord, 'state' | 'essential'>[], cancelled: boolean): RunState {
  if (cancelled) return 'cancelled'; if (steps.some((s) => s.essential && s.state !== 'done')) return 'failed'; return steps.every((s) => s.state === 'done') ? 'done' : 'partial';
}
