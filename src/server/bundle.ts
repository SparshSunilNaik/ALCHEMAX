// Project export and import. One JSON file: readable, diffable, and with no archive format to exploit.
import { freshLab } from '../core/lab.ts';
import { realUrl } from '../core/mech.ts';
import { outside } from '../core/subject.ts';
import { readdirSync, rmSync, type Dirent } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CatalogPart } from '../core/catalog.ts';
import { DOC_VERSION, ProjectDoc, Stage } from '../core/project.ts';
import { cleanRel, placeInside, readInside, sha256, survey, UserError } from './files.ts';
import type { ProjectRow, Store } from './store.ts';

export const BUNDLE_MAX = 30_000_000;
/** Version 1 came with 0.9. Version 2 adds the assembly log and the proposals. Both can be imported. */
export const BUNDLE_VERSION = 3;
const FILE_OK = /^(firmware|pcb|artifacts)\/.+/;
const SKIP = /(^|\/)(build|\.pio|managed_components|__pycache__)(\/|$)/i;
const FOLDERS = ['firmware', 'pcb', 'artifacts'] as const;
const HISTORY = 'artifacts/imported-history.json';
/** The same limits for what goes out and for what comes in, so that no file is written that nobody can open again. */
export const MOST = { parts: 200, revisions: 5000, evidence: 2000, measurements: 5000, notes: 5000, assembly: 5000, proposals: 1000, files: 5000 } as const;
export const LEFT_OUT = 'Not in this file';
const File = z.object({ path: z.string().max(240), sha256: z.string().regex(/^[0-9a-f]{64}$/), base64: z.string().max(28_000_000) }).strict();
const Rec = z.record(z.string(), z.unknown());
export const Bundle = z.object({
  format: z.literal('alchemax-project'), version: z.union([z.literal(1), z.literal(2), z.literal(3)]), app: z.string().max(40), exported: z.string().max(40),
  project: z.object({ name: z.string().max(200), stage: Stage, doc: z.unknown() }).strict(),
  parts: z.array(CatalogPart).max(MOST.parts),
  revisions: z.array(z.object({ number: z.number().int().positive().max(1_000_000), label: z.string().max(200), note: z.string().max(2000), stage: Stage, created: z.string().max(40), doc: z.unknown() }).strict()).max(MOST.revisions),
  /** History for reading only. Imported evidence is never counted as evidence here, because nobody on this machine saw it happen. */
  history: z.object({ evidence: z.array(Rec).max(MOST.evidence), measurements: z.array(Rec).max(MOST.measurements), notes: z.array(z.object({ kind: z.string().max(20), title: z.string().max(300), body: z.string().max(20_000), created: z.string().max(40) }).strict()).max(MOST.notes), /** Since version 2. */ assembly: z.array(Rec).max(MOST.assembly).optional(), proposals: z.array(Rec).max(MOST.proposals).optional() }).strict(),
  files: z.array(File).max(MOST.files),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
}).strict();
export type Bundle = z.infer<typeof Bundle>;

const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v));
const digest = (b: Omit<Bundle, 'hash' | 'exported'>) => sha256(stable({ ...b, exported: undefined, hash: undefined }));

