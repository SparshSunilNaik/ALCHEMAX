// Keeps sessions. All programs that work with the same data see the same state, so stopping a session here also stops it for a client in another process.
import { readable, sound } from './sound.ts';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Actor } from '../core/events.ts';
import { providerOf } from '../core/providers.ts';
import { Budget, COUNTED, isOpen, NEXT, OPEN, Scope, BUDGETS, type Counted, type SessionLine, type SessionRow, type SessionState } from '../core/session.ts';
import { clientOf } from './clients.ts';
import { UserError } from './files.ts';
import { newId, type Store } from './store.ts';

export const SESSION_LIMITS = { open: 10, kept: 60, lines: 600, request: 4000, /** A session that nobody starts ends after this time. */ readyHours: 24 } as const;
const now = () => new Date().toISOString(); const digest = (code: string) => createHash('sha256').update(code).digest('hex');
const marks = (l: readonly unknown[]) => l.map(() => '?').join(','); export const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
export const NewSession = z.object({ projectId: z.string().min(1).max(80), threadId: z.string().max(80).nullable().default(null), provider: z.string().max(40), model: z.string().max(120).nullable().default(null), title: z.string().trim().min(1).max(160), request: z.string().trim().min(3).max(SESSION_LIMITS.request), scope: Scope.prefault({}), budget: Budget.prefault({}) }).strict();
type Raw = Record<string, string | number | null>;

export class Sessions {
  private s: Store; private stops = new Map<string, AbortController>(); constructor(s: Store) { this.s = s; }
  private row(r: Raw): SessionRow {
    const j = <T>(x: unknown, or: T): T => { try { return x === null ? or : (JSON.parse(x as string) as T); } catch { return or; } };
    return { id: r.id, projectId: r.project_id, threadId: r.thread_id, provider: r.provider, model: r.model, title: r.title, request: r.request, scope: Scope.parse(JSON.parse(r.scope as string)), budget: Budget.parse(JSON.parse(r.budget as string)), used: Object.fromEntries(COUNTED.map((k) => [k, r[`used_${k}`]])), state: r.state, says: r.says, baseVersion: r.base_version, seenVersion: r.seen_version, client: r.client, connected: r.held === 2 && isOpen(r.state as SessionState) && alive(r.pid as number), question: j(r.question, null), result: j(r.result, null), created: r.created, started: r.started, until: r.until, finished: r.finished, proposals: this.s.db.all<{ id: string }>('SELECT id FROM proposals WHERE session=? ORDER BY rowid', r.id!).map((x) => x.id) } as SessionRow;
  }
  /** Ends what has run out of time. Asked before every answer, so nobody has to watch the clock. */
  private sweep() { const t = now(); for (const r of this.s.db.all<{ id: string; state: SessionState }>("SELECT id, state FROM sessions WHERE (state='active' AND until<?) OR (state IN ('ready','paused','asking') AND created<?)", t, new Date(Date.now() - SESSION_LIMITS.readyHours * 3_600_000).toISOString())) this.end(r.id, 'expired', r.state === 'active' ? 'Its time was used up.' : 'Nobody went on with it for a day.'); }
  get(id: string, projectId?: string): SessionRow { this.sweep(); const r = this.s.db.get<Raw>('SELECT * FROM sessions WHERE id=?', id); if (!r || (projectId && r.project_id !== projectId)) throw new UserError('That session does not exist any more.', 404); return readable(() => this.row(r), 'This task'); }
  list(projectId: string | null, open = false): SessionRow[] { this.sweep(); return sound(this.s.db, this.s.db.all<Raw>(`SELECT * FROM sessions WHERE (?1 IS NULL OR project_id=?1) ${open ? `AND state IN (${OPEN.map((s) => `'${s}'`).join(',')})` : ''} ORDER BY created DESC, rowid DESC LIMIT 100`, projectId), (r) => this.row(r), (r) => ['sessions', String(r.id), `The task "${String(r.title).slice(0, 80)}"`]); }
  lines(id: string, after = 0): SessionLine[] { return this.s.db.all<Raw>('SELECT * FROM session_log WHERE session_id=? AND seq>? ORDER BY seq LIMIT 600', id, after).map((r) => ({ seq: r.seq, at: r.at, kind: r.kind, tool: r.tool, ok: !!r.ok, text: r.text, ref: r.ref, ms: r.ms }) as SessionLine); }

