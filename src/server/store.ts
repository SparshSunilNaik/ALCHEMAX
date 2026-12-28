import { torn } from '../core/impact.ts';
import { settle } from '../core/contradict.ts';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { CatalogPart, isController } from '../core/catalog.ts';
import { ENGINEER_IDS, EVENT_PAYLOADS, type Actor, type EventPayload, type EventType, type LabEvent } from '../core/events.ts';
import { ExpectedFrom, judge, quantityOf, UNITS, type Quantity, type Verdict } from '../core/measure.ts';
import { PROOF_FOR, ProjectDoc, Stage, type CheckItem, upgradeDoc, type Level } from '../core/project.ts';
import { names } from '../core/identity.ts';
import { free, OwnedDoc, used, type OwnedRow } from '../core/owned.ts';
import { outlived, standing } from '../core/replace.ts';
import { contradictions, unsettle, type Stop } from '../core/verdict.ts';
import { GateError, pass, type Way } from '../core/gate.ts';
import { basisOf, outdated, outdatedText, type ProposalBasis } from '../core/basis.ts';
import { applyItems, holds, leadFor, needsOf, OP_NAMES, originOf, ProposalInput, type ItemState, type ProposalItem, type ProposalSource } from '../core/proposal.ts';
import { Dossier, type DossierRow } from '../core/research.ts';
import type { Lookup } from '../core/wiring.ts';
import { openDb, type Db } from './db.ts';
import { redact } from './secrets.ts';
import { sha256, UserError, writeInside } from './files.ts';

export interface ProjectRow { id: string; slug: string; name: string; stage: Stage; version: number; demo: boolean; trusted: boolean; archived: boolean; created: string; updated: string; doc: ProjectDoc }
type RawProject = Omit<ProjectRow, 'doc' | 'demo' | 'trusted' | 'archived'> & { doc: string; demo: number; trusted: number; archived: number };
export interface Evidence { id: string; projectId: string | null; taskId: string | null; kind: string; level: Level; title: string; outcome: 'pass' | 'fail' | 'info'; tool: string; toolVersion: string; inputs: unknown; outputs: unknown; docVersion: number | null; created: string }
export interface Artifact { id: string; projectId: string; evidenceId: string | null; path: string; sha256: string; bytes: number; kind: string; created: string }
export interface TaskRow { id: string; projectId: string | null; kind: string; engineer: string; room: string; title: string; status: string; actor: string; summary: string | null; result: unknown; evidenceId: string | null; /** Who asked and with which tool, when it was not a button. */ provider: string | null; session: string | null; tool: string | null; created: string; started: string | null; finished: string | null }
export interface Measurement { id: string; projectId: string; name: string; quantity: Quantity; value: number | null; text: string | null; unit: string; uncertainty: number | null; expected: number | null; tolerance: number | null; expectedFrom: string | null; component: string | null; revision: number | null; docVersion: number | null; method: string; instrument: string; conditions: string; notes: string; source: 'reported' | 'imported'; verdict: Verdict; confirmed: boolean; withdrawn: string | null; checkId: string | null; stepId: string | null; evidenceId: string | null; actor: Actor; taken: string; created: string }
export interface Proposal { id: string; projectId: string; title: string; reason: string; source: ProposalSource; author: string; actor: Actor; items: ProposalItem[]; baseVersion: number; decisions: Record<string, ItemState>; status: 'open' | 'closed'; created: string; closed: string | null }
export type AssemblyAction = 'started' | 'done' | 'reopened' | 'failed' | 'observation' | 'paused' | 'resumed';
export interface AssemblyEntry { id: number; stepId: string | null; stepTitle: string; action: AssemblyAction; note: string; docVersion: number; created: string }

export const MeasurementInput = z.object({
  name: z.string().trim().min(1).max(200), value: z.number().finite().optional(), unit: z.enum(UNITS), expected: z.number().finite().optional(), tolerance: z.number().finite().min(0).optional(), instrument: z.string().trim().min(1).max(200), conditions: z.string().max(1000).default(''), checkId: z.string().max(60).optional(),
  /** For serial output and function tests, which have no number. */
  text: z.string().max(4000).optional(), passed: z.boolean().optional(),
  uncertainty: z.number().finite().min(0).optional(), expectedFrom: ExpectedFrom.optional(), component: z.string().max(8).optional(), method: z.string().max(300).default(''), notes: z.string().max(4000).default(''), stepId: z.string().max(60).optional(), taken: z.iso.datetime().optional(),
}).strict().superRefine((m, c) => {
  const say = (message: string, path: string) => c.addIssue({ code: 'custom', message, path: [path] });
  if (m.unit === 'text') { if (!m.text?.trim()) say('Write down what appeared', 'text'); if (m.value !== undefined) say('Text has no number', 'value'); }
  else if (m.unit === 'pass/fail') { if (m.passed === undefined) say('Say whether it worked', 'passed'); if (m.value !== undefined) say('A function test has no number', 'value'); }
  else { if (m.value === undefined) say('Enter the reading', 'value'); if (m.passed !== undefined) say('The verdict of a reading is worked out from the tolerance', 'passed'); }
  if (m.taken && Date.parse(m.taken) > Date.now() + 86_400_000) say('That time is in the future', 'taken');
});

