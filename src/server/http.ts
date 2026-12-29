import { outside } from '../core/subject.ts';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { basename, extname, join, normalize, sep } from 'node:path';
import { z } from 'zod';
import { TOPICS, type Topic } from '../core/advise.ts';
import { railBudgets } from '../core/budget.ts';
import { runChecks } from '../core/checks.ts';
import { electrical } from '../core/electrical.ts';
import { effects, headline } from '../core/effects.ts';
import type { Guide } from '../core/invention.ts';
import { needs, readList, standIns, toCsv } from '../core/owned.ts';
import { alternatives } from '../core/replace.ts';
import { parseReadings } from '../core/measure.ts';
import { ProjectDoc, Stage } from '../core/project.ts';
import { buildNets } from '../core/wiring.ts';
import { cyberdeck, CYBERDECK_NAME } from '../../starters/cyberdeck.ts';
import { example } from '../../starters/examples.ts';
import { climateDial, plantWatch } from '../../starters/samples.ts';
import { EXAMPLE_IDS } from '../core/examples.ts';
import { checkBackup, listBackups, makeBackup } from './backup.ts';
import { BUNDLE_MAX, exportBundle, importBundle } from './bundle.ts';
import { scanDevices } from './devices.ts';
import { Engine, ROOT, VERSION } from './engine.ts';
import { readInside, sha256, UserError } from './files.ts';
import { Clients } from './clients.ts';
import { providerViews } from './providers.ts';
import { CONTRACT, contracts, REACH } from './contract.ts';
import { AT_ONCE, CLASSES, MODEL_CALLS, PARALLEL, PLAN_MAX, RUN_MS } from '../core/plan.ts';
import { Findings } from './findings.ts';
import { Handoff } from './handoff.ts';
import { Worker } from './worker.ts';
import { Gateway } from './gateway.ts';
import { Harnesses } from './harness.ts';
import { Desk, FILE_MAX } from './research/desk.ts';
import { FactSchema, Identity, OriginName, review } from '../core/research.ts';
import { CatalogPart, Pin } from '../core/catalog.ts';
import { byHand } from '../core/evidence.ts';
import type { Act } from '../core/talk.ts';
import { labRegistry } from './labtools.ts';
import { freshLab } from '../core/lab.ts';
import { routes as mechRoutes } from './areas/mech.ts';
import { routes as labRoutes } from './areas/lab.ts';
import { routes as fabRoutes } from './areas/fab.ts';
import { routes as firmwareRoutes } from './areas/firmware.ts';
import { routes as packageRoutes } from './areas/package.ts';
import { routes as unifiedRoutes } from './areas/unified.ts';
import { Minds } from './minds.ts';
import { ask, Ollama, propose } from './ollama.ts';
import { Orchestrator } from './orchestrator.ts';
import { Talk } from './talk.ts';
import { BAUDS, RESET_WARNING, SerialMonitor } from './serial.ts';
import type { ToolId } from './tools.ts';

export const COOKIE = 'alchemax_session';
export function sessionToken(dir: string): string {
  const f = join(dir, 'session-token');
  if (existsSync(f)) { const t = readFileSync(f, 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(t)) return t; }
  const t = randomBytes(32).toString('hex'); writeFileSync(f, t, { mode: 0o600 }); chmodSync(f, 0o600); return t;
}
const same = (a: string, b: string) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Token bucket per class of work. Local use never gets near it; a runaway page or client does. */
export class Bucket { private n: number; private t = Date.now(); size: number; perSec: number; constructor(size: number, perSec: number) { this.size = size; this.perSec = perSec; this.n = size; } take() { const now = Date.now(); this.n = Math.min(this.size, this.n + ((now - this.t) / 1000) * this.perSec); this.t = now; if (this.n < 1) return false; this.n--; return true; } }

type Ctx = { req: IncomingMessage; res: ServerResponse; url: URL; p: string[]; body: () => Promise<unknown> };
type Handler = (c: Ctx) => unknown | Promise<unknown>;
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.json': 'application/json' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HEAD = { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), serial=(), usb=(), bluetooth=()' };

const LOCKED_HEAD = { ...HEAD, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };
const LOCKED = `<!doctype html><html lang="en"><meta charset="utf-8"><title>ALCHEMAX is locked</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#12121a;color:#ecebf5;font:16px/1.6 system-ui"><main style="max-width:30rem;padding:2rem"><h1 style="font-size:1.5rem">This browser has no key yet</h1><p>ALCHEMAX only opens for the person who started it. Go to the terminal where it is running and open the link printed there, or run <code>npm start</code> again.</p><p>You need to do this once per browser.</p></main></html>`;

export interface AppOptions { port: number; engine: Engine; dataDir: string; dist?: string; ollama?: Ollama; harnesses?: Harnesses; serial?: SerialMonitor; desk?: Desk; clients?: Clients }
export interface App { server: Server; token: string; url: () => string; close: () => Promise<void> }