  /** The code is given out once. Only its fingerprint is stored, so a copy of the data does not contain a key. */
  create(raw: z.input<typeof NewSession>): { session: SessionRow; code: string } {
    const v = NewSession.safeParse(raw); if (!v.success) throw new UserError(`The session is not valid: ${v.error.issues[0]!.path.join('.')} ${v.error.issues[0]!.message}`); const n = v.data; if (!providerOf(n.provider)) throw new UserError('That provider is not known here.'); const code = randomBytes(24).toString('base64url');
    return this.s.db.tx(() => {
      const p = this.s.project(n.projectId); if (n.threadId && !this.s.db.get('SELECT 1 FROM threads WHERE id=? AND project_id=?', n.threadId, p.id)) throw new UserError('That conversation belongs to another project.', 409);
      if (this.list(p.id, true).length >= SESSION_LIMITS.open) throw new UserError('Ten sessions are open for this project. End one of them first.', 429); const id = newId('se');
      this.s.db.run('INSERT INTO sessions(id,project_id,thread_id,provider,model,title,request,scope,budget,state,says,base_version,code,pid,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', id, p.id, n.threadId, n.provider, n.model, n.title, n.request, JSON.stringify(n.scope), JSON.stringify(n.budget), 'ready', 'Nobody works on it yet.', p.version, digest(code), process.pid, now());
      for (const r of this.s.db.all<{ id: string }>(`SELECT id FROM sessions WHERE project_id=? AND state NOT IN (${marks(OPEN)}) ORDER BY created DESC, rowid DESC LIMIT -1 OFFSET ?`, p.id, ...OPEN, SESSION_LIMITS.kept)) this.s.db.run('DELETE FROM sessions WHERE id=?', r.id);
      this.log(id, 'state', 'Prepared.'); this.news(id); return { session: this.get(id), code };
    });
  }
  /** Finds the session that a code belongs to. A wrong code and an unknown one sound the same. */
  byCode(code: string): SessionRow { const d = digest(code); const r = this.s.db.get<{ id: string; code: string }>('SELECT id, code FROM sessions WHERE code=?', d); if (!r || !timingSafeEqual(Buffer.from(r.code), Buffer.from(d))) throw new UserError('This code belongs to no open session. Ask the owner for a new one.', 403); return this.get(r.id); }
  /** A client starts, or comes back after its connection was lost. What it used stays used. */
  open(code: string, client: string): SessionRow {
    const x = this.byCode(code); if (!isOpen(x.state)) throw new UserError(`This session is over: ${x.says}`, 409); const name = client.slice(0, 60);
    if (x.state === 'ready') { this.move(x.id, 'active', `${name} is connected.`, 'mcp', name); } else { this.s.db.run('UPDATE sessions SET client=? WHERE id=?', name, x.id); this.log(x.id, 'state', `${name} connected again.`); this.news(x.id, 'mcp'); }
    this.s.db.run('UPDATE sessions SET held=2, pid=? WHERE id=?', process.pid, x.id); const who = clientOf(name); if (who !== x.provider) this.log(x.id, 'state', `It calls itself "${name}". The task was made for ${providerOf(x.provider)!.name}.`); return this.get(x.id);
  }
  /** A program that works is there. Two programs can hold the same code, and one of them may have left. */
  here(id: string) { this.s.db.run("UPDATE sessions SET held=2, pid=? WHERE id=? AND held=0 AND state='active'", process.pid, id); }
  /** The connection of a client has ended. The task stays open, so that it can come back until the time is used up. */
  left(id: string) { const r = this.s.db.run('UPDATE sessions SET held=0 WHERE id=? AND held=2 AND pid=?', id, process.pid); if (r.changes && isOpen(this.get(id).state)) { this.log(id, 'state', 'The connection ended before the task was finished.'); this.news(id, 'mcp', true); } }
  /** Changes the state in one step, or says why it cannot. Two programs that try at the same time cannot both succeed. */
  move(id: string, to: SessionState, says: string, actor: Actor = 'owner', client: string | null = null, keep: { question?: SessionRow['question']; result?: SessionRow['result'] } = {}): SessionRow {
    const from = (Object.keys(NEXT) as SessionState[]).filter((s) => NEXT[s].includes(to)); const t = now(); const over = !isOpen(to);
    this.s.db.tx(() => {
      const x = this.s.db.get<Raw>('SELECT state, until, left_ms, budget, provider FROM sessions WHERE id=?', id); if (!x) throw new UserError('That session does not exist any more.', 404);
      // The clock only runs while somebody works.
      const left = x.left_ms !== null ? Number(x.left_ms) : (JSON.parse(x.budget as string) as Budget).minutes * 60_000; const until = to === 'active' ? new Date(Date.now() + left).toISOString() : null; const rest = x.state === 'active' && x.until && !over ? Math.max(0, Date.parse(x.until as string) - Date.now()) : x.left_ms;
      const r = this.s.db.run(`UPDATE sessions SET state=?, says=?, until=?, left_ms=?, started=CASE WHEN ?='active' THEN coalesce(started,?) ELSE started END, finished=?, client=coalesce(?,client), question=?, result=coalesce(?,result), code=CASE WHEN ? THEN NULL ELSE code END WHERE id=? AND state IN (${marks(from)})`, to, says.slice(0, 600), until, to === 'active' ? null : rest ?? null, to, t, over ? t : null, client, keep.question ? JSON.stringify(keep.question) : null, keep.result ? JSON.stringify(keep.result) : null, over ? 1 : 0, id, ...from);
      if (!r.changes) throw new UserError(isOpen(x.state as SessionState) ? 'That is not possible in this state of the session.' : 'This session is over.', 409); this.log(id, 'state', says); this.news(id, actor);
    }); if (!isOpen(to)) this.stops.get(id)?.abort(); return this.get(id);
  }
  /** Ends it if it is still open. Never fails, because somebody else may have ended it first. */
  end(id: string, to: 'expired' | 'interrupted' | 'failed' | 'cancelled', says: string, actor: Actor = 'system') { try { this.move(id, to, says, actor); } catch (e) { if (!(e instanceof UserError)) throw e; } }
  /** A question that waits is kept, so it is still there afterwards. */
  pause(id: string) { return this.move(id, 'paused', 'You paused it.', 'owner', null, { question: this.get(id).question }); }
  resume(id: string) { const x = this.get(id); if (x.question && x.state === 'asking') throw new UserError('It waits for an answer. Give one first.', 409); if (!x.started) throw new UserError('Nobody has started it yet.', 409); return x.question ? this.move(id, 'asking', 'It still waits for your answer.', 'owner', null, { question: x.question }) : this.move(id, 'active', 'You let it go on.'); }
  cancel(id: string) { return this.move(id, 'cancelled', 'You stopped it. Nothing it does from now on is accepted.'); }
  ask(id: string, question: string, options: string[] = []) { const x = this.move(id, 'asking', 'It has a question for you.', 'mcp', null, { question: { text: question.slice(0, 1000), options: options.slice(0, 6).map((o) => o.slice(0, 120)) } }); this.log(id, 'ask', question); return x; }
  answer(id: string, text: string) { const x = this.get(id); if (x.state !== 'asking' || !x.question) throw new UserError('It has not asked anything.', 409); const t = text.trim(); if (!t) throw new UserError('Write an answer first.'); const y = this.move(id, 'active', 'You answered.'); this.log(id, 'answer', t); return y; }
  finish(id: string, summary: string, open: string[] = [], actor: Actor = 'mcp') { return this.move(id, 'done', 'It says that it has finished.', actor, null, { result: { summary: summary.slice(0, 2000), open: open.slice(0, 12).map((o) => o.slice(0, 300)) } }); }

