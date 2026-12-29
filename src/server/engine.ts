import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { crosses, type Fence } from '../core/account.ts';
import { weigh, type Condition, type Outcome } from '../core/conditions.ts';
import { note, settlePending } from './pending.ts';
import { budgetRows, budgetSays, supplyErrors, railBudgets, bomTotal } from '../core/budget.ts';
import { effects } from '../core/effects.ts';
import { advise, TOPICS, type Topic } from '../core/advise.ts';
import type { CatalogPart } from '../core/catalog.ts';
import { lift, stillSame } from '../core/lift.ts';
import { Circuit, circuitIssues, circuitResult, netlists, nodesOf, secondLook, whyFailed } from '../core/circuit.ts';
import { everyFinding, checkOnce, runChecks, type CheckReport } from '../core/checks.ts';
import type { Proposal } from './store.ts';
import { TASK_KINDS, type Actor, type EventPayload, type TaskKind } from '../core/events.ts';
import { diffDocs, diffFindings, shortDiff } from '../core/diff.ts';
import { explainDiagnostic, FRAMEWORK_INFO, picoCmake, pinsHeader, scaffold } from '../core/firmware.ts';
import { type Guide, draftInvention } from '../core/invention.ts';
import { fileName, kicadNetlist, kicadSchematic, parseSexp } from '../core/kicad.ts';
import { Framework, type Enclosure, type Level, type ProjectDoc } from '../core/project.ts';
import { outdatedText } from '../core/basis.ts';
import { CannotChange, CHANGE_NAMES, impactBlocks, together, workOut, type ChangeWish, type OneOf } from '../core/change.ts';
import { impact, isElectrical, torn } from '../core/impact.ts';
import { applyItems, originOf, previewItems, waitingItems, type ProposalItem } from '../core/proposal.ts';
import { benchDiff, benchFindings } from '../core/crosscheck.ts';
import { groundOf, pendingOn, type Pending } from './supposed.ts';
import { fwSources } from './areas/firmware.ts';
import { needs } from '../core/owned.ts';
import { readiness } from '../core/readiness.ts';
import { replaceReport } from '../core/replace.ts';
import { compare, ofKind, sentence, type Subject } from '../core/subject.ts';
import { checkParams, ENGINE_LEVEL, simModel, type SimEngine, type SimResult } from '../core/sim.ts';
import { showMa, showV, showW, UnitError } from '../core/units.ts';
import { assemblySteps, bomCsv, connectionCsv } from '../core/wiring.ts';
import { Sessions } from './sessions.ts';
import { cleanRel, inside, listFiles, placeInside, readInside, sha256, UserError, writeInside } from './files.ts';
import { inspectImage, PICO_BOARDS } from '../core/image.ts';
import { inspectStl, type MeshReport } from '../core/mesh.ts';
import { describeEnd, readMade, run, sandboxAvailable, scrub, type RunResult } from './runner.ts';
import { scadSource, solidInput, stl } from './shapes.ts';
import { Store, type Evidence, type ProjectRow, type TaskRow, newId } from './store.ts';
import { LOCAL_TOOLS, PICO, Toolbox, type ToolId } from './tools.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..');
export const VERSION = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
const depVersion = (n: string) => (JSON.parse(readFileSync(join(ROOT, 'node_modules', n, 'package.json'), 'utf8')) as { version: string }).version;

/** The workflow a job belongs to. Cancelling the workflow cancels its jobs, and the workflow learns which jobs it caused. */
export interface Scope { signal: AbortSignal; job: (id: string) => void; /** For whom the work is done and with which tool. */ by?: { provider: string | null; session: string | null; tool: string } }
/** How work with foreign data is locked in: it reads the program and nothing else, writes nothing, starts nothing and reaches no network. */
export const CLOSED = ['--no-warnings', '--permission', `--allow-fs-read=${join(ROOT, 'node_modules')}`, `--allow-fs-read=${join(ROOT, 'src')}`, `--allow-fs-read=${join(ROOT, 'package.json')}`];
const READ = 'A local model read your message, so check that this is what you meant.';
export interface TaskCtx { id: string; signal: AbortSignal }
export interface TaskOutcome { ok: boolean; summary: string; evidenceId?: string; result?: unknown }
const MAX_RUNNING = 2; const MAX_WAITING = 12;
const FW_DIR = 'firmware'; const FW_SKIP = /(^|\/)(build|\.pio|managed_components|__pycache__)(\/|$)/i;
const TEXT_EXT = /\.(c|cc|cpp|cxx|h|hpp|ino|py|ini|txt|md|json|cmake|csv|yaml|yml|toml|ld|s)$/i;

/** Files that a build tool may run or obey, as opposed to files that it only compiles. */
export const steersBuild = (path: string, all: string[]) => !/\.(c|cc|cpp|cxx|h|hpp|ino|md|csv|s|txt)$/i.test(path) && !(/\.py$/i.test(path) && !all.some((f) => /(^|\/)(platformio\.ini|CMakeLists\.txt)$/i.test(f))) || /(^|\/)CMakeLists\.txt$/i.test(path);
export interface Diagnostic { file: string; line: number | null; severity: 'error' | 'warning'; message: string; help: string | null }
export function parseDiagnostics(text: string): Diagnostic[] {
  const out: Diagnostic[] = []; const seen = new Set<string>();
  // Lines are cut before any pattern sees them: a crafted line must not be able to keep the server busy.
  const at = /line (\d+)/.exec(text)?.[1];
  for (const full of text.split('\n', 20_000)) { const l = full.slice(0, 1000);
    const m = /^(.{1,300}?):(\d+)(?::(\d+))?:\s*(?:fatal )?(error|warning):\s*(.{1,500})/.exec(l) ?? null;
    const ld = !m && /^(?:ld|clang|clang\+\+|collect2|\S*\/ld):/i.test(l) && /undefined|error|symbol/i.test(l) ? l.slice(l.indexOf(':') + 1).trim().replace(/^(?:error|warning): ?/i, '') : '';
    const py = !m && !ld && /^(\w*Error): (.*)$/.exec(l);
    const d: Diagnostic | null = m ? { file: m[1]!, line: Number(m[2]), severity: m[4] as 'error' | 'warning', message: m[5]!, help: explainDiagnostic(m[5]!) } : ld ? { file: 'linker', line: null, severity: 'error', message: ld, help: explainDiagnostic(ld) } : py ? { file: 'python', line: Number(at) || null, severity: 'error', message: l.slice(0, 500), help: explainDiagnostic(l) } : null;
    if (!d) continue;
    const k = `${d.file}:${d.line}:${d.message}`; if (seen.has(k)) continue; seen.add(k); out.push(d);
    if (out.length >= 100) break;
  }
  return out;
}

export class Engine {
  store: Store; tools: Toolbox; sessions: Sessions;
  private running = 0; private waiting: (() => void)[] = []; private aborts = new Map<string, AbortController>(); private poll: NodeJS.Timeout | null = null;
  private scope = new AsyncLocalStorage<Scope>();
  readonly dataDir: string;
  /** Conditions that came with a wish. They reach every change that is worked out for it, however deep. */
  private terms = new AsyncLocalStorage<{ list: Condition[]; no: Fence[]; found: Outcome[] }>();
  /** The conditions that the request being worked on was made with, word for word. */
  saidWith(rest = false): string[] { return (this.terms.getStore()?.list ?? []).filter((c) => !rest || c.rest).map((c) => c.text); }
  async under<T>(list: Condition[], work: () => Promise<T>, no: Fence[] = []): Promise<{ r: T; found: Outcome[] }> { if (!list.length && !no.length) return { r: await work(), found: [] }; const box = { list, no, found: [] as Outcome[] }; return { r: await this.terms.run(box, work), found: box.found }; }
  /** Stores a proposal that rules worked out. One that breaks a condition of the wish is not stored, and what cannot be judged is written into it. */
  private put(p: ProjectRow, v: { title: string; reason: string; items: ProposalItem[] }, o: Parameters<Store['addProposal']>[2]) {
    /* An AI program chose it, and the rules only did the sums. */ if (o.actor === 'mcp' && o.source === 'rules') { o = { ...o, author: 'An AI program. The rules worked it out' }; }
    /* Whatever the rules prepare says itself what the rules have against it. */ if (o.source === 'rules' || o.source === 'owner') { const w = previewItems(this.store.project(p.id).doc, v.items, this.store.lookup, originOf(o.source, o.actor), new Date().toISOString()); const fresh = [...w.findings.added.filter((f) => f.severity === 'error'), ...w.stops.filter((x) => x.rule.startsWith('mech.'))]; if (fresh.length) v = { ...v, reason: `Read this first: the rules report ${fresh.length === 1 ? 'a new error' : `${fresh.length} new errors`} with this change. ${fresh.slice(0, 4).map((f) => `${f.title}.`).join(' ')} ${v.reason}`.slice(0, 2000) }; }
    const box = this.terms.getStore(); if (!box) return this.store.addProposal(p.id, v, o); /* What the owner excluded by name is compared with the finished change, whatever the sentence looked like. */ const no = crosses(v.items, box.no, (c) => this.store.lookup(c)?.name); if (no) throw new UserError(`${no} Nothing was prepared.`); if (!box.list.length) return this.store.addProposal(p.id, v, o); const now = this.store.project(p.id).doc; const next = applyItems(now, v.items, this.store.lookup, originOf(o.source, o.actor), new Date().toISOString()).doc; const got = box.list.map((c) => weigh(c, now, next, this.store.lookup, new Set(this.store.owned().flatMap((r) => (r.doc.componentId ? [r.doc.componentId] : []))))); box.found.push(...got);
    const bad = got.filter((x) => x.state === 'broken'); if (bad.length) throw new UserError(`This would break what you asked for. ${bad.map((x) => `"${x.text}": ${x.says}`).join(' ')} Nothing was prepared.`);
    return this.store.addProposal(p.id, { ...v, reason: `${v.reason.slice(0, 1200)} You also said: ${got.map((x) => `"${x.text.slice(0, 160)}" (${x.state === 'kept' ? 'kept' : 'not proven'})`).join(', ')}.`.slice(0, 2000) }, o);
  }
  constructor(dataDir: string, o: { catalogDir?: string; toolPath?: string } = {}) {
    this.dataDir = dataDir;
    this.store = new Store(dataDir, o.catalogDir ?? join(ROOT, 'catalog')); this.sessions = new Sessions(this.store);
    /* What a program that is gone was about to write is finished or taken back before anybody reads it. */ for (const x of settlePending(dataDir, { root: (id) => { try { return this.fwRoot(this.store.project(id)); } catch (e) { /* A project that is gone needs nothing. One that cannot be read waits until it can. */ if (e instanceof UserError && e.status === 404) return null; throw e; } }, accepted: (slip) => { let pr: Proposal; try { pr = this.store.proposal(slip.project, slip.proposal); } catch { return null; } /* A slip speaks only for files that this very proposal asked for. */ const ops = slip.items.map((i) => pr.items.find((x) => x.id === i)?.op); if (ops.length !== slip.files.length || !slip.files.every((f) => ops.some((o) => o?.op === 'firmware.file' && o.path === f.path && o.text === f.text))) return null; return slip.items.every((i) => pr.decisions[i] === 'accepted'); } })) { if (x.how === 'left alone') console.error(`A change was interrupted, and ${x.path} was changed since. It was left as it is.`); if (x.how === 'set aside') { console.error(`What is left of an interrupted change to ${x.path} could not be settled. It is kept in the folder "pending" of your data, and no file was touched for it any more.`); continue; } this.store.emit('firmware.files.changed', { path: x.path }, { projectId: x.project, actor: 'system' }); }
    this.tools = new Toolbox({ 'ngspice-wasm': `45.2 (eecircuit-engine ${depVersion('eecircuit-engine')})`, manifold: depVersion('manifold-3d') }, o.toolPath);
  }
  close() { for (const a of this.aborts.values()) a.abort(); if (this.poll) clearInterval(this.poll); this.store.close(); }