export const newId = (p: string) => `${p}_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
const now = () => new Date().toISOString();
const AREA_NAMES: Partial<Record<keyof ProjectDoc, string>> = { parts: 'Parts', connections: 'Connections', rails: 'Supply rails', requirements: 'Requirements', placement: 'Table layout', annotations: 'Notes on the table', enclosure: 'Enclosure', circuits: 'Circuits', checks: 'Checks', steps: 'Assembly steps', risks: 'Risks', unknowns: 'Open questions', milestones: 'Stages', envelope: 'Dimensions', blocks: 'Architecture', links: 'Architecture', architecture: 'Assumptions', concepts: 'Concepts', firmware: 'Firmware setup', references: 'References', name: 'Name', summary: 'Summary', budget: 'Budget' };
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'project';

export class Store {
  db: Db; dir: string; bus = new EventEmitter();
  private catalog: CatalogPart[] = [];
  private byId = new Map<string, CatalogPart>();
  constructor(dir: string, catalogDir: string) {
    this.dir = dir;
    this.db = openDb(dir);
    mkdirSync(join(dir, 'projects'), { recursive: true });
    this.loadCatalog(catalogDir);
    this.recover();
  }
  close() { this.db.close(); }

  // Catalogue
  loadCatalog(dir: string) {
    const parts: CatalogPart[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) parts.push(...z.array(CatalogPart).parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))));
    this.catalog = parts; this.reindex();
  }
  /** After a transaction that was taken back, the parts in memory are read again. */
  forgetParts() { this.reindex(); }
  private reindex() { this.byId = new Map(this.catalog.map((p) => [p.id, p])); for (const u of this.userParts()) this.byId.set(u.id, u); }
  userParts(): CatalogPart[] { return this.db.all<{ doc: string }>('SELECT doc FROM user_parts ORDER BY id').map((r) => JSON.parse(r.doc) as CatalogPart); }
  parts(): CatalogPart[] { this.reindex(); return [...this.byId.values()]; }
  /** What a design is judged with. Values that contradict each other are assumptions here, for the checks, the budget and the simulation alike. parts() shows them as they are stored. */ lookup: Lookup = (id) => { const p = id ? this.byId.get(id) : undefined; return p && settle(p); };
  isUserPart(id: string) { return !!this.db.get('SELECT 1 FROM user_parts WHERE id=?', id); }
  saveUserPart(raw: unknown, reason = 'Edited', link = true): CatalogPart {
    const p = CatalogPart.parse(raw);
    if (this.catalog.some((c) => c.id === p.id)) throw new UserError('A built-in part already has this id. Choose another one.', 409);
    return this.db.tx(() => {
      const old = this.db.get<{ doc: string }>('SELECT doc FROM user_parts WHERE id=?', p.id)?.doc; const doc = JSON.stringify(p); if (old === doc) return p;
      // An earlier version is kept, because projects may have been checked against it.
      if (old) this.db.run('INSERT INTO part_history(part_id,doc,reason,created) VALUES(?,?,?,?)', p.id, old, reason.slice(0, 300), now());
      this.db.run('INSERT INTO user_parts(id,doc,created) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc', p.id, doc, now()); this.reindex(); if (!old && link) this.linkOwned(p); if (old) this.recheck(p, JSON.parse(old) as CatalogPart); return p;
    });
  }
  /** A corrected record of a part takes back what was compared with the old one. */
  private recheck(p: CatalogPart, old: CatalogPart) {
    if (JSON.stringify([p.name, p.pins, p.ratings, p.pinsBasis, p.family]) === JSON.stringify([old.name, old.pins, old.ratings, old.pinsBasis, old.family])) return;
    for (const { id } of this.db.all<{ id: string }>("SELECT id FROM projects WHERE doc LIKE '%' || ? || '%'", JSON.stringify(p.id))) { const now = this.project(id).doc; if (unsettle(structuredClone(now), p.id, this.lookup)) this.updateDoc(id, null, (d) => { const n = structuredClone(d); unsettle(n, p.id, this.lookup); return n; }, 'owner', { way: 'record', label: `The record of ${p.name} changed`.slice(0, 120) }); }
  }
  partHistory(id: string) { return this.db.all<{ id: number; doc: string; reason: string; created: string }>('SELECT id,doc,reason,created FROM part_history WHERE part_id=? ORDER BY id DESC LIMIT 50', id).map((r) => ({ id: r.id, part: JSON.parse(r.doc) as CatalogPart, reason: r.reason, created: r.created })); }

  // Components under review
  private ds(r: Record<string, unknown>): DossierRow { return { id: r.id, name: r.name, status: r.status, version: r.version, partId: r.part_id, projectId: r.project_id, created: r.created, updated: r.updated, doc: Dossier.parse(JSON.parse(r.doc as string)) } as DossierRow; }
  dossiers(limit = 500): DossierRow[] { return this.db.all<Record<string, unknown>>('SELECT * FROM dossiers ORDER BY updated DESC, rowid DESC LIMIT ?', limit).map((r) => this.ds(r)); }
  dossier(id: string): DossierRow { const r = this.db.get<Record<string, unknown>>('SELECT * FROM dossiers WHERE id=?', id); if (!r) throw new UserError('That research does not exist', 404); return this.ds(r); }
  createDossier(doc: Dossier, projectId: string | null = null): DossierRow { if (doc.by && this.db.get<{ n: number }>("SELECT COUNT(*) n FROM dossiers WHERE json_extract(doc,'$.by') IS NOT NULL")!.n >= 60) throw new UserError('AI clients have started 60 pieces of research. The owner has to remove some first.', 429); if (this.db.get<{ n: number }>('SELECT COUNT(*) n FROM dossiers')!.n >= 500) throw new UserError('There are 500 pieces of research. Remove some that you do not need.', 429); const id = newId('rs'); const t = now(); const d = Dossier.parse(doc); this.db.run('INSERT INTO dossiers(id,name,doc,project_id,created,updated) VALUES(?,?,?,?,?,?)', id, d.identity.name || d.query, JSON.stringify(d), projectId, t, t); return this.dossier(id); }
  updateDossier(id: string, version: number | null, change: (d: Dossier) => Dossier, o: { status?: DossierRow['status']; partId?: string } = {}): DossierRow {
    return this.db.tx(() => { const r = this.dossier(id); if (version !== null && version !== r.version) throw new UserError('This research changed since you opened it. Load it again.', 409); let next: Dossier; try { next = change(structuredClone(r.doc)); } catch (e) { throw e instanceof UserError ? e : new UserError(e instanceof Error ? e.message : 'That did not work'); } const d = Dossier.parse(next); this.db.run('UPDATE dossiers SET doc=?, name=?, status=?, part_id=?, version=version+1, updated=? WHERE id=?', JSON.stringify(d), d.identity.name || d.query, o.status ?? r.status, o.partId ?? r.partId, now(), id); return this.dossier(id); });
  }
  /** Only research that never became a part can be removed. The rest is where approved values came from. */
  deleteDossier(id: string) { const r = this.dossier(id); if (r.partId) throw new UserError('Values of a part in your library come from this research, so it stays.'); this.db.run('DELETE FROM dossiers WHERE id=?', id); this.db.settle(); }

  // Parts the owner has. Nothing in a project ever writes here on its own.
  private ow(r: Record<string, unknown>): OwnedRow { return { id: r.id as string, version: r.version as number, created: r.created as string, updated: r.updated as string, doc: OwnedDoc.parse(JSON.parse(r.doc as string)) }; }
  owned(): OwnedRow[] { return this.db.all<Record<string, unknown>>('SELECT * FROM owned ORDER BY created DESC, rowid DESC').map((r) => this.ow(r)); }
  ownedItem(id: string): OwnedRow { const r = this.db.get<Record<string, unknown>>('SELECT * FROM owned WHERE id=?', id); if (!r) throw new UserError('That part is not on your list', 404); return this.ow(r); }
  ownedLog(id: string) { return this.db.all<{ action: string; note: string; created: string }>('SELECT action,note,created FROM owned_log WHERE owned_id=? ORDER BY id DESC LIMIT 100', id); }
  private ownedNote(id: string, action: EventPayload<'owned.changed'>['action'], name: string, note = '') { this.db.run('INSERT INTO owned_log(owned_id,action,note,created) VALUES(?,?,?,?)', id, action, note.slice(0, 400), now()); this.emit('owned.changed', { name: name.slice(0, 200), action }, { actor: 'owner' }); }
  private checkOwned(raw: unknown): OwnedDoc { const d = OwnedDoc.parse(raw); if (d.componentId && !this.lookup(d.componentId)) throw new UserError('That part is not in the library'); if (used(d) > d.quantity) throw new UserError(`${used(d)} are set aside for projects. Free some first, or enter a higher number.`); return d; }
  addOwned(raw: unknown, action: 'added' | 'imported' = 'added'): OwnedRow { return this.db.tx(() => { if (this.db.get<{ n: number }>('SELECT COUNT(*) n FROM owned')!.n >= 5000) throw new UserError('The list is full at 5000 entries.', 429); const d = this.checkOwned(raw); const id = newId('own'); const t = now(); this.db.run('INSERT INTO owned(id,doc,created,updated) VALUES(?,?,?,?)', id, JSON.stringify(d), t, t); this.ownedNote(id, action, d.name); return this.ownedItem(id); }); }
  updateOwned(id: string, version: number | null, change: (d: OwnedDoc) => unknown, action: 'edited' | 'allocated' | 'released' = 'edited', note = ''): OwnedRow { return this.db.tx(() => { const r = this.ownedItem(id); if (version !== null && version !== r.version) throw new UserError('This entry changed since you opened it. Load it again.', 409); const d = this.checkOwned(change(structuredClone(r.doc))); if (JSON.stringify(d) === JSON.stringify(r.doc)) return r; this.db.run('UPDATE owned SET doc=?, version=version+1, updated=? WHERE id=?', JSON.stringify(d), now(), id); this.ownedNote(id, action, d.name, note); return this.ownedItem(id); }); }
  removeOwned(id: string, version: number) { this.db.tx(() => { const r = this.ownedItem(id); if (version !== r.version) throw new UserError('This entry changed since you opened it. Load it again.', 409); if (r.doc.uses.length) throw new UserError('It is set aside for a project. Free it first.'); this.db.run('DELETE FROM owned WHERE id=?', id); this.ownedNote(id, 'removed', r.doc.name); }); }
  /** Sets pieces aside for one part of a project, or frees them with a quantity of 0. The design itself does not change. */
  allocate(id: string, projectId: string, ref: string, quantity: number): OwnedRow {
    const p = this.project(projectId); const part = p.doc.parts.find((x) => x.ref === ref); const label = `${ref} of ${p.name}`;
    return this.updateOwned(id, null, (d) => { const rest = d.uses.filter((u) => !(u.projectId === p.id && u.ref === ref)); if (!quantity) return { ...d, uses: rest }; if (!part) throw new UserError(`${p.name} has no part ${ref}`); if (part.componentId && d.componentId !== part.componentId) throw new UserError(d.componentId ? `${ref} is another part. Replace it in the design first, so that everything it touches is compared.` : 'Settle which exact part this is first.'); const can = free({ ...d, uses: rest }); if (quantity > can) throw new UserError(d.condition === 'broken' ? 'It is marked as broken.' : !d.atHand ? 'It is marked as not at hand.' : `Only ${can} ${can === 1 ? 'is' : 'are'} free.`); return { ...d, uses: [...rest, { projectId: p.id, ref, quantity, since: now() }] }; }, quantity ? 'allocated' : 'released', label);
  }
  /** Once the documents of an exact model were read, entries that already carry this very name belong to it. */
  private linkOwned(p: CatalogPart) { for (const r of this.owned()) if (!r.doc.componentId && !r.doc.family && names(r.doc.name, p.name) && names(p.name, r.doc.name)) this.updateOwned(r.id, null, (d) => ({ ...d, componentId: p.id }), 'edited', `Linked to ${p.name} in the library`); }

  // What left this computer
  logNet(l: { at: string; host: string; path: string; purpose: string; status: number | null; bytes: number; problem: string | null }) { this.db.run('INSERT INTO net_log(at,host,path,purpose,status,bytes,problem) VALUES(?,?,?,?,?,?,?)', l.at, l.host, l.path, l.purpose, l.status, l.bytes, l.problem); this.db.run('DELETE FROM net_log WHERE id <= (SELECT MAX(id) FROM net_log) - 500'); }
  netLog(limit = 100) { return this.db.all<{ at: string; host: string; path: string; purpose: string; status: number | null; bytes: number; problem: string | null }>('SELECT at,host,path,purpose,status,bytes,problem FROM net_log ORDER BY id DESC LIMIT ?', limit); }

  // Events
  emit<T extends EventType>(type: T, payload: EventPayload<T>, o: { projectId?: string | null; actor?: Actor } = {}): number {
    const clean = EVENT_PAYLOADS[type].parse(payload);
    const r = this.db.run('INSERT INTO events(at,project_id,actor,type,payload) VALUES(?,?,?,?,?)', now(), o.projectId ?? null, o.actor ?? 'system', type, JSON.stringify(clean));
    queueMicrotask(() => this.bus.emit('event'));
    return Number(r.lastInsertRowid);
  }
  events(o: { after?: number; before?: number; projectId?: string; limit?: number; type?: string } = {}): LabEvent[] {
    const w: string[] = []; const p: (string | number)[] = [];
    if (o.after !== undefined) { w.push('seq>?'); p.push(o.after); }
    if (o.before !== undefined) { w.push('seq<?'); p.push(o.before); }
    if (o.projectId) { w.push('project_id=?'); p.push(o.projectId); }
    if (o.type) { w.push('type=?'); p.push(o.type); }
    const asc = o.after !== undefined;
    const rows = this.db.all<{ seq: number; at: string; project_id: string | null; actor: Actor; type: EventType; payload: string }>(`SELECT * FROM events ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY seq ${asc ? 'ASC' : 'DESC'} LIMIT ?`, ...p, Math.min(o.limit ?? 100, 500));
    return rows.map((r) => ({ seq: r.seq, at: r.at, projectId: r.project_id, actor: r.actor, type: r.type, payload: JSON.parse(r.payload) }) as LabEvent);
  }
  lastSeq() { return this.db.get<{ s: number | null }>('SELECT MAX(seq) s FROM events')?.s ?? 0; }

  // Projects
  private row(r: RawProject): ProjectRow { return { ...r, demo: !!r.demo, trusted: !!r.trusted, archived: !!r.archived, doc: upgradeDoc(JSON.parse(r.doc)) }; }
  private static COLS = 'id,slug,name,stage,doc,version,demo,trusted,archived,created,updated';
  project(id: string): ProjectRow {
    const r = this.db.get<RawProject>(`SELECT ${Store.COLS} FROM projects WHERE id=? OR slug=?`, id, id);
    if (!r) throw new UserError('That project does not exist', 404);
    return this.row(r);
  }
  projects(archived = false) { return this.db.all<RawProject>(`SELECT ${Store.COLS} FROM projects WHERE archived=? ORDER BY updated DESC`, archived ? 1 : 0).map((r) => this.row(r)); }
  /** The folder name comes from the database, which may have been restored from anywhere, so it is checked every time. */
  private folder(slug: string) { if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(slug)) throw new UserError('This project has an unusable folder name'); return join(this.dir, 'projects', slug); }
  projectDir(p: { slug: string }) { const d = this.folder(p.slug); mkdirSync(d, { recursive: true }); return d; }
  createProject(doc: ProjectDoc, o: { origin: string; actor?: Actor; demo?: boolean; trusted?: boolean; stage?: Stage; importHash?: string; slug?: string }): ProjectRow {
    const { doc: clean, came } = this.gate(null, null, doc, o.origin === 'import' ? 'import' : 'create'); const id = newId('prj'); const t = now();
    return this.db.tx(() => {
      const base = slugify(o.slug ?? clean.name); let slug = base;
      for (let i = 2; this.db.get('SELECT 1 FROM projects WHERE slug=?', slug) || existsSync(join(this.dir, 'projects', slug)); i++) slug = `${base}-${i}`;
      this.db.run('INSERT INTO projects(id,slug,name,stage,doc,demo,trusted,import_hash,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)', id, slug, clean.name, o.stage ?? 'idea', JSON.stringify(clean), o.demo ? 1 : 0, o.trusted === false ? 0 : 1, o.importHash ?? null, t, t);
      this.emit('project.created', { name: clean.name, origin: o.origin }, { projectId: id, actor: o.actor ?? 'owner' }); this.tell(id, came, 'create', o.actor ?? 'owner');
      return this.project(id);
    });
  }
  /** The one door, with what only the database knows. */
  private gate(id: string | null, before: ProjectDoc | null, next: unknown, way: Way, seen?: string[]) {
    try { return pass(before, next, way, { lookup: this.lookup, proof: (c, after, was) => (id ? this.proofProblem(id, c, after, was) : 'A new project has no evidence yet'), ...(seen ? { seen } : {}) }); }
    catch (e) { if (e instanceof GateError) throw new UserError(e.message, e.status, e.stops.length ? { stops: e.stops } : undefined); throw e; }
  }
  /** An incompatibility that came back with an older design, or with a file, is said and never hidden in a list. */
  private tell(id: string, came: Stop[], way: Way, actor: Actor) { if (came.length) this.emit('design.clash', { way, titles: came.slice(0, 20).map((f) => f.title.slice(0, 300)), more: Math.max(0, came.length - 20) }, { projectId: id, actor }); }
  /** The only place that writes a design into an existing project. */
  private write(p: ProjectRow, next: ProjectDoc, came: Stop[], way: Way, actor: Actor) { this.db.run('UPDATE projects SET doc=?, name=?, version=version+1, updated=? WHERE id=?', JSON.stringify(next), next.name, now(), p.id); this.tell(p.id, came, way, actor); }
  /** Optimistic update: the caller states the version it edited, so two windows cannot overwrite each other. */
  updateDoc(id: string, version: number | null, change: (d: ProjectDoc) => ProjectDoc, actor: Actor = 'owner', o: { label?: string; keep?: boolean; way?: Way; /** Incompatibilities that the owner has read. */ seen?: string[]; /** The proposal this edit came from and the items it applied. */ from?: { id: string; items: string[] } } = {}): ProjectRow {
    return this.db.tx(() => {
      const p = this.project(id);
      if (version !== null && version !== p.version) throw new UserError('This project changed somewhere else since you opened it. Reload to get the current version.', 409);
      // Who asks decides first. Only the owner can name another way, such as going back.
      const way: Way = actor === 'mcp' ? 'program' : actor === 'model' ? 'model' : actor === 'owner' ? o.way ?? 'edit' : 'system';
      const { doc: next, came } = this.gate(p.id, p.doc, change(structuredClone(p.doc)), way, o.seen);
      if (isDeepStrictEqual(next, p.doc)) return p;
      this.write(p, next, came, way, actor);
      if (o.keep !== false) this.remember(p.id, p.doc, next, actor, o.label, o.from);
      this.diffEvents(p.id, p.doc, next, actor);
      return this.project(p.id);
    });
  }

  // Undo. Only the design moves back. Evidence, events, revisions, measurements and what was physically built stay as they are.
  private static UNDO = 40;
  /** What a person did at the bench is not a design decision, so it is left out of undo. */
  private static built = (d: ProjectDoc) => ({ ...d, steps: d.steps.map((s) => ({ ...s, done: false })) });
  private remember(id: string, a: ProjectDoc, b: ProjectDoc, actor: Actor, label?: string, from?: { id: string; items: string[] }) {
    const [x, y] = [Store.built(a), Store.built(b)]; const keys = (Object.keys(y) as (keyof ProjectDoc)[]).filter((k) => !isDeepStrictEqual(x[k], y[k])); if (!keys.length) return;
    const pick = (d: ProjectDoc) => JSON.stringify(Object.fromEntries(keys.map((k) => [k, d[k]])));
    this.db.run('DELETE FROM edits WHERE project_id=? AND undone=1', id);
    // Nudging a drawing with the arrow keys is one change, not twenty.
    if (keys.length === 1 && keys[0] === 'placement') { const last = this.db.get<{ id: number; after: string; created: string }>('SELECT id, after, created FROM edits WHERE project_id=? ORDER BY id DESC LIMIT 1', id); if (last && Object.keys(JSON.parse(last.after) as object).join() === 'placement' && Date.now() - Date.parse(last.created) < 1500) { this.db.run('UPDATE edits SET after=?, created=? WHERE id=?', pick(b), now(), last.id); return; } }
    // A program that writes forty small things must not push what the owner did out of undo. After some of its steps in a row, the next ones belong to the last of them.
    if (actor !== 'owner' && !from) { const l = this.db.all<{ id: number; actor: string; before: string; after: string; proposal: string | null }>('SELECT id, actor, before, after, proposal FROM edits WHERE project_id=? AND undone=0 ORDER BY id DESC LIMIT ?', id, Store.UNDO / 4); const last = l[0]; if (last && l.length >= Store.UNDO / 4 && l.every((x) => x.actor === actor && !x.proposal)) { this.db.run('UPDATE edits SET before=?, after=?, label=?, created=? WHERE id=?', JSON.stringify({ ...(JSON.parse(pick(a)) as object), ...(JSON.parse(last.before) as object) }), JSON.stringify({ ...(JSON.parse(last.after) as object), ...(JSON.parse(pick(b)) as object) }), 'Many changes by an AI program', now(), last.id); return; } }
    this.db.run('INSERT INTO edits(project_id,label,actor,before,after,created,proposal) VALUES(?,?,?,?,?,?,?)', id, (label ?? keys.map((k) => AREA_NAMES[k] ?? k).join(', ')).slice(0, 200), actor, pick(a), pick(b), now(), from ? JSON.stringify(from) : null);
    this.db.run('DELETE FROM edits WHERE project_id=? AND id NOT IN (SELECT id FROM edits WHERE project_id=? ORDER BY id DESC LIMIT ?)', id, id, Store.UNDO);
  }
  private nextEdit(id: string, redo: boolean) { return this.db.get<{ id: number; label: string; before: string; after: string; proposal: string | null }>(redo ? 'SELECT * FROM edits WHERE project_id=? AND undone=1 ORDER BY id LIMIT 1' : 'SELECT * FROM edits WHERE project_id=? AND undone=0 ORDER BY id DESC LIMIT 1', id); }
  undoState(id: string) { const p = this.project(id); const e = this.nextEdit(p.id, false); return { undo: e?.label ?? null, redo: this.nextEdit(p.id, true)?.label ?? null, ...this.stays(p.id, e?.proposal) }; }
  /** Files that came in with a change. Undo touches the design only, so they stay. */
  private stays(projectId: string, from: string | null | undefined): { stays?: string[] } { const l = from ? this.filesOf(projectId, JSON.parse(from) as { id: string; items: string[] }) : []; return l.length ? { stays: l } : {}; }
  private filesOf(projectId: string, from: { id: string; items: string[] }): string[] { const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', from.id, projectId); return r ? this.pr(r).items.flatMap((i) => (from.items.includes(i.id) && i.op.op === 'firmware.file' ? [i.op.path] : [])) : []; }
  undo(id: string, version: number | null, redo = false): ProjectRow {
    return this.db.tx(() => {
      const p = this.project(id); const e = this.nextEdit(p.id, redo); if (!e) throw new UserError(redo ? 'There is nothing to do again' : 'There is nothing to undo');
      const next = this.updateDoc(p.id, version, (d) => { const back = JSON.parse(redo ? e.after : e.before) as Partial<ProjectDoc>; const n = upgradeDoc({ ...d, ...back }); return { ...n, steps: n.steps.map((s) => ({ ...s, done: d.steps.find((x) => x.id === s.id)?.done ?? false })) }; }, 'owner', { keep: false, way: 'undo' });
      this.db.run('UPDATE edits SET undone=? WHERE id=?', redo ? 0 : 1, e.id); if (e.proposal) this.reopenItems(p.id, JSON.parse(e.proposal) as { id: string; items: string[] }, redo); this.emit('design.undone', { label: e.label, redo }, { projectId: p.id, actor: 'owner' }); return next;
    });
  }

  /** An undone proposal waits for a decision again. Files it wrote are not part of undo, so those items stay accepted. */
  private reopenItems(projectId: string, from: { id: string; items: string[] }, redo: boolean) {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', from.id, projectId); if (!r) return; const pr = this.pr(r); const decisions: Proposal['decisions'] = { __proto__: null as never, ...pr.decisions };
    for (const x of from.items) if (redo) decisions[x] = 'accepted'; else if (pr.items.find((i) => i.id === x)?.op.op !== 'firmware.file') delete decisions[x]; const left = pr.items.some((i) => !decisions[i.id]);
    this.db.run('UPDATE proposals SET decisions=?, status=?, closed=? WHERE id=?', JSON.stringify(decisions), left ? 'open' : 'closed', left ? null : now(), pr.id);
  }

  // Assembly. The log cannot be edited afterwards, and only the owner writes it.
  assemblyLog(projectId: string): AssemblyEntry[] { return this.db.all<Record<string, unknown>>('SELECT * FROM assembly_log WHERE project_id=? ORDER BY id DESC LIMIT 500', projectId).map((r) => ({ id: r.id, stepId: r.step_id, stepTitle: r.step_title, action: r.action, note: r.note, docVersion: r.doc_version, created: r.created }) as AssemblyEntry); }
  assembly(id: string, stepId: string | null, action: AssemblyAction, o: { note?: string; confirmed?: string[] } = {}): ProjectRow {
    return this.db.tx(() => {
      const p = this.project(id); const st = stepId ? p.doc.steps.find((s) => s.id === stepId) : undefined; const note = (o.note ?? '').trim().slice(0, 2000);
      if (stepId && !st) throw new UserError('That step does not exist', 404); if (!stepId && !['paused', 'resumed', 'observation'].includes(action)) throw new UserError('Choose a step'); if ((action === 'failed' || action === 'observation') && !note) throw new UserError('Describe what you saw');
      if (st && action === 'done') {
        if (st.done) throw new UserError('This step is already done');
        const wait = (st.needs ?? []).map((n) => p.doc.steps.find((s) => s.id === n)!).filter((s) => !s.done); if (wait.length) throw new UserError(`Finish "${wait[0]!.title}" first`);
        const left = (st.criteria ?? []).filter((c) => !o.confirmed?.includes(c)); if (left.length) throw new UserError(`Confirm this first: ${left[0]!}`);
      }
      if (st && action === 'reopened') { if (!st.done) throw new UserError('This step is not done yet'); const after = p.doc.steps.find((s) => s.done && s.needs?.includes(st.id)); if (after) throw new UserError(`"${after.title}" builds on this step. Reopen that one first.`); }
      this.db.run('INSERT INTO assembly_log(project_id,step_id,step_title,action,note,doc_version,created) VALUES(?,?,?,?,?,?,?)', p.id, stepId, st?.title ?? 'Whole build', action, note, p.version, now());
      if (st && (action === 'done' || action === 'reopened')) this.updateDoc(p.id, null, (d) => ({ ...d, steps: d.steps.map((s) => (s.id === st.id ? { ...s, done: action === 'done' } : s)) }), 'owner', { keep: false });
      this.emit('assembly.step', { stepId, title: st?.title ?? 'Whole build', action }, { projectId: p.id, actor: 'owner' }); return this.project(p.id);
    });
  }

  // Proposals. The items never change; only the owner's decision about each of them is added.
  private pr(r: Record<string, unknown>): Proposal { return { id: r.id, projectId: r.project_id, title: r.title, reason: r.reason, source: r.source, author: r.author, actor: r.actor, items: JSON.parse(r.items as string), baseVersion: r.base_version, decisions: { __proto__: null, ...JSON.parse(r.decisions as string) }, status: r.status, created: r.created, closed: r.closed } as Proposal; }
  proposals(projectId: string, open = false): Proposal[] { return this.db.all<Record<string, unknown>>(`SELECT * FROM proposals WHERE project_id=? ${open ? "AND status='open'" : ''} ORDER BY created DESC, rowid DESC LIMIT 100`, projectId).map((r) => this.pr(r)); }
  proposal(projectId: string, pid: string): Proposal { const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', pid, this.project(projectId).id); if (!r) throw new UserError('That proposal does not exist', 404); return this.pr(r); }
  addProposal(id: string, raw: unknown, o: { source: ProposalSource; author: string; actor: Actor }): Proposal {
    const v = ProposalInput.safeParse(raw); if (!v.success) { const i = v.error.issues[0]!; throw new UserError(`The proposal is not valid: ${i.message}${i.path.length ? ` (${i.path.join('.')})` : ''}`); }
    if (o.source === 'client') { v.data.title = redact(v.data.title); v.data.reason = redact(v.data.reason); }
    return this.db.tx(() => {
      const p = this.project(id); const basis = JSON.stringify(basisOf(p.doc, v.data.items, this.lookup));
      // The same request sent twice is one proposal. A twin would go stale as soon as the other one is accepted.
      const twin = this.db.get<{ id: string }>("SELECT id FROM proposals WHERE project_id=? AND status='open' AND decisions='{}' AND title=? AND reason=? AND source=? AND author=? AND items=? AND basis=? ORDER BY rowid DESC", p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), JSON.stringify(v.data.items), basis); if (twin) return this.proposal(p.id, twin.id);
      const odd = contradictions(p.doc, v.data.items)[0]; if (odd) throw new UserError(`This proposal contradicts itself. ${odd.says} Decide for one of them.`);
      // A proposal in which nothing fits is noise. Say why instead of storing it.
      const res = applyItems(p.doc, v.data.items, this.lookup, 'ai', now()).results; if (res.every((r) => !r.ok)) throw new UserError(`Nothing in this proposal fits the project. First problem: ${res[0]!.error}`);
      // Decided, undone, and asked for again: the same proposal waits once more, in full, worked out for the design of now. One that was only rejected in part stays as it is, and the new wish gets its own. What was decided before stays in the history.
      const again = this.db.all<Record<string, unknown>>("SELECT * FROM proposals WHERE project_id=? AND status='open' AND decisions<>'{}' AND title=? AND reason=? AND source=? AND author=? AND actor=? AND items=? ORDER BY rowid DESC", p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), o.actor, JSON.stringify(v.data.items)).map((r) => this.pr(r)).find((x) => !Object.values(x.decisions).includes('accepted') && !!this.db.get("SELECT 1 FROM events WHERE project_id=? AND type='proposal.decided' AND json_extract(payload,'$.proposalId')=? AND json_extract(payload,'$.left')=0 LIMIT 1", p.id, x.id));
      if (again) { this.db.run("UPDATE proposals SET decisions='{}', basis=? WHERE id=?", basis, again.id); this.emit('proposal.created', { proposalId: again.id, title: again.title, items: again.items.length, source: o.source }, { projectId: p.id, actor: o.actor }); return this.proposal(p.id, again.id); }
      // Outside AI clients have twenty places of their own, so they cannot keep the owner from working.
      const client = o.source === 'client' || o.actor === 'mcp'; if (this.db.get<{ n: number }>(`SELECT COUNT(*) n FROM proposals WHERE project_id=? AND status='open' AND ${client ? '' : 'NOT '}(source='client' OR actor='mcp')`, p.id)!.n >= 20) throw new UserError(client ? 'Twenty proposals of AI clients are already waiting. The owner has to decide about some of them first.' : 'Twenty proposals are already waiting. Decide about some of them first.', 429);
      const pid = newId('pp'); this.db.run('INSERT INTO proposals(id,project_id,title,reason,source,author,actor,items,base_version,created,basis) VALUES(?,?,?,?,?,?,?,?,?,?,?)', pid, p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), o.actor, JSON.stringify(v.data.items), p.version, now(), basis);
      this.emit('proposal.created', { proposalId: pid, title: v.data.title, items: v.data.items.length, source: o.source }, { projectId: p.id, actor: o.actor }); return this.proposal(p.id, pid);
    });
  }
  /** Open items whose ground has moved since they were worked out. Proposals from before 1.2.0 have no record of it. */
  outdated(p: ProjectRow, pr: Proposal): Map<string, string> { /* A proposal from before 1.2.0 has no fingerprint. It holds for the very design it was made for, and for no other. */ const b = this.basis(pr.id); if (!b && pr.baseVersion !== p.version) return new Map(pr.items.filter((i) => !pr.decisions[i.id]).map((i) => [i.id, 'the design'])); return outdated(p.doc, pr.items.filter((i) => !pr.decisions[i.id]), b, this.lookup); }
  private basis(pid: string): ProposalBasis | null { const b = this.db.get<{ basis: string | null }>('SELECT basis FROM proposals WHERE id=?', pid)?.basis; if (b === null || b === undefined) return null; /* A damaged fingerprint counts as a change, so nothing is accepted on it. */ try { return z.record(z.string(), z.array(z.string())).parse(JSON.parse(b)); } catch { return {}; } }
  /** Applies the accepted items together, or none of them. A revision is stored first. `files` runs inside the same transaction. */
  decideProposal(id: string, pid: string, version: number, accept: string[], reject: string[], seen: string[] = [], files?: (items: ProposalItem[]) => void): { project: ProjectRow; proposal: Proposal; revision: number | null } {
    return this.db.tx(() => {
      const p = this.project(id); const pr = this.proposal(p.id, pid); if (pr.status !== 'open') throw new UserError('This proposal is already decided', 409);
      if (version !== p.version) throw new UserError('The project changed since you opened this proposal. Look at the preview again.', 409);
      const all = [...accept, ...reject]; if (!all.length) throw new UserError('Choose at least one item'); if (new Set(all).size !== all.length) throw new UserError('An item cannot be accepted and rejected at once');
      for (const x of all) { if (!pr.items.some((i) => i.id === x)) throw new UserError(`This proposal has no item "${x.slice(0, 40)}"`); if (pr.decisions[x]) throw new UserError(`"${x}" is already decided`, 409); }
      if (accept.some((x) => { const l = leadFor(pr, x); return l && !accept.includes(l) && pr.decisions[l] !== 'accepted'; })) throw new UserError('These changes only make sense together with the replacement itself. Accept it as well.');
      for (const x of accept) { const op = (n: string) => pr.items.find((i) => i.id === n)?.op; const l = needsOf(pr, x).filter((n) => !accept.includes(n) && !(pr.decisions[n] === 'accepted' && (!op(n) || holds(p.doc, op(n)!)))); if (l.some((n) => pr.decisions[n])) throw new UserError(`"${x}" only makes sense together with "${l.find((n) => pr.decisions[n])!}", and that was ${pr.decisions[l.find((n) => pr.decisions[n])!] === 'rejected' ? 'rejected' : 'taken out of the design again'}. Nothing was changed. Reject the rest and ask for the change again.`, 409); if (l.length) { const it = pr.items.find((i) => i.id === x)!; throw new UserError(`${OP_NAMES[it.op.op]} "${x}" only makes sense together with ${l.length === 1 ? 'one other change' : `${l.length} other changes`} of this proposal. ${pr.source === 'client' || pr.source === 'model' ? 'That is what its author states.' : 'Otherwise the design would hold something that is not true.'} Accept ${l.length === 1 ? 'it' : 'them'} as well.`); } }
      const items = pr.items.filter((i) => accept.includes(i.id)); let revision: number | null = null; const old = this.outdated(p, pr); const late = items.find((i) => old.has(i.id)); if (late) throw new UserError(`${outdatedText(old.get(late.id)!)} Nothing was changed.`, 409);
      if (items.length) {
        const r = applyItems(p.doc, items, this.lookup, originOf(pr.source, pr.actor), now()); const bad = r.results.find((x) => !x.ok); if (bad) { const it = items.find((i) => i.id === bad.id)!; throw new UserError(`${OP_NAMES[it.op.op]} "${bad.id}": ${bad.error} Nothing was changed.`); }
        const half = torn(p.doc, pr, accept, this.lookup, originOf(pr.source, pr.actor), now()); if (half) throw new UserError(`${half.says} Nothing was changed.`, 409);
        revision = this.createRevision(p.id, `Before proposal: ${pr.title}`.slice(0, 200), 'Saved automatically.'); this.updateDoc(p.id, version, () => r.doc, 'owner', { way: 'proposal', seen, label: `Proposal: ${pr.title}`, from: { id: pid, items: accept } });
        // A replacement is a new design. The old one stays in the revision above, the new one gets its own.
        const had = new Set(p.doc.replacements.map((x) => x.id)); for (const x of r.doc.replacements.filter((y) => !had.has(y.id))) { const wires = items.reduce((n, i) => n + (i.op.op === 'part.replace' && i.op.ref === x.ref ? i.op.keep.length : 0), 0); this.emit('part.replaced', { ref: x.ref, from: x.from.name, to: x.to.name, wires: wires + x.dropped.length, kept: wires - x.moved.length, touches: [...(isDeepStrictEqual(this.lookup(p.doc.parts.find((y) => y.ref === x.ref)?.componentId)?.dims ?? null, this.lookup(r.doc.parts.find((y) => y.ref === x.ref)?.componentId)?.dims ?? null) ? [] : ['size' as const]), ...(p.doc.firmware && isController(this.lookup(p.doc.parts.find((y) => y.ref === x.ref)?.componentId)) ? ['firmware' as const] : [])] }, { projectId: p.id, actor: 'owner' }); this.createRevision(p.id, `With ${x.to.name} as ${x.ref}`.slice(0, 200), `Took the place of ${x.from.name}.`); }
      }
      const decisions: Proposal['decisions'] = { __proto__: null as never, ...pr.decisions, ...Object.fromEntries(accept.map((x) => [x, 'accepted'])), ...Object.fromEntries(reject.map((x) => [x, 'rejected'])) }; const left = pr.items.length - Object.keys(decisions).length;
      this.db.run('UPDATE proposals SET decisions=?, status=?, closed=? WHERE id=?', JSON.stringify(decisions), left ? 'open' : 'closed', left ? null : now(), pid);
      // The accepted part of a proposal changes the ground of the rest. What was up to date before stays up to date.
      const base = this.basis(pid); if (left && items.length && base) this.db.run('UPDATE proposals SET basis=? WHERE id=?', JSON.stringify(basisOf(this.project(p.id).doc, pr.items.filter((i) => !decisions[i.id] && !old.has(i.id)), this.lookup, base)), pid);
      this.emit('proposal.decided', { proposalId: pid, title: pr.title, accepted: accept, rejected: reject, left, revision }, { projectId: p.id, actor: 'owner' });
      if (items.length) files?.(items); // last, so a failed write undoes everything above
      return { project: this.project(p.id), proposal: this.proposal(p.id, pid), revision };
    });
  }
  /** Why the evidence of a ticked check does not carry it, or null. */
  private proofProblem(id: string, c: CheckItem, after: ProjectDoc, was?: ProjectDoc | null): string | null {
    const e = this.db.get<{ level: Level; outcome: string; kind: string; created: string; inputs: string }>('SELECT level,outcome,kind,created,inputs FROM evidence WHERE id=? AND project_id=?', c.evidenceId!, id);
    if (!e) return 'The linked evidence does not exist in this project';
    const swap = outlived(after, { ...e, inputs: JSON.parse(e.inputs) }, was); if (swap) return `That result is from before ${swap.now} became ${swap.ref}. Record a new one.`;
    if (e.outcome === 'fail') return 'That evidence records a failure, so it cannot pass this check';
    if (this.db.get('SELECT 1 FROM measurements WHERE evidence_id=? AND withdrawn IS NOT NULL', c.evidenceId!)) return 'That reading was withdrawn, so it cannot pass this check';
    return c.method !== 'inspection' && !PROOF_FOR[c.method].includes(e.level) ? `A "${c.method}" check needs matching evidence. This one is of a different kind.` : null;
  }
  private diffEvents(id: string, a: ProjectDoc, b: ProjectDoc, actor: Actor) {
    const o = { projectId: id, actor };
    const areas = (Object.keys(b) as (keyof ProjectDoc)[]).filter((k) => !isDeepStrictEqual(a[k], b[k]));
    for (const p of b.parts) if (!a.parts.some((x) => x.ref === p.ref)) this.emit('component.added', { ref: p.ref, name: p.name, ...(p.componentId ? { componentId: p.componentId } : {}) }, o);
    for (const p of a.parts) if (!b.parts.some((x) => x.ref === p.ref)) this.emit('component.removed', { ref: p.ref, name: p.name }, o);
    if (areas.includes('connections')) {
      const added = b.connections.filter((c) => !a.connections.some((x) => isDeepStrictEqual(x, c))).length;
      const removed = a.connections.filter((c) => !b.connections.some((x) => isDeepStrictEqual(x, c))).length;
      this.emit('wiring.changed', { added, removed, total: b.connections.length }, o);
    }
    if (areas.includes('requirements')) this.emit('requirements.updated', { total: b.requirements.length, accepted: b.requirements.filter((r) => r.status === 'accepted').length }, o);
    this.emit('project.updated', { areas }, o);
  }
  setStage(id: string, stage: Stage, actor: Actor = 'owner'): ProjectRow {
    const to = Stage.parse(stage);
    return this.db.tx(() => {
      const p = this.project(id);
      if (p.stage === to) return p;
      this.createRevision(p.id, `Leaving ${p.stage}`, 'Saved automatically when the stage changed.', actor);
      this.db.run('UPDATE projects SET stage=?, updated=? WHERE id=?', to, now(), p.id);
      this.emit('project.stage', { from: p.stage, to }, { projectId: p.id, actor });
      return this.project(p.id);
    });
  }
  setArchived(id: string, archived: boolean) { const p = this.project(id); this.db.run('UPDATE projects SET archived=?, updated=? WHERE id=?', archived ? 1 : 0, now(), p.id); this.emit('project.archived', { archived }, { projectId: p.id, actor: 'owner' }); return this.project(p.id); }
  setTrusted(id: string, trusted: boolean) { const p = this.project(id); this.db.run('UPDATE projects SET trusted=? WHERE id=?', trusted ? 1 : 0, p.id); this.emit('project.trusted', { trusted }, { projectId: p.id, actor: 'owner' }); return this.project(p.id); }
  /** Permanent. Only an archived project can be deleted, so it always takes two decisions. */
  deleteProject(id: string) { const p = this.project(id); if (!p.archived) throw new UserError('Archive the project first'); const dir = this.folder(p.slug); for (const r of this.owned()) if (r.doc.uses.some((u) => u.projectId === p.id)) this.updateOwned(r.id, null, (d) => ({ ...d, uses: d.uses.filter((u) => u.projectId !== p.id) }), 'released', `${p.name} was deleted`); this.db.run('DELETE FROM projects WHERE id=?', p.id); this.db.settle(); rmSync(dir, { recursive: true, force: true }); }

  // Revisions
  createRevision(id: string, label: string, note = '', actor: Actor = 'owner') {
    return this.db.tx(() => {
      const p = this.project(id); const n = (this.db.get<{ n: number | null }>('SELECT MAX(number) n FROM revisions WHERE project_id=?', p.id)?.n ?? 0) + 1;
      this.db.run('INSERT INTO revisions(id,project_id,number,label,note,stage,doc,created) VALUES(?,?,?,?,?,?,?,?)', newId('rev'), p.id, n, label.slice(0, 200), note.slice(0, 2000), p.stage, JSON.stringify(p.doc), now());
      this.emit('revision.created', { number: n, label: label.slice(0, 200) }, { projectId: p.id, actor });
      return n;
    });
  }
  revisions(id: string) { return this.db.all<{ number: number; label: string; note: string; stage: string; created: string }>('SELECT number,label,note,stage,created FROM revisions WHERE project_id=? ORDER BY number DESC', this.project(id).id); }
  revisionDoc(id: string, n: number): ProjectDoc { const r = this.db.get<{ doc: string }>('SELECT doc FROM revisions WHERE project_id=? AND number=?', this.project(id).id, n); if (!r) throw new UserError('That revision does not exist', 404); return upgradeDoc(JSON.parse(r.doc)); }
  /** A revision that came with a file. It is kept as history and passes the door like any other when somebody goes back to it. */
  keepRevision(id: string, x: { number: number; label: string; note: string; stage: string; doc: ProjectDoc; created: string }) { this.db.run('INSERT INTO revisions(id,project_id,number,label,note,stage,doc,created) VALUES(?,?,?,?,?,?,?,?)', `rev_${sha256(`${id}:${x.number}`).slice(0, 20)}`, id, x.number, x.label, x.note, x.stage, JSON.stringify(x.doc), x.created); }
  restoreRevision(id: string, n: number) {
    return this.db.tx(() => {
      const p = this.project(id); const doc = this.revisionDoc(id, n);
      this.createRevision(p.id, `Before restoring revision ${n}`, 'Saved automatically.');
      // Not through updateDoc, because a revision that equals the design of now is restored as well, and that is written down.
      const { doc: next, came } = this.gate(p.id, p.doc, { ...doc, steps: doc.steps.map((x) => ({ ...x, done: p.doc.steps.find((y) => y.id === x.id)?.done ?? false })) }, 'restore');
      this.write(p, next, came, 'restore', 'owner'); this.remember(p.id, p.doc, next, 'owner', `Restore revision ${n}`); this.diffEvents(p.id, p.doc, next, 'owner');
      this.emit('revision.restored', { number: n }, { projectId: p.id, actor: 'owner' });
      return this.project(p.id);
    });
  }

  // Evidence, append only
  addEvidence(raw: Omit<Evidence, 'id' | 'created'>, /** The design it was made with, when that is not the one of now. */ made?: Record<string, string>): string {
    const id = newId('ev'); const own = raw.inputs && typeof raw.inputs === 'object' && !Array.isArray(raw.inputs) ? (raw.inputs as Record<string, unknown>) : null; const e = raw.projectId && own && !Object.hasOwn(own, 'design') ? { ...raw, inputs: { ...own, design: made ?? standing(this.project(raw.projectId).doc) } } : raw;
    this.db.run('INSERT INTO evidence(id,project_id,task_id,kind,level,title,outcome,tool,tool_version,inputs,outputs,doc_version,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, e.projectId, e.taskId, e.kind, e.level, e.title, e.outcome, e.tool, e.toolVersion, JSON.stringify(e.inputs), JSON.stringify(e.outputs), e.docVersion, now());
    return id;
  }
  private ev(r: Record<string, unknown>): Evidence { return { id: r.id, projectId: r.project_id, taskId: r.task_id, kind: r.kind, level: r.level, title: r.title, outcome: r.outcome, tool: r.tool, toolVersion: r.tool_version, inputs: JSON.parse(r.inputs as string), outputs: JSON.parse(r.outputs as string), docVersion: r.doc_version, created: r.created } as Evidence; }
  evidence(id: string): Evidence { const r = this.db.get<Record<string, unknown>>('SELECT * FROM evidence WHERE id=?', id); if (!r) throw new UserError('That evidence does not exist', 404); return this.ev(r); }
  evidenceList(projectId: string, o: { kind?: string; limit?: number } = {}) { return this.db.all<Record<string, unknown>>(`SELECT * FROM evidence WHERE project_id=? ${o.kind ? 'AND kind=?' : ''} ORDER BY created DESC, rowid DESC LIMIT ?`, ...(o.kind ? [projectId, o.kind] : [projectId]), o.limit ?? 100).map((r) => this.ev(r)); }

  // Artifacts
  saveArtifact(p: ProjectRow, rel: string, data: Buffer | string, kind: string, evidenceId: string | null, actor: Actor = 'system'): Artifact {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data); const path = `artifacts/${rel}`;
    writeInside(this.projectDir(p), path, buf);
    const a: Artifact = { id: newId('art'), projectId: p.id, evidenceId, path, sha256: sha256(buf), bytes: buf.length, kind, created: now() };
    this.db.run('INSERT INTO artifacts(id,project_id,evidence_id,path,sha256,bytes,kind,created) VALUES(?,?,?,?,?,?,?,?)', a.id, p.id, evidenceId, path, a.sha256, a.bytes, kind, a.created);
    this.emit('artifact.generated', { artifactId: a.id, path }, { projectId: p.id, actor });
    return a;
  }
  /** Was exactly this content written here under this name before? */
  wrote(projectId: string, rel: string, sum: string): boolean { return !!this.db.get('SELECT 1 AS x FROM artifacts WHERE project_id=? AND path=? AND sha256=? LIMIT 1', projectId, `artifacts/${rel}`, sum); }
  artifacts(projectId: string): Artifact[] { return this.db.all<Record<string, unknown>>('SELECT * FROM artifacts WHERE project_id=? ORDER BY created DESC, rowid DESC LIMIT 200', projectId).map((r) => ({ id: r.id, projectId: r.project_id, evidenceId: r.evidence_id, path: r.path, sha256: r.sha256, bytes: r.bytes, kind: r.kind, created: r.created }) as Artifact); }

  // Measurements and notebook
  recordMeasurement(id: string, raw: unknown, actor: Actor, source: 'reported' | 'imported' = 'reported'): Measurement {
    const v = MeasurementInput.safeParse(raw); if (!v.success) throw new UserError(v.error.issues[0]!.message); const m = v.data; const p = this.project(id);
    if (m.checkId && !p.doc.checks.some((c) => c.id === m.checkId)) throw new UserError('That check does not exist'); if (m.component && !p.doc.parts.some((x) => x.ref === m.component)) throw new UserError(`${m.component} is not in this project`); if (m.stepId && !p.doc.steps.some((x) => x.id === m.stepId)) throw new UserError('That step does not exist');
    const verdict: Verdict = m.unit === 'pass/fail' ? (m.passed ? 'pass' : 'fail') : m.value === undefined ? 'recorded' : judge(m.value, m.expected, m.tolerance, m.uncertainty);
    return this.db.tx(() => {
      const mid = newId('ms'); const t = now(); const rev = this.db.get<{ n: number | null }>('SELECT MAX(number) n FROM revisions WHERE project_id=?', p.id)?.n ?? null;
      this.db.run('INSERT INTO measurements(id,project_id,name,quantity,value,text,unit,uncertainty,expected,tolerance,expected_from,component,revision,doc_version,method,instrument,conditions,notes,source,verdict,confirmed,check_id,step_id,actor,taken,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?)', mid, p.id, m.name, quantityOf(m.unit), m.value ?? null, m.text ?? null, m.unit, m.uncertainty ?? null, m.expected ?? null, m.tolerance ?? null, m.expected === undefined ? null : m.expectedFrom ?? 'other', m.component ?? null, rev, p.version, m.method, m.instrument, m.conditions, m.notes, source, verdict, m.checkId ?? null, m.stepId ?? null, actor, m.taken ?? t, t);
      // Only the person at the bench can turn a reading into evidence.
      this.emit('measurement.recorded', { measurementId: mid, name: m.name, verdict, design: standing(p.doc) }, { projectId: p.id, actor });
      if (actor === 'owner') this.confirmMeasurement(p.id, mid);
      return this.measurement(mid);
    });
  }
  confirmMeasurement(projectId: string, mid: string): Measurement {
    const p = this.project(projectId); const m = this.measurement(mid);
    if (m.projectId !== p.id) throw new UserError('That measurement belongs to another project', 404);
    if (m.confirmed) return m; if (m.withdrawn) throw new UserError('This reading was withdrawn');
    const ev = this.addEvidence({ projectId: p.id, taskId: null, kind: 'measurement', level: 'measured', title: m.name, outcome: m.verdict === 'pass' || m.verdict === 'fail' ? m.verdict : 'info', tool: m.instrument, toolVersion: 'operated by hand', inputs: { expected: m.expected, tolerance: m.tolerance, expectedFrom: m.expectedFrom, conditions: m.conditions, method: m.method, component: m.component, revision: m.revision, taken: m.taken, source: m.source }, outputs: { value: m.value, text: m.text, unit: m.unit, uncertainty: m.uncertainty, notes: m.notes }, docVersion: m.docVersion ?? p.version }, this.measuredOn(p.id, mid));
    this.db.run('UPDATE measurements SET confirmed=1, evidence_id=? WHERE id=?', ev, mid);
    return this.measurement(mid);
  }
  /** The parts that were there when somebody measured. A reading can wait for days until it is confirmed. */
  private measuredOn(projectId: string, mid: string): Record<string, string> | undefined { const r = this.db.get<{ payload: string }>("SELECT payload FROM events WHERE project_id=? AND type='measurement.recorded' AND json_extract(payload,'$.measurementId')=? ORDER BY seq DESC LIMIT 1", projectId, mid); const l = r && (JSON.parse(r.payload) as { design?: Record<string, string> }).design; return l ?? undefined; }
  /** A wrong reading is struck out, never deleted. A check that rested on it is open again. */
  withdrawMeasurement(projectId: string, mid: string, reason: string): Measurement {
    const why = reason.trim().slice(0, 600); if (!why) throw new UserError('Say why this reading is wrong');
    return this.db.tx(() => {
      const p = this.project(projectId); const m = this.measurement(mid); if (m.projectId !== p.id) throw new UserError('That measurement belongs to another project', 404); if (m.withdrawn) return m;
      this.db.run('UPDATE measurements SET withdrawn=? WHERE id=?', why, mid);
      if (m.evidenceId && p.doc.checks.some((c) => c.evidenceId === m.evidenceId)) this.updateDoc(p.id, null, (d) => ({ ...d, checks: d.checks.map(({ evidenceId, ...c }) => (evidenceId === m.evidenceId ? { ...c, status: 'pending' as const } : { ...c, ...(evidenceId ? { evidenceId } : {}) })) }), 'system', { keep: false });
      this.emit('measurement.withdrawn', { measurementId: mid, name: m.name, reason: why }, { projectId: p.id, actor: 'owner' }); return this.measurement(mid);
    });
  }
  private ms(r: Record<string, unknown>): Measurement { return { id: r.id, projectId: r.project_id, name: r.name, quantity: r.quantity, value: r.value, text: r.text, unit: r.unit, uncertainty: r.uncertainty, expected: r.expected, tolerance: r.tolerance, expectedFrom: r.expected_from, component: r.component, revision: r.revision, docVersion: r.doc_version, method: r.method, instrument: r.instrument, conditions: r.conditions, notes: r.notes, source: r.source, verdict: r.verdict, confirmed: !!r.confirmed, withdrawn: r.withdrawn, checkId: r.check_id, stepId: r.step_id, evidenceId: r.evidence_id, actor: r.actor, taken: r.taken, created: r.created } as Measurement; }
  measurement(id: string): Measurement { const r = this.db.get<Record<string, unknown>>('SELECT * FROM measurements WHERE id=?', id); if (!r) throw new UserError('That measurement does not exist', 404); return this.ms(r); }
  measurements(projectId: string) { return this.db.all<Record<string, unknown>>('SELECT * FROM measurements WHERE project_id=? ORDER BY created DESC, rowid DESC', projectId).map((r) => this.ms(r)); }
  addNote(id: string, n: { kind: 'observation' | 'diagnostic' | 'decision' | 'lesson'; title: string; body: string }, actor: Actor) {
    const p = this.project(id); const nid = newId('nt');
    this.db.run('INSERT INTO notes(id,project_id,kind,title,body,actor,created) VALUES(?,?,?,?,?,?,?)', nid, p.id, n.kind, n.title, n.body, actor, now());
    this.emit('diagnostic.recorded', { title: n.title }, { projectId: p.id, actor });
    return nid;
  }
  notes(projectId: string) { return this.db.all<{ id: string; kind: string; title: string; body: string; actor: Actor; created: string }>('SELECT id,kind,title,body,actor,created FROM notes WHERE project_id=? ORDER BY created DESC, rowid DESC', projectId); }

  // Tasks
  task(id: string): TaskRow { const r = this.db.get<Record<string, unknown>>('SELECT * FROM tasks WHERE id=?', id); if (!r) throw new UserError('That task does not exist', 404); return this.tr(r); }
  private tr(r: Record<string, unknown>): TaskRow { return { id: r.id, projectId: r.project_id, kind: r.kind, engineer: r.engineer, room: r.room, title: r.title, status: r.status, actor: r.actor, summary: r.summary, result: r.result ? JSON.parse(r.result as string) : null, evidenceId: r.evidence_id, provider: r.provider, session: r.session, tool: r.tool, created: r.created, started: r.started, finished: r.finished } as TaskRow; }
  tasks(o: { projectId?: string; engineer?: string; room?: string; active?: boolean; limit?: number } = {}) {
    const w: string[] = []; const p: (string | number)[] = [];
    if (o.projectId) { w.push('project_id=?'); p.push(o.projectId); } if (o.engineer) { w.push('engineer=?'); p.push(o.engineer); } if (o.room) { w.push('room=?'); p.push(o.room); }
    if (o.active) w.push("status IN ('queued','running')");
    return this.db.all<Record<string, unknown>>(`SELECT * FROM tasks ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY created DESC, rowid DESC LIMIT ?`, ...p, o.limit ?? 30).map((r) => this.tr(r));
  }
  engineers() {
    return ENGINEER_IDS.map((id) => {
      const pick = (s: string) => { const r = this.db.get<Record<string, unknown>>(`SELECT * FROM tasks WHERE engineer=? AND status IN (${s}) ORDER BY COALESCE(finished,created) DESC, rowid DESC LIMIT 1`, id); return r ? this.tr(r) : null; };
      return { id, current: pick("'running','queued'"), lastDone: pick("'succeeded'"), lastFailed: pick("'failed'"), /** Proposals that came out of the work of this engineer and wait for a decision. What a program writes without a job goes to Scout. */ waiting: this.db.all<{ id: string; title: string; projectId: string }>("SELECT p.id, p.title, p.project_id AS projectId FROM proposals p WHERE p.status='open' AND COALESCE((SELECT t.engineer FROM tasks t WHERE json_extract(t.result,'$.proposalId')=p.id LIMIT 1),'scout')=? ORDER BY p.created DESC LIMIT 3", id), counts: Object.fromEntries(this.db.all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM tasks WHERE engineer=? GROUP BY status', id).map((r) => [r.status, r.n])) };
    });
  }
  /** Tasks left open by a process that is gone did not finish. Say so instead of leaving them "running". */
  recover() {
    for (const t of this.db.all<{ id: string; pid: number; kind: string; engineer: string; room: string; title: string; project_id: string | null }>("SELECT id,pid,kind,engineer,room,title,project_id FROM tasks WHERE status IN ('queued','running')")) {
      let alive = false;
      try { process.kill(t.pid, 0); alive = t.pid !== process.pid; } catch (e) { alive = (e as NodeJS.ErrnoException).code === 'EPERM'; }
      if (alive) continue;
      const summary = 'Interrupted: ALCHEMAX stopped before this finished. Nothing was concluded.';
      this.db.run("UPDATE tasks SET status='cancelled', summary=?, finished=? WHERE id=?", summary, now(), t.id);
      this.emit('task.cancelled', { taskId: t.id, kind: t.kind, engineer: t.engineer, room: t.room, title: t.title, summary } as EventPayload<'task.cancelled'>, { projectId: t.project_id });
    }
  }

  // Settings
  setting(key: string, def: string) { return this.db.get<{ value: string }>('SELECT value FROM settings WHERE key=?', key)?.value ?? def; }
  setSetting(key: string, value: string, quiet = false) { this.db.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value); if (!quiet) this.emit('settings.changed', { key, value }, { actor: 'owner' }); }
}
