// What a client in another program can do with the task that the owner gave it: read it, report, ask, and hand in a result.
import { BUDGETS, COUNTED, type SessionRow } from '../core/session.ts';
import { contextText, packContext, redact } from './context.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { allowed } from './permit.ts';

/** Clients give up on a tool after a minute, so a wait is shorter than that. */
const WAIT = 45_000;
export const TASK_TOOLS = ['task_context', 'task_progress', 'task_ask', 'task_finish'] as const;
export const left = (x: SessionRow) => ({ ...Object.fromEntries(COUNTED.map((k) => [BUDGETS[k].label, x.budget[k] - x.used[k]])), [BUDGETS.minutes.label]: x.until ? Math.max(0, Math.round((Date.parse(x.until) - Date.now()) / 60_000)) : x.budget.minutes });
export const TASK_RULES = ['Work only on this request and only with the tools listed here.', 'A change is a proposal. The owner decides about each item, and you cannot accept anything.', 'Never fill in a rating, a pin or a reading from memory. Say that it is unknown.', 'Keep calculations, statements from documents and your own opinion apart.', 'If something important is unclear, use task_ask. Report with task_finish when you are done, also when you could not do it.'];

/** The task and the part of the project that matters for it. */
export function readTask(e: Engine, id: string, o: { focus?: string | undefined; room?: number | undefined; /** Plain text and only what is needed, for a model that can read little at once. */ short?: boolean } = {}) {
  const x = e.sessions.spend(id, { calls: 1 }); e.sessions.here(id); const free = x.budget.context - x.used.context; if (free < 1500) throw new UserError('The limit is reached: this session has read as much as it may. Finish with what you have.', 429);
  const pack = (room: number) => packContext(e, { projectId: x.projectId, request: `${x.request} ${o.focus ?? ''}`, scope: x.scope, threadId: x.threadId, room }); let room = Math.min(o.room ?? 12_000, free); let c = pack(room); const y = x;
  const said = e.sessions.lines(id).filter((l) => l.kind === 'ask' || l.kind === 'answer').slice(-8).map((l) => ({ [l.kind === 'ask' ? 'you asked' : 'the owner answered']: redact(l.text) }));
  const whole = () => (o.short ? { request: redact(x.request), project: c.projectId, rules: 'Use only these facts and the tools. "unknown" stays unknown. A change is a proposal.', facts: contextText(c), ...(said.length ? { questions: said } : {}) } : { request: redact(x.request), project: c.projectId, version: c.version, ...(said.length ? { questions: said } : {}), yourProposals: y.proposals, rules: TASK_RULES, tools: [...TASK_TOOLS, ...allowed(x.scope)], left: left(y), note: c.note, context: c.sections.map((s) => ({ about: s.title, lines: s.lines.map((l) => ({ ...l })), ...(s.more ? { leftOut: s.more } : {}) })), notIncluded: c.leftOut });
  // What counts is the whole text that is handed over. It is made shorter until it fits into what is left.
  let r = whole(); const size = () => JSON.stringify(r, null, 1).length; for (let i = 0; i < 6 && size() > free && room > 1000; i++) { room = Math.max(1000, Math.floor(room * Math.min(0.8, free / size()))); c = pack(room); r = whole(); }
  if (size() > free) throw new UserError('The limit is reached: what this session may still read is less than the shortest version of the task. Finish with what you have.', 429);
  e.sessions.spend(id, { context: size() }); e.sessions.saw(id, c.version); e.sessions.log(id, 'call', 'Read the task and what matters for it', { tool: 'task_context' }); return r;
}
export function progress(e: Engine, id: string, text: string) { const x = e.sessions.spend(id, { calls: 1 }); e.sessions.here(id); e.sessions.log(id, 'note', redact(text)); return { noted: true, left: left(x) }; }
/** Puts a question to the owner and waits a while. Without a question it only goes on waiting. */
export async function askOwner(e: Engine, id: string, question: string | undefined, options: string[], signal?: AbortSignal) {
  const s = e.sessions; s.here(id); const now = s.get(id); if (question) { s.spend(id, { calls: 1 }); s.ask(id, redact(question), options.map(redact)); } else if (now.state !== 'asking') { const l = s.lines(id).filter((q) => q.kind === 'answer').at(-1); if (l && now.state === 'active') return { answered: true, answer: redact(l.text) }; throw new UserError('Nothing has been asked. Give a question.'); }
  const end = Date.now() + WAIT; for (;;) {
    const x = s.get(id); if (x.state === 'active') return { answered: true, answer: redact(s.lines(id).filter((l) => l.kind === 'answer').at(-1)?.text ?? '') }; if (x.state !== 'asking' && x.state !== 'paused') throw new UserError(`This session is over: ${x.says}`, 409);
    if (Date.now() > end || signal?.aborted) return { answered: false, note: 'The owner has not answered yet. Call task_ask again without a question to go on waiting. The clock of the task stands still meanwhile.' }; await new Promise((r) => setTimeout(r, 400));
  }
}
export function finishTask(e: Engine, id: string, a: { summary: string; open: string[]; done: boolean }) { e.sessions.spend(id, {}); const t = redact(a.summary); const x = a.done ? e.sessions.finish(id, t, a.open.map(redact)) : e.sessions.move(id, 'failed', `It could not do it: ${t}`.slice(0, 600), 'mcp', null, { result: { summary: t, open: a.open.map(redact) } }); return { state: x.state, proposals: x.proposals, note: 'The owner sees this now. No more tools can be used for this task.' }; }
