// Runs a plan. Every limit is here: number of steps, time per step, time for all of it, attempts, and what may run at once.
import { TASK_KINDS } from '../core/events.ts';
import { AT_ONCE, fill, outcome, PARALLEL, Plan, PlanError, RUN_MS, type PlanInput, type RunState, type StepRecord } from '../core/plan.ts';
import type { Block } from '../core/talk.ts';
import type { Extra } from '../mcp/tools.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { Registry, type CallCtx, type Entry } from './registry.ts';
import { newId } from './store.ts';

export interface RunRow { id: string; threadId: string | null; projectId: string | null; goal: string; status: RunState; says: string; steps: StepRecord[]; docVersion: number | null; created: string; finished: string | null }
export interface RunResult { run: RunRow; results: Map<string, unknown>; blocks: { step: string; blocks: Block[] }[] }
export interface RunOptions { projectId: string | null; threadId?: string | null; extra: Extra; signal?: AbortSignal; onChange?: (r: RunRow, /** Results of the steps that are done, in order. */ done: RunResult['blocks']) => void; totalMs?: number; pressed?: string }
const now = () => new Date().toISOString(); const clean = (e: unknown) => (e instanceof UserError || e instanceof PlanError ? e.message : 'ALCHEMAX hit an internal error in this step.');

const stepsOf = (text: string): StepRecord[] => { try { const l = JSON.parse(text) as unknown; return Array.isArray(l) ? l.filter((x): x is StepRecord => !!x && typeof x === 'object') : []; } catch { return []; } };
export class Orchestrator {
  readonly engine: Engine; readonly registry: Registry; private live = new Map<string, AbortController>();
  constructor(engine: Engine, registry: Registry) { this.engine = engine; this.registry = registry; }
  private row(r: Record<string, unknown>): RunRow { return { id: r.id, threadId: r.thread_id, projectId: r.project_id, goal: r.goal, status: r.status, says: r.says, steps: stepsOf(r.steps as string), docVersion: r.doc_version, created: r.created, finished: r.finished } as RunRow; }
  get(id: string): RunRow { const r = this.engine.store.db.get<Record<string, unknown>>('SELECT * FROM runs WHERE id=?', id); if (!r) throw new UserError('That workflow does not exist', 404); return this.row(r); }
  forThread(threadId: string, limit = 60): RunRow[] { return this.engine.store.db.all<Record<string, unknown>>('SELECT * FROM runs WHERE thread_id=? ORDER BY created DESC, rowid DESC LIMIT ?', threadId, limit).map((r) => this.row(r)); }
  /** What was still open when ALCHEMAX stopped did not finish. */
  recover() { for (const r of this.engine.store.db.all<{ id: string; pid: number; steps: string }>("SELECT id,pid,steps FROM runs WHERE status='running'")) { let alive = false; try { process.kill(r.pid, 0); alive = r.pid !== process.pid; } catch (e) { alive = (e as NodeJS.ErrnoException).code === 'EPERM'; } if (alive || this.live.has(r.id)) continue; const steps = stepsOf(r.steps).map((s) => (s.state === 'running' || s.state === 'waiting' ? { ...s, state: 'cancelled' as const, says: 'ALCHEMAX stopped before this was done.' } : s)); this.engine.store.db.run("UPDATE runs SET status='interrupted', says=?, steps=?, finished=? WHERE id=?", 'ALCHEMAX stopped while this was running. Nothing was concluded. Ask again to repeat it.', JSON.stringify(steps), now(), r.id); } }
  cancel(id: string): RunRow { this.live.get(id)?.abort(); return this.get(id); }
  get busy() { return this.live.size; }
  close() { for (const a of this.live.values()) a.abort(); }