  // ---- Tasks -------------------------------------------------------------
  /** Everything started inside belongs to one workflow, however deep it is. */
  within<T>(scope: Scope, work: () => Promise<T>): Promise<T> { return this.scope.run(scope, work); }
  /** Runs work as a recorded task. Success is written only after the work has returned. */
  /** Is somebody free right now? Quick work does not queue behind a build. */
  get free() { return this.running < MAX_RUNNING && !this.waiting.length; }
  /** Is this called by a conversation? What was said there stays out of the log. */
  get inTalk() { return !!this.scope.getStore(); }
  async task(kind: TaskKind, o: { projectId?: string | null; title: string; actor?: Actor }, work: (ctx: TaskCtx) => Promise<TaskOutcome>): Promise<TaskRow> {
    const s = this.store; const { engineer, room } = TASK_KINDS[kind];
    if (this.waiting.length >= MAX_WAITING) throw new UserError('Too many jobs are waiting. Let some finish or cancel them.', 429);
    const by = this.scope.getStore()?.by; const id = newId('task'); const actor = o.actor ?? 'owner'; const projectId = o.projectId ?? null;
    const base = { taskId: id, kind, engineer, room, title: o.title.slice(0, 300), ...(by?.provider ? { by: by.provider } : {}) } as EventPayload<'task.queued'>; const at = { projectId, actor };
    s.db.tx(() => { s.db.run('INSERT INTO tasks(id,project_id,kind,engineer,room,title,status,actor,pid,created,provider,session,tool) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, projectId, kind, engineer, room, base.title, 'queued', actor, process.pid, new Date().toISOString(), by?.provider ?? null, by?.session ?? null, by?.tool ?? null); s.emit('task.queued', base, at); });
    const ac = new AbortController(); this.aborts.set(id, ac); this.watchCancels(); const scope = this.scope.getStore(); const stop = () => ac.abort(); scope?.job(id); if (scope?.signal.aborted) stop(); else scope?.signal.addEventListener('abort', stop, { once: true });
    const finish = (status: 'succeeded' | 'failed' | 'cancelled', r: { summary: string; evidenceId?: string | undefined; result?: unknown }) => {
      const summary = r.summary.slice(0, 600);
      s.db.tx(() => { s.db.run('UPDATE tasks SET status=?, summary=?, result=?, evidence_id=?, finished=? WHERE id=?', status, summary, r.result === undefined ? null : JSON.stringify(r.result), r.evidenceId ?? null, new Date().toISOString(), id); s.emit(`task.${status}`, { ...base, summary }, at); });
      return s.task(id);
    };
    try {
      if (this.running >= MAX_RUNNING) await new Promise<void>((res) => { this.waiting.push(res); ac.signal.addEventListener('abort', () => { const i = this.waiting.indexOf(res); if (i >= 0) { this.waiting.splice(i, 1); res(); } }, { once: true }); });
      if (ac.signal.aborted) return finish('cancelled', { summary: 'Cancelled before it started.' });
      this.running++;
      try {
        s.db.tx(() => { s.db.run("UPDATE tasks SET status='running', started=? WHERE id=?", new Date().toISOString(), id); s.emit('task.running', base, at); });
        const r = await work({ id, signal: ac.signal });
        if (ac.signal.aborted) return finish('cancelled', { summary: 'Cancelled. No result was recorded.' });
        return finish(r.ok ? 'succeeded' : 'failed', r);
      } catch (e) {
        if (ac.signal.aborted) return finish('cancelled', { summary: 'Cancelled. No result was recorded.' });
        const msg = e instanceof UserError || e instanceof UnitError ? e.message : e instanceof z.ZodError ? e.issues.map((i) => i.message).join('. ') : 'ALCHEMAX hit an internal error during this job.';
        if (!(e instanceof UserError || e instanceof UnitError || e instanceof z.ZodError)) console.error(e);
        return finish('failed', { summary: msg });
      } finally { this.running--; this.waiting.shift()?.(); }
    } finally { scope?.signal.removeEventListener('abort', stop); this.aborts.delete(id); if (!this.aborts.size && this.poll) { clearInterval(this.poll); this.poll = null; } }
  }
  /** Works across processes: the process that owns the task notices the flag. */
  cancel(taskId: string) { const t = this.store.task(taskId); if (!['queued', 'running'].includes(t.status)) return t; this.store.db.run('UPDATE tasks SET cancel_requested=1 WHERE id=?', taskId); this.aborts.get(taskId)?.abort(); return this.store.task(taskId); }
  private watchCancels() { this.poll ??= setInterval(() => { for (const r of this.store.db.all<{ id: string }>("SELECT id FROM tasks WHERE cancel_requested=1 AND status IN ('queued','running')")) this.aborts.get(r.id)?.abort(); }, 400); }

  /** What the result of a job stands on, taken before the work begins, because the design and the files can change while it runs. */
  private begin(p: ProjectRow, kind: string): Subject { return this.store.standsOn(p, p.doc)(ofKind(kind)); }
  /** `began` belongs to every job that takes time. When something it reads changed meanwhile, nobody can say which of the two the result speaks of, so it stands for neither. `own` are files that the tool itself writes into the project. */
  private proof(p: ProjectRow | null, ctx: TaskCtx, e: { kind: string; level: Level; title: string; outcome: Evidence['outcome']; tool: string; toolVersion: string; inputs: unknown; outputs: unknown }, began?: Subject, own: RegExp = /^$/) {
    let made: Subject | undefined; if (p) { made = this.begin(p, e.kind); if (began) { const less = (s: Subject): Subject => ({ ...s, on: Object.fromEntries(Object.entries(s.on).filter(([k]) => !own.test(k))) }); const moved = compare(less(began), less(made), p.doc); if (moved) made = { ...made, never: `${moved.says} while it was being worked out` }; } }
    return this.store.addEvidence({ projectId: p?.id ?? null, taskId: ctx.id, docVersion: p?.version ?? null, ...e }, made);
  }
  /** Says that something was left alone, and where the new file is. */
  private static aside = (x: { stem: string; beside: string[] }) => (x.beside.length ? ` ${basename(x.beside[0]!)} was changed by somebody else than ALCHEMAX, or nobody recorded who wrote it. It was left as it is, and the new version is called ${basename(x.stem)}.` : '');
  private requireTrust(p: ProjectRow) { if (!p.trusted) throw new UserError('This project was imported. Building it can run code that came with it. Look through its files, then mark it as trusted.', 403); }

  // ---- Projects ----------------------------------------------------------
  createProject(name: string, summary: string, actor: Actor = 'owner') { return this.task('project.create', { title: `Open a file for ${name}`, actor }, async () => { const { emptyDoc } = await import('../core/project.ts'); const p = this.store.createProject(emptyDoc(name, summary), { origin: 'blank', actor }); return { ok: true, summary: `${p.name} is ready.`, result: { projectId: p.id, slug: p.slug } }; }); }
  draft(idea: string, name: string | Guide | undefined, actor: Actor = 'owner') {
    if (idea.trim().length < 8) throw new UserError('Describe the idea in a sentence or two');
    return this.task('invention.draft', { title: 'Draft an invention', actor }, async () => { const d = draftInvention(idea, this.store.parts(), typeof name === 'string' ? { name } : name ?? {}); return { ok: true, summary: `Drafted ${d.doc.requirements.length} requirements and ${d.doc.parts.length} parts for you to review.`, result: d }; });
  }
  revision(id: string, label: string, note: string, actor: Actor = 'owner') { const p = this.store.project(id); return this.task('revision.create', { projectId: p.id, title: `Seal revision: ${label}`, actor }, async () => { /* A label such as "Approved by the owner" says who approved. So it says first who wrote that. */ const n = actor === 'mcp' ? this.store.createRevision(p.id, `By an AI program: ${label}`, `An AI program sealed this and wrote the label. ${note}`.trim(), actor) : this.store.createRevision(p.id, label, note, actor); return { ok: true, summary: `Revision ${n} is stored.`, result: { number: n } }; }); }

  /** Compares two stored designs. "now" is the current state. */
  compare(id: string, from: number | 'now', to: number | 'now') {
    const p = this.store.project(id); const get = (x: number | 'now') => (x === 'now' ? p.doc : this.store.revisionDoc(p.id, x)); const [a, b] = [get(from), get(to)]; const [x, y] = [runChecks(a, this.store.lookup), runChecks(b, this.store.lookup)];
    return { from, to, changes: diffDocs(a, b), effects: effects(a, b, this.store.lookup), findings: shortDiff(diffFindings(everyFinding(x), everyFinding(y))), counts: { from: x.counts, to: y.counts }, limits: 'This compares stored records with today\'s rules. It does not compare CAD geometry, KiCad files or firmware.' };
  }
  /** Is a recorded calculation still what the design gives today? Only the two that can be worked out at once are compared. */
  recheck(doc: ProjectDoc, e: { kind: string; inputs?: unknown; outputs: unknown }): 'same' | 'changed' | null {
    if (e.kind === 'power-budget') return JSON.stringify(budgetRows(railBudgets(doc, this.store.lookup))) === JSON.stringify((e.outputs as { rows?: unknown }).rows) ? 'same' : 'changed';
    // A simulation that was taken from the wiring stands only as long as the wiring gives the same circuit.
    if (e.kind === 'simulation') { const c = Circuit.safeParse((e.inputs as { circuit?: unknown } | undefined)?.circuit); return !c.success || !c.data.from ? null : stillSame(c.data, doc, this.store.lookup) ? 'same' : 'changed'; }
    if (e.kind !== 'validation') return null; const old = (e.outputs as Partial<CheckReport>).findings; if (!old) return null; const d = diffFindings(old, runChecks(doc, this.store.lookup).findings); return d.added.length || d.gone.length || d.still.length ? 'changed' : 'same';
  }
  /** Evidence with its standing today. `older` names the part that took a place since, `why` says what else changed, and a calculation that would give something else now is out of date as well. */
  evidenceRows(p: ProjectRow) { const seen = new Set<string>(); const against = this.store.against(p, p.doc); return this.store.evidenceList(p.id, { limit: 60 }).map((x) => { const newest = !seen.has(x.kind); seen.add(x.kind); const l = against(x); const again = (newest || x.kind === 'simulation') && x.docVersion !== p.version ? this.recheck(p.doc, x) : null; return { ...x, older: l?.swap?.now ?? null, now: again === 'changed' || l && !l.swap ? 'changed' as const : again, why: l ? sentence(l.never ? l.says : l.old ? l.says : `Since then ${l.says}`) : null }; }); }
  /** What is settled, what is open and what to do next. */
  readiness(id: string) { return readiness(this.standing(this.store.project(id))); }
  /** What readiness is worked out from. Without "own", nothing about the parts of the owner is in it. */
  standing(p: ProjectRow, own = true) { const items = own ? this.store.owned() : []; return { doc: p.doc, findings: runChecks(p.doc, this.store.lookup).findings, rails: railBudgets(p.doc, this.store.lookup), evidence: this.evidenceRows(p), waiting: this.store.proposals(p.id).filter((x) => x.status === 'open').length, needs: needs(p.doc, p.id, items, this.store.lookup), owns: items.length > 0, lookup: this.store.lookup }; }
  /** Reads every stored file again and compares it with the checksum from the day it was made. */
  integrity(id: string) {
    const p = this.store.project(id); const newest = new Map<string, { path: string; sha256: string }>(); for (const a of this.store.artifacts(p.id)) if (!newest.has(a.path)) newest.set(a.path, a);
    const files = [...newest.values()].map((a) => { try { return { path: a.path, state: sha256(readInside(this.store.projectDir(p), a.path)) === a.sha256 ? 'intact' as const : 'changed' as const }; } catch { return { path: a.path, state: 'missing' as const }; } }); const damaged = files.filter((f) => f.state !== 'intact').length;
    this.store.emit('project.verified', { files: files.length, damaged }, { projectId: p.id, actor: 'owner' }); return { files, damaged };
  }

  // ---- Proposals ---------------------------------------------------------
  advise(id: string, topic: Topic, actor: Actor = 'owner') {
    const p = this.store.project(id); if (!(topic in TOPICS)) throw new UserError('That is not a topic');
    return this.task(({ fixes: 'change.electrical', tests: 'change.tests', assembly: 'change.mechanical', stages: 'proposal.make', firmware: 'change.firmware' } as const)[topic], { projectId: p.id, title: TOPICS[topic].name, actor }, async () => {
      /* The job may have waited. */ const p = this.store.project(id); const v = advise(p.doc, this.store.lookup, topic); if (!v) return { ok: true, summary: topic === 'fixes' ? 'The rules see nothing they could repair by themselves.' : topic === 'assembly' ? 'There is nothing to plan: no new steps, no parts, or more than 24 V.' : 'There is nothing to add.' };
      for (const i of v.items) if (i.op.op === 'firmware.file') { try { const f = this.fwRead(p.id, i.op.path); i.op.replaces = f.sha256; if (f.text !== i.op.text && this.store.isOwners(p.id, `${FW_DIR}/${i.op.path}`, Buffer.from(f.text))) i.why = `${i.why} ${i.op.path} holds changes that you made or that nobody recorded. When you accept this, your version is kept as a copy in the folder artifacts/kept.`.trim().slice(0, 1000); } catch { i.op.replaces = null; } }
      const pr = this.put(p, v, { source: 'rules', author: 'ALCHEMAX rules', actor }); return { ok: true, summary: `Proposed ${pr.items.length} change${pr.items.length === 1 ? '' : 's'}. Nothing is applied until you accept it.`, result: { proposalId: pr.id } };
    });
  }
  /** A generated program arrives as a proposal like any other. Every file names the checksum of the one it would replace, so a file that the owner changed is never replaced unseen. */
  fwPropose(id: string, v: { title: string; reason: string; items: ProposalItem[] }, actor: Actor = 'owner', /** The owner's own words stay the owner's wish. What the rules worked out is calculated. */ source: 'rules' | 'owner' = 'rules') { const p = this.store.project(id); for (const i of v.items) if (i.op.op === 'firmware.file') { try { const f = this.fwRead(p.id, i.op.path); i.op.replaces = f.sha256; if (f.text !== i.op.text && this.store.isOwners(p.id, `${FW_DIR}/${i.op.path}`, Buffer.from(f.text))) i.why = `${i.why} ${i.op.path} holds changes that you made or that nobody recorded. When you accept this, your version is kept as a copy in the folder artifacts/kept.`.trim().slice(0, 1000); } catch { i.op.replaces = null; } } return this.put(p, v, { source: actor === 'owner' ? source : 'rules', author: source === 'owner' && actor === 'owner' ? 'You' : 'ALCHEMAX rules', actor }); }
  /** What this result stands on that is another thing today, or null when it still speaks of its project. */
  outOfDate(e: Evidence): string | null { if (!e.projectId) return null; const p = this.store.project(e.projectId); const l = this.store.against(p, p.doc)(e); return l ? sentence(l.old || l.never ? l.says : `Since then ${l.says}`) : null; }
  /** Results that speak of the design as it is now. */
  private standingNow(p: ProjectRow) { const against = this.store.against(p, p.doc); return this.store.evidenceList(p.id, { limit: 60 }).filter((e) => !against(e)); }
  /** Compares and traces. Stores nothing. */
  replacement(id: string, ref: string, componentId: string) {
    const p = this.store.project(id); const has = p.doc.parts.find((x) => x.ref === ref); if (!has) throw new UserError(`${ref.slice(0, 8)} is not in this project`, 404); if (!this.store.lookup(componentId)) throw new UserError('That part is not in your library', 404); if (has.componentId === componentId) throw new UserError(`${ref} already is that part`);
    const evidence = this.standingNow(p).map((e) => ({ id: e.id, title: e.title, kind: e.kind, created: e.created })); return { version: p.version, ...replaceReport(p.doc, ref, componentId, this.store.lookup, { evidence }, new Date().toISOString()) };
  }
  /** Turns the comparison into a proposal. The part changes only when the owner accepts it. */
  proposeReplacement(id: string, ref: string, componentId: string, actor: Actor = 'owner', read = false, /** The version that an AI program has read. */ seen?: number) {
    const p = this.store.project(id); const r = this.replacement(id, ref, componentId);
    return this.task('proposal.make', { projectId: p.id, title: `Work out ${ref} as ${r.to.name}`, actor }, async () => {
      /* The job may have waited. What is proposed always belongs to the design as it is now. */ const r = this.replacement(id, ref, componentId); if (seen !== undefined && r.version !== seen) throw new UserError(`The design has changed since you read it (version ${seen}, now ${r.version}). Read it again before you propose anything.`, 409); const n = r.counts; const pr = this.put(p, { title: `Replace ${ref} with ${r.to.name}`.slice(0, 200), reason: `${r.from.name} makes room for ${r.to.name}. ${n.lost} cannot come along, ${n.modify} have to be changed, ${n.unknown} are unknown and ${n.verify} need a look at the real part.${read ? ` ${READ}` : ''}`, items: r.items }, { source: 'rules', author: 'ALCHEMAX rules', actor }); return { ok: true, summary: `Proposed ${pr.items.length} changes. Nothing is applied until you accept it.`, result: { proposalId: pr.id } };
    });
  }
  /** Works out a change that somebody asked for in words, and what it does to the design. Stores nothing. */
  change(id: string, wish: ChangeWish) {
    const p = this.store.project(id); try { const w = workOut(p.doc, wish, this.store.parts(), this.store.lookup); const evidence = this.standingNow(p).map((e) => e.title); return { version: p.version, ...w, blocks: impactBlocks(p.doc, w.items, this.store.lookup, { evidence: wish.do === 'requirement' || wish.do === 'requirements' ? [] : evidence, basis: originOf(w.source) }) }; } catch (e) { if (e instanceof CannotChange) throw new UserError(e.message); throw e; }
  }
  proposeChange(id: string, wish: ChangeWish, actor: Actor = 'owner', read = false) {
    const p = this.store.project(id); const w = this.change(id, wish);
    const kind = wish.do === 'shrink' ? 'change.mechanical' : w.items.some((i) => i.op.op === 'connection.add' || i.op.op === 'connection.remove') ? 'change.wiring' : 'proposal.make';
    return this.task(kind, { projectId: p.id, title: CHANGE_NAMES[wish.do], actor }, async () => { const w = this.change(id, wish); const pr = this.put(p, { title: w.title, reason: read ? `${w.reason.slice(0, 1800)} ${READ}` : w.reason, items: w.items }, { source: w.source, author: w.source === 'owner' ? 'You' : 'ALCHEMAX rules', actor }); return { ok: true, summary: `Proposed ${pr.items.length} ${pr.items.length === 1 ? 'change' : 'changes'}. Nothing is applied until you accept it.`, result: { proposalId: pr.id } }; });
  }
  /** Several wishes of one message, worked out one on top of the other. Stores nothing. */
  together(id: string, l: OneOf[]) {
    const p = this.store.project(id); try { const w = together(p.doc, l, this.store.parts(), this.store.lookup); const evidence = this.standingNow(p).map((e) => e.title); return { version: p.version, ...w, blocks: impactBlocks(p.doc, w.items, this.store.lookup, { evidence }) }; } catch (e) { if (e instanceof CannotChange) throw new UserError(e.message); throw e; }
  }
  proposeTogether(id: string, l: OneOf[], actor: Actor = 'owner', read = false) {
    const p = this.store.project(id); this.together(id, l);
    return this.task('proposal.make', { projectId: p.id, title: `Work out ${l.length} changes together`, actor }, async () => { const w = this.together(id, l); const pr = this.put(p, { title: w.title, reason: read ? `${w.reason.slice(0, 1800)} ${READ}` : w.reason, items: w.items }, { source: 'rules', author: 'ALCHEMAX rules', actor }); return { ok: true, summary: `Proposed ${pr.items.length} changes. Nothing is applied until you accept it.`, result: { proposalId: pr.id, parts: w.parts } }; });
  }
  /** The same two designs are looked at from many sides here, so each is checked once. */
  preview(id: string, pid: string, only?: string[]) { return checkOnce(() => this.previewNow(id, pid, only)); }
  /** The program files as they would be with these ones written, or null when the design has nothing to do with firmware. */
  sourcesWith(id: string, doc: ProjectDoc, files: Iterable<[string, string]>): { path: string; text: string; skipped?: string }[] | null { const m = new Map<string, { path: string; text: string; skipped?: string }>(fwSources(this, id).map((f) => [f.path, f])); for (const [path, text] of files) m.set(path, { path, text }); return doc.firmware || m.size ? [...m.values()] : null; }
  /** What one state of the design has against it on every workbench, and what a second one has. Rules, mechanics, firmware and where they contradict each other. */
  acrossBenches(id: string, before: ProjectDoc, after: ProjectDoc, was: Iterable<[string, string]> = [], files: Iterable<[string, string]> = []) { const a = benchFindings(before, this.store.lookup, this.sourcesWith(id, before, was)); const b = benchFindings(after, this.store.lookup, this.sourcesWith(id, after, [...was, ...files])); return { ...benchDiff(a, b), ran: b.ran }; }
  private previewNow(id: string, pid: string, only?: string[]) {
    const real = this.store.project(id); const pr = this.store.proposal(real.id, pid); const items = waitingItems(pr).filter((i) => !only || only.includes(i.id));
    /* A proposal that was worked out on top of others is looked at on top of them. Only then does it say what it would do. It cannot be accepted before they are. */ const below = pr.buildsOn.map((x) => { const b = this.store.proposal(real.id, x); return { id: b.id, title: b.title, ...groundOf(b) }; }); const gone = below.find((x) => x.state === 'gone'); const waits = below.filter((x) => x.state === 'waits').map(({ id: i, title }) => ({ id: i, title })); let base: Pending | null = null; let broken = gone && gone.state === 'gone' ? `It was worked out on top of "${gone.title.slice(0, 120)}", which ${gone.why}.` : null; if (!broken && waits.length) try { base = pendingOn(this.store, real, waits.map((x) => x.id)); } catch (e) { broken = e instanceof UserError ? e.message : 'What it was worked out on cannot be put together any more.'; } const p: ProjectRow = base ? { ...real, doc: base.doc } : real;
    const v = previewItems(p.doc, items, this.store.lookup, originOf(pr.source, pr.actor), new Date().toISOString());
    const old = this.store.outdated(p, pr); for (const r of v.results) { const w = old.get(r.id); if (w) { r.ok = false; r.error = outdatedText(w); } if (broken) { r.ok = false; r.error = broken; } }
    const files = items.flatMap((i) => { if (i.op.op !== 'firmware.file') return []; const under = base?.files.get(i.op.path); const problem = under === undefined ? this.fileProblem(p, i.op) : sha256(under) === i.op.replaces ? null : 'The file changed since this was proposed'; if (problem) { const r = v.results.find((x) => x.id === i.id)!; r.ok = false; r.error = problem; } let before: string | null = null; try { before = under ?? this.fwRead(p.id, i.op.path).text; } catch { /* new file */ } return [{ id: i.id, path: i.op.path, before, after: i.op.text, /** It holds something that no program wrote. A copy is kept. */ yours: before !== null && before !== i.op.text && this.store.isOwners(p.id, `${FW_DIR}/${i.op.path}`, Buffer.from(before)) }]; });
    const at = new Date().toISOString(); const next = applyItems(p.doc, items.filter((i) => v.results.find((r) => r.id === i.id)?.ok), this.store.lookup, originOf(pr.source, pr.actor), at).doc; const wired = items.some(isElectrical); const at2 = (l: ProjectDoc) => ({ parts: l.parts.filter((x) => x.status !== 'rejected'), connections: l.connections });
    /* Whatever is proposed goes through every check that applies to it, and what does not apply says so. */ const benches = this.acrossBenches(p.id, p.doc, next, base?.files ?? [], files.filter((f) => v.results.find((r) => r.id === f.id)?.ok).map((f): [string, string] => [f.path, f.after])); const effect = wired ? impact(p.doc, next, this.store.lookup) : null; const lapses = this.lapses(p, next, files.filter((f) => f.before !== f.after && v.results.find((r) => r.id === f.id)?.ok)); const sealed = this.store.db.get<{ n: number }>('SELECT MAX(number) n FROM revisions WHERE project_id=? AND created<=?', p.id, pr.created)?.n ?? null;
    /** Everything somebody has to know to decide, in one place: what it is for, what it touches, what is open, and who may say yes. */
    const card = { project: { id: p.id, name: p.name }, madeFor: { designVersion: pr.baseVersion, revision: sealed }, designNow: p.version, valid: v.results.every((r) => r.ok) && !waits.length, operations: [...new Set(items.map((i) => i.op.op))], touches: { parts: effect?.parts.map((x) => x.ref) ?? [...new Set(items.flatMap((i) => ('ref' in i.op && typeof i.op.ref === 'string' ? [i.op.ref] : [])))], pins: effect?.pins.map((x) => x.pin) ?? [], nets: effect?.nets.map((x) => x.name) ?? [], files: files.map((f) => f.path) }, findings: [...v.findings.added.map((f) => ({ severity: f.severity as string, title: f.title })), ...benches.added.filter((f) => f.bench !== 'electrical').map((f) => ({ severity: f.severity as string, title: f.title }))], waitsFor: waits, needsEvidence: effect?.asks.filter((x) => x.fresh).map((x) => x.title) ?? [], unknown: effect?.unknowns.filter((x) => x.fresh).map((x) => x.title) ?? [], noLongerHolds: lapses.map((x) => x.title), decision: { by: 'The owner, inside ALCHEMAX. No program can accept a proposal.', mustConfirm: v.stops.map((f) => f.title) } };
    return { version: p.version, card, ...v, files, impact: effect, torn: wired ? torn(p.doc, pr, items.map((i) => i.id), this.store.lookup, originOf(pr.source, pr.actor), at) : null, lapses, then: wired ? at2(next) : null, benches: { added: benches.added.filter((f) => f.bench !== 'electrical'), gone: benches.gone.filter((f) => f.bench !== 'electrical'), ran: benches.ran }, waits, broken };
  }
  /** Results on record, and checks that somebody ticked, that would no longer describe the design. They are kept, and marked as outdated once the change is made. The files that come with the change count as well. */
  lapses(p: ProjectRow, next: ProjectDoc, files: { path: string }[] = []) {
    const then = this.store.against(p, next); const out = this.evidenceRows(p).flatMap((e): { id: string; title: string; created: string | null; why: string }[] => {
      if (e.older || e.now === 'changed') return []; const say = (why: string) => [{ id: e.id, title: e.title, created: e.created, why }]; const l = then(e); if (l?.swap) return say(`It was made with another part as ${l.swap.ref}. Then ${l.swap.now} would be there.`); if (this.recheck(next, e) === 'changed') return say(e.kind === 'simulation' ? 'The wiring it was taken from would be another one.' : 'Worked out again, it would give something else.');
      const f = files[0] && ['running', 'firmware', 'whole', 'all'].includes((e.inputs as { subject?: Subject }).subject?.of ?? '') ? files[0].path : null; return l ? say(`It would stand on something else: ${l.says}.`) : f ? say(`It would stand on something else: ${f} would be another file.`) : [];
    });
    /* An inspection has no result of its own, so the check itself is named. */ return [...out, ...this.store.lapsingChecks(p, next, files.length > 0).map((c) => ({ id: `check ${c.id}`, title: `The check "${c.text.slice(0, 160)}"`, created: null, why: 'Somebody looked at the design as it is now. It would be open again.' }))];
  }
  private fileProblem(p: ProjectRow, o: Extract<ProposalItem['op'], { op: 'firmware.file' }>): string | null {
    try { const path = cleanRel(o.path); if (FW_SKIP.test(path) || !TEXT_EXT.test(path)) return 'Only source, configuration and text files can be proposed'; const f = inside(this.fwRoot(p), path); const way = path.split('/'); const file = way.slice(0, -1).map((_, i) => way.slice(0, i + 1).join('/')).find((x) => { const at = inside(this.fwRoot(p), x); return existsSync(at) && !statSync(at).isDirectory(); }); if (file) return `${file} is a file, so nothing can be put into it`; const cur = existsSync(f) ? sha256(readFileSync(f)) : null; return cur === o.replaces ? null : cur === null ? 'The file it replaces no longer exists' : o.replaces === null ? 'A file with this name already exists' : 'The file changed since this was proposed'; } catch (e) { return e instanceof UserError ? e.message : 'That path cannot be used'; }
  }
  /** `seen` names the confirmed incompatibilities that the owner has read. Without that, a change that brings one in is not made. */
  decide(id: string, pid: string, version: number, accept: string[], reject: string[], seen: string[] = []) {
    const p = this.store.project(id); const kept: { path: string; as: string }[] = [];
    const undo: (() => void)[] = []; let forget = () => {};
    try {
      const r = checkOnce(() => this.store.decideProposal(p.id, pid, version, accept, reject, seen, (items) => {
        const files = items.flatMap((i) => (i.op.op === 'firmware.file' ? [i.op] : [])); for (const f of files) { const bad = this.fileProblem(p, f); if (bad) throw new UserError(`${f.path}: ${bad}. Nothing was changed.`); }
        const own = this.store.proposal(p.id, pid).source === 'rules'; const root = this.fwRoot(p); if (files.length) forget = note(this.dataDir, { project: p.id, proposal: pid, items: items.filter((i) => i.op.op === 'firmware.file').map((i) => i.id), files: files.map((f) => { const full = inside(root, f.path); return { path: f.path, before: existsSync(full) ? readFileSync(full).toString('base64') : null, text: f.text }; }) });
        for (const f of files) { const full = inside(root, f.path); const old = existsSync(full) ? readFileSync(full) : null; const name = `${FW_DIR}/${f.path}`; if (old && sha256(old) !== sha256(f.text) && this.store.isOwners(p.id, name, old)) kept.push({ path: f.path, as: this.store.keep(p, name, old) }); if (!placeInside(root, f.path, f.text, old && sha256(old))) throw new UserError(`${f.path}: The file changed since this was proposed. Nothing was changed.`); undo.push(() => { if (old) placeInside(root, f.path, old, sha256(f.text)); else if (existsSync(full) && sha256(readFileSync(full)) === sha256(f.text)) rmSync(full); }); /* Writing what is there already makes nobody the author of it. */ if (!old || sha256(old) !== sha256(f.text)) this.store.wrote(p.id, name, f.text, own ? 'written' : 'program'); this.store.emit('firmware.files.changed', { path: f.path }, { projectId: p.id, actor: 'owner' }); }
      })); /* From here on it is accepted. A slip that cannot be removed takes nothing back: the next start finds both sides in agreement. */ try { forget(); } catch { /* settled at the next start */ } return { ...r, kept };
    } catch (e) { for (const u of undo.reverse()) u(); try { forget(); } catch { /* the first error is the one that says what happened */ } throw e; }
  }

  // ---- Electrical --------------------------------------------------------
  validate(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id);
    return this.task('validation.run', { projectId: p.id, title: `Check ${p.name}`, actor }, async (ctx) => {
      const r: CheckReport = runChecks(p.doc, this.store.lookup); const { error, warning, unknown } = r.counts;
      // An empty design breaks no rule. That is not a pass.
      const passed = r.coverage.filter((c) => c.state === 'passed').length; const open = r.coverage.filter((c) => c.state === 'not checked').length; const clean = !error && !warning && !unknown && !open && passed > 0;
      const ev = this.proof(p, ctx, { kind: 'validation', level: 'static', title: 'Electrical rule check', outcome: error ? 'fail' : clean ? 'pass' : 'info', tool: 'ALCHEMAX rules', toolVersion: r.engine, inputs: { docVersion: p.version, parts: p.doc.parts.length, connections: p.doc.connections.length }, outputs: r });
      this.store.emit('validation.warning', { errors: error, warnings: warning, unknowns: unknown, evidenceId: ev }, { projectId: p.id, actor });
      // The task fails when the design has errors, so Volt never celebrates a broken circuit.
      const n = (c: number, w: string) => `${c} ${w}${c === 1 ? '' : 's'}`;
      return { ok: error === 0, evidenceId: ev, summary: error || warning || unknown ? `Found ${n(error, 'error')}, ${n(warning, 'warning')} and ${n(unknown, 'unknown')}.` : open ? `Nothing was found, but ${n(open, 'rule')} could not look at everything or ${open === 1 ? 'gives' : 'give'} no pass. That is no approval.` : !passed ? 'There was nothing to compare, so nothing was checked.' : 'No rule was broken. This is not a substitute for ERC or measurement.', result: r.counts };
    });
  }
  budget(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id);
    return this.task('power.budget', { projectId: p.id, title: `Power budget for ${p.name}`, actor }, async (ctx) => {
      if (!p.doc.rails.length) { this.store.emit('calculation.failed', { what: 'Power budget', reason: 'No supply rails are defined.' }, { projectId: p.id, actor }); throw new UserError('Add a supply rail first'); }
      const b = railBudgets(p.doc, this.store.lookup); const over = b.filter((x) => x.error || (x.headroom !== null && x.headroom < 0));
      const wrong = supplyErrors(everyFinding(runChecks(p.doc, this.store.lookup))); const rows = budgetRows(b);
      const ev = this.proof(p, ctx, { kind: 'power-budget', level: 'analytical', title: 'Power budget', outcome: over.length || wrong.length ? 'fail' : 'info', tool: 'ALCHEMAX budget', toolVersion: VERSION, inputs: { docVersion: p.version }, outputs: { rows, ...(wrong.length ? { errors: wrong.slice(0, 20) } : {}) } });
      this.store.emit('calculation.completed', { what: 'Power budget', evidenceId: ev }, { projectId: p.id, actor });
      return { ok: !over.length && !wrong.length, evidenceId: ev, summary: budgetSays(b, wrong), result: { rows } };
    });
  }
  exportDesign(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id); const s = this.store; const base = fileName(p.name);
    const steps = assemblySteps(p.doc, s.lookup).map((x, i) => `## ${i + 1}. ${x.title}\n\n${x.detail}\n\n${x.warning ? `**Careful:** ${x.warning}\n\n` : ''}**Check:** ${x.verify}\n`).join('\n'); const bom = bomTotal(p.doc);
    const put = s.saveSet(p, `artifacts/${base}`, [{ tail: '-connections.csv', data: connectionCsv(p.doc, s.lookup), kind: 'connections' }, { tail: '-bom.csv', data: bomCsv(p.doc, s.lookup), kind: 'bom' }, { tail: '-assembly.md', data: `# Wiring ${p.name}\n\nGenerated from design version ${p.version}. Planned connections, not a tested build.\n\n${steps}`, kind: 'assembly' }], { actor });
    return { files: put.saved, bomMissingPrices: bom.missing, ...(put.beside.length ? { says: Engine.aside(put).trim(), leftAlone: put.beside } : {}) };
  }

