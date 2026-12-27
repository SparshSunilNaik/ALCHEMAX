// What every tool promises, in one place: what it takes and gives, whom it may touch, how long it may run and what is different afterwards.
// The page of the documentation, the view in the app and the limits of a call all come from here, so they cannot say different things.
import { z } from 'zod';
import { CLASSES, type StepClass } from '../core/plan.ts';
import type { Scope } from '../core/session.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { RULES } from './permit.ts';
import { Registry, type Entry } from './registry.ts';

/** Goes up when a tool starts to mean something else. Adding an optional field does not count. */
export const CONTRACT = 1;
export const REACH = { project: 'One project', projects: 'The list of projects. In a task only its own', library: 'The library of parts', owned: 'What the owner has', research: 'Research', task: 'The task of this connection', none: 'Nothing that is stored' } as const;
export type Reach = keyof typeof REACH;
export const REVISIONS = { now: 'Uses the design as it is now', seen: 'In a task, refused when the design has changed since it was read. Deciding about it is refused as well when the design has changed', none: 'Does not depend on a design' } as const;
export interface Contract {
  id: string; version: number; title: string; purpose: string; input: unknown; output: unknown; class: StepClass; /** What the owner has switched on for clients. */ grant: Entry['grant'];
  /** Whether a task may use it, and what the owner has to allow for that. */ task: 'always' | keyof Scope | 'never'; reach: Reach; revision: keyof typeof REVISIONS; effects: string; evidence: string | null; onError: string;
  timeoutMs: number; retries: number; /** Longest answer in characters. */ answer: number; costs: Record<string, number>; clients: boolean; plans: boolean;
}
export const ANSWER = { task: 60_000, free: 100_000 } as const;
const schema = (s: z.ZodType, io: 'input' | 'output') => { const { $schema: _, ...j } = z.toJSONSchema(s, { io, unrepresentable: 'any' }) as Record<string, unknown>; return j; };
const reachOf = (e: Entry): Reach => (e.name.startsWith('task_') ? 'task' : e.name === 'project_list' || e.name === 'project_create' ? 'projects' : 'project' in e.input.shape ? 'project' : e.name.startsWith('owned_') ? 'owned' : e.class === 'research' || e.name.startsWith('research_') ? 'research' : e.name === 'evidence_inspect' ? 'project' : /^(component|simulation)_/.test(e.name) ? 'library' : 'none');
export function contractOf(e: Entry): Contract {
  const r = e.mcp && Object.hasOwn(RULES, e.name) ? RULES[e.name]! : null; const reach = reachOf(e);
  return { id: e.name, version: CONTRACT, title: e.title, purpose: e.purpose, input: schema(e.input, 'input'), output: schema(e.output, 'output'), class: e.class, grant: e.grant, task: e.name.startsWith('task_') ? 'always' : r ? r.scope ?? 'always' : 'never', reach, revision: r?.fresh ? 'seen' : reach === 'project' ? 'now' : 'none',
    effects: e.effects, evidence: e.evidence, onError: e.onError, timeoutMs: e.timeoutMs, retries: e.retries, answer: r ? ANSWER.task : ANSWER.free, costs: r ? { calls: 1, ...r.costs } : {}, clients: e.mcp, plans: e.inPlans };
}
const ALL = new Map(new Registry().list().map((e) => [e.name, e] as const));
/** Only the tools that clients can use. */
export const contracts = (): Contract[] => [...ALL.values()].map(contractOf);
export const timeOf = (tool: string): number => ALL.get(tool)?.timeoutMs ?? 10_000;

