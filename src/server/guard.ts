// Runs one tool for a session. Everything a session does goes through here, whoever drives it: a client in another program or a model that ALCHEMAX asks itself.
import { z } from 'zod';
import { UnitError } from '../core/units.ts';
import type { ProjectRow } from './store.ts';
import type { Extra, Tool } from '../mcp/tools.ts';
import { MCP_TOOLS } from '../mcp/tools.ts';
import { readiness } from '../core/readiness.ts';
import { redact } from './context.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { permit } from './permit.ts';

/** One answer never takes more than this, even if the budget has room for it. */
const ANSWER = 60_000;
const TIMES: Record<string, number> = { research_search: 90_000, research_document_add: 90_000, circuit_simulate: 60_000, simulation_run: 60_000 }; const TIME = 20_000;
export interface Done { text: string; result: unknown; ms: number }
const spoken = (e: unknown): string | null => (e instanceof UserError || e instanceof UnitError ? e.message : e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') : null);

/** What a session may see of an answer that says more than its permissions allow. */
function trim(e: Engine, tool: string, r: unknown, p: ProjectRow, owned: boolean): unknown {
  if (tool === 'project_list') return (r as { id: string }[]).filter((x) => x.id === p.id);
  if (tool === 'project_next_steps' && !owned) { const x = readiness(e.standing(p, false)); return { kind: 'calculated from stored data', blockers: x.blockers, areas: x.areas.map(({ title, state, says }) => ({ title, state, says })), next: x.next.map(({ title, why }) => ({ title, why })) }; }
  return r;
}
/** Records that this answer has made, so that the session can come back to them. */
const made = (tool: string, r: unknown): { kind: 'proposal' | 'evidence'; id: string } | null => { const x = r as { proposalId?: unknown; dossier?: unknown; evidenceId?: unknown } | null; return typeof x?.proposalId === 'string' ? { kind: 'proposal', id: x.proposalId } : tool === 'research_document_add' && typeof x?.dossier === 'string' ? { kind: 'evidence', id: x.dossier } : typeof x?.evidenceId === 'string' ? { kind: 'evidence', id: x.evidenceId } : null; };

export async function callAs(e: Engine, sessionId: string, name: string, args: Record<string, unknown>, extra: Extra, signal?: AbortSignal): Promise<Done> {
  const s = e.sessions; const t0 = performance.now(); const tool: Tool | undefined = MCP_TOOLS.find((t) => t.name === name);
  try {
    const x = s.get(sessionId); s.spend(sessionId, {}); if (!tool) throw new UserError(`There is no tool "${name.slice(0, 60)}".`); const v = tool.input.safeParse(args); if (!v.success) { s.spend(sessionId, { calls: 1 }); throw v.error; }
    let ok: ReturnType<typeof permit>; try { ok = permit(e, x, name, v.data as Record<string, unknown>); } catch (err) { /* A refusal counts as well, or a client could try for ever. */ s.spend(sessionId, { calls: 1 }); throw err; } if (x.budget.context - x.used.context < 500) throw new UserError('The limit is reached: this session has read as much as it may. Finish with what you have.', 429); s.spend(sessionId, ok.costs);
    const p = e.store.project(x.projectId); const since = new Date().toISOString(); const stop = new AbortController(); const over = () => stop.abort(); signal?.addEventListener('abort', over, { once: true }); let why = 'The owner stopped this session.'; const clock = setTimeout(() => { why = `${tool.title} took too long and was stopped.`; stop.abort(); }, TIMES[name] ?? TIME); const watch = setInterval(() => { try { if (s.get(sessionId).state !== 'active') stop.abort(); } catch { stop.abort(); } }, 400);
    let r: unknown; try {
      // Jobs that the tool starts end together with the session, also when another program has stopped it.
      r = await e.within({ signal: stop.signal, job: () => undefined }, () => Promise.race([Promise.resolve(tool.run(e, ok.args as never, extra)), new Promise<never>((_, no) => { if (stop.signal.aborted) no(new UserError(why, 409)); stop.signal.addEventListener('abort', () => no(new UserError(why, 409)), { once: true }); })]));
    } finally { clearTimeout(clock); clearInterval(watch); signal?.removeEventListener('abort', over); }
    r = trim(e, name, r, p, x.scope.owned); if (name === 'project_inspect') s.saw(sessionId, (r as { version: number }).version);
    // The work is done by now, so an answer that is too long is cut and not refused.
    let text = redact(JSON.stringify(r, null, 1) ?? 'null'); const whole = text.length; const y = s.get(sessionId); text = text.slice(0, Math.min(ANSWER, y.budget.context - y.used.context));
    s.spend(sessionId, { context: text.length }); if (text.length < whole) text += '\n... cut off here'; const m = made(name, r); const failed = (r as { status?: string } | null)?.status === 'failed'; if (m?.kind === 'proposal') e.store.db.run('UPDATE proposals SET session=? WHERE id=? AND project_id=? AND session IS NULL AND created>=?', sessionId, m.id, p.id, since);
    if (failed) throw new UserError(String((r as { summary?: string }).summary ?? 'It failed.')); const ms = performance.now() - t0; s.log(sessionId, m?.kind === 'proposal' ? 'proposal' : 'call', tool.title, { tool: name, ms, ...(m ? { ref: m.id } : {}) }); return { text, result: r, ms: Math.round(ms) };
  } catch (err) {
    const m = spoken(err); if (m === null) console.error(err); const says = m ?? 'ALCHEMAX hit an internal error.'; try { s.log(sessionId, 'refused', says, { tool: name.slice(0, 60), ok: false, ms: performance.now() - t0 }); } catch { /* the session is gone */ } throw err instanceof UserError ? err : new UserError(says, 400);
  }
}
