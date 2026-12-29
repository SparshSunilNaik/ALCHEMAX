// Routes of the firmware workbench: what the wiring asks of the code, what is proven for each kind of board, and programs that arrive as proposals.
import { z } from 'zod';
import { FW_EXAMPLES, FW_TARGETS, fwBoard, fwDeploy, fwFindings, fwGenerate, fwItems, fwMark, fwTargets, fwUses, GENERATED, missingDeps, type FwExample } from '../../core/fwplan.ts';
import type { Engine } from '../engine.ts';
import { UserError } from '../files.ts';
import type { ToolId } from '../tools.ts';
export interface AreaCtx { e: Engine; /** Registers a route. ":id" stands for one path part, which arrives in c.p. */ on: (method: string, path: string, h: (c: { p: string[]; body: () => Promise<unknown>; url: URL; res: import('node:http').ServerResponse }) => unknown) => void; /** Wraps slow work, so that not too much runs at once. */ job: <T>(f: () => T) => T }

const BUILDS = ['firmware-build', 'host-test', 'object-compile', 'syntax-check']; const TEXT = /\.(c|cc|cpp|cxx|h|hpp|ino|py|ini|txt|cmake)$/i;
/** The source files as text. Large and unreadable ones are left out: they are no hand-written source. */
/** The sources for the comparison. A file that is too large, cannot be read or comes after the two hundredth is given without its text and with the reason, so that it counts as not compared and is not passed over. */
export function fwSources(e: Engine, id: string): { path: string; text: string; skipped?: string }[] { return e.fwFiles(id).filter((f) => TEXT.test(f.path) && /* Notes beside the sources are no source. A long one is passed over, and nothing is said about it. */ !(f.bytes >= 200_000 && /\.txt$/i.test(f.path) && !/(?:^|\/)CMakeLists\.txt$/i.test(f.path))).slice(0, 400).map((f, i) => { if (i >= 200) return { path: f.path, text: '', skipped: 'more than 200 files' }; if (f.bytes >= 200_000) return { path: f.path, text: '', skipped: 'larger than 200 kB' }; try { return { path: f.path, text: e.fwRead(id, f.path).text }; } catch { return { path: f.path, text: '', skipped: 'it could not be read' }; } }); }
/** Everything the firmware page shows besides the files: a picture of the moment, worked out again each time. */
export async function fwPlan(e: Engine, id: string) {
  const p = e.store.project(id); const lookup = e.store.lookup; const b = fwBoard(p.doc, lookup); const stages = await e.fwStages(id); const files = fwSources(e, id);
  const ids = [...new Set(Object.values(FW_TARGETS).flatMap((t) => t.tools))]; const tools = await Promise.all(ids.map(async (t) => { const s = (await e.tools.status(t as ToolId)).s; return { id: t, state: s.state, version: s.version }; }));
  const arts = e.store.artifacts(p.id); const of = (ev: string) => arts.filter((a) => a.evidenceId === ev).map((a) => ({ name: a.path, sha256: a.sha256, bytes: a.bytes }));
  const findings = fwFindings(p.doc, files, lookup); /* A build of sources that describe an older wiring proves nothing about this design, also when no file changed since. */ const old = findings.some((x) => ['fw.stale', 'fw.pins.stale', 'fw.board'].includes(x.rule)); const c = stages.compiled ? { ...stages.compiled, stale: stages.compiled.stale || old } : null; const images = c ? of(c.evidenceId).filter((a) => /\.(uf2|bin|hex)$/.test(a.name)) : [];
  const builds = e.store.evidenceList(p.id, { limit: 300 }).filter((x) => BUILDS.includes(x.kind)).slice(0, 8).map((x) => { const o = x.outputs as { log?: string; diagnostics?: { severity: string }[]; exitCode?: number | null; ended?: string | null }; const i = x.inputs as { sources?: unknown[]; sandboxed?: boolean }; return { evidenceId: x.id, kind: x.kind, title: x.title, outcome: x.outcome, tool: `${x.tool} ${x.toolVersion}`, at: x.created, docVersion: x.docVersion, sources: i.sources?.length ?? 0, sandboxed: !!i.sandboxed, ended: o.ended ?? null, errors: (o.diagnostics ?? []).filter((d) => d.severity === 'error').length, artifacts: of(x.id), missing: x.outcome === 'pass' ? [] : missingDeps(o.log ?? '') }; });
  const good = c && c.outcome === 'pass' && !c.stale ? images.find((a) => a.name.endsWith('.uf2')) ?? images[0] ?? null : null;
  return {
    board: b ? { ref: b.part.ref, name: b.spec.name, id: b.spec.id, target: b.target } : null, framework: p.doc.firmware?.framework ?? null, canGenerate: !!p.doc.firmware && GENERATED.includes(p.doc.firmware.framework), examples: FW_EXAMPLES, uses: fwUses(p.doc, lookup), mark: fwMark(p.doc, lookup), findings,
    targets: fwTargets({ tools, target: b?.target ?? null, framework: p.doc.firmware?.framework ?? null, sourceFiles: stages.sourceFiles, compiled: c ? { outcome: c.outcome, stale: c.stale, tool: c.tool, images: images.map((a) => a.name) } : null }), builds, deploy: fwDeploy(good, b?.spec.name ?? null),
  };
}
/** Writes a program for what is wired and hands it in as a proposal. Nothing is written to a file here. */
export function fwOffer(e: Engine, id: string, want: FwExample[], actor: 'owner' | 'mcp' = 'owner', /** The program that asked, when one did. It is named in the proposal, because the rules that wrote the files did not decide to. */ asker?: string) {
  const p = e.store.project(id); if (!p.doc.firmware) throw new UserError('Set up the firmware first: choose how to write it on the Firmware page.', 409);
  const g = fwGenerate(p.doc, e.store.lookup, p.doc.firmware.framework, want); if ('no' in g) throw new UserError(g.no, 409);
  const pr = e.fwPropose(id, { title: `A program from the wiring of ${p.doc.name}`.slice(0, 200), reason: [...(actor === 'mcp' ? [`Asked for by ${(asker ?? 'an AI program').replace(/[^\w .-]/g, '').slice(0, 60) || 'an AI program'}, a program and not you.`] : []), 'Written from the wiring as it is now. Nothing is compiled or run by accepting it.', ...g.says].join(' ').slice(0, 4000), items: fwItems(g) }, actor);
  e.store.emit('bench.work', { what: 'program', n: Object.keys(g.files).length }, { projectId: p.id, actor: actor === 'mcp' ? 'mcp' : 'owner' });
  return { proposalId: pr.id, files: Object.keys(g.files), made: g.made, says: g.says };
}
export function routes({ e, on, job }: AreaCtx): void {
  on('GET', '/api/projects/:id/firmware/plan', (c) => job(() => fwPlan(e, c.p[0]!)));
  on('POST', '/api/projects/:id/firmware/generate', async (c) => { const b = z.object({ want: z.array(z.enum(Object.keys(FW_EXAMPLES) as [FwExample, ...FwExample[]])).max(8).default([]) }).strict().parse(await c.body()); return job(() => fwOffer(e, c.p[0]!, b.want)); });
}