  /** Takes from the budget in one step for all programs. Nothing is taken when one of the limits would be broken. */
  spend(id: string, use: Partial<Record<Counted, number>>): SessionRow {
    const keys = COUNTED.filter((k) => use[k]); const x = this.get(id); if (x.state !== 'active') throw new UserError(isOpen(x.state) ? x.state === 'paused' ? 'The owner has paused this session.' : 'This session waits for an answer of the owner.' : `This session is over: ${x.says}`, 409); if (!keys.length) return x;
    const r = this.s.db.run(`UPDATE sessions SET ${keys.map((k) => `used_${k}=used_${k}+?`).join(', ')} WHERE id=? AND state='active' AND until>=? AND ${keys.map((k) => `used_${k}+?<=?`).join(' AND ')}`, ...keys.map((k) => use[k]!), id, now(), ...keys.flatMap((k) => [use[k]!, x.budget[k]]));
    if (!r.changes) { const y = this.get(id); const k = keys.find((q) => y.used[q] + use[q]! > y.budget[q]); if (y.state === 'active' && k) throw new UserError(`The limit is reached: ${BUDGETS[k].label.toLowerCase()}, ${y.budget[k].toLocaleString('en')} in all. Finish with what you have.`, 429); throw new UserError('This session does not run any more.', 409); } return this.get(id);
  }
  /** The day on which this provider last finished a task here. The program must also have called itself by that name. */
  lastDone(provider: string): string | null { return this.s.db.all<{ finished: string; client: string | null }>("SELECT finished, client FROM sessions s WHERE provider=? AND state='done' AND EXISTS(SELECT 1 FROM session_log g WHERE g.session_id=s.id AND g.ok=1 AND g.tool IS NOT NULL AND g.tool NOT IN ('task_finish','task_ask')) ORDER BY finished DESC LIMIT 20", provider).find((r) => r.client && clientOf(r.client) === provider)?.finished.slice(0, 10) ?? null; }
  /** Did this session make that record? */
  owns(id: string, ref: string): boolean { return !!this.s.db.get('SELECT 1 FROM session_log WHERE session_id=? AND ref=? AND ok=1', id, ref); }
  /** The provider has read the design as it is now. */
  saw(id: string, version: number) { this.s.db.run('UPDATE sessions SET seen_version=? WHERE id=?', version, id); }
  log(id: string, kind: SessionLine['kind'], text: string, o: { tool?: string; ok?: boolean; ref?: string; ms?: number } = {}) {
    this.s.db.run('INSERT INTO session_log(session_id,at,kind,tool,ok,text,ref,ms) VALUES(?,?,?,?,?,?,?,?)', id, now(), kind, o.tool ?? null, o.ok === false ? 0 : 1, text.slice(0, 1000), o.ref ?? null, o.ms === undefined ? null : Math.round(o.ms));
    this.s.db.run('DELETE FROM session_log WHERE session_id=? AND seq<=(SELECT seq FROM session_log WHERE session_id=? ORDER BY seq DESC LIMIT 1 OFFSET ?)', id, id, SESSION_LIMITS.lines);
  }
  /** The event says which session and which state. What was asked stays out of the log of the project. */
  private news(id: string, actor: Actor = 'owner', left = false) { const x = this.s.db.get<{ project_id: string; state: SessionState; provider: string }>('SELECT project_id, state, provider FROM sessions WHERE id=?', id)!; this.s.emit('session.state', { sessionId: id, state: x.state, provider: x.provider, ...(left ? { left } : {}) }, { projectId: x.project_id, actor }); }
  remove(id: string) { const x = this.get(id); if (isOpen(x.state)) this.cancel(id); this.s.db.run('DELETE FROM sessions WHERE id=?', id); this.s.db.settle(); }
  /** Deletes everything that is over, for one project or for all. */
  clear(projectId: string | null): number { const n = Number(this.s.db.run(`DELETE FROM sessions WHERE (?1 IS NULL OR project_id=?1) AND state NOT IN (${OPEN.map((s) => `'${s}'`).join(',')})`, projectId).changes); this.s.db.settle(); return n; }