  // ---- Firmware ----------------------------------------------------------
  fwRoot(p: ProjectRow) { const d = join(this.store.projectDir(p), FW_DIR); try { mkdirSync(d, { recursive: true }); } catch { throw new UserError(`The folder of ${p.name} cannot be opened. Look at who may read and write it.`, 409); } return d; }
  fwFiles(id: string) { return listFiles(this.fwRoot(this.store.project(id)), FW_SKIP).slice(0, 3000); }
  /** What to look at before trusting a project: files that a build tool may run. */
  fwSteering(id: string) { const all = this.fwFiles(id).map((f) => f.path); return all.filter((f) => steersBuild(f, all)); }
  fwRead(id: string, rel: string) { const b = readInside(this.fwRoot(this.store.project(id)), rel); if (b.length > 400_000) throw new UserError('That file is too large for the editor'); if (b.includes(0)) throw new UserError('That is not a text file'); return { path: rel, text: b.toString('utf8'), sha256: sha256(b) }; }
  fwWrite(id: string, rel: string, text: string, expected: string | null, actor: Actor = 'owner') {
    const p = this.store.project(id); const root = this.fwRoot(p); const path = cleanRel(rel);
    if (FW_SKIP.test(path)) throw new UserError('That folder belongs to the build tool');
    if (!TEXT_EXT.test(path)) throw new UserError('Only source, configuration and text files can be edited here');
    if (actor === 'mcp' && steersBuild(path, [path, ...listFiles(root, FW_SKIP).map((f) => f.path)])) throw new UserError('That file can steer what a build tool runs. Suggest it with proposal_create, so that the owner sees it first.', 403);
    if (Buffer.byteLength(text) > 400_000) throw new UserError('That file is too large');
    const f = inside(root, path); const was = existsSync(f) ? readFileSync(f) : null; const cur = was && sha256(was);
    if (cur !== expected) throw new UserError(cur === null ? 'That file was deleted meanwhile' : expected === null ? 'A file with this name already exists' : 'This file changed on disk since you opened it. Reload it first.', 409);
    const name = `${FW_DIR}/${path}`; const kept = actor !== 'owner' && was && cur !== sha256(text) && this.store.isOwners(p.id, name, was) ? this.store.keep(p, name, was) : null;
    if (!placeInside(root, path, text, expected)) throw new UserError('This file changed on disk since you opened it. Reload it first.', 409); /* Writing what is there already makes nobody the author of it. Otherwise a program could give back the text of the owner first, and replace it without a copy after that. */ if (actor !== 'owner' && cur !== sha256(text)) this.store.wrote(p.id, name, text, 'program'); this.store.emit('firmware.files.changed', { path }, { projectId: p.id, actor });
    return { path, sha256: sha256(text), ...(kept ? { kept, says: `${path} held changes of the owner. That version is kept as ${kept}. Tell the owner.` } : {}) };
  }
  fwDelete(id: string, rel: string) { const p = this.store.project(id); const f = inside(this.fwRoot(p), rel); if (!existsSync(f)) throw new UserError('That file does not exist', 404); rmSync(f); this.store.emit('firmware.files.changed', { path: rel }, { projectId: p.id, actor: 'owner' }); }
  fwCreate(id: string, fw: Framework, actor: Actor = 'owner') {
    const p = this.store.project(id); const framework = Framework.parse(fw);
    /* What the project runs on is the owner's decision. An agent that wants another one has to propose it. */ if (actor !== 'owner' && p.doc.firmware && p.doc.firmware.framework !== framework) throw new UserError(`This project uses ${FRAMEWORK_INFO[p.doc.firmware.framework].name}. Propose another framework, so that the owner can decide.`, 409);
    return this.task('firmware.create', { projectId: p.id, title: `Set up ${FRAMEWORK_INFO[framework].name}`, actor }, async () => {
      const root = this.fwRoot(p); const files = scaffold(p.doc, this.store.lookup, framework); const kept: string[] = []; const made: string[] = [];
      for (const [rel, text] of Object.entries(files)) { if (existsSync(inside(root, rel))) { kept.push(rel); continue; } if (!placeInside(root, rel, text, null)) { kept.push(rel); continue; } this.store.wrote(p.id, `${FW_DIR}/${rel}`, text); made.push(rel); this.store.emit('firmware.files.changed', { path: rel }, { projectId: p.id, actor }); }
      const mcu = p.doc.parts.find((x) => ['esp32-board', 'arduino-board', 'rp2-board'].includes(this.store.lookup(x.componentId)?.family ?? ''));
      this.store.updateDoc(p.id, null, (d) => ({ ...d, firmware: actor !== 'owner' && d.firmware ? d.firmware : { framework, board: mcu?.componentId ?? '' } }), actor);
      return { ok: true, summary: `Wrote ${made.length} file${made.length === 1 ? '' : 's'}${kept.length ? ` and left ${kept.length} existing one${kept.length === 1 ? '' : 's'} alone` : ''}. Nothing has been compiled.`, result: { made, kept } };
    });
  }
  /** Builds expect the pin numbers under one name. When somebody changed that file, it stays, the new one goes beside it, and the answer says what to do. */
  fwPins(id: string, actor: Actor = 'owner'): { path: string; says: string; leftAlone?: string } {
    const p = this.store.project(id); this.fwRoot(p); const want = p.doc.firmware?.framework === 'arduino' ? 'firmware/pins.h' : 'src/pins.h'; const put = this.store.saveSet(p, `${FW_DIR}/${want.slice(0, -2)}`, [{ tail: '.h', data: pinsHeader(p.doc, this.store.lookup), kind: 'pins' }], { quiet: true, actor }); const path = `${put.stem.slice(FW_DIR.length + 1)}.h`; this.store.emit('firmware.files.changed', { path }, { projectId: p.id, actor });
    return path === want ? { path, says: `${path} now matches the wiring.` } : { path, leftAlone: want, says: `${want} has changes that ALCHEMAX did not make, or nobody recorded who wrote it, so it was left as it is. Your build still uses it. The pin numbers of the wiring are in ${path}. Compare the two and copy over what you want, or delete ${want} and press the button again.` };
  }

