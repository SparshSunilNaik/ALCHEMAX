import { torn } from '../core/impact.ts';
import { settle } from '../core/contradict.ts';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { extname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { CatalogPart, isController } from '../core/catalog.ts';
import { ENGINEER_IDS, EVENT_PAYLOADS, type Actor, type EventPayload, type EventType, type LabEvent } from '../core/events.ts';
import { ExpectedFrom, judge, quantityOf, UNITS, type Quantity, type Verdict } from '../core/measure.ts';
import { PROOF_FOR, emptyDoc, ProjectDoc, Stage, type CheckItem, upgradeDoc, whole, type Level } from '../core/project.ts';
import { names } from '../core/identity.ts';
import { free, OwnedDoc, used, type OwnedRow } from '../core/owned.ts';
import { outlived } from '../core/replace.ts';
import { damaged, readable, sound } from './sound.ts';
import { asks, blind, compare, OLD, ofInspection, ofKind, ofReading, recordMark, seal, sentence, subjectIn, subjectOf, type Lapse, type Of, type Subject } from '../core/subject.ts';
import { contradictions, unsettle, type Stop } from '../core/verdict.ts';
import { GateError, pass, standingChecks, type Judge, type Tick, type Way } from '../core/gate.ts';
import { basisOf, outdated, outdatedText, type ProposalBasis } from '../core/basis.ts';
import { groundAt, pendingOn } from './supposed.ts';
import { again, spots, trace, undone } from '../core/trace.ts';
import { applyItems, holds, leadFor, type Held, needsOf, OP_NAMES, originOf, ProposalInput, type ItemState, type ProposalItem, type ProposalSource } from '../core/proposal.ts';
import { Dossier, type DossierRow } from '../core/research.ts';
import type { Lookup } from '../core/wiring.ts';
import { openDb, type Db } from './db.ts';
import { redact } from './secrets.ts';
import { fingerprints, inside, lastTouched, placeInside, sha256, UserError } from './files.ts';

export interface ProjectRow { id: string; slug: string; name: string; stage: Stage; version: number; demo: boolean; trusted: boolean; archived: boolean; created: string; updated: string; doc: ProjectDoc; /** Its record cannot be read. It stays in the list, so that nobody thinks it is gone, and nothing can be written into it. */ damaged?: true }
type RawProject = Omit<ProjectRow, 'doc' | 'demo' | 'trusted' | 'archived'> & { doc: string; demo: number; trusted: number; archived: number };
export interface Evidence { id: string; projectId: string | null; taskId: string | null; kind: string; level: Level; title: string; outcome: 'pass' | 'fail' | 'info'; tool: string; toolVersion: string; inputs: unknown; outputs: unknown; docVersion: number | null; created: string }
export interface Artifact { id: string; projectId: string; evidenceId: string | null; path: string; sha256: string; bytes: number; kind: string; created: string }
export interface TaskRow { id: string; projectId: string | null; kind: string; engineer: string; room: string; title: string; status: string; actor: string; summary: string | null; result: unknown; evidenceId: string | null; /** Who asked and with which tool, when it was not a button. */ provider: string | null; session: string | null; tool: string | null; created: string; started: string | null; finished: string | null }
export interface Measurement { id: string; projectId: string; name: string; quantity: Quantity; value: number | null; text: string | null; unit: string; uncertainty: number | null; expected: number | null; tolerance: number | null; expectedFrom: string | null; component: string | null; revision: number | null; docVersion: number | null; method: string; instrument: string; conditions: string; notes: string; source: 'reported' | 'imported'; verdict: Verdict; confirmed: boolean; withdrawn: string | null; checkId: string | null; stepId: string | null; evidenceId: string | null; actor: Actor; taken: string; created: string }
export interface Proposal { id: string; projectId: string; title: string; reason: string; source: ProposalSource; author: string; actor: Actor; items: ProposalItem[]; baseVersion: number; decisions: Record<string, ItemState>; status: 'open' | 'closed'; created: string; closed: string | null; /** Proposals that this one was worked out on top of. */ buildsOn: string[]; /** The earlier version that this one stands in for. */ replaces: string | null; /** When its own program took it back. That is no decision of the owner. */ withdrawn: string | null; withdrawnWhy: string | null; replacedBy: string | null }
/** Who speaks for a program: the task it works on, or the mark of its connection. */
export interface Holder { session?: string | null; mark?: string | null }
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

/** What a reading stands on is kept in the log for its confirmation. Nobody who follows the log needs that list. */
const said = (type: string, p: Record<string, unknown>) => { if (type !== 'measurement.recorded' && type !== 'check.marked') return p; const { subject: _s, holdsFor: _h, ...rest } = p; return rest; };
/** One record that cannot be read must not take everything around it along. It counts for nothing and says so. */
const open = (text: string): Record<string, unknown> => { try { const v = JSON.parse(text) as Record<string, unknown> | null; if (v && typeof v === 'object') return v; } catch { /* the same as a value that is none */ } return { damaged: true }; };
/** One step of undo. The two sides are parts of a design, and what came in with a proposal is named. */
const Step = z.object({ before: z.record(z.string(), z.unknown()), after: z.record(z.string(), z.unknown()), proposal: z.object({ id: z.string(), items: z.array(z.string()) }).nullable() });
const stepOf = (e: { before: string; after: string; proposal: string | null }) => { try { return Step.parse({ before: JSON.parse(e.before), after: JSON.parse(e.after), proposal: e.proposal === null ? null : JSON.parse(e.proposal) }); } catch { return null; } };
export const ProposalRecord = z.object({ items: z.array(z.looseObject({ id: z.string(), op: z.looseObject({ op: z.string() }) })), decisions: z.record(z.string(), z.enum(['accepted', 'rejected'])) });
/** What the build tools make themselves is no source. */
const MADE = /^(?:build|managed_components)(?:\/|$)|(?:^|\/)__pycache__(?:\/|$)/i; const KICAD_OWN = /\.(?:kicad_prl|lck|bak)$|(?:^|\/)(?:fp-info-cache|[^/]*-backups)(?:\/|$)|~$/i;
/** The record of a part of the owner, or null when it cannot be read. */
const partOf = (text: string): CatalogPart | null => { try { const p = JSON.parse(text) as CatalogPart; return typeof p?.id === 'string' && p.ratings && typeof p.ratings === 'object' && Array.isArray(p.pins) && p.pins.every((x) => !!x && typeof x === 'object') ? p : null; } catch { return null; } };
export class Store {
  db: Db; dir: string; bus = new EventEmitter();
  private catalog: CatalogPart[] = [];
  private byId = new Map<string, CatalogPart>(); /** Counts what other programs wrote into this database. */ private outside = -1; private version = () => this.db.get<{ data_version: number }>('PRAGMA data_version')!.data_version;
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
  private reindex() { /* Asked first. A change that arrives while the parts are read is then met by the next look. */ this.outside = this.version(); this.byId = new Map(this.catalog.map((p) => [p.id, p])); for (const u of this.userParts()) this.byId.set(u.id, u); }
  /** Another program with the same database may have corrected the record of a part. */
  private fresh() { if (this.version() !== this.outside) this.reindex(); }
  userParts(): CatalogPart[] { return sound(this.db, this.db.all<{ id: string; doc: string }>('SELECT id,doc FROM user_parts ORDER BY id'), (r) => { const p = partOf(r.doc); if (!p) throw new Error(); return p; }, (r) => ['user_parts', r.id, `Your part ${r.id}`]); }
  /** Records that could not be read since the start, for the owner to see. */
  damaged(): string[] { return damaged(this.db); }
  parts(): CatalogPart[] { this.reindex(); return [...this.byId.values()]; }
  /** What a design is judged with. Values that contradict each other are assumptions here, for the checks, the budget and the simulation alike. parts() shows them as they are stored. */ lookup: Lookup = (id) => { const p = id ? this.byId.get(id) : undefined; return p && settle(p); };
  isUserPart(id: string) { return !!this.db.get('SELECT 1 FROM user_parts WHERE id=?', id); }
  saveUserPart(raw: unknown, reason = 'Edited', link = true): CatalogPart {
    const p = CatalogPart.parse(raw);
    /* A record that was the owner's before the library got one of the same name stays the owner's, and can still be corrected. */ if (this.catalog.some((c) => c.id === p.id) && !this.isUserPart(p.id)) throw new UserError('A built-in part already has this id. Choose another one.', 409);
    try { return this.db.tx(() => {
      const old = this.db.get<{ doc: string }>('SELECT doc FROM user_parts WHERE id=?', p.id)?.doc; const doc = JSON.stringify(p); if (old === doc) return p;
      // An earlier version is kept, because projects may have been checked against it.
      if (old) this.db.run('INSERT INTO part_history(part_id,doc,reason,created) VALUES(?,?,?,?)', p.id, old, reason.slice(0, 300), now());
      this.db.run('INSERT INTO user_parts(id,doc,created) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc', p.id, doc, now()); this.reindex(); if (!old && link) this.linkOwned(p); if (old) this.recheck(p, partOf(old)); return p;
    }); } catch (e) { /* What was not stored is not in memory either. */ this.reindex(); throw e; }
  }
  /** A corrected record of a part takes back what was compared with the old one. */
  private recheck(p: CatalogPart, old: CatalogPart | null) {
    /* When nobody can read what it said before, everything that was compared with it is compared again. */ if (old && JSON.stringify([p.name, p.pins, p.ratings, p.pinsBasis, p.family]) === JSON.stringify([old.name, old.pins, old.ratings, old.pinsBasis, old.family])) return;
    for (const { id } of this.db.all<{ id: string }>("SELECT id FROM projects WHERE doc LIKE '%' || ? || '%'", JSON.stringify(p.id))) { /* A project that cannot be read does not keep the owner from correcting a part. */ let now: ProjectDoc; try { now = this.project(id).doc; } catch { continue; } if (unsettle(structuredClone(now), p.id, this.lookup)) this.updateDoc(id, null, (d) => { const n = structuredClone(d); unsettle(n, p.id, this.lookup); return n; }, 'owner', { way: 'record', label: `The record of ${p.name} changed`.slice(0, 120) }); }
  }
  partHistory(id: string) { return this.db.all<{ id: number; doc: string; reason: string; created: string }>('SELECT id,doc,reason,created FROM part_history WHERE part_id=? ORDER BY id DESC LIMIT 50', id).flatMap((r) => { const part = partOf(r.doc); return part ? [{ id: r.id, part, reason: r.reason, created: r.created }] : []; }); }

  // Components under review
  private ds(r: Record<string, unknown>): DossierRow { return { id: r.id, name: r.name, status: r.status, version: r.version, partId: r.part_id, projectId: r.project_id, created: r.created, updated: r.updated, doc: Dossier.parse(JSON.parse(r.doc as string)) } as DossierRow; }
  dossiers(limit = 500): DossierRow[] { return sound(this.db, this.db.all<Record<string, unknown>>('SELECT * FROM dossiers ORDER BY updated DESC, rowid DESC LIMIT ?', limit), (r) => this.ds(r), (r) => ['dossiers', String(r.id), `Your research about ${String(r.name)}`]); }
  dossier(id: string): DossierRow { const r = this.db.get<Record<string, unknown>>('SELECT * FROM dossiers WHERE id=?', id); if (!r) throw new UserError('That research does not exist', 404); return readable(() => this.ds(r), `Your research about ${String(r.name)}`); }
  createDossier(doc: Dossier, projectId: string | null = null): DossierRow { if (doc.by && this.db.get<{ n: number }>("SELECT COUNT(*) n FROM dossiers WHERE json_extract(CASE WHEN json_valid(doc) THEN doc END,'$.by') IS NOT NULL")!.n >= 60) throw new UserError('AI clients have started 60 pieces of research. The owner has to remove some first.', 429); if (this.db.get<{ n: number }>('SELECT COUNT(*) n FROM dossiers')!.n >= 500) throw new UserError('There are 500 pieces of research. Remove some that you do not need.', 429); const id = newId('rs'); const t = now(); const d = Dossier.parse(doc); this.db.run('INSERT INTO dossiers(id,name,doc,project_id,created,updated) VALUES(?,?,?,?,?,?)', id, d.identity.name || d.query, JSON.stringify(d), projectId, t, t); return this.dossier(id); }
  updateDossier(id: string, version: number | null, change: (d: Dossier) => Dossier, o: { status?: DossierRow['status']; partId?: string } = {}): DossierRow {
    return this.db.tx(() => { const r = this.dossier(id); if (version !== null && version !== r.version) throw new UserError('This research changed since you opened it. Load it again.', 409); let next: Dossier; try { next = change(structuredClone(r.doc)); } catch (e) { throw e instanceof UserError ? e : new UserError(e instanceof Error ? e.message : 'That did not work'); } const d = Dossier.parse(next); this.db.run('UPDATE dossiers SET doc=?, name=?, status=?, part_id=?, version=version+1, updated=? WHERE id=?', JSON.stringify(d), d.identity.name || d.query, o.status ?? r.status, o.partId ?? r.partId, now(), id); return this.dossier(id); });
  }
  /** Only research that never became a part can be removed. The rest is where approved values came from. */
  deleteDossier(id: string) { const r = this.dossier(id); if (r.partId) throw new UserError('Values of a part in your library come from this research, so it stays.'); this.db.run('DELETE FROM dossiers WHERE id=?', id); this.db.settle(); }

  // Parts the owner has. Nothing in a project ever writes here on its own.
  private ow(r: Record<string, unknown>): OwnedRow { return { id: r.id as string, version: r.version as number, created: r.created as string, updated: r.updated as string, doc: OwnedDoc.parse(JSON.parse(r.doc as string)) }; }
  owned(): OwnedRow[] { return sound(this.db, this.db.all<Record<string, unknown>>('SELECT * FROM owned ORDER BY created DESC, rowid DESC'), (r) => this.ow(r), (r) => ['owned', String(r.id), `An entry of what you own (${String(r.id)})`]); }
  ownedItem(id: string): OwnedRow { const r = this.db.get<Record<string, unknown>>('SELECT * FROM owned WHERE id=?', id); if (!r) throw new UserError('That part is not on your list', 404); return readable(() => this.ow(r), 'This entry of what you own'); }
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
    return rows.map((r) => ({ seq: r.seq, at: r.at, projectId: r.project_id, actor: r.actor, type: r.type, payload: said(r.type, open(r.payload)) }) as LabEvent);
  }
  lastSeq() { return this.db.get<{ s: number | null }>('SELECT MAX(seq) s FROM events')?.s ?? 0; }

  // Projects
  private raw(r: RawProject): ProjectRow { return { ...r, demo: !!r.demo, trusted: !!r.trusted, archived: !!r.archived, doc: upgradeDoc(JSON.parse(r.doc)) }; }
  /** A check that has lapsed on its own, because a source file or the record of a part changed, is shown as open at once. It is stored that way with the next change. */
  private row(r: RawProject): ProjectRow { this.fresh(); let p: ProjectRow; try { p = this.raw(r); whole(p.doc); } catch { throw new UserError(`The record of ${r.name} is damaged and cannot be read. Restore it from a backup.`, 500); } return this.settled(p); }
  /** The design with every tick that no longer holds taken back. The copy with waiting proposals goes through this as well. */ settled(p: ProjectRow): ProjectRow { return { ...p, doc: standingChecks(p.doc, this.judge(p)) }; }
  private stored(id: string): ProjectDoc { return this.raw(this.db.get<RawProject>(`SELECT ${Store.COLS} FROM projects WHERE id=?`, id)!).doc; }
  private static COLS = 'id,slug,name,stage,doc,version,demo,trusted,archived,created,updated';
  project(id: string): ProjectRow {
    const r = this.db.get<RawProject>(`SELECT ${Store.COLS} FROM projects WHERE id=? OR slug=?`, id, id);
    if (!r) throw new UserError('That project does not exist', 404);
    return this.row(r);
  }
  /** One project that cannot be read never hides the others. */
  projects(archived = false): ProjectRow[] { return this.db.all<RawProject>(`SELECT ${Store.COLS} FROM projects WHERE archived=? ORDER BY updated DESC`, archived ? 1 : 0).map((r) => { try { return this.row(r); } catch (e) { console.error(`${r.slug}: ${e instanceof Error ? e.message : String(e)}`); return { ...r, demo: !!r.demo, trusted: false, archived: !!r.archived, doc: emptyDoc(r.name, 'The record of this project is damaged and cannot be read. Restore it from a backup.'), damaged: true }; } }); }
  /** The folder name comes from the database, which may have been restored from anywhere, so it is checked every time. */
  folder(slug: string) { if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(slug)) throw new UserError('This project has an unusable folder name'); return join(this.dir, 'projects', slug); }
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
  private gate(p: ProjectRow | null, before: ProjectDoc | null, next: unknown, way: Way, seen?: string[], tick?: Tick) {
    try { return pass(before, next, way, { lookup: this.lookup, checks: this.judge(p), ...(tick ? { tick } : {}), ...(seen ? { seen } : {}) }); }
    catch (e) { if (e instanceof GateError) throw new UserError(e.message, e.status, e.stops.length ? { stops: e.stops } : undefined); throw e; }
  }
  /** An incompatibility that came back with an older design, or with a file, is said and never hidden in a list. */
  private tell(id: string, came: Stop[], way: Way, actor: Actor) { if (came.length) this.emit('design.clash', { way, titles: came.slice(0, 20).map((f) => f.title.slice(0, 300)), more: Math.max(0, came.length - 20) }, { projectId: id, actor }); }
  /** The only place that writes a design into an existing project. */
  private write(p: ProjectRow, next: ProjectDoc, came: Stop[], way: Way, actor: Actor) { this.markChecks(p, next, way); this.db.run('UPDATE projects SET doc=?, name=?, version=version+1, updated=? WHERE id=?', JSON.stringify(next), next.name, now(), p.id); this.tell(p.id, came, way, actor); }
  /** Keeps in the log when the owner failed or passed a check. The design forgets it when it goes back, and the log does not. A failure from before this was written down is noted when it leaves the design. */
  private markChecks(p: ProjectRow, next: ProjectDoc, way: Way) {
    const say = (c: CheckItem, state: 'passed' | 'failed') => this.emit('check.marked', { checkId: c.id, text: c.text.slice(0, 300), state, ...(state === 'passed' && c.holdsFor ? { holdsFor: c.holdsFor } : {}) }, { projectId: p.id, actor: 'owner' });
    for (const was of p.doc.checks) if (was.status === 'fail' && next.checks.find((c) => c.id === was.id)?.status !== 'fail' && !this.marked(p.id, was.id, 'failed')) say(was, 'failed');
    if (way === 'undo' || way === 'restore') return; for (const c of next.checks) { const was = p.doc.checks.find((x) => x.id === c.id); if (c.status === 'fail' && was?.status !== 'fail') say(c, 'failed'); if (c.status === 'pass' && was?.status !== 'pass') say(c, 'passed'); }
  }
  /** The number of the last such entry in the log, or 0. */
  private marked(projectId: string, checkId: string, state: 'passed' | 'failed', holdsFor?: string): number { const at = (k: string) => `json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.${k}')`; return this.db.get<{ s: number | null }>(`SELECT MAX(seq) s FROM events WHERE project_id=? AND type='check.marked' AND ${at('checkId')}=? AND ${at('state')}=?${holdsFor === undefined ? '' : ` AND ${at('holdsFor')}=?`}`, projectId, checkId, state, ...(holdsFor === undefined ? [] : [holdsFor]))?.s ?? 0; }
  /** Optimistic update: the caller states the version it edited, so two windows cannot overwrite each other. */
  updateDoc(id: string, version: number | null, change: (d: ProjectDoc) => ProjectDoc, actor: Actor = 'owner', o: { label?: string; keep?: boolean; way?: Way; /** Incompatibilities that the owner has read. */ seen?: string[]; /** The one check that the owner ticks. */ tick?: Tick; /** The proposal this edit came from and the items it applied. */ from?: { id: string; items: string[] } } = {}): ProjectRow {
    return this.db.tx(() => {
      const p = this.project(id);
      if (version !== null && version !== p.version) throw new UserError('This project changed somewhere else since you opened it. Reload to get the current version.', 409);
      // Who asks decides first. Only the owner can name another way, such as going back.
      const way: Way = actor === 'mcp' ? 'program' : actor === 'model' ? 'model' : actor === 'owner' ? o.way ?? 'edit' : 'system';
      const was = this.stored(p.id); const { doc: next, came } = this.gate(p, p.doc, change(structuredClone(p.doc)), way, o.seen, actor === 'owner' ? o.tick : undefined);
      /* The owner looked again and found it good. The design says so already, and the log has to know. */ const again = o.tick && next.checks.find((c) => c.id === o.tick!.id && c.status === 'pass'); if (again && was.checks.some((c) => c.id === again.id && c.status === 'pass')) this.emit('check.marked', { checkId: again.id, text: again.text.slice(0, 300), state: 'passed', ...(again.holdsFor ? { holdsFor: again.holdsFor } : {}) }, { projectId: p.id, actor: 'owner' });
      if (isDeepStrictEqual(next, was)) return again ? this.project(p.id) : p;
      this.write(p, next, came, way, actor);
      if (o.keep !== false) this.remember(p.id, was, next, actor, o.label, o.from);
      this.diffEvents(p.id, was, next, actor);
      return this.project(p.id);
    });
  }

  /** What the page shows of every open check. A tick has to bring it along, so that it speaks of what the owner really saw. */
  shown(p: ProjectRow): Record<string, string> { const j = this.judge(p); return Object.fromEntries(p.doc.checks.filter((c) => c.status !== 'pass').map((c) => [c.id, j.seal(c, p.doc)])); }
  /** The only way to pass a check: one check, ticked by the owner, for the design they were shown. Saving a design passes nothing, and no program gets this. */
  tickCheck(id: string, checkId: string, shown: string, evidenceId?: string): ProjectRow {
    const c = this.project(id).doc.checks.find((x) => x.id === checkId); if (!c) throw new UserError('That check does not exist', 404); if (c.status === 'pass') throw new UserError('This check has already passed. Reopen it first.', 409);
    return this.updateDoc(id, null, (d) => ({ ...d, checks: d.checks.map((x) => (x.id === checkId ? { ...x, status: 'pass' as const, ...(evidenceId ? { evidenceId } : {}) } : x)) }), 'owner', { tick: { id: checkId, shown }, label: `Passed: ${c.text}` });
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
    if (keys.length === 1 && keys[0] === 'placement') { const last = this.db.get<{ id: number; after: string; created: string }>('SELECT id, after, created FROM edits WHERE project_id=? ORDER BY id DESC LIMIT 1', id); if (last && Object.keys(open(last.after)).join() === 'placement' && Date.now() - Date.parse(last.created) < 1500) { this.db.run('UPDATE edits SET after=?, created=? WHERE id=?', pick(b), now(), last.id); return; } }
    // A program that writes forty small things must not push what the owner did out of undo. After some of its steps in a row, the next ones belong to the last of them.
    if (actor !== 'owner' && !from) { const l = this.db.all<{ id: number; actor: string; before: string; after: string; proposal: string | null }>('SELECT id, actor, before, after, proposal FROM edits WHERE project_id=? AND undone=0 ORDER BY id DESC LIMIT ?', id, Store.UNDO / 4); const last = l[0]; const had = last && stepOf(last); if (last && had && l.length >= Store.UNDO / 4 && l.every((x) => x.actor === actor && !x.proposal)) { this.db.run('UPDATE edits SET before=?, after=?, label=?, created=? WHERE id=?', JSON.stringify({ ...(JSON.parse(pick(a)) as object), ...had.before }), JSON.stringify({ ...had.after, ...(JSON.parse(pick(b)) as object) }), 'Many changes by an AI program', now(), last.id); return; } }
    this.db.run('INSERT INTO edits(project_id,label,actor,before,after,created,proposal) VALUES(?,?,?,?,?,?,?)', id, (label ?? keys.map((k) => AREA_NAMES[k] ?? k).join(', ')).slice(0, 200), actor, pick(a), pick(b), now(), from ? JSON.stringify(from) : null);
    this.db.run('DELETE FROM edits WHERE project_id=? AND id NOT IN (SELECT id FROM edits WHERE project_id=? ORDER BY id DESC LIMIT ?)', id, id, Store.UNDO);
  }
  private nextEdit(id: string, redo: boolean) { return this.db.get<{ id: number; label: string; before: string; after: string; proposal: string | null }>(redo ? 'SELECT * FROM edits WHERE project_id=? AND undone=1 ORDER BY id LIMIT 1' : 'SELECT * FROM edits WHERE project_id=? AND undone=0 ORDER BY id DESC LIMIT 1', id); }
  undoState(id: string) { const p = this.project(id); const e = this.nextEdit(p.id, false); const r = this.nextEdit(p.id, true); const step = e && stepOf(e); return { undo: step ? e!.label : null, redo: r && stepOf(r) ? r.label : null, ...this.stays(p.id, step?.proposal) }; }
  /** Files that came in with a change. Undo touches the design only, so they stay. */
  private stays(projectId: string, from: { id: string; items: string[] } | null | undefined): { stays?: string[] } { const l = from ? this.filesOf(projectId, from) : []; return l.length ? { stays: l } : {}; }
  private filesOf(projectId: string, from: { id: string; items: string[] }): string[] { const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', from.id, projectId); const pr = r && this.prOr(r); return pr ? pr.items.flatMap((i) => (from.items.includes(i.id) && i.op.op === 'firmware.file' ? [i.op.path] : [])) : []; }
  undo(id: string, version: number | null, redo = false): ProjectRow {
    return this.db.tx(() => {
      const p = this.project(id); const e = this.nextEdit(p.id, redo); if (!e) throw new UserError(redo ? 'There is nothing to do again' : 'There is nothing to undo'); const step = stepOf(e); /* Going past it would mix two designs. */ if (!step) throw new UserError('The record of this step is damaged, so nobody can go back over it. An older revision can still be restored.', 409);
      const next = this.updateDoc(p.id, version, (d) => { const back = (redo ? step.after : step.before) as Partial<ProjectDoc>; const n = upgradeDoc({ ...d, ...back }); return { ...n, steps: n.steps.map((s) => ({ ...s, done: d.steps.find((x) => x.id === s.id)?.done ?? false })) }; }, 'owner', { keep: false, way: 'undo' });
      this.db.run('UPDATE edits SET undone=? WHERE id=?', redo ? 0 : 1, e.id); if (step.proposal) this.reopenItems(p.id, step.proposal, redo); this.emit('design.undone', { label: e.label, redo }, { projectId: p.id, actor: 'owner' }); return next;
    });
  }

  /** An undone proposal waits for a decision again. Files it wrote are not part of undo, so those items stay accepted. */
  private reopenItems(projectId: string, from: { id: string; items: string[] }, redo: boolean) {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', from.id, projectId); const pr = r && this.prOr(r); if (!pr) return; const decisions: Proposal['decisions'] = { __proto__: null as never, ...pr.decisions };
    for (const x of from.items) if (redo) decisions[x] = 'accepted'; else if (pr.items.find((i) => i.id === x)?.op.op !== 'firmware.file') delete decisions[x]; const left = pr.items.some((i) => !decisions[i.id]) && /* What its program took back does not come back by an undo. */ !pr.withdrawn;
    this.db.run('UPDATE proposals SET decisions=?, status=?, closed=? WHERE id=?', JSON.stringify(decisions), left ? 'open' : 'closed', left ? null : pr.withdrawn && pr.closed ? pr.closed : now(), pr.id);
  }

  // Assembly. The log cannot be edited afterwards, and only the owner writes it.
  assemblyLog(projectId: string, limit = 500): AssemblyEntry[] { return this.db.all<Record<string, unknown>>('SELECT * FROM assembly_log WHERE project_id=? ORDER BY id DESC LIMIT ?', projectId, limit).map((r) => ({ id: r.id, stepId: r.step_id, stepTitle: r.step_title, action: r.action, note: r.note, docVersion: r.doc_version, created: r.created }) as AssemblyEntry); }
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
  private prOr(r: Record<string, unknown>): Proposal | null { try { return this.pr(r); } catch { return null; } }
  private pr(r: Record<string, unknown>): Proposal { const v = ProposalRecord.parse({ items: JSON.parse(r.items as string), decisions: JSON.parse(r.decisions as string) }); return { id: r.id, projectId: r.project_id, title: r.title, reason: r.reason, source: r.source, author: r.author, actor: r.actor, items: v.items, baseVersion: r.base_version, decisions: { __proto__: null, ...v.decisions }, status: r.status, created: r.created, closed: r.closed, buildsOn: r.builds_on ? z.array(z.string()).parse(JSON.parse(r.builds_on as string)) : [], replaces: r.replaces ?? null, withdrawn: r.withdrawn ?? null, withdrawnWhy: r.withdrawn_why ?? null, replacedBy: r.replaced_by ?? null } as unknown as Proposal; }
  /** All that wait, the newest that were decided, and the newest that a program took back. Each kind has places of its own, so no program can push out of sight what waits for the owner. */
  proposals(projectId: string, open = false, limit = 100, /** Those that were taken back are no longer counted apart. The export wants all of them. */ takenBack = 30): Proposal[] { return sound(this.db, this.db.all<Record<string, unknown>>(`SELECT * FROM proposals WHERE project_id=?1 AND (status='open'${open ? '' : " OR rowid IN (SELECT rowid FROM proposals WHERE project_id=?1 AND status<>'open' AND (withdrawn IS NULL OR decisions<>'{}') ORDER BY created DESC, rowid DESC LIMIT ?2) OR rowid IN (SELECT rowid FROM proposals WHERE project_id=?1 AND status<>'open' AND withdrawn IS NOT NULL AND decisions='{}' ORDER BY created DESC, rowid DESC LIMIT ?3)"}) ORDER BY created DESC, rowid DESC${open ? ' LIMIT ?2' : ''}`, projectId, limit, ...(open ? [] : [takenBack])), (r) => this.pr(r), (r) => ['proposals', String(r.id), `The proposal "${String(r.title).slice(0, 80)}"`]); }
  /** What of this project cannot be read: its proposals, and these parts of the owner. */
  unread(projectId: string, parts: string[]): string[] { return [...this.db.all<Record<string, unknown>>('SELECT * FROM proposals WHERE project_id=?', projectId).filter((r) => !this.prOr(r)).map((r) => `the proposal "${String(r.title).slice(0, 80)}" (damaged)`), ...parts.filter((x) => this.isUserPart(x)).map((x) => `your part ${x} (damaged)`)]; }
  proposal(projectId: string, pid: string): Proposal { const r = this.db.get<Record<string, unknown>>('SELECT * FROM proposals WHERE id=? AND project_id=?', pid, this.project(projectId).id); if (!r) throw new UserError('That proposal does not exist', 404); return readable(() => this.pr(r), 'This proposal'); }
  addProposal(id: string, raw: unknown, o: { source: ProposalSource; author: string; actor: Actor; /** Set by the tools of the workbenches alone. Through them another program may propose for mechanics, the bench and fabrication, and what it proposes is an AI suggestion in every field. */ bench?: true; /** Waiting proposals that this one was worked out on top of. */ on?: string[]; /** The earlier version, which its own program takes back in the same step. */ replaces?: string; /** Places that become free in the same step. */ room?: number }): Proposal {
    const v = ProposalInput.safeParse(raw); if (!v.success) { const i = v.error.issues[0]!; throw new UserError(`The proposal is not valid: ${i.message}${i.path.length ? ` (${i.path.join('.')})` : ''}`); }
    /* Mechanics, bench and fabrication are proposed by the owner's words and by the rules of this program. No other program and no model has a way to them yet, and none is opened by accident. */ if ((o.source === 'client' || o.source === 'model' || (o.actor !== undefined && o.actor !== 'owner')) && /* The tools of the workbenches hand in as a client and as the program that asked, and as nothing else. Then the items arrive with the trust of an AI suggestion, which is decided where they are applied and not by what they say. */ !(o.bench === true && o.source === 'client' && o.actor === 'mcp') && /* A replacement that a program asked for and the rules worked out may bring the size of the body that stands for the part, and nothing else of mechanics. */ !(o.source === 'rules' && o.actor === 'mcp' && v.data.items.some((i) => i.op.op === 'part.replace') && v.data.items.every((i) => i.op.op !== 'lab.do' && i.op.op !== 'fab.do' && (i.op.op !== 'mech.do' || i.op.do.do === 'body.size'))) && v.data.items.some((i) => i.op.op === 'mech.do' || i.op.op === 'lab.do' || i.op.op === 'fab.do')) throw new UserError('Changes to mechanics, the bench and fabrication cannot be proposed by another program yet, except through their own tools: mechanical_propose, lab_plan_propose, fabrication_propose.', 403);
    if (o.source === 'client') { v.data.title = redact(v.data.title); v.data.reason = redact(v.data.reason); }
    return this.db.tx(() => {
      const p = this.project(id); /* What builds on waiting proposals is worked out on a copy that holds them, and it rests on what the copy says. Once they are accepted as they are, the design says the same. */ const below = o.on?.length ? pendingOn(this, p, o.on) : null; if (below?.failed.length) throw new UserError(`Nothing can build on this yet: item "${below.failed[0]!.item}" of ${below.failed[0]!.proposal} cannot be put in. ${below.failed[0]!.error}`, 409); const doc = below?.doc ?? p.doc; const on = below?.on.length ? JSON.stringify(below.on.map((x) => x.id)) : null; const basis = JSON.stringify(basisOf(doc, v.data.items, this.lookup));
      // The same request sent twice is one proposal. A twin would go stale as soon as the other one is accepted.
      const twin = this.db.get<{ id: string }>("SELECT id FROM proposals WHERE project_id=? AND status='open' AND decisions='{}' AND title=? AND reason=? AND source=? AND author=? AND items=? AND basis=? AND builds_on IS ? ORDER BY rowid DESC", p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), JSON.stringify(v.data.items), basis, on); if (twin) return this.proposal(p.id, twin.id);
      const odd = contradictions(doc, v.data.items)[0]; if (odd) throw new UserError(`This proposal contradicts itself. ${odd.says} Decide for one of them.`);
      // A proposal in which nothing fits is noise. Say why instead of storing it.
      const res = applyItems(doc, v.data.items, this.lookup, 'ai', now()).results; if (res.every((r) => !r.ok)) throw new UserError(`Nothing in this proposal fits the project. First problem: ${res[0]!.error}`);
      // Decided, undone, and asked for again: the same proposal waits once more, in full, worked out for the design of now. One that was only rejected in part stays as it is, and the new wish gets its own. What was decided before stays in the history.
      const again = this.db.all<Record<string, unknown>>("SELECT * FROM proposals WHERE project_id=? AND status='open' AND decisions<>'{}' AND title=? AND reason=? AND source=? AND author=? AND actor=? AND items=? AND builds_on IS ? ORDER BY rowid DESC", p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), o.actor, JSON.stringify(v.data.items), on).map((r) => this.pr(r)).find((x) => !Object.values(x.decisions).includes('accepted') && !!this.db.get("SELECT 1 FROM events WHERE project_id=? AND type='proposal.decided' AND json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.proposalId')=? AND json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.left')=0 LIMIT 1", p.id, x.id));
      if (again) { this.db.run("UPDATE proposals SET decisions='{}', basis=? WHERE id=?", basis, again.id); this.emit('proposal.created', { proposalId: again.id, title: again.title, items: again.items.length, source: o.source, kinds: [...new Set(again.items.map((i) => i.op.op))].slice(0, 40) }, { projectId: p.id, actor: o.actor }); return this.proposal(p.id, again.id); }
      // Outside AI clients have twenty places of their own, so they cannot keep the owner from working.
      const client = o.source === 'client' || o.actor === 'mcp'; if (this.db.get<{ n: number }>(`SELECT COUNT(*) n FROM proposals WHERE project_id=? AND status='open' AND ${client ? '' : 'NOT '}(source='client' OR actor='mcp')`, p.id)!.n - (o.room ?? 0) >= 20) throw new UserError(client ? 'Twenty proposals of AI clients are already waiting. The owner has to decide about some of them first.' : 'Twenty proposals are already waiting. Decide about some of them first.', 429);
      const pid = newId('pp'); this.db.run('INSERT INTO proposals(id,project_id,title,reason,source,author,actor,items,base_version,created,basis,builds_on,replaces) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', pid, p.id, v.data.title, v.data.reason, o.source, o.author.slice(0, 120), o.actor, JSON.stringify(v.data.items), p.version, now(), basis, on, o.replaces ?? null); this.born.add(pid);
      this.emit('proposal.created', { proposalId: pid, title: v.data.title, items: v.data.items.length, source: o.source, kinds: [...new Set(v.data.items.map((i) => i.op.op))].slice(0, 40) }, { projectId: p.id, actor: o.actor }); return this.proposal(p.id, pid);
    });
  }
  /** Proposals that this process has stored and that nobody has a claim to yet. */ private born = new Set<string>();
  /** Notes which connection has made a proposal, once and right after it was stored. One that was there before keeps whoever it belongs to. */
  claim(projectId: string, pid: string, mark: string): boolean { if (!this.born.delete(pid)) return false; return this.db.run("UPDATE proposals SET holder=? WHERE id=? AND project_id=? AND holder IS NULL AND session IS NULL AND (source='client' OR actor='mcp')", sha256(mark), pid, projectId).changes === 1; }
  /** The same for a task. Only what was stored just now, by this very process, can become its own, and never a twin that was there before. */
  claimFor(projectId: string, pid: string, session: string): boolean { if (!this.born.delete(pid)) return false; return this.db.run('UPDATE proposals SET session=? WHERE id=? AND project_id=? AND session IS NULL AND holder IS NULL', session, pid, projectId).changes === 1; }
  /** Whether this program made that proposal. A name is not asked for, because every program can give itself any name. What the owner or the rules prepared for the owner belongs to no program. */
  holds(projectId: string, pid: string, by: Holder): boolean { const r = this.db.get<{ session: string | null; holder: string | null; source: string; actor: string }>('SELECT session, holder, source, actor FROM proposals WHERE id=? AND project_id=?', pid, projectId); if (!r || !(r.source === 'client' || r.actor === 'mcp')) return false; return by.session ? r.session === by.session : !r.session && !!by.mark && r.holder === sha256(by.mark); }
  /** A program takes its own proposal back. What the owner has decided about it stays decided, and the proposal stays in the history. */
  withdrawProposal(projectId: string, pid: string, by: Holder, why: string, replacedBy: string | null = null): Proposal {
    return this.db.tx(() => {
      const pr = this.proposal(projectId, pid); if (!this.holds(pr.projectId, pid, by)) throw new UserError('Only the program that made a proposal can take it back or hand in another version of it. This one belongs to somebody else. The owner can reject it in ALCHEMAX.', 403);
      if (pr.status !== 'open') throw new UserError(pr.withdrawn ? 'This proposal was taken back already.' : 'The owner has decided about this proposal already, and a decision is not taken back from here.', 409);
      if (!replacedBy && this.db.get<{ n: number }>("SELECT COUNT(*) n FROM proposals WHERE project_id=? AND withdrawn>?", pr.projectId, new Date(Date.now() - 86_400_000).toISOString())!.n >= 100) throw new UserError('Programs have taken back a hundred proposals of this project within a day. This one stays, and the owner decides about it.', 429);
      const at = now(); this.db.run("UPDATE proposals SET status='closed', closed=?, withdrawn=?, withdrawn_why=?, replaced_by=? WHERE id=?", at, at, redact(why).slice(0, 1000), replacedBy, pid);
      this.emit('proposal.withdrawn', { proposalId: pid, title: pr.title, why: redact(why).slice(0, 300), replacedBy }, { projectId: pr.projectId, actor: 'mcp' }); return this.proposal(pr.projectId, pid);
    });
  }
  /** Another version of a program's own proposal: the old one is taken back and the new one waits, both or neither. The owner decides about the new one from the start. */
  reviseProposal(projectId: string, pid: string, by: Holder, raw: unknown, o: Parameters<Store['addProposal']>[2], why: string): Proposal {
    return this.db.tx(() => {
      const pr = this.proposal(projectId, pid); if (!this.holds(pr.projectId, pid, by)) throw new UserError('Only the program that made a proposal can take it back or hand in another version of it. This one belongs to somebody else. The owner can reject it in ALCHEMAX.', 403);
      if (Object.keys(pr.decisions).length) throw new UserError('The owner has decided about a part of this proposal, so there is no other version of it. Take the rest back, and hand in what is still wanted as a proposal of its own.', 409); if (o.on?.includes(pid)) throw new UserError('A proposal cannot build on the version that it replaces.');
      if (this.db.get<{ n: number }>("SELECT COUNT(*) n FROM proposals WHERE project_id=? AND withdrawn>?", pr.projectId, new Date(Date.now() - 86_400_000).toISOString())!.n >= 100) throw new UserError('Programs have replaced or taken back a hundred proposals of this project within a day. The owner has to look at them first.', 429);
      /* The place of the old one is free for the new one. The new one gets its number first, so that the old one can name it. */ const next = this.addProposal(pr.projectId, raw, { ...o, replaces: pid, room: 1 }); if (next.id === pid || next.replaces !== pid) throw new UserError('The same proposal waits already. Nothing was changed.', 409); this.withdrawProposal(pr.projectId, pid, by, why, next.id); return next;
    });
  }
  /** Open items whose ground has moved since they were worked out. Proposals from before 1.2.0 have no record of it. */
  outdated(p: ProjectRow, pr: Proposal): Map<string, string> { /* A proposal from before 1.2.0 has no fingerprint. It holds for the very design it was made for, and for no other. */ const b = this.basis(pr.id); if (!b && pr.baseVersion !== p.version) return new Map(pr.items.filter((i) => !pr.decisions[i.id]).map((i) => [i.id, 'the design'])); return outdated(p.doc, pr.items.filter((i) => !pr.decisions[i.id]), b, this.lookup); }
  private basis(pid: string): ProposalBasis | null { const b = this.db.get<{ basis: string | null }>('SELECT basis FROM proposals WHERE id=?', pid)?.basis; if (b === null || b === undefined) return null; /* A damaged fingerprint counts as a change, so nothing is accepted on it. */ try { return z.record(z.string(), z.array(z.string())).parse(JSON.parse(b)); } catch { return {}; } }
  /** Applies the accepted items together, or none of them. A revision is stored first. `files` runs inside the same transaction. */
  decideProposal(id: string, pid: string, version: number, accept: string[], reject: string[], seen: string[] = [], files?: (items: ProposalItem[]) => void): { project: ProjectRow; proposal: Proposal; revision: number | null } {
    return this.db.tx(() => {
      const p = this.project(id); const pr = this.proposal(p.id, pid); if (pr.status !== 'open') throw new UserError(pr.withdrawn ? `The program that made this proposal has ${pr.replacedBy ? 'replaced it with another version' : 'taken it back'}. Nothing was changed.` : 'This proposal is already decided', 409);
      /* What was worked out on top of other proposals is true only once they are in the design. */ if (accept.length) for (const x of pr.buildsOn) { const g = groundAt(this, p.id, x); if (g.state !== 'taken') throw new UserError(g.state === 'waits' ? `This was worked out on top of "${g.title.slice(0, 120)}", which still waits. Decide about that one first. Nothing was changed.` : `This was worked out on top of "${g.title.slice(0, 120)}", which ${g.why}. Reject this one, or have it worked out again. Nothing was changed.`, 409); }
      if (version !== p.version) throw new UserError('The project changed since you opened this proposal. Look at the preview again.', 409);
      const all = [...accept, ...reject]; if (!all.length) throw new UserError('Choose at least one item'); if (new Set(all).size !== all.length) throw new UserError('An item cannot be accepted and rejected at once');
      for (const x of all) { if (!pr.items.some((i) => i.id === x)) throw new UserError(`This proposal has no item "${x.slice(0, 40)}"`); if (pr.decisions[x]) throw new UserError(`"${x}" is already decided`, 409); }
      if (accept.some((x) => { const l = leadFor(pr, x); return l && !accept.includes(l) && pr.decisions[l] !== 'accepted'; })) throw new UserError('These changes only make sense together with the replacement itself. Accept it as well.');
      const known = this.basis(pid); const held = (n: string): Held => { const op = pr.items.find((i) => i.id === n)?.op; return op ? holds(p.doc, op, { made: known?.[`made:${n}`], file: (path, text) => { try { const f = inside(this.projectDir(p), `firmware/${path}`); return existsSync(f) && sha256(readFileSync(f)) === sha256(text); } catch { return null; } } }) : 'unknown'; };
      for (const x of accept) { const l = needsOf(pr, x).filter((n) => !accept.includes(n) && !(pr.decisions[n] === 'accepted' && held(n) === 'yes')); const stuck = l.find((n) => pr.decisions[n]); if (stuck) throw new UserError(`"${x}" only makes sense together with "${stuck}", and ${pr.decisions[stuck] === 'rejected' ? 'that was rejected' : held(stuck) === 'no' ? 'that was taken out of the design again or changed since' : 'nobody can say whether that is still in the design'}. Nothing was changed. Reject the rest and ask for the change again.`, 409); if (l.length) { const it = pr.items.find((i) => i.id === x)!; throw new UserError(`${OP_NAMES[it.op.op]} "${x}" only makes sense together with ${l.length === 1 ? 'one other change' : `${l.length} other changes`} of this proposal. ${pr.source === 'client' || pr.source === 'model' ? 'That is what its author states.' : 'Otherwise the design would hold something that is not true.'} Accept ${l.length === 1 ? 'it' : 'them'} as well.`); } }
      const items = pr.items.filter((i) => accept.includes(i.id)); let revision: number | null = null; const old = this.outdated(p, pr); const late = items.find((i) => old.has(i.id)); if (late) throw new UserError(`${outdatedText(old.get(late.id)!)} Nothing was changed.`, 409);
      const touched = new Map<string, ReturnType<typeof spots>>();
      if (items.length) {
        const r = applyItems(p.doc, items, this.lookup, originOf(pr.source, pr.actor), now(), (i, a, b) => { if (i.op.op !== 'firmware.file') touched.set(i.id, spots(a, b, i.op)); }); const bad = r.results.find((x) => !x.ok); if (bad) { const it = items.find((i) => i.id === bad.id)!; throw new UserError(`${OP_NAMES[it.op.op]} "${bad.id}": ${bad.error} Nothing was changed.`); }
        const half = torn(p.doc, pr, accept, this.lookup, originOf(pr.source, pr.actor), now()); if (half) throw new UserError(`${half.says} Nothing was changed.`, 409);
        revision = this.createRevision(p.id, `Before proposal: ${pr.title}`.slice(0, 200), 'Saved automatically.'); this.updateDoc(p.id, version, () => r.doc, 'owner', { way: 'proposal', seen, label: `Proposal: ${pr.title}`, from: { id: pid, items: accept } });
        // A replacement is a new design. The old one stays in the revision above, the new one gets its own.
        const had = new Set(p.doc.replacements.map((x) => x.id)); for (const x of r.doc.replacements.filter((y) => !had.has(y.id))) { const wires = items.reduce((n, i) => n + (i.op.op === 'part.replace' && i.op.ref === x.ref ? i.op.keep.length : 0), 0); this.emit('part.replaced', { ref: x.ref, from: x.from.name, to: x.to.name, wires: wires + x.dropped.length, kept: wires - x.moved.length, touches: [...(isDeepStrictEqual(this.lookup(p.doc.parts.find((y) => y.ref === x.ref)?.componentId)?.dims ?? null, this.lookup(r.doc.parts.find((y) => y.ref === x.ref)?.componentId)?.dims ?? null) ? [] : ['size' as const]), ...(p.doc.firmware && isController(this.lookup(p.doc.parts.find((y) => y.ref === x.ref)?.componentId)) ? ['firmware' as const] : [])] }, { projectId: p.id, actor: 'owner' }); this.createRevision(p.id, `With ${x.to.name} as ${x.ref}`.slice(0, 200), `Took the place of ${x.from.name}.`); }
      }
      const decisions: Proposal['decisions'] = { __proto__: null as never, ...pr.decisions, ...Object.fromEntries(accept.map((x) => [x, 'accepted'])), ...Object.fromEntries(reject.map((x) => [x, 'rejected'])) }; const left = pr.items.length - Object.keys(decisions).length;
      this.db.run('UPDATE proposals SET decisions=?, status=?, closed=? WHERE id=?', JSON.stringify(decisions), left ? 'open' : 'closed', left ? null : now(), pid);
      // The accepted part of a proposal changes the ground of the rest. What was up to date before stays up to date.
      if (left && items.length && known) {
        const now = this.project(p.id).doc; /* What each accepted item left behind is written down, so that whatever builds on it later can be compared. What an earlier one did and what still stood until now is looked at once more, because this very decision may have gone on with it. */
        const made = Object.fromEntries([...[...touched].map(([k, l]) => [k, trace(now, l)] as const), ...pr.items.filter((i) => pr.decisions[i.id] === 'accepted' && known[`made:${i.id}`] && held(i.id) === 'yes').map((i) => [i.id, /* One that took back what it was accepted for is not a continuation of it. */ undone(null, p.doc, now, i.op) ? known[`made:${i.id}`]! : again(now, known[`made:${i.id}`]!)] as const)].map(([k, l]) => [`made:${k}`, l]));
        this.db.run('UPDATE proposals SET basis=? WHERE id=?', JSON.stringify({ ...basisOf(now, pr.items.filter((i) => !decisions[i.id] && !old.has(i.id)), this.lookup, known), ...made }), pid);
      }
      this.emit('proposal.decided', { proposalId: pid, title: pr.title, accepted: accept, rejected: reject, left, revision }, { projectId: p.id, actor: 'owner' });
      if (items.length) files?.(items); // last, so a failed write undoes everything above
      return { project: this.project(p.id), proposal: this.proposal(p.id, pid), revision };
    });
  }
  // What a result stands on. There is one comparison, and everything that wants to know whether a result still speaks of a design asks it here.
  /** The program files as they are now, each with its checksum. */ sources(p: { slug: string }): Record<string, string> { return fingerprints(join(this.folder(p.slug), 'firmware'), MADE); }
  /** Everything a result of this kind would stand on in this design. Without a project there are no files. */
  standsOn(p: Pick<ProjectRow, 'slug'> | null, doc: ProjectDoc): (of: Of) => Subject {
    this.fresh(); const made = new Map<Of, Subject>();
    return (of) => { let s = made.get(of); if (!s) made.set(of, s = subjectOf(doc, of, { record: (id) => (id ? this.byId.get(id) : undefined), sources: () => (p ? this.sources(p) : {}), boards: () => (p ? fingerprints(join(this.folder(p.slug), 'pcb'), KICAD_OWN) : {}) })); return s; };
  }
  /** Null means that the result still speaks of this design. */
  against(p: Pick<ProjectRow, 'slug'>, doc: ProjectDoc): (e: { kind: string; created: string; inputs?: unknown }) => Lapse | null {
    const now = this.standsOn(p, doc);
    return (e) => { if ((e.inputs as { damaged?: unknown } | null | undefined)?.damaged) return { says: 'its record is damaged and cannot be read', never: true }; const s = subjectIn(e.inputs); if (s) return compare(s, now(s.of), doc); const x = outlived(doc, e); return !x ? { says: OLD, old: true } : x.now === null ? { says: `${x.ref} is gone` } : { says: `${x.now} became ${x.ref}`, swap: { ref: x.ref, now: x.now } }; };
  }
  /** Inspections that are ticked now and would be open again in another design, or with other files of the firmware. */
  lapsingChecks(p: ProjectRow, next: ProjectDoc, files = false): CheckItem[] { const j = this.judge(p); return p.doc.checks.filter((c) => c.status === 'pass' && !c.evidenceId && next.checks.some((x) => x.id === c.id && x.status === 'pass') && (files && ofInspection(`${c.text} ${c.expected ?? ''}`) !== 'electrical' || !!j.problem(c, next))); }
  private judge(p: Pick<ProjectRow, 'id' | 'slug'> | null): Judge {
    type E = { level: Level; outcome: string; kind: string; created: string; inputs: unknown; withdrawn: number }; const got = new Map<string, E | null>(); const seen = new WeakMap<ProjectDoc, { now: (of: Of) => Subject; against: (e: E) => Lapse | null }>();
    const of = (doc: ProjectDoc) => { let x = seen.get(doc); if (!x) seen.set(doc, x = { now: this.standsOn(p, doc), against: p ? this.against(p, doc) : () => ({ says: OLD, old: true }) }); return x; };
    const evidence = (id: string): E | null => { let e = got.get(id); if (e === undefined) { const r = p ? this.db.get<Omit<E, 'inputs'> & { inputs: string }>('SELECT level,outcome,kind,created,inputs,EXISTS(SELECT 1 FROM measurements m WHERE m.evidence_id=evidence.id AND m.withdrawn IS NOT NULL) withdrawn FROM evidence WHERE id=? AND project_id=?', id, p.id) : undefined; got.set(id, e = r ? { ...r, inputs: open(r.inputs) } : null); } return e; };
    const print = (c: CheckItem, doc: ProjectDoc) => { const e = c.evidenceId ? evidence(c.evidenceId) : null; return `${asks(c)}.${seal(of(doc).now(c.evidenceId ? e ? subjectIn(e.inputs)?.of ?? ofKind(e.kind) : 'all' : ofInspection(`${c.text} ${c.expected ?? ''}`)))}`; };
    const failed = (c: CheckItem): boolean => { const f = p ? this.marked(p.id, c.id, 'failed') : 0; return f > 0 && f > this.marked(p!.id, c.id, 'passed', c.holdsFor ?? ''); };
    /** Whether the owner's newest reading for this check failed. A result that is linked has to be newer than that. An inspection is a look of its own, so a new look counts. */
    const failedAfter = (c: CheckItem, fresh: boolean): boolean => { if (!p) return false; if (!fresh && failed(c)) return true; const last = this.db.get<{ verdict: string; n: number; id: string }>("SELECT verdict, rowid n, id FROM measurements WHERE project_id=? AND check_id=? AND withdrawn IS NULL AND confirmed=1 AND verdict IN ('pass','fail') ORDER BY rowid DESC LIMIT 1", p.id, c.id); if (last?.verdict !== 'fail') return false; if (c.evidenceId) return (this.db.get<{ n: number }>('SELECT rowid n FROM measurements WHERE project_id=? AND evidence_id=?', p.id, c.evidenceId)?.n ?? 0) < last.n; /* Also a reading from before failures were written down, or for a check that was not in the design at that moment. */ if (fresh) return false; const read = this.db.get<{ seq: number }>("SELECT seq FROM events WHERE project_id=? AND type='measurement.recorded' AND json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.measurementId')=?", p.id, last.id)?.seq ?? 0; return read > this.marked(p.id, c.id, 'passed', c.holdsFor ?? ''); };
    const problem: Judge['problem'] = (c, doc, fresh = false) => {
      const no = (t: string) => ({ says: /[.]$/.test(t) ? t : `${t}.`, tick: t }); const once = 'The design has changed since somebody looked at this.'; const then = c.holdsFor?.includes('.') ? c.holdsFor.split('.') : null; if (then && then[0] !== asks(c)) return no('What this check asks for was changed after it had passed.');
      const failing = no('It was marked as failed, or a later reading for it lies outside of what it asks for. Look at it again.'); if (!c.evidenceId && failedAfter(c, fresh)) return failing;
      /* An inspection has no record of its own. The check itself says which design somebody looked at. */ if (!c.evidenceId) { if (!then) return { ...no(sentence(OLD)), old: true }; const dark = blind(of(doc).now(ofInspection(`${c.text} ${c.expected ?? ''}`))); return dark ? { says: sentence(dark), tick: `Nobody could tell later whether this still holds: ${dark}.` } : c.holdsFor === print(c, doc) ? null : no(once); }
      const e = evidence(c.evidenceId); if (!e) return no('The linked evidence does not exist in this project');
      const l = of(doc).against(e); if (l && !l.old) return { says: l.never || l.blind ? sentence(l.says) : `It had passed. Then ${l.says}.`, tick: l.swap ? `That result is from before ${l.says}. Record a new one.` : l.blind ? `Nobody can tell whether that result still holds: ${l.says}.` : l.never ? `That result cannot pass this check: ${l.says}. Record a new one.` : `That result no longer describes this design: ${l.says}. Record a new one.` };
      if (failedAfter(c, fresh)) return failing; if (e.outcome === 'fail') return no('That evidence records a failure, so it cannot pass this check'); if (e.withdrawn) return no('That reading was withdrawn, so it cannot pass this check'); if (c.method !== 'inspection' && !PROOF_FOR[c.method].includes(e.level)) return no(`A "${c.method}" check needs matching evidence. This one is of a different kind.`);
      if (!then || l && fresh) return { says: sentence(OLD), tick: `That result cannot pass this check: ${OLD}. Record a new one.`, old: true };
      /* The owner looked at an old result again, and what they looked at is still the same. */ return !l || c.holdsFor === print(c, doc) ? null : no('The design has changed since you looked at this result again.');
    };
    /* Whatever goes wrong while comparing, a check that cannot be compared is open. It never takes the project with it. */
    return { failed, seal: (c, doc) => { try { return print(c, doc); } catch { return `unknown.${randomUUID()}`.slice(0, 64); } }, problem: (c, doc, fresh) => { try { return problem(c, doc, fresh); } catch (e) { console.error(e); const says = 'It could not be compared with the design of now, so nobody can say whether it holds.'; return { says, tick: says }; } } };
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
    const [was, is] = [this.standsOn(null, a), this.standsOn(null, b)]; const other = (of: Of, ...in_: (keyof ProjectDoc)[]) => in_.some((k) => areas.includes(k)) && !!compare(was(of), is(of), b);
    this.emit('project.updated', { areas, electrical: other('electrical', 'parts', 'connections', 'rails'), firmware: other('firmware', 'parts', 'firmware'), enclosure: other('enclosure', 'parts', 'enclosure', 'envelope') }, o);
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
  revisionDoc(id: string, n: number): ProjectDoc { const r = this.db.get<{ doc: string }>('SELECT doc FROM revisions WHERE project_id=? AND number=?', this.project(id).id, n); if (!r) throw new UserError('That revision does not exist', 404); return readable(() => { const d = upgradeDoc(JSON.parse(r.doc)); whole(d); return d; }, `Revision ${n}`); }
  /** A revision that came with a file. It is kept as history and passes the door like any other when somebody goes back to it. */
  keepRevision(id: string, x: { number: number; label: string; note: string; stage: string; doc: ProjectDoc; created: string }) { this.db.run('INSERT INTO revisions(id,project_id,number,label,note,stage,doc,created) VALUES(?,?,?,?,?,?,?,?)', `rev_${sha256(`${id}:${x.number}`).slice(0, 20)}`, id, x.number, x.label, x.note, x.stage, JSON.stringify(x.doc), x.created); }
  restoreRevision(id: string, n: number) {
    return this.db.tx(() => {
      const p = this.project(id); const doc = this.revisionDoc(id, n);
      this.createRevision(p.id, `Before restoring revision ${n}`, 'Saved automatically.');
      // Not through updateDoc, because a revision that equals the design of now is restored as well, and that is written down.
      const { doc: next, came } = this.gate(p, p.doc, { ...doc, steps: doc.steps.map((x) => ({ ...x, done: p.doc.steps.find((y) => y.id === x.id)?.done ?? false })) }, 'restore');
      this.write(p, next, came, 'restore', 'owner'); this.remember(p.id, p.doc, next, 'owner', `Restore revision ${n}`); this.diffEvents(p.id, p.doc, next, 'owner');
      this.emit('revision.restored', { number: n }, { projectId: p.id, actor: 'owner' });
      return this.project(p.id);
    });
  }

  // Evidence, append only
  /** What a result stands on is worked out here and never taken from a caller. `made` is what the job itself saw when it started. */
  addEvidence(raw: Omit<Evidence, 'id' | 'created'>, made?: Subject): string {
    const id = newId('ev'); const own = raw.inputs && typeof raw.inputs === 'object' && !Array.isArray(raw.inputs) ? (raw.inputs as Record<string, unknown>) : raw.inputs === undefined || raw.inputs === null ? {} : { value: raw.inputs }; if (Object.hasOwn(own, 'subject')) throw new Error('What a result stands on is not for a caller to say');
    const p = raw.projectId ? this.project(raw.projectId) : null; const e = p ? { ...raw, inputs: { ...own, subject: made ?? this.standsOn(p, p.doc)(ofKind(raw.kind)) } } : raw;
    this.db.run('INSERT INTO evidence(id,project_id,task_id,kind,level,title,outcome,tool,tool_version,inputs,outputs,doc_version,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, e.projectId, e.taskId, e.kind, e.level, e.title, e.outcome, e.tool, e.toolVersion, JSON.stringify(e.inputs), JSON.stringify(e.outputs), e.docVersion, now());
    return id;
  }
  private ev(r: Record<string, unknown>): Evidence { return { id: r.id, projectId: r.project_id, taskId: r.task_id, kind: r.kind, level: r.level, title: r.title, outcome: r.outcome, tool: r.tool, toolVersion: r.tool_version, inputs: open(r.inputs as string), outputs: open(r.outputs as string), docVersion: r.doc_version, created: r.created } as Evidence; }
  evidence(id: string): Evidence { const r = this.db.get<Record<string, unknown>>('SELECT * FROM evidence WHERE id=?', id); if (!r) throw new UserError('That evidence does not exist', 404); return this.ev(r); }
  evidenceList(projectId: string, o: { kind?: string; limit?: number } = {}) { return this.db.all<Record<string, unknown>>(`SELECT * FROM evidence WHERE project_id=? ${o.kind ? 'AND kind=?' : ''} ORDER BY created DESC, rowid DESC LIMIT ?`, ...(o.kind ? [projectId, o.kind] : [projectId]), o.limit ?? 100).map((r) => this.ev(r)); }

  // Files. Nothing that ALCHEMAX makes may ever take the place of something the owner wrote or changed.
  /** What ALCHEMAX itself wrote last under this name, by checksum. A project from before this was recorded has none, so its file counts as the owner's. */
  private lastWritten(projectId: string, path: string): string | null { const get = (x: string) => this.db.get<{ sha256: string }>('SELECT CASE WHEN kind IN (\'program\',\'theirs\') THEN NULL ELSE sha256 END sha256 FROM artifacts WHERE project_id=? AND path=? ORDER BY rowid DESC LIMIT 1', projectId, x)?.sha256 ?? null; return get(path) ?? (path.startsWith('pcb/') ? get(`artifacts/kicad/${path.slice(4)}`) : null); }
  /** The one place that may replace a file in a project. Files that belong together share the first part of their name, and when one of them is not the last thing ALCHEMAX wrote there, all of them get the next free name. `beside` is what was left alone. */
  saveSet(p: ProjectRow, base: string, files: { tail: string; data: Buffer | string; kind: string }[], o: { evidenceId?: string | null; actor?: Actor; /** Working files of the project are remembered, and are no artifacts. */ quiet?: boolean; } = {}): { stem: string; saved: Artifact[]; beside: string[] } {
    const root = this.projectDir(p); const set = files.map((f) => ({ ...f, data: Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data) })); const beside: string[] = [];
    for (let n = 0; n <= 200; n++) {
      const stem = n === 0 ? base : n === 1 ? `${base}-generated` : `${base}-generated-${n}`; const plan: { path: string; old: Buffer | null; data: Buffer }[] = []; let taken = '';
      for (const f of set) { const path = `${stem}${f.tail}`; const full = inside(root, path); let old: Buffer | null = null; if (existsSync(full)) { try { old = readFileSync(full); } catch { /* a folder, or nobody may read it */ taken = path; break; } const sum = sha256(old); if (sum !== sha256(f.data) && sum !== this.lastWritten(p.id, path)) { taken = path; break; } } plan.push({ path, old, data: f.data }); }
      if (!taken) { const done: typeof plan = []; for (const x of plan) { if (x.old?.equals(x.data)) continue; if (!placeInside(root, x.path, x.data, x.old && sha256(x.old))) { /* Somebody saved it in this very moment. */ taken = x.path; break; } done.push(x); } if (taken) for (const x of done) { if (x.old) placeInside(root, x.path, x.old, sha256(x.data)); else if (sha256(readFileSync(inside(root, x.path))) === sha256(x.data)) rmSync(inside(root, x.path)); } }
      if (taken) { beside.push(taken); continue; }
      /* A file that the owner wrote and that happens to say the same stays theirs, or the next version would take its place. */ const theirs = new Set(plan.filter((x) => x.old?.equals(x.data) && sha256(x.data) !== this.lastWritten(p.id, x.path)).map((x) => x.path));
      const saved = set.map((f): Artifact => { const a: Artifact = { id: newId('art'), projectId: p.id, evidenceId: o.evidenceId ?? null, path: `${stem}${f.tail}`, sha256: sha256(f.data), bytes: f.data.length, kind: o.quiet ? 'written' : f.kind, created: now() }; this.db.run('INSERT INTO artifacts(id,project_id,evidence_id,path,sha256,bytes,kind,created) VALUES(?,?,?,?,?,?,?,?)', a.id, p.id, a.evidenceId, a.path, a.sha256, a.bytes, a.kind, a.created); if (theirs.has(a.path)) this.db.run('INSERT INTO artifacts(id,project_id,evidence_id,path,sha256,bytes,kind,created) VALUES(?,?,?,?,?,?,?,?)', newId('art'), p.id, null, a.path, a.sha256, a.bytes, 'theirs', a.created); if (!o.quiet) this.emit('artifact.generated', { artifactId: a.id, path: a.path }, { projectId: p.id, actor: o.actor ?? 'system' }); return a; });
      return { stem, saved, beside };
    }
    throw new UserError(`There are too many files called ${base.split('/').pop()}. Tidy up the folder "${base.split('/').slice(0, -1).join('/')}" of this project first.`);
  }
  saveArtifact(p: ProjectRow, rel: string, data: Buffer | string, kind: string, evidenceId: string | null, actor: Actor = 'system'): Artifact { const x = extname(rel); return this.saveSet(p, `artifacts/${x ? rel.slice(0, -x.length) : rel}`, [{ tail: x, data, kind }], { evidenceId, actor }).saved[0]!; }
  /** Remembers a file that came into a project by another way: from ALCHEMAX itself, such as a proposal of its own rules, or from an AI program. The second is not replaced without asking, and it is not the work of the owner either. */
  wrote(projectId: string, path: string, data: string, by: 'written' | 'program' = 'written') { this.db.run('INSERT INTO artifacts(id,project_id,evidence_id,path,sha256,bytes,kind,created) VALUES(?,?,?,?,?,?,?,?)', newId('art'), projectId, null, path, sha256(data), Buffer.byteLength(data), by, now()); }
  /** Whether nobody but the owner can have made this file as it is: it is not what a program wrote there last. A file of which nothing is recorded counts as theirs. */
  isOwners(projectId: string, path: string, data: Buffer): boolean { return this.db.get<{ sha256: string | null }>("SELECT CASE kind WHEN 'theirs' THEN NULL ELSE sha256 END sha256 FROM artifacts WHERE project_id=? AND path=? ORDER BY rowid DESC LIMIT 1", projectId, path)?.sha256 !== sha256(data); }
  /** Keeps a file of the owner before another one takes its place. The copy has its checksum in the name, so it never replaces anything, and a build does not see it. */
  keep(p: ProjectRow, path: string, data: Buffer): string { const x = extname(path); const to = `artifacts/kept/${path.slice(0, x ? -x.length : undefined).replace(/[^\w.-]+/g, '_').replace(/\.{2,}/g, '.').slice(-60).replace(/^[.-]+/, '')}-${sha256(data).slice(0, 12)}${x}`; if (placeInside(this.projectDir(p), to, data, null)) this.db.run('INSERT INTO artifacts(id,project_id,evidence_id,path,sha256,bytes,kind,created) VALUES(?,?,?,?,?,?,?,?)', newId('art'), p.id, null, to, sha256(data), data.length, 'kept', now()); else if (sha256(readFileSync(inside(this.projectDir(p), to))) !== sha256(data)) throw new UserError(`Your version of ${path} could not be kept, so nothing was replaced.`); return to; }
  artifacts(projectId: string): Artifact[] { return this.db.all<Record<string, unknown>>("SELECT * FROM artifacts WHERE project_id=? AND kind NOT IN ('written','program','theirs') ORDER BY created DESC, rowid DESC LIMIT 200", projectId).map((r) => ({ id: r.id, projectId: r.project_id, evidenceId: r.evidence_id, path: r.path, sha256: r.sha256, bytes: r.bytes, kind: r.kind, created: r.created }) as Artifact); }

  // Measurements and notebook
  recordMeasurement(id: string, raw: unknown, actor: Actor, source: 'reported' | 'imported' = 'reported'): Measurement {
    const v = MeasurementInput.safeParse(raw); if (!v.success) throw new UserError(v.error.issues[0]!.message); const m = v.data; const p = this.project(id); /* Clocks differ by a little. A program that names tomorrow says nothing about when somebody measured. */ if (actor !== 'owner' && m.taken && Date.parse(m.taken) > Date.now() + 300_000) throw new UserError('That time is in the future');
    if (m.checkId && !p.doc.checks.some((c) => c.id === m.checkId)) throw new UserError('That check does not exist'); if (m.component && !p.doc.parts.some((x) => x.ref === m.component)) throw new UserError(`${m.component} is not in this project`); if (m.stepId && !p.doc.steps.some((x) => x.id === m.stepId)) throw new UserError('That step does not exist');
    const verdict: Verdict = m.unit === 'pass/fail' ? (m.passed ? 'pass' : 'fail') : m.value === undefined ? 'recorded' : judge(m.value, m.expected, m.tolerance, m.uncertainty);
    return this.db.tx(() => {
      const mid = newId('ms'); const t = now(); const rev = this.db.get<{ n: number | null }>('SELECT MAX(number) n FROM revisions WHERE project_id=?', p.id)?.n ?? null;
      this.db.run('INSERT INTO measurements(id,project_id,name,quantity,value,text,unit,uncertainty,expected,tolerance,expected_from,component,revision,doc_version,method,instrument,conditions,notes,source,verdict,confirmed,check_id,step_id,actor,taken,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?)', mid, p.id, m.name, quantityOf(m.unit), m.value ?? null, m.text ?? null, m.unit, m.uncertainty ?? null, m.expected ?? null, m.tolerance ?? null, m.expected === undefined ? null : m.expectedFrom ?? 'other', m.component ?? null, rev, p.version, m.method, m.instrument, m.conditions, m.notes, source, verdict, m.checkId ?? null, m.stepId ?? null, actor, m.taken ?? t, t);
      // Only the person at the bench can turn a reading into evidence.
      const on = this.standsOn(p, p.doc); const of = ofReading(quantityOf(m.unit), `${m.name} ${p.doc.checks.find((c) => c.id === m.checkId)?.text ?? ''}`); const never = this.tooEarly(p, of, m.taken, actor === 'owner'); const subject = { ...on(of), ...(never ? { never } : {}) };
      this.emit('measurement.recorded', { measurementId: mid, name: m.name, verdict, subject }, { projectId: p.id, actor });
      if (actor === 'owner') this.confirmMeasurement(p.id, mid);
      return this.measurement(mid);
    });
  }
  confirmMeasurement(projectId: string, mid: string): Measurement {
    const p = this.project(projectId); const m = this.measurement(mid);
    if (m.projectId !== p.id) throw new UserError('That measurement belongs to another project', 404);
    if (m.confirmed) return m; if (m.withdrawn) throw new UserError('This reading was withdrawn');
    const ev = this.addEvidence({ projectId: p.id, taskId: null, kind: 'measurement', level: 'measured', title: m.name, outcome: m.verdict === 'pass' || m.verdict === 'fail' ? m.verdict : 'info', tool: m.instrument, toolVersion: 'operated by hand', inputs: { expected: m.expected, tolerance: m.tolerance, expectedFrom: m.expectedFrom, conditions: m.conditions, method: m.method, component: m.component, revision: m.revision, taken: m.taken, source: m.source }, outputs: { value: m.value, text: m.text, unit: m.unit, uncertainty: m.uncertainty, notes: m.notes }, docVersion: m.docVersion ?? p.version }, this.measuredOn(p, mid));
    this.db.run('UPDATE measurements SET confirmed=1, evidence_id=? WHERE id=?', ev, mid);
    /* Also when the check is not in the design at this moment. Going back in the history can bring it back. */ if (m.verdict === 'fail' && m.checkId) this.emit('check.marked', { checkId: m.checkId, text: (p.doc.checks.find((c) => c.id === m.checkId)?.text ?? m.name).slice(0, 300), state: 'failed' }, { projectId: p.id, actor: 'owner' });
    return this.measurement(mid);
  }
  /** The design that was there when somebody measured. A reading can wait for days until it is confirmed. */
  private measuredOn(p: ProjectRow, mid: string): Subject { const r = this.db.get<{ payload: string }>("SELECT payload FROM events WHERE project_id=? AND type='measurement.recorded' AND json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.measurementId')=? ORDER BY seq DESC LIMIT 1", p.id, mid); return subjectIn(r && open(r.payload)) ?? { v: 2, of: 'electrical', on: {}, never: 'it was noted down before ALCHEMAX recorded what a result stands on' }; }
  /** When everything that a reading stands on became what it is now, and what came last. Null when nothing of it ever changed here. */
  private since(p: ProjectRow, of: Of): { at: string; what: string } | null {
    const l: { at: string; what: string }[] = []; const solid = of === 'enclosure' || of === 'whole' || of === 'all'; const other = (a: CatalogPart, b: CatalogPart) => of !== 'enclosure' && recordMark(a) !== recordMark(b) || /* The size of a part counts for whatever speaks of the case. */ solid && !isDeepStrictEqual(a.dims, b.dims); const changed = (flag: string, areas: string[], what: string) => { const e = this.db.get<{ at: string }>(`SELECT at FROM events WHERE project_id=? AND type='project.updated' AND COALESCE(json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.${flag}'), ${areas.map((x) => `payload LIKE '%"${x}"%'`).join(' OR ')}) ORDER BY seq DESC LIMIT 1`, p.id); if (e) l.push({ at: e.at, what }); };
    if (of !== 'firmware' && of !== 'enclosure') { changed('electrical', ['parts', 'connections', 'rails'], 'the design became what it is now'); } if (of !== 'firmware') { for (const id of new Set(p.doc.parts.flatMap((x) => (x.componentId && x.status !== 'rejected' ? [x.componentId] : [])))) { const is = this.byId.get(id); const h = is && this.partHistory(id).find((x) => other(x.part, is)); if (h && h.created > p.created) l.push({ at: h.created, what: `the library record of ${is.name} was changed` }); } }
    if (of === 'running' || of === 'firmware' || of === 'whole' || of === 'all') {
      changed('firmware', ['firmware'], 'the firmware settings became what they are now'); const root = join(this.folder(p.slug), 'firmware'); const t = lastTouched(root, MADE); if (t) l.push({ at: t.at, what: `${t.path} was last written` });
      /* A file that is gone has no date any more. The log still knows when ALCHEMAX took it away. */ const gone = this.db.all<{ at: string; path: string }>("SELECT at, json_extract(CASE WHEN json_valid(payload) THEN payload END,'$.path') path FROM events WHERE project_id=? AND type='firmware.files.changed' ORDER BY seq DESC LIMIT 300", p.id).find((x) => !MADE.test(x.path) && !existsSync(join(root, x.path))); if (gone) l.push({ at: gone.at, what: `${gone.path} was removed` });
    }
    if (of === 'enclosure' || of === 'whole' || of === 'all') changed('enclosure', ['enclosure', 'envelope'], 'the case became what it is now');
    return l.sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1) ?? null;
  }
  /** Why a reading cannot speak of the design of now, going by the day it was taken. */
  private tooEarly(p: ProjectRow, of: Of, taken: string | undefined, owner: boolean): string | null {
    const since = this.since(p, of); /* The owner stands at the bench. Without a day they mean now. */ const day = (x: string) => `${new Date(x).toISOString().slice(0, 16).replace('T', ' ')} UTC`; if (!taken) return owner || !since ? null : `nobody said when it was taken, and ${since.what} at ${day(since.at)}`.slice(0, 390);
    /* A page that asks for hours and minutes says nothing about the seconds. */ const t = Date.parse(taken); const last = t % 60_000 ? t : t + 59_999; const from = since?.at ?? p.created; return last >= Date.parse(from) ? null : `it was taken at ${day(taken)}, and ${since?.what ?? 'this project began'} at ${day(from)}`.slice(0, 390);
  }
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
  private tr(r: Record<string, unknown>): TaskRow { return { id: r.id, projectId: r.project_id, kind: r.kind, engineer: r.engineer, room: r.room, title: r.title, status: r.status, actor: r.actor, summary: r.summary, result: r.result ? open(r.result as string) : null, evidenceId: r.evidence_id, provider: r.provider, session: r.session, tool: r.tool, created: r.created, started: r.started, finished: r.finished } as TaskRow; }
  tasks(o: { projectId?: string; engineer?: string; room?: string; active?: boolean; limit?: number } = {}) {
    const w: string[] = []; const p: (string | number)[] = [];
    if (o.projectId) { w.push('project_id=?'); p.push(o.projectId); } if (o.engineer) { w.push('engineer=?'); p.push(o.engineer); } if (o.room) { w.push('room=?'); p.push(o.room); }
    if (o.active) w.push("status IN ('queued','running')");
    return this.db.all<Record<string, unknown>>(`SELECT * FROM tasks ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY created DESC, rowid DESC LIMIT ?`, ...p, o.limit ?? 30).map((r) => this.tr(r));
  }
  engineers() {
    return ENGINEER_IDS.map((id) => {
      const pick = (s: string) => { const r = this.db.get<Record<string, unknown>>(`SELECT * FROM tasks WHERE engineer=? AND status IN (${s}) ORDER BY COALESCE(finished,created) DESC, rowid DESC LIMIT 1`, id); return r ? this.tr(r) : null; };
      return { id, current: pick("'running','queued'"), lastDone: pick("'succeeded'"), lastFailed: pick("'failed'"), /** Proposals that came out of the work of this engineer and wait for a decision. What a program writes without a job goes to Scout. */ waiting: this.db.all<{ id: string; title: string; projectId: string }>("SELECT p.id, p.title, p.project_id AS projectId FROM proposals p WHERE p.status='open' AND COALESCE((SELECT t.engineer FROM tasks t WHERE json_extract(CASE WHEN json_valid(t.result) THEN t.result END,'$.proposalId')=p.id LIMIT 1),'scout')=? ORDER BY p.created DESC LIMIT 3", id), counts: Object.fromEntries(this.db.all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM tasks WHERE engineer=? GROUP BY status', id).map((r) => [r.status, r.n])) };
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
