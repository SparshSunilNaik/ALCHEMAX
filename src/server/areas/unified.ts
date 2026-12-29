// Routes of the unified model: one identity for every part across the workbenches, what a change reaches, the thirteen stages and what is not verified. They only read.
import { z } from 'zod';
import { railBudgets } from '../../core/budget.ts';
import { runChecks } from '../../core/checks.ts';
import { needs } from '../../core/owned.ts';
import { identity, ripple, stages, unverifiedReport, type UFacts } from '../../core/unified.ts';
import type { Engine } from '../engine.ts';
import { applyItems, originOf, waitingItems } from '../../core/proposal.ts';
import { groundOf, pendingOn } from '../supposed.ts';
import type { ProjectDoc } from '../../core/project.ts';
import { RIPPLE_BENCHES } from '../../core/unified.ts';
import { fwFindings } from '../../core/fwplan.ts';
import { fwSources } from './firmware.ts';
export interface AreaCtx { e: Engine; /** Registers a route. ":id" stands for one path part, which arrives in c.p. */ on: (method: string, path: string, h: (c: { p: string[]; body: () => Promise<unknown>; url: URL; res: import('node:http').ServerResponse }) => unknown) => void; /** Wraps slow work, so that not too much runs at once. */ job: <T>(f: () => T) => T }
/** Everything that is known beside the design, read from the records of the project. `quick` leaves the firmware out, for places that cannot wait for the tools to answer. */
export async function unifiedFacts(e: Engine, id: string, quick = false): Promise<UFacts> {
  const s = e.store; const p = s.project(id); const owned = s.owned(); let firmware: UFacts['firmware'] = null;
  /* Whether a reading still describes the design is decided where it is decided for every stored result: by what it was taken on. A reading whose part has left, or whose record cannot be found, is of an older state. */ const rows = e.evidenceRows(p); const byId = new Map(rows.map((x) => [x.id, x])); const older = (m: { component: string | null; docVersion: number | null; evidenceId: string | null }): string | null => { if (m.docVersion === p.version) return null; if (m.component && !p.doc.parts.some((q) => q.ref === m.component && q.status !== 'rejected')) return `${m.component} is no longer in the design`; const x = m.evidenceId ? byId.get(m.evidenceId) : undefined; if (!x) return 'the design changed since, and no record says whether that touches it'; return x.now === 'changed' || x.older || x.why ? (x.why ?? 'what it was taken on changed since').replace(/\.$/, '') : null; };
  if (!quick && (p.doc.firmware || e.fwFiles(id).length)) { try { const files = fwSources(e, id); const findings = fwFindings(p.doc, files, s.lookup); const c = (await e.fwStages(id)).compiled; firmware = { files: files.length, paths: files.map((x) => x.path).slice(0, 200), findings, compiled: c ? { outcome: c.outcome, stale: c.stale || findings.some((x) => ['fw.stale', 'fw.pins.stale', 'fw.board'].includes(x.rule)) } : null }; } catch { firmware = { files: 0, findings: [], compiled: null }; } }
  return { version: p.version, projectId: p.id, owned, all: s.parts(), findings: runChecks(p.doc, s.lookup).findings, rails: railBudgets(p.doc, s.lookup), waiting: s.proposals(p.id).filter((x) => x.status === 'open').length, needs: needs(p.doc, p.id, owned, s.lookup), owns: owned.length > 0,
    evidence: rows.map((x) => ({ kind: x.kind, outcome: x.outcome, docVersion: x.docVersion, older: x.older, now: x.now, why: x.why })), artifacts: s.artifacts(p.id).map((a) => ({ path: a.path, kind: a.kind })),
    measurements: s.measurements(p.id).map((m) => ({ id: m.id, name: m.name, component: m.component, confirmed: m.confirmed, withdrawn: m.withdrawn, verdict: m.verdict, docVersion: m.docVersion, older: m.confirmed && !m.withdrawn ? older(m) : null })), firmware };
}
export function routes({ e, on, job }: AreaCtx): void {
  const s = e.store;
  on('GET', '/api/projects/:id/unified/identity', async (c) => { const p = s.project(c.p[0]!); return identity(p.doc, s.lookup, await unifiedFacts(e, p.id, true)); });
  on('GET', '/api/projects/:id/unified/stages', (c) => job(async () => { const p = s.project(c.p[0]!); const { readiness: _r, ...x } = stages(p.doc, await unifiedFacts(e, p.id), s.lookup); return x; }));
  on('GET', '/api/projects/:id/unified/unverified', (c) => job(async () => { const p = s.project(c.p[0]!); return unverifiedReport(p.doc, s.lookup, await unifiedFacts(e, p.id)); }));
  // Two revisions of one project, or one revision against the design as it stands. What stood beside the design then is taken from what stands beside it now: results, files and readings are kept, and never deleted by a change.
  /* What the ticked items of a waiting proposal would touch on every workbench. They are applied to a copy that is thrown away: nothing is stored and nothing is decided. */
  on('POST', '/api/projects/:id/unified/across', async (c) => { const b = z.object({ proposal: z.string().max(60), only: z.array(z.string().max(60)).max(200).optional() }).strict().parse(await c.body()); const p = s.project(c.p[0]!); const pr = s.proposal(p.id, b.proposal); const items = waitingItems(pr).filter((i) => !b.only || b.only.includes(i.id)); /* On top of what it was worked out on, as in the preview. */ const waits = pr.buildsOn.filter((x) => groundOf(s.proposal(p.id, x)).state === 'waits'); let from = p.doc; if (waits.length) try { from = pendingOn(s, p, waits).doc; } catch { /* the preview says why it no longer fits */ } return across(e, p.id, items, originOf(pr.source, pr.actor), from); });
  on('POST', '/api/projects/:id/unified/ripple', async (c) => { const b = z.object({ from: z.number().int().min(0), to: z.number().int().min(0).nullable().default(null) }).strict().parse(await c.body()); const p = s.project(c.p[0]!); const f = await job(() => unifiedFacts(e, p.id)); return ripple(s.revisionDoc(p.id, b.from), b.to === null ? p.doc : s.revisionDoc(p.id, b.to), s.lookup, f); });
}
/** The same question for any list of items: what would have to be looked at again, grouped by workbench. Items that cannot be applied are left out and counted. */
export async function across(e: Engine, id: string, items: Parameters<typeof applyItems>[1], origin: Parameters<typeof applyItems>[3], doc?: ProjectDoc): Promise<{ groups: { bench: string; title: string; entries: { state: 'stale' | 'look'; what: string; why: string }[] }[]; changed: { ref: string; how: string }[]; skipped: number; says: string }> {
  const s = e.store; const p = s.project(id); const from = doc ?? p.doc; const r = applyItems(from, items, s.lookup, origin, new Date().toISOString()); const f = await unifiedFacts(e, p.id, true); const x = ripple(from, r.doc, s.lookup, f); const hits = x.entries.filter((y) => y.state !== 'unaffected'); const skipped = r.results.filter((y) => !y.ok).length;
  const groups = [...new Set(hits.map((y) => y.bench))].map((b) => ({ bench: b as string, title: RIPPLE_BENCHES[b], entries: hits.filter((y) => y.bench === b).slice(0, 20).map((y) => ({ state: y.state as 'stale' | 'look', what: y.what, why: y.why })) }));
  return { groups, changed: x.changed, skipped, says: hits.length ? `${hits.length} ${hits.length === 1 ? 'thing' : 'things'} on ${groups.length} ${groups.length === 1 ? 'workbench' : 'workbenches'} would have to be looked at again. This is worked out from the records, on a copy.` : 'Nothing on another workbench rests on what these items change, as far as the records show.' };
}