  private sources(root: string) {
    const all = listFiles(root, FW_SKIP).filter((f) => /\.(c|cc|cpp|cxx)$/i.test(f.path)); const board = /#\s*include\s*[<"](?:Arduino\.h|pico\/|hardware\/|freertos\/|esp_|driver\/|avr\/|Wire\.h|SPI\.h|WiFi\.h)/;
    const src = all.filter((f) => !f.path.startsWith('test/')); const portable = src.filter((f) => !board.test(readInside(root, f.path).toString('utf8')));
    return { portable: portable.map((f) => f.path), boardOnly: src.filter((f) => !portable.includes(f)).map((f) => f.path), tests: all.filter((f) => f.path.startsWith('test/')).map((f) => f.path) };
  }
  /** Compiles for real with whichever tool was asked for. Output, exit code and tool version are kept as evidence. */
  build(id: string, tool: ToolId, o: { allowDownloads?: boolean; fqbn?: string | undefined } = {}, actor: Actor = 'owner') {
    const p = this.store.project(id); const hostTest = tool === 'host-cc';
    if (!['host-cc', 'clang-cortexm', 'python-syntax', 'platformio', 'arduino-cli', 'esp-idf', 'pico-sdk'].includes(tool)) throw new UserError('That is not a firmware tool');
    const names: Partial<Record<ToolId, string>> = { 'host-cc': 'Logic tests on this computer', 'clang-cortexm': 'Cortex-M0+ object compile', 'python-syntax': 'MicroPython syntax check', platformio: 'PlatformIO build', 'arduino-cli': 'Arduino CLI build', 'esp-idf': 'ESP-IDF build', 'pico-sdk': 'Pico firmware image' };
    return this.task(hostTest ? 'firmware.hosttest' : 'firmware.build', { projectId: p.id, title: names[tool]!, actor }, async (ctx) => {
      const { s: st, bin } = await this.tools.status(tool);
      const fail = (reason: string): never => { this.store.emit('firmware.build.failed', { tool: st.name, reason }, { projectId: p.id, actor }); throw new UserError(reason); };
      if (!bin) fail(`${st.name} is not available. ${st.detail} ${st.install}`.trim());
      if (tool !== 'python-syntax' && (tool !== 'clang-cortexm' || !sandboxAvailable())) { try { this.requireTrust(p); } catch (e) { fail((e as Error).message); } }
      const root = this.fwRoot(p); const files = listFiles(root, FW_SKIP);
      if (!files.length) fail('There is no firmware yet. Set up a project first.'); const began = this.begin(p, 'firmware-build');
      const src = this.sources(root); const tmp = mkdtempSync(join(tmpdir(), 'alchemax-build-')); const logs: string[] = []; const outputs: { name: string; data: Buffer; kind: string }[] = []; let ok = false; let last: RunResult | null = null; let timeout = 60_000; const cmds: string[] = []; let image: Record<string, unknown> | null = null;
      const go = async (file: string, args: string[], cwd: string, ms: number, extra: { sandboxDir?: string; alone?: boolean; env?: Record<string, string>; readable?: string[] } = {}) => { timeout = ms; const shown = `${basename(file)} ${args.map((a) => scrub(a, [root, join(tmp, 'src'), tmp])).join(' ')}`; cmds.push(shown); logs.push(`$ ${shown}`); last = await run(file, args, { cwd, timeoutMs: ms, signal: ctx.signal, maxOutput: 2_000_000, ...extra }); logs.push(scrub(`${last.stdout}${last.stderr ? `\n${last.stderr}` : ''}`.trim(), [root, realpathSync(root), join(tmp, 'src'), join(realpathSync(tmp), 'src'), tmp, realpathSync(tmp)])); return last; };
      this.store.emit('firmware.build.started', { tool: st.name }, { projectId: p.id, actor });
      try {
        // Compilers work on a copy inside the sandbox, so an #include cannot pull private files into the stored output.
        const copy = join(tmp, 'src'); const boxed = { sandboxDir: tmp, env: { TMPDIR: tmp } };
        if (tool === 'host-cc' || tool === 'clang-cortexm' || tool === 'pico-sdk') { mkdirSync(copy); for (const f of files) if (TEXT_EXT.test(f.path) && f.bytes < 400_000) writeInside(copy, f.path, readInside(root, f.path)); }
        if (tool === 'host-cc') {
          if (!src.tests.length) fail('There are no tests. Add a .cpp file with a main() in the test folder.');
          const out = join(tmp, process.platform === 'win32' ? 'test.exe' : 'test');
          const c = await go(bin!, ['-std=c++17', '-Wall', '-Wextra', '-O1', '-g0', '-o', out, ...[...src.portable, ...src.tests].map((f) => inside(copy, f))], tmp, 60_000, boxed);
          if (c.ended === 'exit' && c.code === 0) { const r = await go(out, [], tmp, 10_000, { sandboxDir: tmp, alone: true }); ok = r.ended === 'exit' && r.code === 0; }
        } else if (tool === 'clang-cortexm') {
          if (!src.portable.length) fail('No board-independent source files were found.');
          ok = true;
          for (const f of src.portable) { const o1 = join(tmp, `${basename(f)}.o`); const r = await go(bin!, ['--target=thumbv6m-none-eabi', '-mcpu=cortex-m0plus', '-ffreestanding', '-fno-exceptions', '-fno-rtti', '-Os', '-Wall', '-c', inside(copy, f), '-o', o1], tmp, 60_000, boxed); if (r.ended !== 'exit' || r.code !== 0) { ok = false; break; } outputs.push({ name: `cortex-m0plus/${basename(f)}.o`, data: readMade(o1), kind: 'object' }); }
        } else if (tool === 'pico-sdk') {
          const part = p.doc.parts.find((x) => x.status !== 'rejected' && PICO_BOARDS[x.componentId ?? '']); const board = part && PICO_BOARDS[part.componentId!]; if (!board) fail('This project has no Raspberry Pi Pico board. Add the board you use, so that the image is built for the right chip.');
          const cc = [...src.portable, ...src.boardOnly].filter((f) => f.startsWith('src/')); if (!cc.length) fail('There are no source files in src.'); const odd = cc.find((f) => !/^[\w./-]+$/.test(f)); if (odd) fail(`Rename ${odd}. File names for this build may only use letters, digits, dots, dashes and underscores.`);
          // The build file is written here. A project cannot bring its own, because cmake files can run programs.
          writeInside(tmp, 'CMakeLists.txt', picoCmake(cc));
          const env = { TMPDIR: tmp, HOME: tmp, PICO_SDK_PATH: PICO.sdk, SOURCE_DATE_EPOCH: '946684800' }; const box = { sandboxDir: tmp, env, readable: [LOCAL_TOOLS] }; const [a, b] = [join(tmp, 'build-1'), join(tmp, 'build-2')];
          const one = async (d: string) => { const c = await go(bin!, ['-G', 'Ninja', '-S', tmp, '-B', d, `-DPICO_BOARD=${board!.id}`, `-DPICO_TOOLCHAIN_PATH=${PICO.bin}`, '-DPICO_NO_PICOTOOL=1', '-DCMAKE_BUILD_TYPE=Release'], tmp, 120_000, box); if (c.ended !== 'exit' || c.code !== 0) return false; const m = await go(bin!, ['--build', d], tmp, 300_000, box); if (m.ended !== 'exit' || m.code !== 0) return false; const u = await go(PICO.picotool, ['uf2', 'convert', join(d, 'firmware.elf'), join(d, 'firmware.uf2')], tmp, 60_000, box); return u.ended === 'exit' && u.code === 0; };
          ok = await one(a); const at = (d: string, x: string) => readMade(join(d, `firmware.${x}`));
          if (ok) {
            const made = { elf: at(a, 'elf'), bin: at(a, 'bin'), uf2: at(a, 'uf2') }; const report = inspectImage(board!, made); ok = report.ok; for (const m of report.problems) logs.push(`ALCHEMAX: ${m}.`);
            // The same source is built again in another folder. Only identical files count as reproducible.
            const again = ok && (await one(b)); const reproducible = again && ['bin', 'uf2'].every((x) => sha256(at(b, x)) === sha256(made[x as 'bin'])); image = { ...report, sdk: st.version, reproducible, buildDate: 'Fixed at 1 January 2000, so that the same source gives the same file', flashed: false };
            for (const x of ['uf2', 'bin', 'elf'] as const) outputs.push({ name: `pico/${board!.id}/firmware.${x}`, data: made[x], kind: 'firmware' }); logs.push(`ALCHEMAX: ${board!.name}, ${report.flashBytes} bytes of flash, ${report.ramBytes} bytes of memory. UF2 ${sha256(made.uf2)}. A second build ${reproducible ? 'gave the same file' : 'gave a different file'}.`);
          }
        } else if (tool === 'python-syntax') {
          const py = files.filter((f) => f.path.endsWith('.py')); if (!py.length) fail('There are no Python files.');
          ok = true;
          for (const f of py) { const r = await go(bin!, ['-I', '-c', 'import ast,sys\nast.parse(open(sys.argv[1], encoding="utf-8").read(), sys.argv[1])\nprint("ok", sys.argv[1])', inside(root, f.path)], tmp, 20_000); if (r.code !== 0 || r.ended !== 'exit') { ok = false; break; } }
        } else if (tool === 'platformio') {
          if (!files.some((f) => f.path === 'platformio.ini')) fail('There is no platformio.ini. Set up a PlatformIO project first.');
          if (!o.allowDownloads) fail('PlatformIO may download several hundred MB of toolchains. Allow downloads for this build to continue.');
          const r = await go(bin!, ['run', '-d', root], root, 900_000); ok = r.ended === 'exit' && r.code === 0;
          if (ok) for (const f of listFiles(join(root, '.pio', 'build')).filter((x) => /firmware\.(bin|elf|hex|uf2)$/.test(x.path) && x.bytes < 20e6)) outputs.push({ name: `platformio/${f.path.replaceAll('/', '-')}`, data: readMade(join(root, '.pio', 'build', f.path)), kind: 'firmware' });
        } else if (tool === 'arduino-cli') {
          if (!o.fqbn || !/^[\w.-]+:[\w.-]+:[\w.-]+$/.test(o.fqbn)) fail('Give the board as vendor:arch:board, for example arduino:avr:uno.');
          const sk = files.find((f) => f.path.endsWith('.ino')); if (!sk) fail('There is no .ino sketch.');
          const r = await go(bin!, ['compile', '--fqbn', o.fqbn!, '--output-dir', tmp, dirname(inside(root, sk!.path))], tmp, 600_000); ok = r.ended === 'exit' && r.code === 0;
          if (ok) for (const f of listFiles(tmp).filter((x) => /\.(bin|elf|hex|uf2)$/.test(x.path) && x.bytes < 20e6)) outputs.push({ name: `arduino/${basename(f.path)}`, data: readMade(join(tmp, f.path)), kind: 'firmware' });
        } else {
          const r = await go(bin!, ['-C', root, '-B', join(root, 'build'), 'build'], root, 900_000, process.env.IDF_PATH ? { env: { IDF_PATH: process.env.IDF_PATH } } : {}); ok = r.ended === 'exit' && r.code === 0;
          if (ok) for (const f of listFiles(join(root, 'build')).filter((x) => /^[^/]+\.(bin|elf)$/.test(x.path) && x.bytes < 20e6)) outputs.push({ name: `esp-idf/${f.path}`, data: readMade(join(root, 'build', f.path)), kind: 'firmware' });
        }
        if (ctx.signal.aborted) { this.store.emit('firmware.build.failed', { tool: st.name, reason: 'Cancelled' }, { projectId: p.id, actor }); return { ok: false, summary: 'Cancelled' }; }
        // A tool that claims success without producing its artifact has not succeeded.
        if (ok && ['platformio', 'arduino-cli', 'esp-idf', 'clang-cortexm', 'pico-sdk'].includes(tool) && !outputs.some((x) => x.data.length > 0)) { ok = false; logs.push('ALCHEMAX: the tool reported success but left no build output.'); }
        const log = logs.join('\n').slice(0, 200_000); const diags = parseDiagnostics(log); const r = last as RunResult | null; const failedTests = hostTest ? (log.match(/^FAIL .*/gm) ?? []) : [];
        const ev = this.proof(p, ctx, { kind: hostTest ? 'host-test' : tool === 'python-syntax' ? 'syntax-check' : tool === 'clang-cortexm' ? 'object-compile' : 'firmware-build', level: hostTest ? 'hosttest' : 'toolrun', title: names[tool]!, outcome: ok ? 'pass' : 'fail', tool: st.name, toolVersion: st.version ?? 'unknown', inputs: { commands: cmds, sources: files.filter((f) => TEXT_EXT.test(f.path)).slice(0, 200).map((f) => ({ path: f.path, sha256: sha256(readInside(root, f.path)) })), sandboxed: (hostTest || tool === 'pico-sdk') && sandboxAvailable() }, outputs: { exitCode: r?.code ?? null, ended: r?.ended ?? null, diagnostics: diags, log, ...(image ? { image } : {}), skipped: hostTest || tool === 'clang-cortexm' ? src.boardOnly : [], artifacts: outputs.map((x) => ({ name: x.name, bytes: x.data.length, sha256: sha256(x.data) })) } }, began, /* ESP-IDF keeps its settings beside the sources. */ tool === 'esp-idf' ? /^source:(?:sdkconfig(?:\.old)?|dependencies\.lock)$/ : undefined);
        const kinds = [...new Set(outputs.map((x) => x.name.split('/')[0]!))]; const aside = kinds.map((k) => Engine.aside(this.store.saveSet(p, `artifacts/${k}`, outputs.filter((x) => x.name.startsWith(`${k}/`)).map((x) => ({ tail: x.name.slice(k.length), data: x.data, kind: x.kind })), { evidenceId: ev, actor }))).join('');
        const errs = diags.filter((d) => d.severity === 'error').length;
        if (ok) this.store.emit('firmware.build.succeeded', { tool: st.name, evidenceId: ev }, { projectId: p.id, actor }); else this.store.emit('firmware.build.failed', { tool: st.name, evidenceId: ev, reason: errs ? `${errs} compiler errors` : failedTests.length ? 'Tests failed' : describeEnd(r!, timeout) }, { projectId: p.id, actor });
        const good: Partial<Record<ToolId, string>> = { 'host-cc': 'Logic tests passed on this computer. Nothing ran on a board.', 'clang-cortexm': `${outputs.length} object file${outputs.length === 1 ? '' : 's'} compiled for Cortex-M0+. Not linked, so this is not a firmware image.`, 'python-syntax': 'Python can parse every file. Behaviour on the board is untested.', ...(image ? { 'pico-sdk': `Complete image for ${String(image.board)}, ${Math.round(Number(image.flashBytes) / 102.4) / 10} kB. ${image.reproducible ? 'A second build gave the same file.' : 'A second build gave a different file.'} It has not been flashed or run.` } : {}) };
        return { ok, evidenceId: ev, summary: ok ? `${good[tool] ?? 'Compiled. The firmware has not been flashed or tested on hardware.'}${aside}` : errs ? `${errs} error${errs === 1 ? '' : 's'}. First: ${diags.find((d) => d.severity === 'error')!.message}`.slice(0, 500) : failedTests.length ? `${failedTests.length} test${failedTests.length === 1 ? '' : 's'} failed: ${failedTests[0]!.slice(5)}` : `${describeEnd(r!, timeout)}.` };
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    });
  }
  /** Each stage is proven on its own. None of them implies the next. */
  async fwStages(id: string) {
    const p = this.store.project(id); const ev = this.store.evidenceList(p.id, { limit: 300 }); const files = this.fwFiles(p.id);
    const latest = (k: string) => ev.find((e) => e.kind === k); const against = this.store.against(p, p.doc);
    const cur = (e: Evidence | undefined) => { if (!e) return null; const src = (e.inputs as { sources?: { path: string; sha256: string }[] }).sources ?? []; const root = this.fwRoot(p); const now = files.filter((f) => TEXT_EXT.test(f.path)); const same = src.length === Math.min(now.length, 200) && src.every((s) => { try { return sha256(readInside(root, s.path)) === s.sha256; } catch { return false; } }); return { evidenceId: e.id, outcome: e.outcome, stale: !same || !!against(e), at: e.created, tool: `${e.tool} ${e.toolVersion}` }; };
    const need = p.doc.firmware ? FRAMEWORK_INFO[p.doc.firmware.framework].tools : []; const tools = await Promise.all(need.map(async (t) => (await this.tools.status(t as ToolId)).s));
    return { tools, configured: !!p.doc.firmware, sourceFiles: files.length, hostTest: cur(latest('host-test')), objectCompile: cur(latest('object-compile')), syntax: cur(latest('syntax-check')), compiled: cur(latest('firmware-build')), simulated: null, flashed: null, hardwareTested: this.store.measurements(p.id).filter((m) => m.confirmed && !m.withdrawn).length };
  }

  // ---- PCB ---------------------------------------------------------------
  pcbRoot(p: ProjectRow) { const d = join(this.store.projectDir(p), 'pcb'); mkdirSync(d, { recursive: true }); return d; }
  pcbFiles(id: string) { return listFiles(this.pcbRoot(this.store.project(id))); }
  pcbGenerate(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id);
    return this.task('pcb.generate', { projectId: p.id, title: 'Write a KiCad schematic', actor }, async (ctx) => {
      if (!p.doc.parts.length) throw new UserError('Add parts first');
      const base = fileName(p.name); const sch = kicadSchematic(p.doc, this.store.lookup); const net = kicadNetlist(p.doc, this.store.lookup); parseSexp(sch); parseSexp(net);
      const root = this.pcbRoot(p); const put = this.store.saveSet(p, `pcb/${base}`, [{ tail: '.kicad_sch', data: sch, kind: 'schematic' }, { tail: '.net', data: net, kind: 'netlist' }], { quiet: true, actor }); const target = put.stem.slice(4);
      /* KiCad keeps its own settings in this one, so it is only made when it is missing. */ placeInside(root, `${target}.kicad_pro`, JSON.stringify({ meta: { filename: `${target}.kicad_pro`, version: 1 } }, null, 2), null);
      const ev = this.proof(p, ctx, { kind: 'pcb-files', level: 'static', title: 'KiCad schematic written', outcome: 'info', tool: 'ALCHEMAX KiCad writer', toolVersion: VERSION, inputs: { docVersion: p.version }, outputs: { files: [`${target}.kicad_sch`, `${target}.net`], sha256: sha256(sch), openedInKicad: false } });
      this.store.saveSet(p, `artifacts/kicad/${target}`, [{ tail: '.kicad_sch', data: sch, kind: 'schematic' }, { tail: '.net', data: net, kind: 'netlist' }], { evidenceId: ev, actor });
      return { ok: true, evidenceId: ev, summary: `Schematic and netlist written. KiCad has not opened or checked them yet.${Engine.aside(put)}`, result: { schematic: `${target}.kicad_sch` } };
    });
  }
  pcbImport(id: string, name: string, text: string) {
    const p = this.store.project(id); const rel = cleanRel(name);
    if (!/^[^/]+\.(kicad_sch|kicad_pcb|kicad_pro|net)$/.test(rel)) throw new UserError('Only .kicad_sch, .kicad_pcb, .kicad_pro and .net files can be added');
    if (/\.kicad_pro$/.test(rel)) { try { JSON.parse(text); } catch { throw new UserError('That project file is not valid JSON'); } } else { try { const t = parseSexp(text, 200); if (!Array.isArray(t) || !['kicad_sch', 'kicad_pcb', 'export'].includes(String(t[0]))) throw new Error('unknown type'); } catch (e) { throw new UserError(`That is not a readable KiCad file: ${(e as Error).message}`); } }
    if (!placeInside(this.pcbRoot(p), rel, text, null)) throw new UserError('A file with this name already exists. Rename yours first.', 409);
    this.store.emit('project.updated', { areas: ['pcb'], electrical: false }, { projectId: p.id, actor: 'owner' });
  }
  pcbCheck(id: string, file: string, actor: Actor = 'owner') {
    const p = this.store.project(id); const erc = file.endsWith('.kicad_sch');
    if (!erc && !file.endsWith('.kicad_pcb')) throw new UserError('Choose a .kicad_sch or .kicad_pcb file'); this.requireTrust(p);
    return this.task('pcb.check', { projectId: p.id, title: erc ? 'KiCad electrical rules check' : 'KiCad design rules check', actor }, async (ctx) => {
      const { s: st, bin } = await this.tools.status('kicad');
      if (!bin) throw new UserError(`KiCad is not available, so ${erc ? 'ERC' : 'DRC'} is still pending. ${st.install}`);
      const f = inside(this.pcbRoot(p), file); if (!existsSync(f)) throw new UserError('That file does not exist', 404); const began = this.begin(p, 'erc');
      const tmp = mkdtempSync(join(tmpdir(), 'alchemax-pcb-')); const out = join(tmp, 'report.json');
      try {
        const r = await run(bin, [...(erc ? ['sch', 'erc'] : ['pcb', 'drc']), '--format', 'json', '--severity-all', '--output', out, f], { cwd: tmp, timeoutMs: 180_000, signal: ctx.signal });
        if (r.ended !== 'exit' || r.code !== 0 || !existsSync(out)) throw new UserError(`KiCad gave no report. ${describeEnd(r, 180_000)}. ${scrub(r.stderr, [dirname(f), tmp]).slice(0, 300)}`);
        const V = z.object({ type: z.string(), severity: z.string(), description: z.string() }); const R = z.object({ kicad_version: z.string().optional(), violations: z.array(V).optional(), unconnected_items: z.array(V).optional(), sheets: z.array(z.object({ violations: z.array(V) })).optional() });
        let rep; try { rep = R.parse(JSON.parse(readMade(out).toString('utf8'))); } catch { throw new UserError('KiCad wrote a report that could not be read, so there is no result.'); }
        if (erc ? !rep.sheets : !rep.violations) throw new UserError('KiCad wrote a report without the expected sections, so there is no result.');
        const v = [...(rep.sheets?.flatMap((s) => s.violations) ?? []), ...(rep.violations ?? []), ...(rep.unconnected_items ?? [])]; const errors = v.filter((x) => x.severity === 'error').length;
        const ev = this.proof(p, ctx, { kind: erc ? 'erc' : 'drc', level: 'toolrun', title: erc ? 'KiCad ERC' : 'KiCad DRC', outcome: errors ? 'fail' : v.length ? 'info' : 'pass', tool: 'KiCad', toolVersion: st.version ?? 'unknown', inputs: { file, sha256: sha256(readFileSync(f)) }, outputs: { errors, total: v.length, violations: v.slice(0, 200) } }, began);
        this.store.emit('pcb.check.completed', { check: erc ? 'ERC' : 'DRC', violations: v.length, evidenceId: ev }, { projectId: p.id, actor });
        return { ok: errors === 0, evidenceId: ev, summary: v.length ? `KiCad reported ${errors} errors and ${v.length - errors} other notes.` : 'KiCad found no rule violations. That does not prove the board works or can be made.' };
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    });
  }
  pcbExport(id: string, file: string, actor: Actor = 'owner') {
    const p = this.store.project(id); if (!file.endsWith('.kicad_pcb')) throw new UserError('Gerbers come from a .kicad_pcb file'); this.requireTrust(p);
    return this.task('pcb.export', { projectId: p.id, title: 'Export Gerber files', actor }, async (ctx) => {
      const { s: st, bin } = await this.tools.status('kicad'); if (!bin) throw new UserError(`KiCad is not available. ${st.install}`);
      const f = inside(this.pcbRoot(p), file); if (!existsSync(f)) throw new UserError('That file does not exist', 404); const began = this.begin(p, 'gerber'); const tmp = mkdtempSync(join(tmpdir(), 'alchemax-gbr-'));
      try {
        const r = await run(bin, ['pcb', 'export', 'gerbers', '--output', tmp + '/', f], { cwd: tmp, timeoutMs: 180_000, signal: ctx.signal }); const made = listFiles(tmp).filter((x) => x.bytes > 0 && x.bytes < 30e6);
        if (r.ended !== 'exit' || r.code !== 0 || !made.length) throw new UserError(`KiCad did not export Gerbers. ${describeEnd(r, 180_000)}.`);
        const ev = this.proof(p, ctx, { kind: 'gerber', level: 'toolrun', title: 'Gerber export', outcome: 'info', tool: 'KiCad', toolVersion: st.version ?? 'unknown', inputs: { file, sha256: sha256(readFileSync(f)) }, outputs: { files: made } }, began);
        const put = this.store.saveSet(p, 'artifacts/gerber', made.map((m) => ({ tail: `/${m.path}`, data: readMade(join(tmp, m.path)), kind: 'gerber' })), { evidenceId: ev, actor });
        return { ok: true, evidenceId: ev, summary: `Exported ${made.length} files. Inspect them in a Gerber viewer before ordering anything.${Engine.aside(put)}` };
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    });
  }

  // ---- Workers -----------------------------------------------------------
  async worker<T>(name: string, input: string | Buffer, signal: AbortSignal, timeoutMs: number): Promise<T> {
    // Node's permission model blocks writes, child processes, the network and reads outside the app folder. Before version 25 it did not cover the network.
    if (Number(process.versions.node.split('.')[0]) < 25) throw new UserError('Documents, circuits and cases need Node.js 25 or newer. They run in a closed process, and older versions cannot keep it away from the network.');
    const r = await run(process.execPath, [...CLOSED, join(HERE, 'workers', `${name}.ts`)], { cwd: ROOT, timeoutMs, signal, stdin: input, maxOutput: 60_000_000, maxMemMb: 1200 });
    if (r.ended !== 'exit') throw new UserError(describeEnd(r, timeoutMs));
    try { return JSON.parse(r.stdout) as T; } catch { throw new UserError(`The ${name} process ended without a usable result. ${scrub(r.stderr, [ROOT]).split('\n').find((l) => /Error/.test(l))?.slice(0, 200) ?? ''}`.trim()); }
  }

  // ---- Mechanical --------------------------------------------------------
  static enclosureIssues(e: Enclosure): string[] {
    const out: string[] = []; const { l, w, h } = e.inner;
    for (const b of e.boards) {
      if (b.x + b.l > l || b.y + b.w > w) out.push(`${b.name} does not fit inside the floor area`);
      if (b.standoff >= h) out.push(`${b.name} standoffs are taller than the enclosure`);
      if (b.holeD > 0 && b.postD - b.holeD < 2) out.push(`${b.name} posts have walls thinner than 1 mm around the screw hole`);
      for (const o of b.holes) if (o.x > b.l || o.y > b.w) out.push(`${b.name} has a mounting hole outside its outline`);
    }
    for (const c of e.cutouts) { const [W, H] = c.side === 'front' || c.side === 'back' ? [l, h] : c.side === 'left' || c.side === 'right' ? [w, h] : [l, w]; if (c.x - c.w / 2 < 0 || c.x + c.w / 2 > W || c.y - c.h / 2 < 0 || c.y + c.h / 2 > H) out.push(`Opening "${c.name}" runs past the edge of the ${c.side} face`); }
    if (e.vents && e.vents.count > 1 && e.vents.pitch - e.vents.slotW < 1) out.push('Vent slots leave less than 1 mm of material between them');
    if (e.wall < 1.2) out.push('Walls under 1.2 mm are fragile when printed');
    if (e.fitGap < 0.15) out.push('A fit gap under 0.15 mm usually binds on a home printer');
    return out;
  }
  enclosure(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id);
    return this.task('enclosure.export', { projectId: p.id, title: `Build the enclosure for ${p.name}`, actor }, async (ctx) => {
      const e = p.doc.enclosure; if (!e) throw new UserError('Define an enclosure first'); const began = this.begin(p, 'enclosure');
      const m = await this.worker<Record<'base' | 'lid', { status: string; bodies: number; volumeMm3: number; size: number[]; positions: number[]; triangles: number[] }>>('geometry', solidInput(p.doc), ctx.signal, 60_000);
      const bad = (['base', 'lid'] as const).filter((k) => m[k].status !== 'NoError' || m[k].volumeMm3 <= 0); if (bad.length) throw new UserError(`The ${bad.join(' and ')} did not come out as a valid solid. Check the dimensions.`);
      const issues = Engine.enclosureIssues(e); for (const k of ['base', 'lid'] as const) if (m[k].bodies > 1) issues.push(`The ${k} falls apart into ${m[k].bodies} separate pieces`);
      const guess = [e.basis, e.fitGapBasis, ...e.boards.map((b) => b.basis), ...e.cutouts.map((c) => c.basis)].filter((b) => b === 'assumption' || b === 'ai' || b === 'unknown').length; const base = fileName(p.name);
      const info = (k: 'base' | 'lid') => ({ sizeMm: m[k].size.map((x) => Math.round(x * 100) / 100), volumeCm3: Math.round(m[k].volumeMm3 / 10) / 100, triangles: m[k].triangles.length / 3 });
      const ev = this.proof(p, ctx, { kind: 'enclosure', level: 'geometry', title: 'Enclosure model', outcome: issues.length ? 'info' : 'pass', tool: 'Manifold', toolVersion: depVersion('manifold-3d'), inputs: { docVersion: p.version, enclosure: e }, outputs: { base: info('base'), lid: info('lid'), issues, unconfirmedValues: guess } }, began);
      const put = this.store.saveSet(p, `artifacts/enclosure/${base}`, [{ tail: '-base.stl', data: stl(m.base), kind: 'mesh' }, { tail: '-lid.stl', data: stl(m.lid), kind: 'mesh' }, { tail: '.scad', data: scadSource(e, p.name, p.doc.mechanical), kind: 'openscad' }], { evidenceId: ev, actor }); const arts = put.saved;
      this.store.emit('enclosure.exported', { artifactId: arts[0]!.id, evidenceId: ev }, { projectId: p.id, actor });
      return { ok: true, evidenceId: ev, summary: `Base and lid are watertight solids.${issues.length ? ` ${issues.length} thing${issues.length === 1 ? '' : 's'} to look at.` : ''} ${guess ? `${guess} dimensions are still guesses.` : ''} Fit is unproven.${Engine.aside(put)}`.replace(/\s+/g, ' ') };
    });
  }
  /** Independent second opinion: re-renders the .scad source in OpenSCAD when it is installed. */
  scadRender(id: string, actor: Actor = 'owner') {
    const p = this.store.project(id);
    return this.task('enclosure.export', { projectId: p.id, title: 'Render the enclosure in OpenSCAD', actor }, async (ctx) => {
      if (!p.doc.enclosure) throw new UserError('Define an enclosure first'); const { s: st, bin } = await this.tools.status('openscad'); if (!bin) throw new UserError(`OpenSCAD is not available. ${st.install}`);
      const e = p.doc.enclosure; const began = this.begin(p, 'openscad'); const issues = Engine.enclosureIssues(e); const own = await this.worker<Record<'base' | 'lid', { status: string; volumeMm3: number; size: number[] }>>('geometry', solidInput(p.doc), ctx.signal, 60_000);
      const tmp = mkdtempSync(join(tmpdir(), 'alchemax-scad-'));
      try {
        const src = scadSource(e, p.name, p.doc.mechanical); writeInside(tmp, 'model.scad', src); const box = { cwd: tmp, timeoutMs: 120_000, signal: ctx.signal, sandboxDir: tmp, readable: existsSync(LOCAL_TOOLS) ? [LOCAL_TOOLS] : [], env: { TMPDIR: tmp, HOME: tmp } }; const logs: string[] = []; const out: Record<string, MeshReport & { ours: { sizeMm: number[]; volumeMm3: number }; agrees: boolean }> = {}; const files: [string, Buffer][] = [];
        for (const k of ['base', 'lid'] as const) {
          const f = join(tmp, `${k}.stl`); const r = await run(bin, ['-o', f, '--export-format', 'binstl', '-D', `part="${k}"`, join(tmp, 'model.scad')], box); logs.push(scrub(r.stderr, [tmp, realpathSync(tmp)]).slice(0, 10_000));
          if (r.ended !== 'exit' || r.code !== 0 || !existsSync(f)) throw new UserError(`OpenSCAD did not produce the ${k}. ${describeEnd(r, 120_000)}. ${logs.at(-1)!.slice(0, 300)}`);
          const data = readMade(f); const m = inspectStl(data); if (m.problems.length) throw new UserError(`OpenSCAD wrote a ${k} that is not a closed solid. ${m.problems[0]}.`);
          // Two separate geometry programs have to arrive at the same part. Round holes are cut into the same number of facets in both.
          const agrees = m.sizeMm.every((x, a) => Math.abs(x - own[k].size[a]!) <= 0.01) && Math.abs(m.volumeMm3 - own[k].volumeMm3) <= own[k].volumeMm3 * 0.001; out[k] = { ...m, ours: { sizeMm: own[k].size.map((x) => Math.round(x * 1000) / 1000), volumeMm3: Math.round(own[k].volumeMm3 * 100) / 100 }, agrees }; files.push([k, data]);
        }
        const ok = Object.values(out).every((x) => x.agrees); const ev = this.proof(p, ctx, { kind: 'openscad', level: 'toolrun', title: 'OpenSCAD render', outcome: ok ? (issues.length ? 'info' : 'pass') : 'fail', tool: 'OpenSCAD', toolVersion: st.version ?? 'unknown', inputs: { docVersion: p.version, sha256: sha256(src), enclosure: e }, outputs: { ...out, issues, log: logs.join('\n') } }, began);
        const put = this.store.saveSet(p, `artifacts/enclosure/${fileName(p.name)}-openscad`, files.map(([k, data]) => ({ tail: `-${k}.stl`, data, kind: 'mesh' })), { evidenceId: ev, actor });
        return { ok, evidenceId: ev, summary: ok ? `OpenSCAD and ALCHEMAX built the same solids, ${out.base!.sizeMm.join(' × ')} mm outside.${issues.length ? ` ${issues.length} thing${issues.length === 1 ? '' : 's'} to look at.` : ''} Fit is unproven.${Engine.aside(put)}` : 'OpenSCAD built a different shape than ALCHEMAX. Do not print either one before you know why.' };
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    });
  }

  // ---- Simulation --------------------------------------------------------
  simulate(projectId: string | null, modelId: string, engine: SimEngine, params: Record<string, unknown>, text: string, actor: Actor = 'owner') {
    const m = simModel(modelId); if (!m) throw new UserError('That model does not exist', 404); if (!m.engines.includes(engine)) throw new UserError(`${m.name} cannot run with ${engine}`);
    const p = projectId ? this.store.project(projectId) : null; const clean = checkParams(m, params); const script = text.slice(0, 2000);
    return this.task('simulation.run', { projectId: p?.id ?? null, title: `${m.name}, ${engine === 'ngspice' ? 'in ngspice' : engine}`, actor }, async (ctx) => {
      const began = p ? this.begin(p, 'simulation') : undefined; let r: SimResult; let tool = 'ALCHEMAX models'; let version = VERSION; let netlist: string | undefined;
      if (engine === 'ngspice') {
        netlist = m.netlist!(clean); const o = await this.worker<{ ok: boolean; version?: string; points?: number; data?: Record<string, (number | null)[]>; errors: string[] }>('spice', netlist, ctx.signal, 30_000);
        if (!o.ok || !o.data || !o.points) { this.store.emit('calculation.failed', { what: m.name, reason: (o.errors[0] ?? 'ngspice returned no data').slice(0, 500) }, { projectId: p?.id ?? null, actor }); throw new UserError(`ngspice did not solve this circuit. ${o.errors[0] ?? ''}`.trim()); }
        const data = Object.fromEntries(Object.entries(o.data).map(([k, v]) => [k, v.map((x) => x ?? NaN)])); r = m.fromSpice!(clean, data); tool = 'ngspice'; version = o.version ?? 'unknown';
        if (r.series.some((s) => !s.points.length || s.points.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b)))) throw new UserError('ngspice returned incomplete data, so there is no result.');
      } else r = m.run(clean, script, engine);
      const thin = { ...r, series: r.series.map((s) => ({ ...s, points: s.points.length > 1500 ? s.points.filter((_, i) => i % Math.ceil(s.points.length / 1500) === 0) : s.points })) };
      const ev = this.proof(p, ctx, { kind: 'simulation', level: ENGINE_LEVEL[engine], title: m.name, outcome: 'info', tool, toolVersion: version, inputs: { model: m.id, engine, params: clean, ...(m.text ? { text: script } : {}), ...(netlist ? { netlist } : {}) }, outputs: thin }, began);
      this.store.emit('simulation.completed', { model: m.name, engine, evidenceId: ev }, { projectId: p?.id ?? null, actor });
      return { ok: true, evidenceId: ev, summary: `${r.table[0]!.label}: ${r.table[0]!.value}`, result: { ...thin, level: ENGINE_LEVEL[engine], tool, version } };
    });
  }