export async function startApp(o: AppOptions): Promise<App> {
  const e = o.engine; const s = e.store; const token = sessionToken(o.dataDir); const dist = o.dist ?? join(ROOT, 'dist'); const ollama = o.ollama ?? new Ollama(); const harnesses = o.harnesses ?? new Harnesses();
  const writes = new Bucket(60, 10); const jobs = new Bucket(15, 0.5); let port = o.port;
  const routes: [string, RegExp, Handler][] = [];
  const on = (m: string, path: string, h: Handler) => routes.push([m, new RegExp(`^${path.replaceAll(':id', '([\\w-]+)')}$`), h]);
  const job = <T>(f: () => T) => { if (!jobs.take()) throw new UserError('That is a lot of jobs at once. Wait a moment.', 429); return f(); };
  const desk = o.desk ?? new Desk(e, o.dataDir);
  const view = (id: string) => {
    const p = s.project(id); const used = new Set(p.doc.parts.map((x) => x.componentId));
    return { project: outside(p), seals: s.shown(p), revisions: s.revisions(p.id), evidence: e.evidenceRows(p).map(({ outputs, inputs, ...x }) => ({ ...x, summary: brief(outputs), model: (inputs as { model?: string })?.model })), artifacts: s.artifacts(p.id), measurements: s.measurements(p.id), notes: s.notes(p.id), proposals: s.proposals(p.id).map((x) => ({ ...x, outdated: x.status === 'open' && !x.buildsOn.length ? Object.fromEntries(s.outdated(p, x)) : {} })), assembly: s.assemblyLog(p.id), undo: s.undoState(p.id), tasks: s.tasks({ projectId: p.id, limit: 20 }).map(({ result: _r, ...t }) => t), parts: s.parts().filter((x) => used.has(x.id)) };
  };
  const brief = (x: unknown) => { const v = x as { counts?: Record<string, number>; table?: { label: string; value: string }[]; value?: number; unit?: string }; return v?.counts ? `${v.counts.error} errors, ${v.counts.warning} warnings, ${v.counts.unknown} unknown` : v?.table?.[0] ? `${v.table[0].label}: ${v.table[0].value}` : v?.value !== undefined ? `${v.value} ${v.unit}` : ''; };

  on('GET', '/api/state', async () => ({ version: VERSION, seq: s.lastSeq(), askable: desk.askable, damaged: s.damaged(), engineers: s.engineers(), active: s.tasks({ active: true }).map(({ result: _r, ...t }) => t), projects: s.projects().map(({ doc, ...p }) => ({ ...p, summary: doc.summary, parts: doc.parts.length, connections: doc.connections.length, checks: { total: doc.checks.length, passed: doc.checks.filter((c) => c.status === 'pass').length }, measured: s.measurements(p.id).filter((m) => m.confirmed && !m.withdrawn).length })), archived: s.projects(true).map(({ doc: _d, ...p }) => p), settings: { level: s.setting('level', 'beginner'), mcpWrite: s.setting('mcp.write', 'on'), mcpRun: s.setting('mcp.run', 'off'), mcpFree: s.setting('mcp.free', 'on'), reader: s.setting('talk.model', 'auto'), welcomed: s.setting('welcomed', 'no'), research: s.setting('research.outside', 'on'), sound: 'off' } }));
  on('GET', '/api/catalog', () => ({ parts: s.parts(), own: s.userParts().map((p) => p.id) }));
  on('POST', '/api/catalog', async (c) => { const p = CatalogPart.parse(await c.body()); return s.saveUserPart(byHand(p, s.isUserPart(p.id) ? s.lookup(p.id) : undefined)); });
  on('POST', '/api/projects', async (c) => { const b = z.object({ name: z.string().trim().min(1).max(120), summary: z.string().max(2000).default('') }).strict().parse(await c.body()); return e.createProject(b.name, b.summary); });
  on('POST', '/api/draft', async (c) => { const S = z.string().trim(); const b = z.object({ idea: S.max(2000), name: S.max(120).optional(), board: S.max(80).optional(), place: S.max(200).optional(), power: S.max(200).optional(), limits: z.array(S.max(400)).max(10).default([]), budget: z.object({ amount: z.number().finite().min(0).max(1e9).optional(), currency: z.string().regex(/^[A-Z]{3}$/) }).strict().optional(), own: z.array(S.max(40)).max(40).default([]) }).strict().parse(await c.body()); const own = b.own.map((id) => s.ownedItem(id).doc).map((d) => ({ name: d.name, ...(d.componentId ? { componentId: d.componentId } : {}) })); if (b.idea.length < 8 && !own.length) throw new UserError('Say in a few words what it should do, or choose a part you own.'); const { idea, own: _o, ...rest } = b; return job(() => e.draft(idea, { ...rest, own } as Guide)); });
  // A copy keeps the design and forgets what was proven, built or decided about the first one.
  on('POST', '/api/projects/:id/copy', async (c) => { const b = z.object({ name: z.string().trim().min(1).max(120) }).strict().parse(await c.body()); const o = s.project(c.p[0]!); const p = s.createProject({ ...structuredClone(o.doc), name: b.name, replacements: [], envelope: o.doc.envelope.map(({ measured: _m, ...x }) => x), steps: o.doc.steps.map((x) => ({ ...x, done: false })), checks: o.doc.checks.map(({ evidenceId: _e, ...x }) => ({ ...x, status: 'pending' as const })), lab: freshLab(o.doc.lab) }, { origin: 'copy', stage: 'architecture', trusted: o.trusted }); s.createRevision(p.id, `Copied from ${o.name}`.slice(0, 200), 'Results, measurements and finished steps stay with the first project.'); return { id: p.id, slug: p.slug }; });
  on('POST', '/api/projects/from-draft', async (c) => { const b = z.object({ doc: ProjectDoc }).strict().parse(await c.body()); const p = s.createProject(b.doc, { origin: 'invention studio', stage: 'requirements' }); s.createRevision(p.id, 'First draft', 'As it left the Invention Studio.'); return { id: p.id, slug: p.slug }; });
  // Fictional sample projects. Each one is marked as a sample in its name, its summary and its record.
  on('POST', '/api/starters/sample', async (c) => { const b = z.object({ which: z.enum(['climate', 'plant', ...EXAMPLE_IDS]) }).strict().parse(await c.body()); const p = s.createProject((b.which === 'climate' ? climateDial(s.parts()) : b.which === 'plant' ? plantWatch(s.parts()) : example(b.which, s.parts())), { origin: 'sample', demo: true, stage: 'architecture' }); return { id: p.id, slug: p.slug }; });
  on('POST', '/api/starters/cyberdeck', () => { const p = s.createProject(cyberdeck(s.parts()), { origin: 'starter', slug: 'cyberdeck-prototype-zero', stage: 'architecture' }); s.createRevision(p.id, 'Starter', 'As delivered with ALCHEMAX.'); return { id: p.id, slug: p.slug }; });
  // Only names of folders below data/backups go out. Restoring is left to the command line, because it needs ALCHEMAX to be stopped.
  on('GET', '/api/backups', () => listBackups(o.dataDir));
  on('POST', '/api/backups', () => job(() => { const r = makeBackup(o.dataDir, VERSION); checkBackup(r.dir); s.emit('data.backed-up', { projects: r.manifest.projects, files: r.manifest.files.length }, { actor: 'owner' }); return { name: basename(r.dir), projects: r.manifest.projects, files: r.manifest.files.length, damaged: r.damaged }; }));
  on('POST', '/api/import', async (c) => { const p = importBundle(s, await readBody(c.req, BUNDLE_MAX + 1_000_000), { allowDuplicate: c.url.searchParams.get('again') === '1' }); return { id: p.id, slug: p.slug }; });
  on('GET', '/api/projects/:id', (c) => view(c.p[0]!));
  on('PUT', '/api/projects/:id/doc', async (c) => { const b = z.object({ version: z.number().int(), doc: ProjectDoc, seen: z.array(z.string().max(400)).max(200).default([]) }).strict().parse(await c.body()); const old = s.project(c.p[0]!).doc; const project = s.updateDoc(c.p[0]!, b.version, (d) => ({ ...b.doc, steps: b.doc.steps.map((x) => ({ ...x, done: d.steps.find((y) => y.id === x.id)?.done ?? false })) }), 'owner', { seen: b.seen }); /* A saved design passes nothing. Where the page still shows a pass, it says why there is none. */ const not = b.doc.checks.flatMap((x) => { const is = x.status === 'pass' ? project.doc.checks.find((y) => y.id === x.id && y.status !== 'pass') : undefined; return is ? [`"${is.text.slice(0, 80)}" is open. ${is.lapsed ?? 'A check passes only when you tick it.'}`] : []; });
    return { project: outside(project), seals: s.shown(project), undo: s.undoState(c.p[0]!), says: not[0] ?? headline(effects(old, project.doc, s.lookup)) }; });
  // The only way to pass a check. The page says what it showed, so a tick never speaks of something that nobody saw.
  on('POST', '/api/projects/:id/checks/:id/tick', async (c) => { const b = z.object({ shown: z.string().max(64), evidenceId: z.string().max(60).optional() }).strict().parse(await c.body()); s.tickCheck(c.p[0]!, c.p[1]!, b.shown, b.evidenceId); return view(c.p[0]!); });
  on('POST', '/api/projects/:id/stage', async (c) => { const b = z.object({ stage: Stage }).strict().parse(await c.body()); s.setStage(c.p[0]!, b.stage); return view(c.p[0]!); });
  on('POST', '/api/projects/:id/archive', async (c) => { const b = z.object({ archived: z.boolean() }).strict().parse(await c.body()); s.setArchived(c.p[0]!, b.archived); return {}; });
  on('POST', '/api/projects/:id/trust', async (c) => { const b = z.object({ trusted: z.boolean() }).strict().parse(await c.body()); s.setTrusted(c.p[0]!, b.trusted); return view(c.p[0]!); });
  on('DELETE', '/api/projects/:id', (c) => { s.deleteProject(c.p[0]!); return {}; });
  on('GET', '/api/projects/:id/export', (c) => { const p = s.project(c.p[0]!); const b = exportBundle(s, p.id, VERSION); c.res.setHeader('content-disposition', `attachment; filename="${p.slug}.alchemax.json"`); return b; });
  on('POST', '/api/projects/:id/revisions', async (c) => { const b = z.object({ label: z.string().trim().min(1).max(200), note: z.string().max(2000).default('') }).strict().parse(await c.body()); return e.revision(c.p[0]!, b.label, b.note); });
  on('GET', '/api/projects/:id/revisions/(\\d+)', (c) => outside(s.revisionDoc(c.p[0]!, Number(c.p[1]))));
  on('POST', '/api/projects/:id/revisions/(\\d+)/restore', (c) => { s.restoreRevision(c.p[0]!, Number(c.p[1])); return view(c.p[0]!); });
  on('GET', '/api/projects/:id/analysis', (c) => { const p = s.project(c.p[0]!); return { checks: runChecks(p.doc, s.lookup), rails: railBudgets(p.doc, s.lookup), nets: buildNets(p.doc, s.lookup).map((n) => ({ id: n.id, name: n.name, kind: n.kind, pins: n.pins.map((x) => ({ ref: x.ref, pin: x.pin })), connections: n.connections.map((x) => x.id) })) }; });
  on('GET', '/api/projects/:id/electrical', (c) => electrical(s.project(c.p[0]!).doc, s.lookup));
  on('POST', '/api/projects/:id/validate', (c) => job(() => e.validate(c.p[0]!)));
  on('POST', '/api/projects/:id/budget', (c) => job(() => e.budget(c.p[0]!)));
  on('POST', '/api/projects/:id/export-design', (c) => job(() => e.exportDesign(c.p[0]!)));
  on('POST', '/api/projects/:id/measurements', async (c) => s.recordMeasurement(c.p[0]!, await c.body(), 'owner'));
  on('POST', '/api/projects/:id/measurements/:id/confirm', (c) => s.confirmMeasurement(c.p[0]!, c.p[1]!));
  on('POST', '/api/projects/:id/notes', async (c) => { const b = z.object({ kind: z.enum(['observation', 'diagnostic', 'decision', 'lesson']), title: z.string().trim().min(1).max(300), body: z.string().max(20_000) }).strict().parse(await c.body()); return { id: s.addNote(c.p[0]!, b, 'owner') }; });
  on('POST', '/api/projects/:id/measurements/import', async (c) => { const b = z.object({ text: z.string().max(200_000), instrument: z.string().trim().min(1).max(200), conditions: z.string().max(1000).default('') }).strict().parse(await c.body()); const r = parseReadings(b.text); if (r.errors.length) throw new UserError(`Nothing was imported. ${r.errors[0]}${r.errors.length > 1 ? `, and ${r.errors.length - 1} more problems` : ''}.`); if (!r.rows.length) throw new UserError('There are no readings in this text'); return s.db.tx(() => ({ imported: r.rows.map((x) => s.recordMeasurement(c.p[0]!, { ...x, instrument: b.instrument, conditions: b.conditions }, 'owner', 'imported').id).length })); });
  on('POST', '/api/projects/:id/measurements/:id/withdraw', async (c) => { const b = z.object({ reason: z.string().max(600) }).strict().parse(await c.body()); return s.withdrawMeasurement(c.p[0]!, c.p[1]!, b.reason); });
  // Undo, comparison, proposals, assembly
  on('POST', '/api/projects/:id/(undo|redo)', async (c) => { const b = z.object({ version: z.number().int() }).strict().parse(await c.body()); s.undo(c.p[0]!, b.version, c.p[1] === 'redo'); return view(c.p[0]!); });
  on('GET', '/api/projects/:id/compare', (c) => { const n = (k: string) => { const v = c.url.searchParams.get(k) ?? 'now'; if (v !== 'now' && !/^\d{1,6}$/.test(v)) throw new UserError('Choose two revisions'); return v === 'now' ? 'now' as const : Number(v); }; return e.compare(c.p[0]!, n('from'), n('to')); });
  on('POST', '/api/projects/:id/integrity', (c) => e.integrity(c.p[0]!));
  on('POST', '/api/projects/:id/advise', async (c) => { const b = z.object({ topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]]) }).strict().parse(await c.body()); return job(() => e.advise(c.p[0]!, b.topic)); });
  const Ids = z.array(z.string().max(48)).max(120).default([]); const Swap = z.object({ ref: z.string().max(8), componentId: z.string().max(64) }).strict();
  // What the owner drew. It takes the same way as every other proposal, so nothing is in the design before it was looked at.
  on('POST', '/api/projects/:id/proposals', async (c) => s.addProposal(s.project(c.p[0]!).id, await c.body(), { source: 'owner', author: '', actor: 'owner' }));
  on('POST', '/api/projects/:id/proposals/:id/preview', async (c) => { const b = z.object({ items: z.array(z.string().max(48)).max(120).optional() }).strict().parse(await c.body()); return e.preview(c.p[0]!, c.p[1]!, b.items); });
  on('POST', '/api/projects/:id/proposals/:id/decide', async (c) => { const b = z.object({ version: z.number().int(), accept: Ids, reject: Ids, seen: z.array(z.string().max(400)).max(200).default([]) }).strict().parse(await c.body()); const r = e.decide(c.p[0]!, c.p[1]!, b.version, b.accept, b.reject, b.seen);
    // After a replacement the old results no longer describe the design, so rules and budget run at once.
    const swapped = r.proposal.items.some((i) => i.op.op === 'part.replace' && b.accept.includes(i.id)); const again = swapped ? (await Promise.all([e.validate(r.project.id), ...(r.project.doc.rails.length ? [e.budget(r.project.id)] : [])])).map((t) => ({ title: t.title, summary: t.summary })) : [];
    return { revision: r.revision, status: r.proposal.status, again, kept: r.kept }; });
  on('GET', '/api/projects/:id/replace/:id', (c) => { const p = s.project(c.p[0]!); return { alternatives: alternatives(p.doc, c.p[1]!, s.parts(), s.lookup) }; });
  on('POST', '/api/projects/:id/replace/preview', async (c) => { const b = Swap.parse(await c.body()); return e.replacement(c.p[0]!, b.ref, b.componentId); });
  on('POST', '/api/projects/:id/replace', async (c) => { const b = Swap.parse(await c.body()); return job(() => e.proposeReplacement(c.p[0]!, b.ref, b.componentId)); });
  on('POST', '/api/projects/:id/assembly', async (c) => { const b = z.object({ stepId: z.string().max(60).nullable(), action: z.enum(['started', 'done', 'reopened', 'failed', 'observation', 'paused', 'resumed']), note: z.string().max(2000).default(''), confirmed: z.array(z.string().max(2000)).max(10).default([]) }).strict().parse(await c.body()); s.assembly(c.p[0]!, b.stepId, b.action, b); return view(c.p[0]!); });
  on('GET', '/api/evidence/:id', (c) => outside(s.evidence(c.p[0]!)));
  on('GET', '/api/artifacts/:id', (c) => {
    const r = s.db.get<{ project_id: string; path: string; sha256: string }>('SELECT project_id,path,sha256 FROM artifacts WHERE id=?', c.p[0]!); if (!r) throw new UserError('That artifact does not exist', 404);
    const buf = readInside(s.projectDir(s.project(r.project_id)), r.path); if (sha256(buf) !== r.sha256) throw new UserError('This file changed since it was recorded, or a newer one replaced it. Open the latest version instead.', 409);
    // Always a download, never rendered: artifacts may hold text from anywhere.
    c.res.writeHead(200, { ...HEAD, 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${r.path.split('/').pop()}"`, 'content-length': buf.length }); c.res.end(buf); return undefined;
  });
  // Firmware
  on('GET', '/api/projects/:id/firmware', async (c) => ({ files: e.fwFiles(c.p[0]!), steering: e.fwSteering(c.p[0]!), stages: await e.fwStages(c.p[0]!) }));
  on('GET', '/api/projects/:id/firmware/file', (c) => e.fwRead(c.p[0]!, c.url.searchParams.get('path') ?? ''));
  on('PUT', '/api/projects/:id/firmware/file', async (c) => { const b = z.object({ path: z.string(), text: z.string().max(400_000), expected: z.string().nullable() }).strict().parse(await c.body()); return e.fwWrite(c.p[0]!, b.path, b.text, b.expected); });
  on('DELETE', '/api/projects/:id/firmware/file', (c) => { e.fwDelete(c.p[0]!, c.url.searchParams.get('path') ?? ''); return {}; });
  on('POST', '/api/projects/:id/firmware/create', async (c) => { const b = z.object({ framework: z.string() }).strict().parse(await c.body()); return job(() => e.fwCreate(c.p[0]!, b.framework as never)); });
  on('POST', '/api/projects/:id/firmware/pins', (c) => e.fwPins(c.p[0]!));
  on('POST', '/api/projects/:id/firmware/build', async (c) => { const b = z.object({ tool: z.string(), allowDownloads: z.boolean().optional(), fqbn: z.string().max(100).optional() }).strict().parse(await c.body()); return job(() => e.build(c.p[0]!, b.tool as ToolId, { ...(b.allowDownloads ? { allowDownloads: true } : {}), fqbn: b.fqbn })); });
  // The workbenches of 1.4 to 1.7 bring their own routes.
  for (const r of [mechRoutes, labRoutes, fabRoutes, firmwareRoutes, packageRoutes, unifiedRoutes]) r({ e, on: on as never, job });
  // PCB and mechanical
  on('GET', '/api/projects/:id/pcb', (c) => ({ files: e.pcbFiles(c.p[0]!) }));
  on('POST', '/api/projects/:id/pcb/generate', (c) => job(() => e.pcbGenerate(c.p[0]!)));
  on('POST', '/api/projects/:id/pcb/import', async (c) => { const b = z.object({ name: z.string(), text: z.string().max(12_000_000) }).strict().parse(await readBody(c.req, 13_000_000)); e.pcbImport(c.p[0]!, b.name, b.text); return {}; });
  on('POST', '/api/projects/:id/pcb/check', async (c) => { const b = z.object({ file: z.string() }).strict().parse(await c.body()); return job(() => e.pcbCheck(c.p[0]!, b.file)); });
  on('POST', '/api/projects/:id/pcb/gerbers', async (c) => { const b = z.object({ file: z.string() }).strict().parse(await c.body()); return job(() => e.pcbExport(c.p[0]!, b.file)); });
  on('POST', '/api/projects/:id/enclosure', (c) => job(() => e.enclosure(c.p[0]!)));
  on('POST', '/api/projects/:id/enclosure/openscad', (c) => job(() => e.scadRender(c.p[0]!)));
  // Simulation
  on('POST', '/api/simulate', async (c) => { const b = z.object({ projectId: z.string().nullable(), model: z.string(), engine: z.enum(['analytical', 'simplified', 'ngspice']), params: z.record(z.string(), z.unknown()), text: z.string().max(2000).default('') }).strict().parse(await c.body()); return job(() => e.simulate(b.projectId, b.model, b.engine, b.params, b.text)); });
  on('POST', '/api/circuit', async (c) => { const b = z.object({ projectId: z.string().nullable(), circuit: z.unknown() }).strict().parse(await c.body()); return job(() => e.circuit(b.projectId, b.circuit)); });
  // What the owner has. This list stays here: it is part of a backup, but never of an exported project.
  const Ver = z.object({ version: z.number().int() }).strict(); const file = (c: Ctx, name: string, text: string) => { const b = Buffer.from(text); c.res.writeHead(200, { ...HEAD, 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${name}"`, 'content-length': b.length }); c.res.end(b); };
  on('GET', '/api/owned', () => ({ items: s.owned() }));
  on('POST', '/api/owned', async (c) => s.addOwned(await c.body()));
  on('GET', '/api/owned/export', (c) => { if (c.url.searchParams.get('as') === 'csv') return file(c, 'my-parts.csv', toCsv(s.owned(), s.lookup)); return file(c, 'my-parts.json', JSON.stringify({ format: 'alchemax-owned', version: 1, items: s.owned().map(({ doc: { uses: _u, ...d } }) => d) }, null, 1)); });
  on('POST', '/api/owned/import', async (c) => { const b = z.object({ text: z.string().max(2_000_000), apply: z.boolean().default(false), skip: z.array(z.number().int()).max(1000).default([]) }).strict().parse(await c.body()); const r = readList(b.text, s.parts()); if (!b.apply) return { ...r, added: 0 }; const go = r.items.filter((_, i) => !b.skip.includes(i)); s.db.tx(() => { for (const x of go) s.addOwned(x.doc, 'imported'); }); return { ...r, added: go.length }; });
  on('GET', '/api/owned/:id', (c) => ({ item: s.ownedItem(c.p[0]!), log: s.ownedLog(c.p[0]!) }));
  on('PUT', '/api/owned/:id', async (c) => { const b = Ver.extend({ doc: z.unknown() }).strict().parse(await c.body()); return s.updateOwned(c.p[0]!, b.version, (d) => ({ ...(b.doc as object), uses: d.uses })); });
  on('POST', '/api/owned/:id/remove', async (c) => { s.removeOwned(c.p[0]!, Ver.parse(await c.body()).version); return {}; });
  on('POST', '/api/owned/:id/use', async (c) => { const b = z.object({ projectId: z.string().max(60), ref: z.string().max(12), quantity: z.number().int().min(0).max(100000) }).strict().parse(await c.body()); return s.allocate(c.p[0]!, b.projectId, b.ref, b.quantity); });
  on('GET', '/api/projects/:id/readiness', (c) => e.readiness(c.p[0]!));
  on('GET', '/api/projects/:id/owned', (c) => { const p = s.project(c.p[0]!); const items = s.owned(); return { needs: needs(p.doc, p.id, items, s.lookup), standIns: standIns(p.doc, items, s.parts(), s.lookup) }; });
  // Every project against the shelf: what is there, what is missing.
  on('GET', '/api/builds', () => { const items = s.owned(); return { builds: s.projects().filter((p) => !p.archived).map((p) => { const n = needs(p.doc, p.id, items, s.lookup); return { id: p.id, slug: p.slug, name: p.name, total: n.length, have: n.filter((x) => x.state === 'have' || x.state === 'reserved').length, maybe: n.filter((x) => x.state === 'maybe').length, missing: n.filter((x) => !['have', 'reserved', 'maybe'].includes(x.state)).map((x) => x.name) }; }) }; });
  // Component research. Nothing here runs without a click, and nothing of a project is sent.
  const Rid = z.string().max(40).nullable().default(null); const started = (id: string | null) => { if (id) s.project(id); return id; };
  on('GET', '/api/research', () => ({ ...desk.status(), dossiers: s.dossiers().map(({ doc, ...r }) => ({ ...r, documents: doc.documents.length, review: review(doc) })) }));
  on('POST', '/api/research/lists', async (c) => { const b = z.object({ force: z.boolean().default(false) }).strict().parse(await c.body()); return job(() => desk.lists(b.force)); });
  on('POST', '/api/research/check', () => job(() => desk.check()));
  on('POST', '/api/research/search', async (c) => { const b = z.object({ query: z.string().max(200), web: z.boolean().default(false) }).strict().parse(await c.body()); return job(() => desk.search(b.query, b.web)); });
  on('POST', '/api/research/open', async (c) => { const b = z.object({ url: z.string().max(600), query: z.string().max(200).default(''), name: z.string().trim().min(1).max(120).optional(), dossierId: Rid, projectId: Rid, origin: OriginName.exclude(['you', 'your-file']).optional() }).strict().parse(await c.body()); started(b.projectId); return job(() => desk.addUrl(b.url, b)); });
  on('POST', '/api/research/file', async (c) => { const q = c.url.searchParams; const b = z.object({ name: z.string().trim().min(1).max(200), query: z.string().max(200).default(''), dossierId: Rid, projectId: Rid, origin: OriginName.exclude(['you']).optional(), url: z.string().max(600).optional() }).strict().parse(Object.fromEntries(q)); started(b.projectId); const { name, ...rest } = b; const body = await readRaw(c.req, FILE_MAX); return job(() => desk.addFile(body, { ...rest, title: name })); });
  on('POST', '/api/research/keys', async (c) => { const b = z.object({ id: z.enum(['marginalia', 'brave', 'searxng']), value: z.string().max(300) }).strict().parse(await c.body()); desk.setKey(b.id, b.value); return {}; });
  const findings = new Findings(e, desk); on('GET', '/api/projects/:id/findings', (c) => ({ findings: findings.list(s.project(c.p[0]!).id, c.url.searchParams.get('session')) }));
  on('POST', '/api/findings/:id/check', async (c) => ({ finding: await findings.check(c.p[0]!) }));
  on('POST', '/api/findings/:id/take', async (c) => ({ dossierId: await findings.take(c.p[0]!) }));
  on('DELETE', '/api/findings/:id', (c) => { findings.remove(c.p[0]!); return {}; });
  on('GET', '/api/research/:id', (c) => desk.view(c.p[0]!));
  on('GET', '/api/research/:id/text/:id', (c) => { const m = s.dossier(c.p[0]!).doc.documents.find((x) => x.id === c.p[1]); const t = m && desk.text(m.sha256); if (!m || !t) throw new UserError('The text of this document is no longer kept here.', 404); const from = Math.max(0, Number(c.url.searchParams.get('from') ?? 0) || 0); const find = (c.url.searchParams.get('find') ?? '').toLowerCase().slice(0, 80); const list = t.blocks.map((x, i) => ({ i, where: x.where, kind: x.kind, text: x.text.slice(0, 1200) })).filter((x) => !find || x.text.toLowerCase().includes(find) || x.where.toLowerCase() === find); return { title: m.title, total: list.length, blocks: list.slice(from, from + 200) }; });
  on('PUT', '/api/research/:id', async (c) => {
    const b = z.object({ version: z.number().int(), identity: Identity.optional(), summary: z.string().max(400).optional(), decide: z.record(z.string().max(40), z.enum(['approved', 'rejected', 'unreviewed'])).optional(), edit: FactSchema.pick({ id: true, min: true, typ: true, max: true, text: true }).strict().optional(), add: FactSchema.pick({ key: true, min: true, typ: true, max: true, text: true, original: true, where: true, conditions: true, docId: true }).partial({ original: true, where: true, conditions: true, docId: true }).strict().optional(), origin: z.object({ docId: z.string().max(40), origin: OriginName.exclude(['you']) }).strict().optional(), pins: z.object({ like: z.string().max(60).optional(), list: z.array(Pin).max(120).default([]), src: z.string().max(600).optional() }).strict().nullable().optional(), table: z.object({ id: z.string().max(48), choose: z.record(z.string().regex(/^\d{1,3}$/), z.object({ role: Pin.shape.role, dir: Pin.shape.dir }).strict()), leave: z.array(z.string().regex(/^\d{1,3}$/)).max(120) }).strict().optional(), sheet: z.record(z.string().max(48), z.enum(['approved', 'rejected', 'unreviewed'])).optional() }).strict().parse(await c.body());
    const row = s.dossier(c.p[0]!); await desk.edit(row.id, b.version, b); return desk.view(row.id);
  });
  on('POST', '/api/research/:id/refresh', (c) => job(() => desk.refresh(c.p[0]!)));
  on('POST', '/api/research/:id/suggest', async (c) => { const b = z.object({ model: z.string().min(1).max(120) }).strict().parse(await c.body()); return job(() => desk.suggest(c.p[0]!, b.model, gateway.direct)); });
  on('POST', '/api/research/:id/newer', async (c) => { const b = z.object({ version: z.number().int(), docId: z.string().max(40) }).strict().parse(await c.body()); desk.useNewer(c.p[0]!, b.version, b.docId); return desk.view(c.p[0]!); });
  on('POST', '/api/research/:id/save', async (c) => { const b = z.object({ version: z.number().int() }).strict().parse(await c.body()); const r = desk.save(c.p[0]!, b.version); return { part: r.part, updated: r.updated }; });
  on('DELETE', '/api/research/:id', (c) => { s.deleteDossier(c.p[0]!); return {}; });
  on('GET', '/api/catalog/:id/history', (c) => ({ history: s.partHistory(c.p[0]!) }));
  // Lab
  on('GET', '/api/tasks', (c) => { const q = c.url.searchParams; const pick = (k: string) => { const v = q.get(k); return v ? { [k]: v } : {}; }; return { tasks: s.tasks({ ...pick('projectId'), ...pick('engineer'), ...pick('room'), limit: 30 }) }; });
  on('GET', '/api/tasks/:id', (c) => s.task(c.p[0]!));
  on('POST', '/api/tasks/:id/cancel', (c) => e.cancel(c.p[0]!));
  on('POST', '/api/demo', async (c) => { const b = z.object({ pass: z.boolean() }).strict().parse(await c.body()); return job(() => e.demo(b.pass)); });
  on('GET', '/api/events', (c) => { const q = c.url.searchParams; const n = (k: string) => { const v = Number(q.get(k)); return q.get(k) && Number.isInteger(v) && v >= 0 ? { [k]: v } : {}; }; return { events: outside(s.events({ ...n('before'), ...(q.get('projectId') ? { projectId: q.get('projectId')! } : {}), ...(q.get('type') ? { type: q.get('type')! } : {}), limit: 100 })) }; });
  // Intelligence, tools, settings
  on('GET', '/api/models', () => ollama.models());
  const gateway = new Gateway(e, ollama); const minds = new Minds(e, gateway); const clients = o.clients ?? new Clients(); on('GET', '/api/providers', () => providerViews(e, minds, clients, (id) => e.sessions.lastDone(id))); on('GET', '/api/providers/use', () => ({ days: 7, rows: gateway.use(7) }));
  // Conversations. An answer is worked out in the background, and open windows are told about every step.
  const orch = new Orchestrator(e, labRegistry(minds)); orch.recover(); e.sessions.recover(); const talk = new Talk(e, minds, orch, desk); const Pick = z.string().regex(/^[A-Za-z]{1,4}\d{1,4}$/).nullable().default(null);
  on('GET', '/api/drafts/:id', (c) => talk.drafts.view(c.p[0]!));
  on('POST', '/api/drafts/:id/create', async (c) => { const b = z.object({ name: z.string().trim().min(1).max(120) }).strict().parse(await c.body()); return job(() => talk.build(c.p[0]!, b.name)); });
  on('GET', '/api/projects/:id/memory', (c) => talk.memory.view(c.p[0]!)); on('POST', '/api/projects/:id/memory', async (c) => talk.memory.add(c.p[0]!, await c.body())); on('DELETE', '/api/projects/:id/memory', (c) => { talk.memory.clear(c.p[0]!); return talk.memory.view(c.p[0]!); });
  on('PATCH', '/api/projects/:id/memory/:id', async (c) => talk.memory.edit(c.p[0]!, c.p[1]!, await c.body())); on('DELETE', '/api/projects/:id/memory/:id', (c) => { talk.memory.remove(c.p[0]!, c.p[1]!); return {}; });
  on('GET', '/api/threads', (c) => { const p = c.url.searchParams.get('project'); return talk.threads.list(p ? s.project(p).id : null); });
  on('POST', '/api/threads', async (c) => { const b = z.object({ project: z.string().max(120).nullable() }).strict().parse(await c.body()); return talk.view(talk.create(b.project).id); });
  on('GET', '/api/threads/:id', (c) => talk.view(c.p[0]!));
  on('POST', '/api/threads/:id/messages', async (c) => { const b = z.object({ text: z.string().max(2000), selected: Pick, pressed: z.boolean().default(false) }).strict().parse(await c.body()); return job(() => talk.send(c.p[0]!, b.text, b.selected, b.pressed)); });
  on('POST', '/api/threads/:id/press', async (c) => { const b = z.object({ message: z.string().max(60), do: z.object({ act: z.string().max(20) }).loose() }).strict().parse(await c.body()); return job(() => talk.press(c.p[0]!, b.message, b.do as Act)); });
  on('POST', '/api/threads/:id/cancel', (c) => talk.cancel(c.p[0]!));
  on('POST', '/api/threads/:id/clear', async (c) => { await talk.clear(c.p[0]!); return talk.view(c.p[0]!); });
  on('POST', '/api/threads/:id/reader', async (c) => { const b = z.object({ choice: z.string().min(1).max(120), all: z.boolean().default(false) }).strict().parse(await c.body()); return talk.choose(c.p[0]!, b.choice, b.all); });
  on('POST', '/api/threads/:id/let-go', (c) => talk.letGo(c.p[0]!));
  on('DELETE', '/api/threads/:id', async (c) => { await talk.remove(c.p[0]!); return {}; });
  // Sessions. Only the owner can pause, stop, answer or delete one. A client has no way to these addresses.
  const ses = e.sessions; on('GET', '/api/sessions', (c) => { const p = c.url.searchParams.get('project'); return ses.list(p ? s.project(p).id : null, c.url.searchParams.get('open') === '1'); }); on('GET', '/api/sessions/:id', (c) => { const x = ses.get(c.p[0]!); return { session: x, lines: ses.lines(x.id), start: hand.start(x) }; });
  const hand = new Handoff(e, gateway, clients, new Worker(e, gateway, { desk })); hand.recover(); hand.tidy(); on('POST', '/api/handoff/preview', async (c) => hand.preview(await c.body())); on('POST', '/api/handoff', async (c) => { const b = await c.body(); return job(async () => { const r = await hand.prepare(b); if (r.session.threadId) talk.handed(r.session.threadId, r.session.id); return r; }); }); on('POST', '/api/sessions/:id/run', (c) => job(() => hand.run(c.p[0]!)));
  on('POST', '/api/sessions/:id/pause', (c) => ses.pause(c.p[0]!)); on('POST', '/api/sessions/:id/resume', (c) => ses.resume(c.p[0]!)); on('POST', '/api/sessions/:id/cancel', (c) => ses.cancel(c.p[0]!)); on('POST', '/api/sessions/:id/answer', async (c) => ses.answer(c.p[0]!, z.object({ text: z.string().max(1000) }).strict().parse(await c.body()).text));
  on('DELETE', '/api/sessions/:id', (c) => { ses.remove(c.p[0]!); return {}; }); on('POST', '/api/sessions/clear', async (c) => { const b = z.object({ project: z.string().max(120).nullable() }).strict().parse(await c.body()); return { removed: ses.clear(b.project ? s.project(b.project).id : null) }; });
  on('GET', '/api/minds', () => minds.status()); on('POST', '/api/minds/test', async (c) => { const b = z.object({ model: z.string().min(1).max(120) }).strict().parse(await c.body()); return job(() => minds.test(b.model)); });
  on('POST', '/api/ask', async (c) => { const b = z.object({ projectId: z.string().nullable(), model: z.string().min(1).max(120), question: z.string().max(1500) }).strict().parse(await c.body()); return job(() => ask(e, gateway.direct, b.projectId ? s.project(b.projectId) : null, b.model, b.question)); });
  on('POST', '/api/projects/:id/propose', async (c) => { const b = z.object({ model: z.string().min(1).max(120), focus: z.string().max(300).default('') }).strict().parse(await c.body()); return job(() => propose(e, gateway.direct, s.project(c.p[0]!), b.model, b.focus)); });
  on('GET', '/api/contracts', () => ({ version: CONTRACT, reach: REACH, classes: CLASSES, message: { steps: PLAN_MAX, minutes: RUN_MS / 60_000, together: PARALLEL, model: MODEL_CALLS, requests: AT_ONCE }, tools: contracts() }));
  on('GET', '/api/tools', async (c) => ({ tools: await e.tools.all(c.url.searchParams.get('fresh') === '1'), harnesses: await harnesses.status() }));
  on('POST', '/api/devices/scan', () => job(() => e.task('device.scan', { title: 'List connected devices, read only' }, async (ctx) => { const r = await scanDevices(ctx.signal); return { ok: true, summary: `Saw ${r.usb.length} USB device${r.usb.length === 1 ? '' : 's'} and ${r.ports.length} serial port${r.ports.length === 1 ? '' : 's'}. Nothing was opened.`, result: { count: r.usb.length + r.ports.length } }; }).then(async (t) => ({ task: t, scan: await scanDevices() }))));
  // Serial monitor. Only the owner's browser reaches it; AI clients have no tool for it.
  const serial = o.serial ?? new SerialMonitor(); serial.onClose = (port, lines, reason) => s.emit('serial.closed', { port, lines, reason }, { actor: 'owner' });
  on('GET', '/api/serial/ports', () => ({ ports: serial.ports(), bauds: BAUDS, warning: RESET_WARNING, state: serial.state(), supported: process.platform !== 'win32' }));
  on('POST', '/api/serial/open', async (c) => { const b = z.object({ port: z.string().max(20), baud: z.number().int(), understood: z.literal(true, 'Read the note about resets first') }).strict().parse(await c.body()); const st = await serial.open(b.port, b.baud); s.emit('serial.opened', { port: st.port!, baud: b.baud }, { actor: 'owner' }); return st; });
  on('GET', '/api/serial/read', (c) => { const n = Number(c.url.searchParams.get('after') ?? 0); return serial.read(Number.isInteger(n) && n >= 0 ? n : 0); });
  on('GET', '/api/serial/export', (c) => { const b = Buffer.from(serial.text()); c.res.writeHead(200, { ...HEAD, 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="serial-log.txt"', 'content-length': b.length }); c.res.end(b); });
  on('POST', '/api/serial/close', () => { serial.close(); return serial.state(); });
  on('POST', '/api/settings', async (c) => { const b = z.union([z.object({ key: z.literal('level'), value: z.enum(['beginner', 'intermediate', 'advanced']) }).strict(), z.object({ key: z.enum(['mcp.write', 'mcp.run', 'mcp.free']), value: z.enum(['on', 'off']) }).strict(), z.object({ key: z.literal('research.outside'), value: z.enum(['on', 'off']) }).strict(), z.object({ key: z.literal('talk.model'), value: z.string().min(1).max(120) }).strict(), z.object({ key: z.literal('welcomed'), value: z.literal('yes') }).strict()]).parse(await c.body()); if (b.key === 'talk.model') await minds.check(b.value); s.setSetting(b.key, b.value, b.key === 'level' || b.key === 'welcomed'); return {}; });

  /** A list inside a list inside a list takes a hundred times its size in memory once it is read, so the brackets are counted before. */
  function plausible(b: Buffer): boolean { let deep = 0; let all = 0; let text = false; for (let i = 0; i < b.length; i++) { const c = b[i]!; if (text) { if (c === 0x5c) i++; else if (c === 0x22) text = false; } else if (c === 0x22) text = true; else if (c === 0x5b || c === 0x7b) { if (++deep > 120 || ++all > 1_500_000) return false; } else if (c === 0x5d || c === 0x7d) deep--; } return true; }
  async function readBody(req: IncomingMessage, max: number): Promise<unknown> {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new UserError('Send JSON', 415);
    const parts: Buffer[] = []; let n = 0;
    for await (const c of req as AsyncIterable<Buffer>) { n += c.length; if (n > max) { throw new UserError('That is too large', 413); } parts.push(c); }
    const whole = Buffer.concat(parts); parts.length = 0; if (!plausible(whole)) throw new UserError('That is not a file ALCHEMAX has written: it is nested far too deep or has far too many parts.', 413);
    try { return JSON.parse(whole.toString('utf8')); } catch { throw new UserError('That is not valid JSON'); }
  }

  /** For documents. A page of another site cannot send this type without asking first, and it is refused then. */
  async function readRaw(req: IncomingMessage, max: number): Promise<Buffer> {
    if (!/^application\/octet-stream\b/.test(req.headers['content-type'] ?? '')) throw new UserError('Send the file itself', 415); if (Number(req.headers['content-length']) > max) throw new UserError(`Documents can be up to ${Math.round(max / 1e6)} MB`, 413);
    const parts: Buffer[] = []; let n = 0; for await (const c of req as AsyncIterable<Buffer>) { n += c.length; if (n > max) throw new UserError(`Documents can be up to ${Math.round(max / 1e6)} MB`, 413); parts.push(c); } return Buffer.concat(parts);
  }

  // Live events
  const streams = new Set<{ res: ServerResponse; seq: number }>();
  let version = s.db.get<{ data_version: number }>('PRAGMA data_version')!.data_version;
  const flush = () => { for (const st of streams) { for (const ev of s.events({ after: st.seq, limit: 500 })) { st.res.write(`id: ${ev.seq}\ndata: ${JSON.stringify(outside(ev))}\n\n`); st.seq = ev.seq; } } };
  let told = s.lastSeq();
  let sweep: NodeJS.Timeout | undefined; const onStored = () => { flush(); clearTimeout(sweep); sweep = setTimeout(() => { try { hand.tidy(); } catch { /* closing */ } }, 1500); sweep.unref(); if (harnesses.size) for (const ev of s.events({ after: told, limit: 500 })) { told = ev.seq; harnesses.publish(outside(ev)); } };
  s.bus.on('event', onStored);
  // What is said goes to open windows only. It has no number, so it never moves the place in the event log.
  talk.on((n) => { const t = `event: talk\ndata: ${JSON.stringify(n)}\n\n`; for (const st of streams) st.res.write(t); });
  // Another process (the MCP server) writes to the same database; data_version tells us cheaply when it has.
  const poll = setInterval(() => { if (!streams.size && !harnesses.size) return; const v = s.db.get<{ data_version: number }>('PRAGMA data_version')!.data_version; if (v !== version) { version = v; onStored(); } }, 400);
  const beat = setInterval(() => { for (const st of streams) st.res.write(': beat\n\n'); }, 20_000);

  const send = (res: ServerResponse, code: number, body: unknown) => { const b = Buffer.from(JSON.stringify(body)); res.writeHead(code, { ...HEAD, 'content-type': 'application/json', 'cache-control': 'no-store', 'content-length': b.length }); res.end(b); };
  const allowedHost = (h: string | undefined) => h === `127.0.0.1:${port}` || h === `localhost:${port}`;

  const server = createServer(async (req, res) => {
    try {
      // Blocks DNS rebinding: a hostile name that resolves to 127.0.0.1 still sends its own Host header.
      if (!allowedHost(req.headers.host)) { res.writeHead(421, HEAD); return void res.end('Unknown host'); }
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`); const method = req.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/open') {
        if (!same(url.searchParams.get('key') ?? '', token)) { res.writeHead(403, LOCKED_HEAD); return void res.end(LOCKED); }
        res.writeHead(303, { ...HEAD, 'set-cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, location: '/' }); return void res.end();
      }
      const jar = Object.fromEntries((req.headers.cookie ?? '').split(';').map((x) => x.trim().split('=') as [string, string])); const authed = same(jar[COOKIE] ?? '', token) || same((req.headers.authorization ?? '').replace(/^Bearer /, ''), token);
      if (!url.pathname.startsWith('/api/')) {
        if (method !== 'GET' && method !== 'HEAD') { res.writeHead(405, HEAD); return void res.end(); }
        if (!authed && !url.pathname.startsWith('/assets/')) { res.writeHead(401, LOCKED_HEAD); return void res.end(LOCKED); }
        return serveStatic(url.pathname, res);
      }
      if (!authed) return send(res, 401, { error: 'Open ALCHEMAX from the link in the terminal first.' });
      const origin = req.headers.origin; const site = req.headers['sec-fetch-site'];
      if ((origin && origin !== `http://${req.headers.host}`) || (site && site !== 'same-origin' && site !== 'none')) return send(res, 403, { error: 'Requests from other sites are not accepted.' });
      if (method !== 'GET') { if (req.headers['x-alchemax'] !== '1') return send(res, 403, { error: 'Missing request marker.' }); if (!writes.take()) return send(res, 429, { error: 'Too many requests. Wait a moment.' }); }
      if (method === 'GET' && url.pathname === '/api/stream') {
        if (streams.size >= 12) return send(res, 429, { error: 'Too many open windows.' });
        const from = Number(req.headers['last-event-id'] ?? url.searchParams.get('after') ?? NaN); // no start point means from now on, not from the beginning
        const st = { res, seq: Number.isInteger(from) && from >= 0 ? from : s.lastSeq() };
        res.writeHead(200, { ...HEAD, 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); res.write('retry: 1500\n\n'); streams.add(st); req.on('close', () => streams.delete(st)); return flush();
      }
      for (const [m, re, h] of routes) {
        const hit = re.exec(url.pathname); if (!hit || m !== method) continue;
        const r = await h({ req, res, url, p: hit.slice(1).map(decodeURIComponent), body: () => readBody(req, 6_000_000) });
        if (!res.headersSent) send(res, 200, r ?? {}); return;
      }
      send(res, 404, { error: 'There is nothing at this address.' });
    } catch (err) {
      if (res.headersSent) return void res.end();
      if (err instanceof URIError || (err as NodeJS.ErrnoException).code === 'ERR_INVALID_URL') return send(res, 400, { error: 'That address is not valid.' });
      if (err instanceof UserError) return send(res, err.status, { error: err.message, ...err.data });
      if (err instanceof z.ZodError) { const i = err.issues[0]!; return send(res, 400, { error: `${i.message}${i.path.length ? ` (${i.path.join(' ')})` : ''}` }); }
      if (err instanceof Error && err.name === 'UnitError') return send(res, 400, { error: err.message });
      if (err instanceof Error && /Unit/.test(err.constructor.name)) return send(res, 400, { error: err.message });
      console.error(err); send(res, 500, { error: 'ALCHEMAX hit an internal error. Details are in the terminal.' });
    }
  });
  server.requestTimeout = 60_000; server.headersTimeout = 10_000; server.maxHeadersCount = 60;

  function serveStatic(path: string, res: ServerResponse) {
    const rel = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, ''); let f = join(dist, rel);
    if (f !== dist && !f.startsWith(dist + sep)) { res.writeHead(404, HEAD); return void res.end(); }
    if (!existsSync(f) || !statSync(f).isFile()) { if (extname(rel)) { res.writeHead(404, HEAD); return void res.end(); } f = join(dist, 'index.html'); }
    if (!existsSync(f)) { res.writeHead(503, { ...HEAD, 'content-type': 'text/plain' }); return void res.end('The interface has not been built yet. Run: npm run build'); }
    const b = readFileSync(f); res.writeHead(200, { ...HEAD, 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'content-length': b.length, 'cache-control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-store' }); res.end(b);
  }
  // Loopback only. There is no option to bind elsewhere.
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(o.port, '127.0.0.1', () => { const a = server.address(); if (a && typeof a === 'object') port = a.port; ok(); }); });
  return { server, token, url: () => `http://127.0.0.1:${port}`, close: () => new Promise((r) => { talk.close(); hand.close(); clearTimeout(sweep); clearInterval(poll); clearInterval(beat); serial.close('ALCHEMAX stopped.'); s.bus.off('event', onStored); for (const st of streams) st.res.end(); server.closeAllConnections(); server.close(() => r()); }) };
}
/** First run only: puts the Cyberdeck starter in place so the table is not empty. */
export function seed(e: Engine) {
  if (e.store.setting('seeded', 'no') === 'yes') return;
  e.store.db.tx(() => { if (!e.store.projects().some((p) => p.name === CYBERDECK_NAME)) { const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'starter', actor: 'system', slug: 'cyberdeck-prototype-zero', stage: 'architecture' }); e.store.createRevision(p.id, 'Starter', 'As delivered with ALCHEMAX.', 'system'); } e.store.setSetting('seeded', 'yes', true); });
}