  /** Real work becomes a job, so that it is in the log and the engineer whose work it is does it. The log gets the kind of work and never a word of the conversation. */
  private async work(e: Entry, projectId: string | null, input: Record<string, unknown>, call: () => Promise<unknown>): Promise<unknown> {
    if (!e.job || !this.engine.free) return call(); const kind = typeof e.job === 'function' ? e.job(input) : e.job; let out: { v: unknown } | { err: unknown } | null = null;
    const t = await this.engine.task(kind, { projectId, title: TASK_KINDS[kind].label }, async () => { try { out = { v: await call() }; return { ok: true, summary: 'Done. Nothing was changed.' }; } catch (err) { out = { err }; return { ok: false, summary: 'It could not be worked out. The conversation says why.' }; } });
    const r = out as { v: unknown } | { err: unknown } | null; if (!r) throw new UserError(t.summary ?? 'Cancelled.'); if ('err' in r) throw r.err; return r.v;
  }
  async run(raw: PlanInput, o: RunOptions): Promise<RunResult> {
    const p = Plan.safeParse(raw); if (!p.success) throw new UserError(`This plan cannot run: ${p.error.issues[0]!.message}`); const plan = p.data; const { store } = this.engine;
    const entries = new Map<string, Entry>(plan.steps.map((s) => [s.id, this.registry.forPlan(s.tool, o.pressed ?? null)])); if (this.live.size >= AT_ONCE) throw new UserError('Four requests are already being worked on. Wait for one or cancel it.', 429);
    const project = o.projectId ? store.project(o.projectId) : null; const id = newId('run'); const steps: StepRecord[] = plan.steps.map((s) => ({ id: s.id, tool: s.tool, title: s.title, class: entries.get(s.id)!.class, state: 'waiting', says: '', tries: 0, ms: 0, essential: s.essential, tasks: [], evidence: [] }));
    const row: RunRow = { id, threadId: o.threadId ?? null, projectId: project?.id ?? null, goal: plan.goal, status: 'running', says: '', steps, docVersion: project?.version ?? null, created: now(), finished: null };
    store.db.run('INSERT INTO runs(id,thread_id,project_id,goal,status,steps,doc_version,pid,created) VALUES(?,?,?,?,?,?,?,?,?)', id, row.threadId, row.projectId, row.goal, 'running', JSON.stringify(steps), row.docVersion, process.pid, row.created);
    const blocks: RunResult['blocks'] = []; const order = new Map(plan.steps.map((s, i) => [s.id, i])); const sorted = () => [...blocks].sort((a, b) => order.get(a.step)! - order.get(b.step)!);
    const save = () => { store.db.run('UPDATE runs SET status=?, says=?, steps=?, finished=? WHERE id=?', row.status, row.says, JSON.stringify(steps), row.finished, id); try { o.onChange?.(structuredClone(row), sorted()); } catch { /* somebody watching must not stop the work */ } };
    const stop = new AbortController(); this.live.set(id, stop); let late = false; const clock = setTimeout(() => { late = true; stop.abort(); }, o.totalMs ?? RUN_MS); const outer = () => stop.abort(); if (o.signal?.aborted) outer(); else o.signal?.addEventListener('abort', outer, { once: true });
    const results = new Map<string, unknown>(); const rec = (sid: string) => steps.find((s) => s.id === sid)!;

    const one = async (sid: string) => {
      const s = plan.steps.find((x) => x.id === sid)!; const r = rec(sid); const e = entries.get(sid)!; const t0 = performance.now(); r.state = 'running'; save();
      for (;;) {
        r.tries++; const limit = new AbortController(); const timer = setTimeout(() => limit.abort(), e.timeoutMs); const signal = AbortSignal.any([stop.signal, limit.signal]);
        try {
          const input = fill(s.input, results); const c: CallCtx = { engine: this.engine, extra: o.extra, projectId: row.projectId, signal, threadId: row.threadId }; let end: (() => void) | undefined;
          // The race makes sure that a tool that ignores the signal cannot hold up the answer.
          const work = this.engine.within({ signal, job: (t) => { r.tasks.push(t); }, by: { provider: null, session: null, tool: s.tool } }, () => this.work(e, row.projectId, input as Record<string, unknown>, () => this.registry.call(s.tool, c, input, o.pressed ?? null))); work.catch(() => undefined);
          const v = await Promise.race([work, new Promise<never>((_, no) => { end = () => no(new UserError(stop.signal.aborted ? 'Cancelled.' : `It took longer than ${Math.round(e.timeoutMs / 1000)} seconds and was stopped.`)); if (signal.aborted) end(); else signal.addEventListener('abort', end, { once: true }); })]).finally(() => { if (end) signal.removeEventListener('abort', end); });
          const j = v as { status?: string; summary?: string | null; evidenceId?: string | null }; if (typeof j?.evidenceId === 'string') r.evidence.push(j.evidenceId); if (j?.status === 'cancelled') throw new UserError(j.summary ?? 'Cancelled.');
          // A finished check that found errors is a result. A job without any result is not.
          if (j?.status === 'failed' && !j.evidenceId) throw new UserError(j.summary ?? 'It did not work.');
          results.set(sid, v); r.state = 'done'; r.says = typeof j?.summary === 'string' ? j.summary : ''; if (s.show && e.present) blocks.push({ step: sid, blocks: e.present(v as never, c, input) }); break;
        } catch (err) {
          if (!(err instanceof UserError || err instanceof PlanError)) console.error(err); r.says = clean(err).slice(0, 400); if (stop.signal.aborted) { r.state = 'cancelled'; r.says = late ? 'The time for this request was used up.' : 'Cancelled.'; break; } if (r.tries <= e.retries) continue; r.state = 'failed'; break;
        } finally { clearTimeout(timer); }
      }
      r.ms = Math.round(performance.now() - t0); save();
    };
    try {
      save(); const going = new Map<string, Promise<void>>();
      for (;;) {
        for (const s of plan.steps) { const r = rec(s.id); if (r.state !== 'waiting') continue; if (stop.signal.aborted) { r.state = 'cancelled'; r.says = late ? 'The time for this request was used up.' : 'Cancelled.'; continue; } const before = s.needs.map(rec); if (before.some((x) => ['failed', 'skipped', 'cancelled'].includes(x.state))) { r.state = 'skipped'; r.says = `It needs "${before.find((x) => x.state !== 'done')!.title}", which did not work.`; continue; } if (going.size < PARALLEL && before.every((x) => x.state === 'done')) going.set(s.id, one(s.id).finally(() => going.delete(s.id))); }
        if (!going.size) break; await Promise.race(going.values());
      }
      row.status = outcome(steps, stop.signal.aborted); const bad = steps.find((s) => s.essential && s.state === 'failed'); row.says = row.status === 'cancelled' ? (late ? 'It took too long and was stopped. Nothing was changed.' : 'Cancelled. Nothing was changed.') : row.status === 'failed' ? `${bad?.title ?? 'A step'}: ${bad?.says ?? 'it did not work'}` : row.status === 'partial' ? steps.filter((s) => s.state !== 'done').map((s) => `${s.title}: ${s.says}`).join(' ').slice(0, 600) : '';
    } finally { clearTimeout(clock); o.signal?.removeEventListener('abort', outer); this.live.delete(id); row.finished = now(); save(); }
    return { run: structuredClone(row), results, blocks: sorted() };
  }
}
