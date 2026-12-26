// Everything the planner may know about the open project, read fresh for every message.
import { runChecks } from '../core/checks.ts';
import { diffDocs } from '../core/diff.ts';
import type { PlanWorld } from '../core/planner.ts';
import type { Said } from '../core/refer.ts';
import { buildScene } from '../core/scene.ts';
import type { Engine } from './engine.ts';

export function worldOf(e: Engine, projectId: string | null, said: Said, model: string | null): PlanWorld {
  const s = e.store; const parts = s.parts(); const none = { doc: null, parts, projectId: null, version: 0, said, findings: [], owned: s.owned(), revisions: [], before: null, undo: null, redo: null, model, draft: null, waiting: null }; if (!projectId) return none;
  const p = s.project(projectId); const revisions = s.revisions(p.id).map(({ number, label }) => ({ number, label })); const u = s.undoState(p.id); const waits = s.proposals(p.id, true); const wait = waits[0];
  // Only the newest few are opened. Older ones can be named by their number.
  let before: number | null = null; for (const r of revisions.slice(0, 5)) if (diffDocs(s.revisionDoc(p.id, r.number), p.doc).some((c) => c.id !== 'placement')) { before = r.number; break; }
  return { ...none, doc: p.doc, projectId: p.id, version: p.version, labels: buildScene(p.doc, s.lookup).parts.map((x) => ({ ref: x.id, label: x.label })), findings: runChecks(p.doc, s.lookup).findings, revisions, before, undo: u.undo, redo: u.redo, waiting: wait ? { id: wait.id, title: wait.title, ops: wait.items.filter((i) => !wait.decisions[i.id]).map((i) => i.op) } : null, open: waits.map((x) => x.id) };
}