  /** For work that ALCHEMAX does itself. The signal ends when the session is over, also when another program did that. A pause and a question are waited for. */
  worker(id: string): { signal: AbortSignal; release: () => void } {
    const stop = new AbortController(); this.stops.set(id, stop); this.s.db.run('UPDATE sessions SET pid=?, held=1 WHERE id=?', process.pid, id); const t = setInterval(() => { try { if (!isOpen(this.get(id).state)) stop.abort(); } catch { stop.abort(); } }, 500); t.unref();
    return { signal: stop.signal, release: () => { clearInterval(t); this.stops.delete(id); try { this.s.db.run('UPDATE sessions SET held=0 WHERE id=?', id); } catch { /* the database is closed */ } } };
  }
  /** After a start: work that belonged to a program that is gone cannot go on. A client that you start yourself can come back with its code. */
  recover() { for (const r of this.s.db.all<{ id: string; pid: number }>("SELECT id, pid FROM sessions WHERE held=1 AND state IN ('active','asking','paused')")) if (r.pid === process.pid ? !this.stops.has(r.id) : !alive(r.pid)) { this.end(r.id, 'interrupted', 'ALCHEMAX was closed while it worked. What it had proposed is still there.'); this.s.db.run('UPDATE sessions SET held=0 WHERE id=?', r.id); } this.sweep(); }
}
