// The one list of tools a plan may call. Whatever is not in here cannot be called, by a rule or by a model.
import { InspectOut, InterfaceOut, PrepareOut, RailsOut } from '../mcp/circuit.ts';
import { z } from 'zod';
import type { TaskKind } from '../core/events.ts';
import type { StepClass } from '../core/plan.ts';
import { MCP_TOOLS, type Extra, type Grant, type Tool } from '../mcp/tools.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import type { Block } from '../core/talk.ts';

export interface CallCtx { engine: Engine; extra: Extra; /** The only project this call may touch. */ projectId: string | null; signal: AbortSignal; threadId: string | null }
export interface Entry {
  name: string; title: string; purpose: string; input: z.ZodObject; output: z.ZodType;
  /** What has to be there before it can run. */
  needs: ('project' | 'model' | 'network')[];
  class: StepClass; grant: Grant; /** What is different afterwards. */ effects: string; /** What it leaves as proof. */ evidence: string | null; /** What happens when it fails. */ onError: string;
  timeoutMs: number; /** Extra attempts. Only for work that is safe to repeat. */ retries: number;
  /** The kind of job it runs as, so that the right engineer does it. Plain reading is no job, and tools that start jobs themselves leave it out. A tool that answers several kinds of question says for each one whose work it is. */ job: TaskKind | ((a: Record<string, unknown>) => TaskKind) | null;
  /** May a plan call it, or is it only there for AI clients? */ inPlans: boolean; /** Offered to AI clients as well. */ mcp: boolean;
  run: (c: CallCtx, input: never) => unknown | Promise<unknown>;
  /** Turns the result into something to look at. */ present?: (result: never, c: CallCtx, input: unknown) => Block[];
}
export const Loose = z.union([z.looseObject({}), z.array(z.unknown())]);
const Job = z.looseObject({ status: z.enum(['succeeded', 'failed', 'cancelled', 'queued', 'running']), summary: z.string().nullable() });
type Meta = Partial<Omit<Entry, 'name' | 'title' | 'purpose' | 'input' | 'grant' | 'mcp' | 'run'>>;
const UNCHANGED = 'Nothing.'; const READS: Meta = { class: 'read', effects: UNCHANGED, timeoutMs: 10_000, inPlans: true };
/** Writes straight into a design as an unapproved suggestion. That was made for AI clients. A conversation goes through a proposal instead. */
const EDITS: Meta = { class: 'entry', effects: 'Writes an unapproved suggestion into the design.', timeoutMs: 10_000, inPlans: false };
const META: Record<string, Meta> = {
  project_create: { ...EDITS, effects: 'Creates an empty project.' }, requirements_update: EDITS, component_add_to_project: EDITS, datasheet_reference_add: EDITS, wiring_connect: EDITS, enclosure_generate: EDITS, test_plan_generate: EDITS,
  firmware_project_create: { ...EDITS, effects: 'Writes firmware files. Existing files stay.' }, firmware_file_write: { ...EDITS, effects: 'Writes one firmware file.' }, hardware_measurement_record: { ...EDITS, effects: 'Stores a reading that the owner has to confirm.' }, project_revision_create: { ...EDITS, effects: 'Stores a revision.' },
  power_budget_calculate: { class: 'calculation', effects: 'Stores the budget as evidence.', evidence: 'Power budget, calculated', timeoutMs: 20_000, output: Job, inPlans: true }, validation_run: { class: 'calculation', effects: 'Stores the report as evidence.', evidence: 'Electrical rule check', timeoutMs: 20_000, output: Job, inPlans: true },
  simulation_run: { class: 'simulation', effects: 'Stores the result as evidence.', evidence: 'Simulation of an idealised circuit', timeoutMs: 60_000, output: Job, inPlans: true }, circuit_simulate: { class: 'simulation', effects: 'Stores the result as evidence.', evidence: 'Circuit simulation', timeoutMs: 60_000, output: Job, inPlans: false },
  circuit_inspect: { ...READS, class: 'calculation', output: InspectOut }, power_rails_inspect: { ...READS, class: 'calculation', output: RailsOut }, interface_check: { ...READS, class: 'calculation', output: InterfaceOut }, wiring_simulation_prepare: { ...READS, class: 'calculation', output: PrepareOut },
  wiring_simulation_run: { class: 'simulation', effects: 'Stores the result as evidence.', evidence: 'Circuit simulation', timeoutMs: 60_000, output: Job, inPlans: false },
  schematic_generate: { class: 'calculation', effects: 'Writes a schematic file.', evidence: 'Generated file', timeoutMs: 60_000, inPlans: false }, enclosure_export: { class: 'calculation', effects: 'Writes model files.', evidence: 'Geometry export', timeoutMs: 150_000, inPlans: false },
  firmware_build: { class: 'approved', effects: 'Runs a build tool, which can run code from the project.', evidence: 'Report of the tool', timeoutMs: 930_000, inPlans: false }, schematic_check: { class: 'approved', effects: 'Runs KiCad.', evidence: 'Report of KiCad', timeoutMs: 200_000, inPlans: false }, pcb_check: { class: 'approved', effects: 'Runs KiCad.', evidence: 'Report of KiCad', timeoutMs: 200_000, inPlans: false },
  invention_draft: { class: 'proposal', effects: UNCHANGED, timeoutMs: 15_000, output: z.looseObject({ doc: z.looseObject({ name: z.string() }) }), inPlans: false },
  proposal_create: { class: 'proposal', effects: 'Stores a proposal that waits for a decision.', timeoutMs: 10_000, inPlans: false }, replacement_propose: { class: 'proposal', effects: 'Stores a proposal that waits for a decision.', timeoutMs: 20_000, output: z.looseObject({ status: z.string(), proposalId: z.string() }), inPlans: true },
  research_search: { class: 'research', effects: 'May fetch the public product lists of makers. The words stay on this computer.', needs: ['network'], timeoutMs: 90_000, retries: 1, output: z.looseObject({ results: z.array(z.looseObject({ title: z.string(), url: z.string() })) }), inPlans: true, onError: 'The library and the lists that are already here still answer.' },
  research_document_add: { class: 'research', effects: 'Opens one page and stores its statements for review.', needs: ['network'], timeoutMs: 90_000, inPlans: false },
  evidence_submit: { class: 'research', effects: 'Stores a quote with its source as not checked. Opens the source only when it is on a list of a maker or shop.', evidence: 'A quote with its source, never a specification', needs: ['network'], timeoutMs: 90_000, inPlans: false },
  // Only for clients that work on a task.
  task_open: { class: 'report', effects: 'Ties the connection to one task.', inPlans: false }, task_context: { class: 'read', effects: 'Counts as read.', inPlans: false }, task_progress: { class: 'report', effects: 'Adds a line to the log of the task.', inPlans: false }, task_ask: { class: 'report', effects: 'Shows the owner a question.', timeoutMs: 50_000, inPlans: false }, task_finish: { class: 'report', effects: 'Ends the task.', inPlans: false },
  // Ids of evidence are not bound to a project, so a plan does not get to use them.
  evidence_inspect: { ...READS, inPlans: false }, research_inspect: { ...READS, inPlans: false }, project_list: { ...READS, inPlans: false },
  component_compare: { ...READS, output: z.looseObject({ parts: z.array(z.looseObject({ id: z.string(), name: z.string() })), ratings: z.record(z.string(), z.record(z.string(), z.string())) }) },
  project_next_steps: { ...READS, class: 'calculation', output: z.looseObject({ blockers: z.array(z.string()), areas: z.array(z.looseObject({ title: z.string(), state: z.string(), says: z.string() })), next: z.array(z.looseObject({ title: z.string(), why: z.string() })) }) },
  missing_parts_inspect: { ...READS, output: z.looseObject({ parts: z.array(z.looseObject({ ref: z.string(), name: z.string(), state: z.string() })), couldStandIn: z.array(z.unknown()) }) },
  replacement_inspect: { ...READS, class: 'calculation', job: 'change.review', output: z.looseObject({ counts: z.record(z.string(), z.number()), rows: z.array(z.looseObject({ title: z.string(), verdict: z.string() })) }) },
  revision_compare: { ...READS, class: 'calculation', output: z.looseObject({ changes: z.array(z.unknown()), findings: z.looseObject({}) }) }, owned_inspect: { ...READS, output: z.looseObject({ parts: z.array(z.looseObject({ name: z.string(), free: z.number() })) }) },
};
const fromMcp = (t: Tool): Entry => {
  /* A tool of a workbench says itself what it is. */ const own = (t as Tool & { meta?: Meta }).meta; const m = META[t.name] ?? (own ? { ...own, inPlans: false } : t.grant === 'read' ? READS : EDITS);
  return { name: t.name, title: t.title, purpose: t.description, input: t.input, output: m.output ?? Loose, needs: [...('project' in t.input.shape && !t.input.shape.project!.safeParse(undefined).success ? ['project' as const] : []), ...(m.needs ?? [])], class: m.class ?? 'read', grant: t.grant, effects: m.effects ?? UNCHANGED, evidence: m.evidence ?? null, onError: m.onError ?? 'It says what went wrong. Nothing is changed.', timeoutMs: m.timeoutMs ?? 10_000, retries: m.retries ?? 0, job: m.job ?? null, inPlans: m.inPlans ?? false, mcp: true, run: (c, a) => t.run(c.engine, a, c.extra) };
};

