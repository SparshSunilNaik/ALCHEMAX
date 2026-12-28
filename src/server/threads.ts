// Keeps conversations. A conversation belongs to one project, or to none while an idea has no project yet.
// It can be cleared or deleted at any time, and it never goes into an exported project.
import { z } from 'zod';
import { Intent } from '../core/intent.ts';
import type { Block } from '../core/talk.ts';
import type { Db } from './db.ts';
import { UserError } from './files.ts';
import { newId } from './store.ts';

const blocksOf = (text: string): Block[] => { try { return JSON.parse(text) as Block[]; } catch { return []; } };
export interface ThreadRow { id: string; projectId: string | null; title: string; messages: number; created: string; updated: string; /** Who reads the messages here. Null means the general setting. */ mind: string | null }
export interface Message { id: string; role: 'owner' | 'lab'; text: string; blocks: Block[]; runId: string | null; docVersion: number | null; created: string }
const Name = z.object({ id: z.string().max(200), name: z.string().max(400) }); const Refs = z.array(z.string().max(80)).max(40).default([]);
/** What the next message may refer to. It holds exact names of parts, never a copy of the design. */
export const ThreadState = z.object({
  spoken: Refs, findings: Refs, proposal: z.string().max(80).nullable().default(null), options: z.array(Name).max(12).default([]), swap: z.string().max(12).nullable().default(null), /** What stood in the place of "swap" when the list was shown. A list for a part that has changed since is out of date. */ swapWas: z.string().max(120).nullable().default(null), /** Version of the design that all of this was said about. */ version: z.number().int().nullable().default(null), /** What was asked last, so that "and the display?" has something to repeat. */ last: z.array(Intent).max(4).default([]),
  /** Conditions of a wish that nothing has been prepared for yet. They count for what comes next of it. */ terms: z.array(z.string().max(2000)).max(6).default([]), /** What the owner told about the real build and the drawing does not show, such as "I bridged R1". It is named with every later judgement of the same drawing. */ told: z.array(z.string().max(300)).max(20).default([]),
  pending: z.object({ intent: Intent, rest: z.array(Intent).max(9).default([]), slot: z.string().max(40), ask: z.string().max(2000), options: z.array(Name.extend({ note: z.string().max(600).optional() })).max(40), got: z.record(z.string().max(40), z.string().max(400)), /** The request the question belongs to. */ asked: z.string().max(2000).default(''), /** A model had read that request. */ read: z.boolean().default(false), /** Other questions that were asked while it waited. */ turns: z.number().int().max(9).default(0) }).nullable().default(null),
});
export type ThreadState = z.infer<typeof ThreadState>;
export const LIMITS = { threads: 40, messages: 200, text: 2000, blocks: 400_000 } as const;
const now = () => new Date().toISOString();