  /** Solves a circuit the owner drew. Only structured data gets here; the netlist is written by ALCHEMAX. */
  circuit(projectId: string | null, raw: unknown, actor: Actor = 'owner') {
    const v = Circuit.safeParse(raw); if (!v.success) throw new UserError(`${v.error.issues[0]!.message}${v.error.issues[0]!.path.length ? ` (${v.error.issues[0]!.path.join(' ')})` : ''}`); const c = v.data; const bad = circuitIssues(c); if (bad.length) throw new UserError(bad[0]!); const p = projectId ? this.store.project(projectId) : null;
    // A result may only say that it belongs to the wiring when it really does.
    const look = p ? (id: string | undefined) => this.store.lookup(id) : null; if (c.from && (!p || !look || !stillSame(c, p.doc, look))) throw new UserError(p ? 'The wiring has changed since this circuit was taken from it. Take it from the design again.' : 'This circuit was taken from a project, so it needs that project.'); const taken = c.from && p && look ? lift(p.doc, look, c.from.choices) : null;
    return this.task('circuit.run', { projectId: p?.id ?? null, title: `Circuit: ${c.name}`, actor }, async (ctx) => {
      const began = p ? this.begin(p, 'simulation') : undefined; const lists = netlists(c); const o = await this.worker<{ version: string; runs: { ok: boolean; points: number; data: Record<string, (number | null)[]>; errors: string[] }[] }>('spice', JSON.stringify(lists.map((x) => x.text)), ctx.signal, 60_000);
      const lost = o.runs.find((r) => !r.ok); if (lost || o.runs.length !== lists.length) { const reason = whyFailed(lost?.errors ?? []); this.store.emit('calculation.failed', { what: c.name, reason }, { projectId: p?.id ?? null, actor }); throw new UserError(`ngspice did not solve this circuit. ${reason}`); }
      const runs = o.runs.map((r, i) => ({ value: lists[i]!.value, data: Object.fromEntries(Object.entries(r.data).map(([k, x]) => [k, x.map((q) => q ?? NaN)])) })); const r = circuitResult(c, runs); const nodes = nodesOf(c).filter((n) => n !== '0');
      const missing = c.analysis.kind === 'dc' ? r.table.some((t) => /no value|NaN/.test(t.value)) : !r.series.length || (c.analysis.kind !== 'ac' && r.series.length !== nodes.length) || r.series.some((x) => !x.points.length || x.points.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b))); if (missing) throw new UserError('ngspice returned incomplete data, so there is no result.');
      // Circuits of straight-line parts can be solved a second way. Compare the simulator with that instead of trusting either one. Over time both take steps, so a small difference is normal and is shown.
      const own = secondLook(c, runs); if (own && c.analysis.kind !== 'time' && !(own.largestDifferenceV <= Math.max(1, own.span) * 1e-3)) throw new UserError('ngspice and the built-in solver disagree about this circuit, so there is no result.');
      const second = own && { solver: own.solver, largestDifferenceV: own.largestDifferenceV, far: !(own.largestDifferenceV <= Math.max(1e-9, own.span) * 0.02) }; const warned = [...new Set(o.runs.flatMap((x) => x.errors))].slice(0, 5);
      const thin = { ...r, series: r.series.map((x) => ({ ...x, points: x.points.length > 1500 ? x.points.filter((_, i) => i % Math.ceil(x.points.length / 1500) === 0 || i === x.points.length - 1) : x.points })) };
      const ev = this.proof(p, ctx, { kind: 'simulation', level: 'simulator', title: c.name, outcome: 'info', tool: 'ngspice', toolVersion: o.version, inputs: { model: 'circuit', engine: 'ngspice', circuit: c, netlist: lists[0]!.text, runs: lists.length, ...(taken ? { design: { version: p!.version, standsFor: taken.used, leftOut: taken.left.map((x) => ({ ref: x.ref, why: x.why })) } } : {}) }, outputs: { ...thin, second, warned } }, began);
      this.store.emit('simulation.completed', { model: c.name, engine: 'ngspice', evidenceId: ev }, { projectId: p?.id ?? null, actor });
      return { ok: true, evidenceId: ev, summary: `${r.table[0]!.label}: ${r.table[0]!.value}`, result: { ...thin, second, warned, ...(taken ? { design: { version: p!.version, leftOut: taken.left.map((x) => x.ref) } } : {}), netlist: lists[0]!.text, level: 'simulator', tool: 'ngspice', version: o.version } };
    });
  }

  // ---- Components --------------------------------------------------------
  searchParts(q: string, family?: string): CatalogPart[] {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
    return this.store.parts().filter((p) => (!family || p.family === family) && words.every((w) => `${p.name} ${p.mpn} ${p.manufacturer} ${p.family} ${p.summary} ${p.interfaces.join(' ')} ${p.variant}`.toLowerCase().includes(w)));
  }
  /** Honest demonstration: a real recorded task that only waits, in the demo project. */
  demo(pass: boolean) { return this.task(pass ? 'demo.pass' : 'demo.fail', { title: pass ? 'Demonstration: a job that succeeds' : 'Demonstration: a job that fails' }, async (ctx) => { await new Promise<void>((r) => { const t = setTimeout(r, 2500); ctx.signal.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); }); return { ok: pass, summary: pass ? 'Demonstration finished. No engineering was done.' : 'Demonstration failure. Nothing is actually broken.' }; }); }
  static token() { return randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', ''); }
}
