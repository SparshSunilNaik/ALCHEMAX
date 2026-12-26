// A backup is a folder: a consistent copy of the database, the project files, and a list of checksums. It can be made while ALCHEMAX runs.
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { layoutOf, MIGRATIONS, rebuild } from './db.ts';
import { sha256, UserError } from './files.ts';

const Manifest = z.object({ format: z.literal('alchemax-backup'), version: z.literal(1), app: z.string().max(40), created: z.string().max(40), schema: z.number().int().positive(), projects: z.number().int().min(0), files: z.array(z.object({ path: z.string().max(400), bytes: z.number().int().min(0), sha256: z.string().regex(/^[0-9a-f]{64}$/) }).strict()).max(200_000) }).strict();
export type Manifest = z.infer<typeof Manifest>;
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19); const DB = 'alchemax.db';
const BUILT = /^(?:\.pio|managed_components|__pycache__)$/;
/** Every ordinary file below a folder. Links are refused instead of followed or silently left out. */
function walk(root: string, rel = ''): string[] { return readdirSync(join(root, rel), { withFileTypes: true }).flatMap((e) => { const p = rel ? `${rel}/${e.name}` : e.name; /* What a build tool makes can be made again, and it is full of links. */ if (e.isDirectory() && BUILT.test(e.name)) return []; if (e.isDirectory()) return walk(root, p); if (!e.isFile()) throw new UserError(`${p} is a link or a special file. Backups hold ordinary files only.`); return [p]; }); }
/** Joins a listed path to its folder and refuses every way out of it. */
function within(root: string, rel: string): string { const s = rel.split('/'); if (s.some((x) => !x || x === '.' || x === '..' || /[\\\0]/.test(x))) throw new UserError(`The backup lists a path that is not allowed: ${rel.slice(0, 60)}`); let at = root; for (const x of s) { at = join(at, x); if (existsSync(at) && lstatSync(at).isSymbolicLink()) throw new UserError(`${rel.slice(0, 60)} is a link`); } return at; }
/** Copies nothing but project data. The session key stays behind, and so do earlier backups. */
export function makeBackup(dataDir: string, app: string, to?: string): { dir: string; manifest: Manifest } {
  const src = join(dataDir, DB); if (!existsSync(src)) throw new UserError('There is no ALCHEMAX data in that folder');
  let dir = resolve(to ?? join(dataDir, 'backups', stamp())); if (!to) for (let i = 2; existsSync(dir); i++) dir = join(dataDir, 'backups', `${stamp()}-${i}`); if (existsSync(dir)) throw new UserError('That folder already exists. Choose a new one, so that no backup is overwritten.');
  const part = `${dir}.${randomBytes(4).toString('hex')}.partial`; mkdirSync(part, { recursive: true, mode: 0o700 });
  try {
    const db = new DatabaseSync(src, { readOnly: true }); let schema = 0; let projects = 0;
    // VACUUM INTO writes one consistent moment, even while another process is saving.
    try { db.exec('PRAGMA busy_timeout=5000'); db.prepare('VACUUM INTO ?').run(join(part, DB)); } finally { db.close(); }
    const copy = new DatabaseSync(join(part, DB)); try { if ((copy.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check !== 'ok') throw new UserError('The copied database is damaged. Nothing was kept.'); schema = (copy.prepare('PRAGMA user_version').get() as { user_version: number }).user_version; projects = (copy.prepare('SELECT count(*) AS n FROM projects').get() as { n: number }).n; } finally { copy.close(); }
    const files = [{ path: DB, data: readFileSync(join(part, DB)) }].map((f) => ({ path: f.path, bytes: f.data.length, sha256: sha256(f.data) })); const root = join(dataDir, 'projects');
    if (existsSync(root)) for (const rel of walk(root)) { const out = join(part, 'projects', rel); mkdirSync(dirname(out), { recursive: true }); const data = readFileSync(join(root, rel)); writeFileSync(out, data, { mode: 0o600 }); files.push({ path: `projects/${rel}`, bytes: data.length, sha256: sha256(data) }); }
    const manifest: Manifest = { format: 'alchemax-backup', version: 1, app, created: new Date().toISOString(), schema, projects, files }; writeFileSync(join(part, 'manifest.json'), JSON.stringify(manifest, null, 1), { mode: 0o600 }); renameSync(part, dir); return { dir, manifest };
  } catch (e) { rmSync(part, { recursive: true, force: true }); throw e; }
}
/** Finished backups in the usual place, newest first. */
export function listBackups(dataDir: string): { name: string; created: string; projects: number; app: string }[] { const root = join(dataDir, 'backups'); if (!existsSync(root)) return []; return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.endsWith('.partial')).flatMap((d) => { try { const m = Manifest.parse(JSON.parse(readFileSync(join(root, d.name, 'manifest.json'), 'utf8'))); return [{ name: d.name, created: m.created, projects: m.projects, app: m.app }]; } catch { return []; } }).sort((a, b) => b.created.localeCompare(a.created)).slice(0, 20); }
/** Reads every file again and compares it with the list. */
export function checkBackup(dir: string): Manifest {
  let raw: unknown; try { raw = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); } catch { throw new UserError('That folder is not an ALCHEMAX backup, or it was not finished'); }
  const r = Manifest.safeParse(raw); if (!r.success) throw new UserError('The list of files in this backup is damaged'); const m = r.data; if (m.schema > MIGRATIONS.length) throw new UserError('This backup comes from a newer ALCHEMAX. Update this one first.'); if (!m.files.some((f) => f.path === DB)) throw new UserError('This backup has no database');
  for (const f of m.files) { if (f.path !== DB && !f.path.startsWith('projects/')) throw new UserError(`The backup lists a file in an unexpected place: ${f.path.slice(0, 60)}`); const path = within(dir, f.path); let ok = false; try { ok = sha256(readFileSync(path)) === f.sha256; } catch { /* missing or unreadable */ } if (!ok) throw new UserError(`${f.path} is missing or damaged in this backup`); }
  return m;
}
/** True while any process has this database open. Leaving WAL mode needs to be alone with the file. */
export function inUse(dataDir: string): boolean { const f = join(dataDir, DB); if (!existsSync(f)) return false; const db = new DatabaseSync(f); try { db.exec('PRAGMA busy_timeout=300'); const r = db.prepare('PRAGMA journal_mode=DELETE').get() as { journal_mode: string }; return r.journal_mode !== 'delete'; } catch { return true; } finally { try { db.exec('PRAGMA journal_mode=WAL'); } catch { /* still in use */ } db.close(); } }
/** Restores into a new folder. An existing one is only replaced on request, and even then it is moved aside and kept. */
/** A record without its lists would stop the program at its next start. */
function shaped(text: string, lists: string[]): void { const d = JSON.parse(text) as Record<string, unknown> | null; if (!d || typeof d !== 'object' || typeof d.name !== 'string' || lists.some((k) => !Array.isArray(d[k]))) throw new Error('This record is not complete'); }
export function restoreBackup(from: string, to: string, o: { replace?: boolean; untrusted?: boolean } = {}): { manifest: Manifest; kept: string | null } {
  const m = checkBackup(from); const target = resolve(to); const full = existsSync(target) && readdirSync(target).length > 0; if (full && !o.replace) throw new UserError('That folder already contains something. Choose an empty one, or ask for a replacement.');
  if (full && !existsSync(join(target, DB))) throw new UserError('That folder is not an ALCHEMAX data folder, so it will not be replaced'); if (resolve(from).startsWith(`${target}/`) && !full) throw new UserError('Choose a folder outside the backup'); if (full && inUse(target)) throw new UserError('ALCHEMAX is running with this data. Stop it first.');
  const part = `${target}.partial`; if (existsSync(part)) throw new UserError(`An earlier restore did not finish. Look at ${basename(part)} and remove it first.`); mkdirSync(part, { recursive: true, mode: 0o700 });
  try { for (const f of m.files) { const out = within(part, f.path); mkdirSync(dirname(out), { recursive: true }); copyFileSync(within(from, f.path), out); if (sha256(readFileSync(out)) !== f.sha256) throw new UserError(`${f.path} changed while it was copied`); } } catch (e) { rmSync(part, { recursive: true, force: true }); throw e; }
  // The checksums come from whoever made the backup. Rules inside the database, such as triggers, could undo every setting below, so none may be there that ALCHEMAX did not make.
  try { const db = new DatabaseSync(join(part, DB), { readOnly: true }); let seen: string[]; let v: number; try { v = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version; seen = layoutOf(db); } finally { db.close(); } const want = new DatabaseSync(':memory:'); try { if (v < 1 || v > MIGRATIONS.length) throw new UserError('The database in this backup has no version that is known here'); for (const m of MIGRATIONS.slice(0, v)) want.exec(m.sql); const right = layoutOf(want); if (seen.length !== right.length || seen.some((x, i) => x !== right[i])) throw new UserError('The database in this backup holds something that ALCHEMAX did not put there. It was not restored.'); } finally { want.close(); }
    // The foreign file itself is not used. Its rows move into a database that ALCHEMAX makes, so nothing hidden in the file comes along.
    const fresh = join(part, `${DB}.new`); rebuild(join(part, DB), fresh, v); const c = new DatabaseSync(fresh, { readOnly: true }); try { for (const p of c.prepare('SELECT name, doc FROM projects').all() as { name: string; doc: string }[]) try { shaped(p.doc, ['parts', 'connections', 'rails', 'requirements']); } catch { throw new UserError(`The project "${String(p.name).slice(0, 80)}" in this backup cannot be read, so nothing was restored`); } for (const r of c.prepare('SELECT doc FROM revisions').all() as { doc: string }[]) shaped(r.doc, ['parts', 'connections', 'rails', 'requirements']); if (c.prepare("SELECT 1 FROM sqlite_master WHERE name='user_parts'").get()) for (const r of c.prepare('SELECT doc FROM user_parts').all() as { doc: string }[]) shaped(r.doc, ['pins', 'interfaces']); } finally { c.close(); } for (const x of ['', '-journal', '-wal', '-shm']) rmSync(join(part, DB + x), { force: true }); renameSync(fresh, join(part, DB)); chmodSync(join(part, DB), 0o600); } catch (e) { rmSync(part, { recursive: true, force: true }); throw e instanceof UserError ? e : new UserError('The database in this backup cannot be read'); }
  if (o.untrusted) { const db = new DatabaseSync(join(part, DB)); try { db.exec("UPDATE projects SET trusted=0; DELETE FROM settings WHERE key LIKE 'mcp.%'; INSERT INTO settings(key,value) VALUES('mcp.write','off')"); if ((db.prepare('SELECT count(*) AS n FROM projects WHERE trusted<>0').get() as { n: number }).n || (db.prepare("SELECT count(*) AS n FROM settings WHERE key LIKE 'mcp.%' AND value<>'off'").get() as { n: number }).n) throw new UserError('The permissions could not be removed, so nothing was restored'); } catch (e) { db.close(); rmSync(part, { recursive: true, force: true }); throw e; } db.close(); }
  let kept: string | null = null; if (full) { kept = `${target}.before-restore-${stamp()}`; renameSync(target, kept); } else rmSync(target, { recursive: true, force: true });
  try { renameSync(part, target); } catch (e) { if (kept) renameSync(kept, target); throw e; } return { manifest: m, kept };
}
