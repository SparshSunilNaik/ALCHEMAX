// Routes of the unified model: one identity for every part across the workbenches, what a change reaches, the thirteen stages and what is not verified. They only read.
import { z } from 'zod';
import { railBudgets } from '../../core/budget.ts';
import { runChecks } from '../../core/checks.ts';
import { needs } from '../../core/owned.ts';
import { identity, ripple, stages, unverifiedReport, type UFacts } from '../../core/unified.ts';
import type { Engine } from '../engine.ts';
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
  on('POST', '/api/projects/:id/unified/ripple', async (c) => { const b = z.object({ from: z.number().int().min(0), to: z.number().int().min(0).nullable().default(null) }).strict().parse(await c.body()); const p = s.project(c.p[0]!); const f = await job(() => unifiedFacts(e, p.id)); return ripple(s.revisionDoc(p.id, b.from), b.to === null ? p.doc : s.revisionDoc(p.id, b.to), s.lookup, f); });
}
