// Routes of fabrication: the bill of materials, the worksheet for shops, the order of assembly and what is prepared. They only read. Every change goes through a proposal or the owner's own edit.
import { bom, bomCsv, worksheetCsv } from '../../core/bom.ts';
import { runChecks } from '../../core/checks.ts';
import { fabReadiness } from '../../core/fab.ts';
import { assemblyOrder, orderProblems } from '../../core/fabassembly.ts';
import type { Engine } from '../engine.ts';
export interface AreaCtx { e: Engine; /** Registers a route. ":id" stands for one path part, which arrives in c.p. */ on: (method: string, path: string, h: (c: { p: string[]; body: () => Promise<unknown>; url: URL; res: import('node:http').ServerResponse }) => unknown) => void; /** Wraps slow work, so that not too much runs at once. */ job: <T>(f: () => T) => T }
export function routes({ e, on }: AreaCtx): void {
  const s = e.store; const list = (id: string) => { const p = s.project(id); return { p, b: bom(p.doc, s.owned(), s.lookup, { projectId: p.id, all: s.parts() }) }; };
  on('GET', '/api/projects/:id/bom', (c) => list(c.p[0]!).b);
  // The text travels inside JSON, and the page saves it as a file. So no address of this program ever answers with something a browser would open.
  on('GET', '/api/projects/:id/bom/csv', (c) => { const { p, b } = list(c.p[0]!); s.emit('bench.work', { what: 'bom', n: b.lines.length }, { projectId: p.id }); return { name: `${p.slug}-bill-of-materials.csv`, text: bomCsv(b) }; });
  on('GET', '/api/projects/:id/bom/worksheet', (c) => { const { p, b } = list(c.p[0]!); s.emit('bench.work', { what: 'bom', n: b.lines.length }, { projectId: p.id }); return { name: `${p.slug}-procurement-worksheet.csv`, text: worksheetCsv(b) }; });
  on('GET', '/api/projects/:id/assembly/order', (c) => { const p = s.project(c.p[0]!); return { ...assemblyOrder(p.doc, s.lookup), problems: orderProblems(p.doc.steps) }; });
  on('GET', '/api/projects/:id/fab/readiness', (c) => { const p = s.project(c.p[0]!); return fabReadiness(p.doc, { version: p.version, evidence: s.evidenceList(p.id, { limit: 60 }).map((x) => ({ kind: x.kind, docVersion: x.docVersion, outcome: x.outcome })), artifacts: s.artifacts(p.id).map((a) => ({ path: a.path, kind: a.kind })), findings: runChecks(p.doc, s.lookup).findings.map((f) => ({ severity: f.severity, title: f.title })) }); });
}