export class Threads {
  private db: Db; constructor(db: Db) { this.db = db; }
  private row(r: Record<string, unknown>): ThreadRow { return { id: r.id, projectId: r.project_id, title: r.title, messages: r.n ?? 0, created: r.created, updated: r.updated, mind: r.mind ?? null } as ThreadRow; }
  list(projectId: string | null): ThreadRow[] { return this.db.all<Record<string, unknown>>('SELECT t.*, (SELECT count(*) FROM messages m WHERE m.thread_id=t.id) AS n FROM threads t WHERE t.project_id IS ? ORDER BY t.updated DESC, t.rowid DESC LIMIT ?', projectId, LIMITS.threads).map((r) => this.row(r)); }
  get(id: string): ThreadRow { const r = this.db.get<Record<string, unknown>>('SELECT t.*, (SELECT count(*) FROM messages m WHERE m.thread_id=t.id) AS n FROM threads t WHERE t.id=?', id); if (!r) throw new UserError('That conversation does not exist any more.', 404); return this.row(r); }
  has(id: string) { return !!this.db.get('SELECT 1 AS x FROM threads WHERE id=?', id); }
  create(projectId: string | null): ThreadRow {
    const id = newId('th'); const t = now(); this.db.tx(() => { this.db.run('INSERT INTO threads(id,project_id,title,created,updated) VALUES(?,?,?,?,?)', id, projectId, 'New conversation', t, t);
      for (const r of this.db.all<{ id: string }>('SELECT id FROM threads WHERE project_id IS ? ORDER BY updated DESC, rowid DESC LIMIT -1 OFFSET ?', projectId, LIMITS.threads)) this.db.run('DELETE FROM threads WHERE id=?', r.id); }); return this.get(id);
  }
  remove(id: string) { this.get(id); this.db.run('DELETE FROM threads WHERE id=?', id); this.db.settle(); }
  clear(id: string) { this.get(id); this.db.tx(() => { this.db.run('DELETE FROM messages WHERE thread_id=?', id); this.db.run('DELETE FROM runs WHERE thread_id=?', id); this.db.run('DELETE FROM drafts WHERE thread_id=? AND project_id IS NULL', id); this.db.run("UPDATE threads SET state='{}', title='New conversation', updated=? WHERE id=?", now(), id); }); this.db.settle(); }
  setMind(id: string, mind: string | null) { this.get(id); this.db.run('UPDATE threads SET mind=? WHERE id=?', mind, id); }
  /** An idea has become a project, and its conversation goes along. */
  move(id: string, projectId: string) { this.db.run('UPDATE threads SET project_id=?, updated=? WHERE id=?', projectId, now(), id); }
  state(id: string): ThreadState { const r = this.db.get<{ state: string }>('SELECT state FROM threads WHERE id=?', id); try { return ThreadState.parse(JSON.parse(r?.state ?? '{}')); } catch { return ThreadState.parse({}); } }
  /** Lets go of everything that the next message could refer to. What was said stays. */
  letGo(id: string) { this.get(id); this.setState(id, ThreadState.parse({})); }
  setState(id: string, s: ThreadState) { this.db.run('UPDATE threads SET state=? WHERE id=?', JSON.stringify(s), id); }
  private msg(r: Record<string, unknown>): Message { return { id: r.id, role: r.role, text: r.text, blocks: blocksOf(r.blocks as string), runId: r.run_id, docVersion: r.doc_version, created: r.created } as Message; }
  messages(id: string): Message[] { return this.db.all<Record<string, unknown>>('SELECT * FROM messages WHERE thread_id=? ORDER BY rowid', id).map((r) => this.msg(r)); }
  message(id: string, mid: string): Message { const r = this.db.get<Record<string, unknown>>('SELECT * FROM messages WHERE thread_id=? AND id=?', id, mid); if (!r) throw new UserError('That message does not exist any more.', 404); return this.msg(r); }
  add(id: string, m: { role: Message['role']; text: string; blocks?: Block[]; runId?: string | null; docVersion?: number | null }): Message {
    const mid = newId('ms'); const t = now(); this.db.tx(() => { this.db.run('INSERT INTO messages(id,thread_id,role,text,blocks,run_id,doc_version,created) VALUES(?,?,?,?,?,?,?,?)', mid, id, m.role, m.text.slice(0, LIMITS.text), this.pack(m.blocks ?? []), m.runId ?? null, m.docVersion ?? null, t);
      const first = m.role === 'owner' && this.get(id).title === 'New conversation' ? (m.text.length > 64 ? `${m.text.slice(0, 61).trimEnd()}...` : m.text) : null; this.db.run('UPDATE threads SET updated=?, title=coalesce(?,title) WHERE id=?', t, first, id);
      this.db.run('DELETE FROM messages WHERE thread_id=? AND rowid NOT IN (SELECT rowid FROM messages WHERE thread_id=? ORDER BY rowid DESC LIMIT ?)', id, id, LIMITS.messages); this.db.run("DELETE FROM runs WHERE thread_id=? AND status<>'running' AND id NOT IN (SELECT run_id FROM messages WHERE thread_id=? AND run_id IS NOT NULL)", id, id); }); return this.message(id, mid);
  }
  fill(id: string, mid: string, blocks: Block[]): Message { this.db.run('UPDATE messages SET blocks=? WHERE thread_id=? AND id=?', this.pack(blocks), id, mid); return this.message(id, mid); }
  private pack(b: Block[]) { const t = JSON.stringify(b); return t.length > LIMITS.blocks ? JSON.stringify([{ t: 'say', text: 'This answer was too long to keep. Ask about one part of it.' } satisfies Block]) : t; }
}