/** Runs one tool for a client and stops waiting at its time limit. Jobs that it has started, and the programs of those jobs, end with it. */
export async function bounded<T>(e: Engine, tool: string, o: { signal?: AbortSignal | undefined; /** Said when it is stopped from outside. */ stopped?: string; /** Looked at a few times a second, because another program can end the work too. */ over?: () => boolean; /** Who asked, as the owner sees it at the engineers. */ by?: { provider: string; session: string | null } | undefined }, work: () => T | Promise<T>): Promise<T> {
  const x = ALL.get(tool); const ms = timeOf(tool); const stop = new AbortController(); let why = o.stopped ?? 'The program that asked has called it off.'; const off = () => stop.abort(); if (o.signal?.aborted) off(); else o.signal?.addEventListener('abort', off, { once: true });
  const clock = setTimeout(() => { why = `${x?.title ?? tool} took longer than ${Math.round(ms / 1000)} seconds and was stopped.`; stop.abort(); }, ms); const watch = o.over ? setInterval(() => { let gone = true; try { gone = o.over!(); } catch { /* it does not exist any more */ } if (gone) stop.abort(); }, 400) : null;
  try { return await e.within({ signal: stop.signal, job: () => undefined, by: { provider: o.by?.provider ?? 'mcp', session: o.by?.session ?? null, tool } }, () => Promise.race([Promise.resolve().then(work), new Promise<never>((_, no) => { const end = () => no(new UserError(why, 409)); if (stop.signal.aborted) end(); else stop.signal.addEventListener('abort', end, { once: true }); })])); }
  finally { clearTimeout(clock); if (watch) clearInterval(watch); o.signal?.removeEventListener('abort', off); }
}

const cell = (s: string) => s.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim(); const secs = (ms: number) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`);
const fields = (j: unknown): string => { const x = j as { properties?: Record<string, { type?: string; enum?: unknown[]; anyOf?: unknown[] }>; required?: string[] }; const l = Object.entries(x.properties ?? {}).map(([k, v]) => `\`${k}\`${x.required?.includes(k) ? '' : '?'} ${v.enum ? 'one of a list' : v.type ?? 'several forms'}`); return l.length ? l.join(', ') : 'nothing'; };
/** The page docs/TOOLS.md. A test compares it. */
export function toolsPage(): string {
  const l = contracts(); const groups = (Object.keys(CLASSES) as StepClass[]).filter((c) => l.some((x) => x.class === c));
  return `# The tools and what they promise\n\nWritten by \`npm run contracts\` from the program itself. Contract version ${CONTRACT}, ${l.length} tools for AI clients.\n\nEvery call goes through the same checks: the tool has to be in this list, its input has to fit exactly, unknown fields are refused, every text and list has a longest size, no input is ever run as a command, and a file name only counts inside the folder of its project. An answer that is too long is cut and says so. When a call is stopped, the programs that it has started are stopped too. Only a build that a client has started goes on when the client stops waiting, up to its own limit.\n\nIn a task there are more rules: only one project, only what the owner has allowed, every call is counted, and a proposal needs the design to have been read as it is now. No tool can accept a proposal, tick a check, confirm a reading, write to a board or open a port.\n\n${groups.map((c) => `## ${CLASSES[c].name}\n\n${CLASSES[c].says}\n\n| Tool | Takes | Reaches | In a task | Afterwards | Leaves as evidence | Longest |\n| --- | --- | --- | --- | --- | --- | --- |\n${l.filter((x) => x.class === c).map((x) => `| \`${x.id}\`<br>${cell(x.title)} | ${cell(fields(x.input))} | ${REACH[x.reach]} | ${x.task === 'always' ? 'Yes' : x.task === 'never' ? 'No' : `If "${{ propose: 'Propose changes', calculate: 'Calculate and check', owned: 'See your parts', research: 'Look up parts' }[x.task]}" is on`}${x.costs.proposals ? ', counts as a proposal' : x.costs.research ? ', counts as a search' : x.costs.artifacts ? ', counts as a stored result' : ''} | ${cell(x.effects)} | ${cell(x.evidence ?? 'None')} | ${secs(x.timeoutMs)} |`).join('\n')}`).join('\n\n')}\n\n## When something goes wrong\n\nA refused or failed call says why in one sentence and changes nothing, unless the table says otherwise. Nothing is tried again on its own except \`research_search\`, once. The full form of inputs and answers is in the app under **Intelligence**, **Tools**, and at \`/api/contracts\`.\n`;
}
