// What the owner told ALCHEMAX about one project. It stays with that project, it is small, and every line can be read, changed and deleted.
// These are statements. They are never evidence, never a requirement by themselves, and they do not leave with an exported project.
import { z } from 'zod';
import { MEMORY_KINDS, type MemoryKind } from '../core/talk.ts';
import type { Engine } from './engine.ts';
import { UserError } from './files.ts';
import { newId } from './store.ts';

export const MEMORY_MAX = 100; const now = () => new Date().toISOString();
export const MemoryLine = z.object({ kind: z.enum(Object.keys(MEMORY_KINDS) as [MemoryKind, ...MemoryKind[]]), text: z.string().trim().min(2).max(500) }).strict();
export interface MemoryRow { id: string; kind: MemoryKind; text: string; created: string; updated: string }
export interface MemoryView { lines: MemoryRow[]; max: number; /** Read from the proposals, not stored a second time. */ accepted: { id: string; title: string; at: string }[]; rejected: { id: string; title: string; at: string }[]; questions: string[]; research: { title: string; at: string }[]; work: { goal: string; status: string; at: string }[] }
export class Memory {
  private e: Engine; constructor(e: Engine) { this.e = e; }
  lines(projectId: string): MemoryRow[] { return this.e.store.db.all<Record<string, unknown>>('SELECT * FROM memory WHERE project_id=? ORDER BY created, rowid', projectId).map((r) => ({ id: r.id, kind: r.kind, text: r.text, created: r.created, updated: r.updated }) as MemoryRow); }
  view(id: string): MemoryView {
    const s = this.e.store; const p = s.project(id); const done = s.proposals(p.id).filter((x) => x.closed && /* What a program took back was not rejected by anybody. */ (!x.withdrawn || Object.keys(x.decisions).length > 0)); const took = (x: (typeof done)[number]) => Object.values(x.decisions).includes('accepted'); const line = (x: (typeof done)[number]) => ({ id: x.id, title: x.title, at: x.closed! });
    const work = s.db.all<{ goal: string; status: string; at: string }>("SELECT goal, status, coalesce(finished,created) AS at FROM runs WHERE project_id=? AND status<>'running' ORDER BY created DESC, rowid DESC LIMIT 12", p.id);
    const research = s.db.all<{ goal: string; at: string }>("SELECT goal, created AS at FROM runs WHERE project_id=? AND goal LIKE 'Look for %' AND steps LIKE '%research_search%' ORDER BY created DESC, rowid DESC LIMIT 12", p.id).map((r) => ({ title: r.goal, at: r.at }));
    return { lines: this.lines(p.id), max: MEMORY_MAX, accepted: done.filter(took).slice(0, 12).map(line), rejected: done.filter((x) => !took(x)).slice(0, 12).map(line), questions: p.doc.unknowns.filter((u) => u.basis === 'unknown' && u.status !== 'rejected').slice(0, 12).map((u) => u.text), research, work };
  }
  add(id: string, raw: unknown): MemoryRow {
    const v = MemoryLine.parse(raw); const p = this.e.store.project(id); return this.e.store.db.tx(() => { const has = this.lines(p.id); const same = has.find((x) => x.text.toLowerCase() === v.text.toLowerCase()); if (same) return same; if (has.length >= MEMORY_MAX) throw new UserError(`${MEMORY_MAX} lines are kept for a project, and all are used. Delete one first.`);
      const mid = newId('me'); const t = now(); this.e.store.db.run('INSERT INTO memory(id,project_id,kind,text,origin,created,updated) VALUES(?,?,?,?,?,?,?)', mid, p.id, v.kind, v.text, 'owner', t, t); return this.one(p.id, mid); });
  }
  private one(projectId: string, mid: string): MemoryRow { const r = this.lines(projectId).find((x) => x.id === mid); if (!r) throw new UserError('That line does not exist any more.', 404); return r; }
  edit(id: string, mid: string, raw: unknown): MemoryRow { const v = MemoryLine.parse(raw); const p = this.e.store.project(id); this.one(p.id, mid); this.e.store.db.run('UPDATE memory SET kind=?, text=?, updated=? WHERE id=? AND project_id=?', v.kind, v.text, now(), mid, p.id); return this.one(p.id, mid); }
  remove(id: string, mid: string) { const p = this.e.store.project(id); this.one(p.id, mid); this.e.store.db.run('DELETE FROM memory WHERE id=? AND project_id=?', mid, p.id); this.e.store.db.settle(); }
  clear(id: string) { this.e.store.db.run('DELETE FROM memory WHERE project_id=?', this.e.store.project(id).id); this.e.store.db.settle(); }
}