export function exportBundle(s: Store, id: string, app: string): Bundle {
  const p = s.project(id); const root = s.projectDir(p); let total = 0; const missing: string[] = [];
  if (!ProjectDoc.safeParse(p.doc).success || !Stage.safeParse(p.stage).success) throw new UserError('A value in this project is damaged, so a file of it could not be opened again. Make a backup instead: it keeps everything as it is.');
  /* Each folder is looked at by itself, and what somebody wrote comes first. Thousands of generated files must not push a source file out. */ const found: { path: string; bytes: number }[] = []; const shut = (path: string): never => { throw new UserError(`${path} cannot be read. Look at who may open it, or move it out of the project.`); };
  let top: Dirent[]; try { top = readdirSync(root, { withFileTypes: true }); } catch { return shut('The folder of this project'); } for (const e of top) if (!e.name.startsWith('.') && !(FOLDERS as readonly string[]).includes(e.name)) missing.push(`${e.name} (outside the folders firmware, pcb and artifacts)`);
  for (const f of FOLDERS) { const e = top.find((x) => x.name === f); if (!e) continue; if (!e.isDirectory()) { missing.push(`${f} (${e.isSymbolicLink() ? 'a link' : 'not a folder'})`); continue; } const room = MOST.files - found.length; const l = survey(join(root, f), SKIP, room); for (const x of l.left) { const path = x.path === '.' ? f : `${f}/${x.path}`; if (x.why === 'cannot be read') shut(path); if (x.why !== 'hidden' || !/(?:^|\/)\.(?:DS_Store|git|pio|vscode|idea|cache)(?:\/|$)/.test(path)) missing.push(`${path} (${x.why})`); } if (l.files.length >= room && l.left.some((x) => x.why.startsWith('too many'))) missing.push(`part of the folder ${f}, because more than ${MOST.files} files do not fit`); for (const x of l.files) { const path = `${f}/${x.path}`; try { cleanRel(path); found.push({ path, bytes: x.bytes }); } catch { missing.push(`${path} (its path is too long)`); } } }
  /** The newest ones, when there are more than fit. What stays behind is named. */ const newest = <T>(l: T[], most: number, what: string): T[] => { if (l.length > most) missing.push(`the ${l.length - most} oldest ${what}`); return l.slice(0, most); };
  const revisionsOf = () => { const out: { number: number; label: string; note: string; stage: Stage; created: string; doc: unknown }[] = []; let size = 0; const all = newest(s.revisions(p.id), MOST.revisions, 'revisions'); for (const [i, r] of all.entries()) { let doc; try { doc = s.revisionDoc(p.id, r.number); /* What could not be opened again must not make the rest useless. */ if (!ProjectDoc.safeParse(doc).success || !Stage.safeParse(r.stage).success) throw new Error(); } catch { missing.push(`revision ${r.number} (damaged)`); continue; } size += JSON.stringify(doc).length; /* The file has to stay small enough to be opened again. */ if (size > 8_000_000) { missing.push(`the ${all.length - i} oldest revisions`); break; } out.push({ ...r, stage: Stage.parse(r.stage), doc }); } return out.reverse(); };
  const files = found.map((f) => { total += f.bytes; if (total > 20_000_000) throw new UserError('This project has more than 20 MB of files. Remove old artifacts first, or make a backup.'); const b = readInside(root, f.path); return { path: f.path, sha256: sha256(b), base64: b.toString('base64') }; });
  const used = new Set(p.doc.parts.map((x) => x.componentId));
  const revisions = revisionsOf(); const evidence = newest(s.evidenceList(p.id, { limit: MOST.evidence + 1 }), MOST.evidence, 'evidence records'); const measurements = newest(s.measurements(p.id), MOST.measurements, 'readings'); const notes = newest(s.notes(p.id), MOST.notes - 1, 'notes'); const assembly = newest(s.assemblyLog(p.id, MOST.assembly + 1), MOST.assembly, 'assembly entries'); const proposals = newest(s.proposals(p.id, false, MOST.proposals + 1), MOST.proposals, 'proposals'); const own = s.userParts().filter((x) => used.has(x.id)); missing.push(...s.unread(p.id, [...used].filter((x): x is string => !!x && !own.some((y) => y.id === x)))); const at = new Date().toISOString();
  const body = /* What a result stands on is of use only where the design and the files are. */ outside({
    format: 'alchemax-project' as const, version: BUNDLE_VERSION as 2, app, project: { name: p.name, stage: p.stage, doc: p.doc }, parts: own.map((x) => CatalogPart.parse(portable(x))),
    revisions,
    history: { evidence: evidence.map(({ projectId: _p, ...e }) => { return e as unknown as Record<string, unknown>; }), measurements: measurements.map(({ projectId: _p, ...m }) => m as unknown as Record<string, unknown>), notes: [...notes.map(({ kind, title, body: b, created }) => ({ kind: kind as string, title, body: b, created })), /* It says so itself, so whoever opens it knows. */ ...(missing.length ? [{ kind: 'observation', title: LEFT_OUT, body: `The export left this out: ${missing.slice(0, 200).join('; ')}${missing.length > 200 ? `; and ${missing.length - 200} more` : ''}. A backup holds everything.`.slice(0, 19_000), created: at }] : [])], assembly: assembly.map((x) => ({ ...x })), proposals: proposals.map(({ projectId: _p, ...x }) => x as unknown as Record<string, unknown>) },
    files,
  });
  const made = { ...body, exported: at, hash: digest(body) }; if (Buffer.byteLength(JSON.stringify(made)) > BUNDLE_MAX) throw new UserError('This project is too large for one file, because it could not be opened again. Make a backup instead, or remove old artifacts.'); return made;
}

