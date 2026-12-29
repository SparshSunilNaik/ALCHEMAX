// The design as it would be with proposals that still wait. Nothing here is stored and nothing is decided: it is a copy to work things out on, and it is always named as one.
import { outdatedText } from '../core/basis.ts';
import type { ProjectDoc } from '../core/project.ts';
import { applyItems, originOf, waitingItems } from '../core/proposal.ts';
import type { Engine } from './engine.ts';
import { join } from 'node:path';
import { fileProblem } from './firmfile.ts';
import { sha256, UserError } from './files.ts';
import type { ProjectRow, Proposal, Store } from './store.ts';

/** How many proposals one other proposal may rest on, with all that those rest on. */
export const MOST_BELOW = 12;
export interface Pending { doc: ProjectDoc; /** The proposals in the order in which they were put in. */ on: { id: string; title: string; author: string; items: number }[]; /** Items that do not fit any more. They are not in the copy. */ failed: { proposal: string; item: string; error: string }[]; /** Program files that these proposals would write. */ files: Map<string, string>; /** Named, but decided already, with how many of its items were accepted. */ already: { id: string; accepted: number; of: number }[] }
/** What stands in the way of building on a proposal, or nothing. */
export type Ground = { state: 'waits' } | { state: 'taken'; /** Some of its items were rejected, so the design is not quite what others were worked out on. */ partly?: true } | { state: 'gone'; why: string };
export function groundOf(pr: Proposal): Ground {
  /* Its content can be in the design although it was taken back: accepted, undone, taken back, and done again. What the owner decided counts. */ if (pr.withdrawn && !(pr.items.every((i) => Object.hasOwn(pr.decisions, i.id)) && Object.values(pr.decisions).includes('accepted'))) return { state: 'gone', why: pr.replacedBy ? `was replaced by another version, ${pr.replacedBy}` : 'was taken back by the program that made it' };
  if (waitingItems(pr).length) return { state: 'waits' }; return Object.values(pr.decisions).includes('accepted') ? { state: 'taken', ...(Object.values(pr.decisions).includes('rejected') ? { partly: true as const } : {}) } : { state: 'gone', why: 'was rejected' };
}
/** The same for a number that is only known by name. A proposal that cannot be read any more carries nothing. */
export function groundAt(s: Store, projectId: string, id: string): { id: string; title: string } & Ground { try { const pr = s.proposal(projectId, id); return { id, title: pr.title, ...groundOf(pr) }; } catch { return { id, title: id, state: 'gone', why: 'is damaged or missing' }; } }
/** Puts waiting proposals into a copy of the design, each after those that it builds on. */
export function pendingOn(s: Store, p: ProjectRow, ids: string[]): Pending {
  const order: Proposal[] = []; const seen = new Set<string>(); const already: Pending['already'] = [];
  const walk = (id: string) => { if (seen.has(id)) return; seen.add(id); const pr = s.proposal(p.id, id); const g = groundOf(pr); if (g.state === 'gone') throw new UserError(`Nothing can build on "${pr.title.slice(0, 80)}": it ${g.why}.`, 409); if (g.state === 'taken') { already.push({ id, accepted: Object.values(pr.decisions).filter((d) => d === 'accepted').length, of: pr.items.length }); return; } for (const x of pr.buildsOn) walk(x); order.push(pr); };
  for (const id of ids) walk(id); if (order.length > MOST_BELOW) throw new UserError(`That is ${order.length} proposals on top of each other, and ${MOST_BELOW} is the most. Wait until the owner has decided about some of them.`, 409);
  let doc = p.doc; const failed: Pending['failed'] = []; const files = new Map<string, string>();
  const root = join(s.folder(p.slug), 'firmware'); for (const pr of order) {
    const open = waitingItems(pr); const old = s.outdated({ ...p, doc }, pr); const bad = new Set<string>(); for (const i of open) { const w = old.get(i.id); if (w) { bad.add(i.id); failed.push({ proposal: pr.id, item: i.id, error: outdatedText(w) }); } }
    /* A file that could never be written is not in the copy either. */ for (const i of open) if (!bad.has(i.id) && i.op.op === 'firmware.file') { const no = fileProblem(root, i.op, files); if (no) { bad.add(i.id); failed.push({ proposal: pr.id, item: i.id, error: `${i.op.path}: ${no}` }); } }
    /* An item that needs one which cannot be put in cannot be put in either. */ const drop = () => { for (let more = true; more;) { more = false; for (const i of open) if (!bad.has(i.id) && (i.needs ?? []).some((n) => bad.has(n) || pr.decisions[n] === 'rejected')) { bad.add(i.id); failed.push({ proposal: pr.id, item: i.id, error: 'It needs an item that cannot be put in' }); more = true; } } }; drop();
    let r = applyItems(doc, open.filter((i) => !bad.has(i.id)), s.lookup, originOf(pr.source, pr.actor), new Date().toISOString());
    for (let left = r.results.filter((x) => !x.ok); left.length; left = r.results.filter((x) => !x.ok)) { for (const x of left) { bad.add(x.id); failed.push({ proposal: pr.id, item: x.id, error: x.error ?? 'It does not fit' }); } drop(); r = applyItems(doc, open.filter((i) => !bad.has(i.id)), s.lookup, originOf(pr.source, pr.actor), new Date().toISOString()); }
    doc = r.doc; for (const i of open) if (!bad.has(i.id) && i.op.op === 'firmware.file') files.set(i.op.path, i.op.text);
  }
  return { doc, on: order.map((x) => ({ id: x.id, title: x.title, author: x.author, items: waitingItems(x).length })), failed, files, already };
}

