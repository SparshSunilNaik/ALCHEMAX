// Drafts of inventions that wait for a decision. A draft is no project: it is on no list, and it goes when its conversation goes.
import { readable, sound } from './sound.ts';
import { z } from 'zod';
import type { CheckReport } from '../core/checks.ts';
import { runChecks } from '../core/checks.ts';
import { ProjectDoc } from '../core/project.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { newId, type ProjectRow } from './store.ts';

const Kept = z.object({ doc: ProjectDoc, idea: z.string().max(4000), board: z.string().max(200).nullable(), also: z.array(z.string().max(200)).max(3).nullable().default(null) });
export interface DraftRow { id: string; threadId: string | null; projectId: string | null; name: string; doc: ProjectDoc; /** The words it came from, so that it can be worked out again. */ idea: string; board: string | null; also: string[] | null; created: string }
export interface DraftView { id: string; name: string; idea: string; project: { id: string; slug: string; name: string } | null; doc: ProjectDoc; counts: CheckReport['counts']; owned: string[] }
const MOST = 20;

export class Drafts {
  private e: Engine; constructor(e: Engine) { this.e = e; }
  private row(r: Record<string, unknown>): DraftRow { const k = Kept.parse(JSON.parse(r.doc as string)); return { id: r.id as string, threadId: r.thread_id as string | null, projectId: r.project_id as string | null, name: r.name as string, created: r.created as string, ...k }; }
  add(threadId: string | null, d: { doc: ProjectDoc; idea: string; board: string | null; also: string[] | null }): DraftRow {
    const id = newId('dr'); const k = Kept.parse(d); const db = this.e.store.db; db.tx(() => { db.run('INSERT INTO drafts(id,thread_id,name,doc,project_id,created) VALUES(?,?,?,?,NULL,?)', id, threadId, k.doc.name, JSON.stringify(k), new Date().toISOString()); db.run('DELETE FROM drafts WHERE thread_id IS ? AND project_id IS NULL AND rowid NOT IN (SELECT rowid FROM drafts WHERE thread_id IS ? ORDER BY rowid DESC LIMIT ?)', threadId, threadId, MOST); }); return this.get(id);
  }
  get(id: string): DraftRow { const r = this.e.store.db.get<Record<string, unknown>>('SELECT * FROM drafts WHERE id=?', id); if (!r) throw new UserError('That draft does not exist any more. Describe the idea again.', 404); return readable(() => this.row(r), 'This draft'); }
  /** The newest draft of a conversation that nobody has made a project of. */
  latest(threadId: string | null): DraftRow | null { const r = this.e.store.db.get<Record<string, unknown>>('SELECT * FROM drafts WHERE thread_id IS ? AND project_id IS NULL ORDER BY rowid DESC LIMIT 1', threadId); return r ? sound(this.e.store.db, [r], (x) => this.row(x), (x) => ['drafts', String(x.id), `The draft ${String(x.name)}`])[0] ?? null : null; }
  view(id: string): DraftView { const d = this.get(id); const s = this.e.store; const p = d.projectId ? s.project(d.projectId) : null; const mine = new Set(s.owned().map((o) => o.doc.componentId)); return { id: d.id, name: d.name, idea: d.idea, project: p && { id: p.id, slug: p.slug, name: p.name }, doc: d.doc, counts: runChecks(d.doc, s.lookup).counts, owned: d.doc.parts.filter((x) => x.componentId && mine.has(x.componentId)).map((x) => x.ref) }; }
  /** The owner has looked at it and wants it as a project. Once only. */
  create(id: string, name: string): ProjectRow {
    const s = this.e.store; return s.db.tx(() => { const d = this.get(id); if (d.projectId) throw new UserError('This draft is a project already.', 409); const n = name.trim().slice(0, 120); if (!n) throw new UserError('Give the project a name.'); const p = s.createProject({ ...d.doc, name: n }, { origin: 'conversation', stage: 'requirements' }); s.createRevision(p.id, 'First draft', 'As it was drafted from your description.'); s.db.run('UPDATE drafts SET project_id=? WHERE id=?', p.id, id); return s.project(p.id); });
  }
}