/** "Verified" was true for somebody else. The values stay, and say that they were reported. What a person stated about parts, rails, wires and sizes counts as reported too. Wishes keep their words and their mark. */
function lower<T>(v: T, person = false): T { if (Array.isArray(v)) return v.map((x) => lower(x, person)) as T; if (!v || typeof v !== 'object') return v; return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(?:basis|\w+Basis)$/.test(k) ? (x === 'verified' || x === 'calculated' || person && x === 'user' ? 'reported' : x) : lower(x, person)])) as T; }
/** Mechanics, bench and fabrication of a file from elsewhere: nothing in them arrives with more trust than an estimate, unless it names a document that can be opened. A price never does. Found by the second look at the corrections: lowering "calculated" to "reported" made an estimated size read as documented, and a price as quoted. */
function estimate<T>(v: T): T { if (Array.isArray(v)) return v.map((x) => estimate(x)) as T; if (!v || typeof v !== 'object') return v; const o = v as Record<string, unknown>; const src = [o.source, o.src].some((s) => realUrl(s)); return Object.fromEntries(Object.entries(o).flatMap(([k, x]): [string, unknown][] => { /* A source that could be no document is no source. */ if ((k === 'source' || k === 'src') && typeof x === 'string' && !realUrl(x)) return []; /* Where a value of the bench comes from: "from a data sheet" only with the document, everything else that somebody else worked out is an estimate here. */ if (k === 'origin' && typeof x === 'string' && 'value' in o && 'unit' in o) return [[k, x === 'synthetic' || x === 'simulated' || x === 'estimated' ? x : x === 'datasheet' && src ? x : 'estimated']]; return [[k, /^(?:basis|\w+Basis)$/.test(k) && typeof x === 'string' ? (x === 'unknown' || x === 'ai' || x === 'assumption' ? x : k !== 'costBasis' && k !== 'holesBasis' && src && (x === 'verified' || x === 'reported') ? 'reported' : 'assumption') : estimate(x)]]; })) as T; }
const claims = (d: ProjectDoc): ProjectDoc => ({ ...lower(d), parts: lower(d.parts, true), rails: lower(d.rails, true), connections: lower(d.connections, true), envelope: lower(d.envelope, true), architecture: lower(d.architecture, true), concepts: lower(d.concepts, true), blocks: lower(d.blocks, true), risks: lower(d.risks, true), steps: lower(d.steps, true), circuits: d.circuits.map((c) => ({ ...c, basis: c.basis === 'user' ? 'assumption' as const : c.basis })), ...(d.enclosure ? { enclosure: lower(d.enclosure, true) } : {}), /* The three workbenches of 1.4 to 1.7: what somebody else entered is their statement, and no plan of theirs is closed here. */ mechanical: estimate(d.mechanical), lab: estimate(freshLab(d.lab)), fab: estimate(d.fab) });
const asked = <T extends { status: string }>(x: T): T => (x.status === 'accepted' ? { ...x, status: 'proposed' } : x);
/** Results from another computer are open questions here. This holds for old revisions too, or going back to one would bring them in. */
const reopen = (d: ProjectDoc): ProjectDoc => claims({ ...d, /* "Accepted" was the word of somebody else. */ requirements: d.requirements.map(asked), unknowns: d.unknowns.map(asked), parts: d.parts.map(asked), architecture: { electrical: d.architecture.electrical.map(asked), software: d.architecture.software.map(asked), mechanical: d.architecture.mechanical.map(asked) }, /* A date in the future would outlive every result. */ replacements: d.replacements.map((r) => ({ ...r, at: r.at > new Date().toISOString() ? new Date().toISOString() : r.at })), /* Somebody else compared these datasheets, or said so. */ connections: d.connections.map((c) => ({ ...c, status: 'provisional' as const })), envelope: d.envelope.map(({ measured: _m, ...x }) => x), steps: d.steps.map((x) => ({ ...x, done: false })), milestones: d.milestones.map((x) => ({ ...x, status: 'open' as const })), checks: d.checks.map(({ evidenceId: _e, holdsFor: _h, lapsed: _l, askAgain: _a, ...c }) => ({ ...c, status: c.status === 'pass' || c.status === 'fail' ? 'pending' : c.status })) });
/** A review is stored on one computer only, so a link to it would lead nowhere elsewhere. Sources and quotes travel with the part. */
const portable = (p: CatalogPart): CatalogPart => { if (!p.research?.dossierId) return p; const { dossierId: _d, ...research } = p.research; return { ...p, research }; };
/** Whoever wrote the file also wrote its checksum, so "verified" is only a claim here, and "you" is somebody else. Values, sources and quotes stay, and the owner can read the documents again. */
const CLAIMS = new Set(['verified', 'user', 'calculated']);
const foreign = (raw: CatalogPart): CatalogPart => {
  const p = structuredClone(portable(raw)); const down = <T extends { basis: string; from?: { reviewed?: string | undefined; origin?: string | undefined } | undefined }>(x: T): T => { if (x.from) delete x.from.reviewed; if (x.from?.origin === 'you') x.from.origin = 'third-party'; return CLAIMS.has(x.basis) ? { ...x, basis: 'reported' } : x; };
  for (const k of Object.keys(p.ratings) as (keyof typeof p.ratings)[]) p.ratings[k] = down(p.ratings[k]!); if (p.traits) for (const k of Object.keys(p.traits) as (keyof typeof p.traits)[]) p.traits[k] = down(p.traits[k]!);
  if (p.support) p.support = p.support.map(down); if (p.sheet) p.sheet = p.sheet.map(down); if (p.pinsFrom) { const { reviewed: _r, ...from } = p.pinsFrom; p.pinsFrom = { ...from, ...(from.origin === 'you' ? { origin: 'third-party' as const } : {}) }; }
  if (p.dims) p.dims = down(p.dims); if (p.fits) p.fits = down(p.fits); if (CLAIMS.has(p.pinsBasis)) p.pinsBasis = 'reported'; delete p.lastVerified; p.research = { documents: [], approved: '', missing: [], ...p.research, imported: true }; return CatalogPart.parse({ ...p, confidence: 'unverified' });
};
export function importBundle(s: Store, raw: unknown, o: { allowDuplicate?: boolean } = {}): ProjectRow {
  const v = raw as { format?: unknown; version?: unknown; project?: { doc?: { schema?: unknown } } } | null;
  if (!v || typeof v !== 'object' || v.format !== 'alchemax-project') throw new UserError('That is not an ALCHEMAX project file');
  if (typeof v.version === 'number' && v.version > BUNDLE_VERSION) throw new UserError('That file comes from a newer ALCHEMAX. Update this one first.');
  const r = Bundle.safeParse(raw); if (!r.success) throw new UserError(`The project file is damaged: ${r.error.issues[0]!.path.join('.')} ${r.error.issues[0]!.message}`);
  const b = r.data; if (digest(b) !== b.hash) throw new UserError('The project file was changed or damaged after export. Its checksum does not match.');
  const doc = ProjectDoc.safeParse(b.project.doc); if (!doc.success) throw new UserError(`The project data is not valid: ${doc.error.issues[0]!.message}`);
  const revs = b.revisions.map((x) => { const d = ProjectDoc.safeParse(x.doc); if (!d.success) throw new UserError(`Revision ${x.number} is not valid`); return { ...x, doc: reopen(d.data) }; });
  if (new Set(revs.map((x) => x.number)).size !== revs.length) throw new UserError('The project file lists a revision twice');
  const seen = new Set<string>();
  const files = b.files.map((f) => {
    if (!FILE_OK.test(f.path) || SKIP.test(f.path)) throw new UserError(`The project file contains a file in an unexpected place: ${f.path.slice(0, 60)}`);
    const path = cleanRel(f.path); if (seen.has(path.toLowerCase())) throw new UserError(`The project file lists ${path} twice`); seen.add(path.toLowerCase());
    const data = Buffer.from(f.base64, 'base64'); if (sha256(data) !== f.sha256) throw new UserError(`${path} is damaged`); return { path, data };
  });
  for (const f of files) if (f.path.toLowerCase().startsWith(`${HISTORY}/`)) throw new UserError(`The project file contains a file in an unexpected place: ${f.path.slice(0, 60)}`);
  for (const f of files) if (files.some((g) => g !== f && g.path.toLowerCase().startsWith(`${f.path.toLowerCase()}/`))) throw new UserError(`The project file uses ${f.path} as a file and as a folder`);
  const dup = s.db.get<{ name: string }>('SELECT name FROM projects WHERE import_hash=?', b.hash);
  if (dup && !o.allowDuplicate) throw new UserError(`This file was already imported as "${dup.name}". Import it again to make a second copy.`, 409);
  for (const p of b.parts) { const have = s.lookup(p.id); const mine = have && JSON.stringify(CatalogPart.parse(portable(have))); if (mine && mine !== JSON.stringify(portable(p)) && mine !== JSON.stringify(foreign(p)) && JSON.stringify(foreign(have)) !== JSON.stringify(foreign(p))) throw new UserError(`The file defines part "${p.id}" differently from your catalogue. Rename one of them first.`, 409); }
  // A pass from someone else's bench is not a pass here.
  const taken = new Set([...s.projects(), ...s.projects(true)].map((p) => p.name)); let name = doc.data.name; for (let i = 2; taken.has(name); i++) name = `${doc.data.name.slice(0, 185)} (copy${i > 2 ? ` ${i - 1}` : ''})`;
  const clean: ProjectDoc = { ...reopen(doc.data), name };
  let made: string | null = null;
  try { return s.db.tx(() => {
    for (const p of b.parts) if (!s.lookup(p.id)) s.saveUserPart(foreign(p), 'Imported with a project', false);
    const p = s.createProject(clean, { origin: 'import', trusted: false, stage: ['assembly', 'testing', 'validation', 'revision'].includes(b.project.stage) ? 'design' : b.project.stage, importHash: b.hash });
    for (const x of revs) s.keepRevision(p.id, x);
    const root = s.projectDir(p); if (!readdirSync(root).length) made = root; for (const f of files) if (!placeInside(root, f.path, f.data, null)) throw new UserError(`${f.path} is in this file twice, or your drive cannot tell it from another name in it. Nothing was imported.`);
    for (const n of b.history.notes) s.addNote(p.id, { kind: ['observation', 'diagnostic', 'decision', 'lesson'].includes(n.kind) ? (n.kind as 'observation') : 'observation', title: n.title, body: n.body }, 'system');
    if (b.history.evidence.length || b.history.measurements.length || b.history.assembly?.length || b.history.proposals?.length) { let at = HISTORY; /* The project may have come from a file before. Then its older history has this name already. */ for (let i = 2; !placeInside(root, at, JSON.stringify(b.history, null, 2), null); i++) { if (i > 50) throw new UserError('This project was imported too many times to keep another history. Nothing was imported.'); at = `artifacts/imported-history-${i}.json`; } s.addNote(p.id, { kind: 'observation', title: 'History from the original project', body: `${b.history.evidence.length} evidence records, ${b.history.measurements.length} measurements, ${b.history.assembly?.length ?? 0} assembly entries and ${b.history.proposals?.length ?? 0} proposals came with this file. They are kept in ${at} for reading and do not count as evidence on this computer. Checks, assembly steps and stages were set back to open. To move your own work with everything counted, use a backup instead.` }, 'system'); }
    s.emit('project.imported', { name: p.name, files: files.length }, { projectId: p.id, actor: 'owner' });
    return s.project(p.id);
  }); } catch (e) { /* The database is back to what it was, and the new folder goes with it. */ if (made) rmSync(made, { recursive: true, force: true }); /* Parts that were part of the failed import are forgotten as well. */ s.forgetParts(); if (e instanceof UserError || !(e as NodeJS.ErrnoException).code) throw e; throw new UserError('The files of this project could not be written, so nothing was imported'); }
}
export { DOC_VERSION };