/** The number of a design that nobody has accepted. No stored result can carry it, so none of them passes for a result about this copy. */
export const supposedVersion = (p: ProjectRow): number => p.version + 1;
/** An engine whose design is the copy. It answers questions and can store nothing: every way to write ends in a refusal, also one that a tool takes by mistake. */
export function supposedEngine(e: Engine, p: ProjectRow, w: Pending): Engine {
  const no = (): never => { throw new UserError('This is a copy of the design with proposals that nobody has accepted. Nothing can be stored on it.', 409); };
  /* A tick on a check holds in the copy only where it would hold after acceptance. That is worked out once, with the files that wait. */ let doc: ProjectDoc | null = null; const row = (x: ProjectRow): ProjectRow => { if (x.id !== p.id) return x; const y = { ...x, version: supposedVersion(p) }; doc ??= store.settled({ ...y, doc: structuredClone(w.doc) }).doc; return { ...y, doc: structuredClone(doc) }; };
  const db = Object.create(e.store.db, { ...Object.fromEntries(['run', 'tx', 'settle', 'close'].map((k) => [k, { value: no }])), raw: { value: { prepare: (sql: string) => { if (!/^\s*SELECT\b/i.test(sql)) no(); return e.store.db.raw.prepare(sql); } } } }) as Store['db'];
  const store: Store = Object.create(e.store, { db: { value: db }, project: { value: (id: string) => row(e.store.project(id)) }, projects: { value: (a?: boolean) => e.store.projects(a).map(row) }, /* What a result stands on includes the files that these proposals would write, so no build or test of the present files passes for one of the copy. */ sources: { value: (x: { slug: string }) => ({ ...e.store.sources(x), ...(x.slug === p.slug ? Object.fromEntries([...w.files].map(([path, text]) => [path, sha256(text)])) : {}) }) }, ...Object.fromEntries(['updateDoc', 'emit', 'addProposal', 'decideProposal', 'withdrawProposal', 'createRevision', 'setSetting', 'assembly', 'undo', 'saveSet', 'keep', 'wrote', 'addNote'].map((k) => [k, { value: no }])) }) as Store;
  const files = [...w.files].map(([path, text]) => ({ path, text, sha256: sha256(text), bytes: Buffer.byteLength(text) })); const mine = (id: string) => { const x = e.store.project(id); return x.id === p.id; };
  return Object.create(e, { store: { value: store }, ...Object.fromEntries(['task', 'decide', 'fwWrite', 'fwDelete', 'fwPropose', 'fwCreate', 'put'].map((k) => [k, { value: no }])),
    fwFiles: { value: (id: string) => { const l = e.fwFiles(id); if (!mine(id) || !files.length) return l; const own = new Map(files.map((f) => [f.path, f])); return [...l.map((f) => { const n = own.get(f.path); own.delete(f.path); return n ? { ...f, bytes: n.bytes } : f; }), ...[...own.values()].map((f) => ({ path: f.path, bytes: f.bytes }))]; } },
    fwSum: { value: (id: string, rel: string) => { const f = mine(id) ? files.find((x) => x.path === rel) : undefined; return f ? f.sha256 : e.fwSum(id, rel); } },
    fwRead: { value: (id: string, rel: string) => { const f = mine(id) ? files.find((x) => x.path === rel) : undefined; return f ? { path: f.path, text: f.text, sha256: f.sha256 } : e.fwRead(id, rel); } } }) as Engine;
}