export class Registry {
  private map = new Map<string, Entry>();
  constructor(more: Entry[] = []) { for (const e of [...MCP_TOOLS.map(fromMcp), ...more]) this.add(e); }
  add(e: Entry) { if (this.map.has(e.name)) throw new Error(`The tool ${e.name} is registered twice`); this.map.set(e.name, e); }
  list(): Entry[] { return [...this.map.values()]; }
  has(name: string) { return this.map.has(name); }
  /** For plans. A tool that changes a design or runs foreign code is refused here, whoever wrote the plan. */
  forPlan(name: string, /** A search outside that the owner has just confirmed with a button. */ pressed: string | null = null): Entry { const e = this.map.get(name); if (!e) throw new UserError(`There is no tool "${name.slice(0, 60)}".`); if (pressed === name && e.class === 'research' && !e.mcp) return e; if (!e.inPlans || e.class === 'approved' || e.class === 'entry' || e.grant === 'run') throw new UserError(`"${e.title}" only runs when you start it yourself.`, 403); return e; }
  /** Checks the input, keeps the call inside its project, and checks what comes back. */
  async call(name: string, c: CallCtx, input: unknown, pressed: string | null = null): Promise<unknown> {
    const e = this.forPlan(name, pressed); const v = e.input.safeParse(input); if (!v.success) { const i = v.error.issues[0]!; throw new UserError(`${e.title} got something it cannot use: ${i.message}${i.path.length ? ` (${i.path.join('.')})` : ''}`); }
    const want = (v.data as { project?: unknown }).project; if (want !== undefined && want !== c.projectId) throw new UserError('A plan may only touch the project it was made for.', 403); if (e.needs.includes('project') && !c.projectId) throw new UserError('Open a project first.');
    const r = await e.run(c, v.data as never); const o = e.output.safeParse(r); if (!o.success) throw new UserError(`${e.title} gave an answer that does not have the expected form, so it was not used.`); return o.data;
  }
}
