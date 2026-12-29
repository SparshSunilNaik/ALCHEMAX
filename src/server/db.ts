import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** Ordered, append-only. Never edit a migration that has shipped; add a new one. */
export const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: 'foundation',
    sql: `
CREATE TABLE projects(id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, stage TEXT NOT NULL, doc TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, demo INTEGER NOT NULL DEFAULT 0, trusted INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0, import_hash TEXT, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE revisions(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, number INTEGER NOT NULL, label TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL, doc TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(project_id, number));
CREATE TABLE events(seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, project_id TEXT, actor TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL);
CREATE INDEX events_project ON events(project_id, seq);
CREATE TABLE tasks(id TEXT PRIMARY KEY, project_id TEXT, kind TEXT NOT NULL, engineer TEXT NOT NULL, room TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, actor TEXT NOT NULL, summary TEXT, result TEXT, evidence_id TEXT, pid INTEGER NOT NULL, cancel_requested INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, started TEXT, finished TEXT);
CREATE INDEX tasks_engineer ON tasks(engineer, created);
CREATE INDEX tasks_status ON tasks(status);
CREATE TABLE evidence(id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, task_id TEXT, kind TEXT NOT NULL, level TEXT NOT NULL, title TEXT NOT NULL, outcome TEXT NOT NULL, tool TEXT NOT NULL, tool_version TEXT NOT NULL, inputs TEXT NOT NULL, outputs TEXT NOT NULL, doc_version INTEGER, created TEXT NOT NULL);
CREATE INDEX evidence_project ON evidence(project_id, created);
CREATE TABLE artifacts(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, evidence_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, bytes INTEGER NOT NULL, kind TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX artifacts_project ON artifacts(project_id, created);
CREATE TABLE measurements(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL, expected REAL, tolerance REAL, instrument TEXT NOT NULL, conditions TEXT NOT NULL, verdict TEXT NOT NULL, confirmed INTEGER NOT NULL, check_id TEXT, evidence_id TEXT, actor TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE notes(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, actor TEXT NOT NULL, created TEXT NOT NULL);
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE user_parts(id TEXT PRIMARY KEY, doc TEXT NOT NULL, created TEXT NOT NULL);
`,
  },
  {
    // History cannot be edited afterwards. Deleting a whole project still removes its evidence.
    name: 'unchangeable history',
    sql: ['events', 'evidence', 'revisions'].map((t) => `CREATE TRIGGER ${t}_fixed BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT, '${t} cannot be changed'); END;`).join('\n'),
  },
  {
    name: 'notebook, proposals, assembly log and undo',
    sql: `
CREATE TABLE measurements_v3(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, quantity TEXT NOT NULL, value REAL, text TEXT, unit TEXT NOT NULL, uncertainty REAL, expected REAL, tolerance REAL, expected_from TEXT, component TEXT, revision INTEGER, doc_version INTEGER, method TEXT NOT NULL DEFAULT '', instrument TEXT NOT NULL, conditions TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'reported', verdict TEXT NOT NULL, confirmed INTEGER NOT NULL, withdrawn TEXT, check_id TEXT, step_id TEXT, evidence_id TEXT, actor TEXT NOT NULL, taken TEXT NOT NULL, created TEXT NOT NULL);
INSERT INTO measurements_v3(id,project_id,name,quantity,value,unit,expected,tolerance,instrument,conditions,verdict,confirmed,check_id,evidence_id,actor,taken,created) SELECT id,project_id,name,CASE unit WHEN 'V' THEN 'voltage' WHEN 'mA' THEN 'current' WHEN 'A' THEN 'current' WHEN 'Ω' THEN 'resistance' WHEN 'W' THEN 'power' WHEN '°C' THEN 'temperature' WHEN 'Hz' THEN 'frequency' WHEN 's' THEN 'time' WHEN 'mm' THEN 'length' ELSE 'count' END,value,unit,expected,tolerance,instrument,conditions,verdict,confirmed,check_id,evidence_id,actor,created,created FROM measurements ORDER BY rowid;
DROP TABLE measurements;
ALTER TABLE measurements_v3 RENAME TO measurements;
CREATE INDEX measurements_project ON measurements(project_id, created);
CREATE TABLE proposals(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL, reason TEXT NOT NULL, source TEXT NOT NULL, author TEXT NOT NULL, actor TEXT NOT NULL, items TEXT NOT NULL, base_version INTEGER NOT NULL, decisions TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'open', created TEXT NOT NULL, closed TEXT);
CREATE INDEX proposals_project ON proposals(project_id, status, created);
CREATE TRIGGER proposals_fixed BEFORE UPDATE OF id,project_id,title,reason,source,author,actor,items,base_version,created ON proposals BEGIN SELECT RAISE(ABORT, 'a proposal cannot be changed'); END;
CREATE TABLE assembly_log(id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, step_id TEXT, step_title TEXT NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL, doc_version INTEGER NOT NULL, created TEXT NOT NULL);
CREATE INDEX assembly_project ON assembly_log(project_id, id);
CREATE TRIGGER assembly_fixed BEFORE UPDATE ON assembly_log BEGIN SELECT RAISE(ABORT, 'the assembly log cannot be changed'); END;
CREATE TABLE edits(id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, label TEXT NOT NULL, actor TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE INDEX edits_project ON edits(project_id, id);
`,
  },
  {
    // Component research, owned parts and the record of what left this computer. Nothing that existed before is touched.
    name: 'component intelligence',
    sql: `
CREATE TABLE dossiers(id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', doc TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, part_id TEXT, project_id TEXT, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE part_history(id INTEGER PRIMARY KEY AUTOINCREMENT, part_id TEXT NOT NULL, doc TEXT NOT NULL, reason TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX part_history_part ON part_history(part_id, id);
CREATE TRIGGER part_history_fixed BEFORE UPDATE ON part_history BEGIN SELECT RAISE(ABORT, 'the history of a part cannot be changed'); END;
CREATE TRIGGER part_history_kept BEFORE DELETE ON part_history BEGIN SELECT RAISE(ABORT, 'the history of a part cannot be deleted'); END;
CREATE TABLE owned(id TEXT PRIMARY KEY, doc TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE owned_log(id INTEGER PRIMARY KEY AUTOINCREMENT, owned_id TEXT NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL, created TEXT NOT NULL);
CREATE INDEX owned_log_item ON owned_log(owned_id, id);
CREATE TABLE net_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, host TEXT NOT NULL, path TEXT NOT NULL, purpose TEXT NOT NULL, status INTEGER, bytes INTEGER NOT NULL, problem TEXT);
`,
  },
  {
    // Which proposal an edit came from, so that undoing the edit also opens the proposal again.
    name: 'edits know their proposal',
    sql: 'ALTER TABLE edits ADD COLUMN proposal TEXT;',
  },
  {
    // Conversations, the plans that ran for them, and what the owner wants remembered about a project. All of it can be deleted, so none of it is copied into the event log.
    name: 'conversations and workflows',
    sql: `
CREATE TABLE threads(id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL, state TEXT NOT NULL DEFAULT '{}', created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX threads_project ON threads(project_id, updated);
CREATE TABLE messages(id TEXT PRIMARY KEY, thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE, role TEXT NOT NULL, text TEXT NOT NULL, blocks TEXT NOT NULL DEFAULT '[]', run_id TEXT, doc_version INTEGER, created TEXT NOT NULL);
CREATE INDEX messages_thread ON messages(thread_id, created);
CREATE TABLE runs(id TEXT PRIMARY KEY, thread_id TEXT REFERENCES threads(id) ON DELETE CASCADE, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, goal TEXT NOT NULL, status TEXT NOT NULL, says TEXT NOT NULL DEFAULT '', steps TEXT NOT NULL, doc_version INTEGER, pid INTEGER NOT NULL, created TEXT NOT NULL, finished TEXT);
CREATE INDEX runs_thread ON runs(thread_id, created);
CREATE TABLE drafts(id TEXT PRIMARY KEY, thread_id TEXT REFERENCES threads(id) ON DELETE CASCADE, name TEXT NOT NULL, doc TEXT NOT NULL, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, created TEXT NOT NULL);
CREATE TABLE memory(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, origin TEXT NOT NULL, about TEXT, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX memory_project ON memory(project_id, kind, created);
ALTER TABLE proposals ADD COLUMN basis TEXT;
`,
  },
  {
    // How often a model was asked, for what and how long it took. Numbers only.
    name: 'use of providers',
    sql: 'CREATE TABLE provider_use(day TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, purpose TEXT NOT NULL, calls INTEGER NOT NULL, failed INTEGER NOT NULL, tokens_in INTEGER NOT NULL, tokens_out INTEGER NOT NULL, ms INTEGER NOT NULL, PRIMARY KEY(day,provider,model,purpose));',
  },
  {
    // Work that one provider does for one project, with its permissions, its limits and what happened.
    name: 'sessions',
    sql: `
CREATE TABLE sessions(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, thread_id TEXT REFERENCES threads(id) ON DELETE SET NULL, provider TEXT NOT NULL, model TEXT, title TEXT NOT NULL, request TEXT NOT NULL, scope TEXT NOT NULL, budget TEXT NOT NULL, state TEXT NOT NULL, says TEXT NOT NULL, base_version INTEGER NOT NULL, seen_version INTEGER, client TEXT, question TEXT, result TEXT, code TEXT UNIQUE, pid INTEGER NOT NULL, held INTEGER NOT NULL DEFAULT 0, left_ms INTEGER, used_calls INTEGER NOT NULL DEFAULT 0, used_steps INTEGER NOT NULL DEFAULT 0, used_retries INTEGER NOT NULL DEFAULT 0, used_research INTEGER NOT NULL DEFAULT 0, used_context INTEGER NOT NULL DEFAULT 0, used_artifacts INTEGER NOT NULL DEFAULT 0, used_proposals INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, started TEXT, until TEXT, finished TEXT);
CREATE INDEX sessions_project ON sessions(project_id, state, created);
CREATE TRIGGER sessions_fixed BEFORE UPDATE OF id,project_id,provider,request,scope,budget,base_version,created ON sessions BEGIN SELECT RAISE(ABORT, 'the terms of a session cannot be changed'); END;
CREATE TABLE session_log(seq INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, at TEXT NOT NULL, kind TEXT NOT NULL, tool TEXT, ok INTEGER NOT NULL, text TEXT NOT NULL, ref TEXT, ms INTEGER);
CREATE INDEX session_log_session ON session_log(session_id, seq);
ALTER TABLE proposals ADD COLUMN session TEXT;
`,
  },
  {
    name: 'who reads a conversation',
    // Who reads the messages of one conversation. Empty means the general setting.
    sql: 'ALTER TABLE threads ADD COLUMN mind TEXT;',
  },
  {
    // Quotes from documents that AI programs handed in. They count for nothing until the source was opened, and for no value until the owner has reviewed it.
    name: 'finds of AI programs',
    sql: `
CREATE TABLE findings(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL, provider TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL, quote TEXT NOT NULL, property TEXT, retrieved TEXT NOT NULL, state TEXT NOT NULL, says TEXT NOT NULL, value TEXT, origin TEXT, checked TEXT, dossier_id TEXT, created TEXT NOT NULL);
CREATE INDEX findings_project ON findings(project_id, created);
CREATE TRIGGER findings_fixed BEFORE UPDATE OF id,project_id,provider,name,url,title,quote,property,retrieved,created ON findings BEGIN SELECT RAISE(ABORT, 'what was handed in cannot be changed'); END;
`,
  },
  {
    // Who a job was done for and with which tool, so that an engineer can say so.
    name: 'jobs know who asked',
    sql: 'ALTER TABLE tasks ADD COLUMN provider TEXT; ALTER TABLE tasks ADD COLUMN session TEXT; ALTER TABLE tasks ADD COLUMN tool TEXT;',
  },
  {
    // A program can take back what it has proposed, hand in another version of it, and build on what still waits. The items themselves never change, and what is taken back stays in the history.
    name: 'proposals that build on others or are taken back',
    sql: `
ALTER TABLE proposals ADD COLUMN builds_on TEXT; ALTER TABLE proposals ADD COLUMN replaces TEXT; ALTER TABLE proposals ADD COLUMN holder TEXT; ALTER TABLE proposals ADD COLUMN withdrawn TEXT; ALTER TABLE proposals ADD COLUMN withdrawn_why TEXT; ALTER TABLE proposals ADD COLUMN replaced_by TEXT;
CREATE TRIGGER proposals_links_fixed BEFORE UPDATE OF builds_on,replaces ON proposals BEGIN SELECT RAISE(ABORT, 'a proposal cannot be changed'); END;
CREATE TRIGGER proposals_holder_fixed BEFORE UPDATE OF holder ON proposals WHEN OLD.holder IS NOT NULL BEGIN SELECT RAISE(ABORT, 'whose proposal it is cannot be changed'); END;
CREATE TRIGGER proposals_session_fixed BEFORE UPDATE OF session ON proposals WHEN OLD.session IS NOT NULL AND NEW.session IS NOT OLD.session BEGIN SELECT RAISE(ABORT, 'whose proposal it is cannot be changed'); END;
CREATE TRIGGER proposals_replaced_taken_back BEFORE UPDATE OF replaced_by ON proposals WHEN NEW.replaced_by IS NOT NULL AND NEW.withdrawn IS NULL BEGIN SELECT RAISE(ABORT, 'only what was taken back can be replaced'); END;
CREATE TRIGGER proposals_withdrawn_fixed BEFORE UPDATE OF withdrawn,withdrawn_why,replaced_by ON proposals WHEN OLD.withdrawn IS NOT NULL BEGIN SELECT RAISE(ABORT, 'what was taken back stays taken back'); END;
`,
  },
];

export class Db {
  raw: DatabaseSync;
  private depth = 0;
  constructor(file: string) {
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA busy_timeout=5000'); /* SQLite does not wait in every case while a new file is set up by several programs at once, so that is tried again for a moment. */ const from = performance.now(); for (;;) try { this.raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL; PRAGMA secure_delete=ON;'); break; } catch (e) { /* One try can wait for five seconds by itself, so the time counts and not the number. */ if (performance.now() - from > 2000 || !/locked|busy/i.test((e as Error).message)) { this.raw.close(); throw e; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
  }
  all<T>(sql: string, ...p: SQLInputValue[]): T[] { return this.raw.prepare(sql).all(...p) as T[]; }
  get<T>(sql: string, ...p: SQLInputValue[]): T | undefined { return this.raw.prepare(sql).get(...p) as T | undefined; }
  run(sql: string, ...p: SQLInputValue[]) { return this.raw.prepare(sql).run(...p); }
  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.raw.exec('BEGIN IMMEDIATE'); this.depth++;
    try { const r = fn(); this.raw.exec('COMMIT'); return r; } catch (e) { /* SQLite has rolled back by itself after some errors. The first error is the one that says what happened. */ if (this.raw.isTransaction) this.raw.exec('ROLLBACK'); throw e; } finally { this.depth--; }
  }
  /** What was deleted also leaves the file that SQLite writes beside the database. Without this, the words could be read there for a while. */
  settle(tries = 20) {
    if (this.depth) return; clearTimeout(this.later); let busy = true;
    // Another program may be reading right now. Nobody waits for it: it is tried again a little later.
    try { this.raw.exec('PRAGMA busy_timeout=50'); busy = this.get<{ busy: number }>('PRAGMA wal_checkpoint(TRUNCATE)')?.busy !== 0; } catch { /* closed, or busy */ } finally { try { this.raw.exec('PRAGMA busy_timeout=5000'); } catch { /* closed */ } }
    if (busy && tries > 0 && this.raw.isOpen) { this.later = setTimeout(() => this.settle(tries - 1), 3000); this.later.unref(); }
  }
  private later: NodeJS.Timeout | undefined;
  close() { clearTimeout(this.later); this.raw.close(); }
}

/** What ANALYZE writes, word for word. Anything else under these names is not SQLite's own. */
const STATS: Record<string, string> = { sqlite_stat1: 'CREATE TABLE sqlite_stat1(tbl,idx,stat)', sqlite_stat4: 'CREATE TABLE sqlite_stat4(tbl,idx,neq,nlt,ndlt,sample)' };
/** Every table, index, trigger and view, as one line each. Two databases of the same version have the same lines. */
export const layoutOf = (db: DatabaseSync): string[] => (db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as { type: string; name: string; tbl_name: string; sql: string | null }[]).filter((r) => !(r.type === 'table' && r.sql === STATS[r.name] && r.tbl_name === r.name)).map((r) => JSON.stringify([r.type, r.name, r.tbl_name, (r.sql ?? '').replace(/\s+/g, ' ').trim()])).sort();

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
/** A copy from one consistent moment, checked before it gets its name. An earlier copy is never overwritten. */
function keepCopy(file: string, to: number, have: number) {
  // Copies that a start without space left behind. Only those whose program is gone.
  for (const n of readdirSync(dirname(file))) { const pid = Number(new RegExp(`^${basename(file).replace('.', '\\.')}\\.copy-(\\d+)(?:-journal|-wal|-shm)?$`).exec(n)?.[1]); if (pid && pid !== process.pid && !alive(pid)) rmSync(join(dirname(file), n), { force: true }); }
  const part = `${file}.copy-${process.pid}`; const drop = () => { for (const x of ['', '-journal', '-wal', '-shm']) rmSync(part + x, { force: true }); }; drop(); try { const db = new DatabaseSync(file, { readOnly: true }); try { db.exec('PRAGMA busy_timeout=5000'); db.prepare('VACUUM INTO ?').run(part); } finally { db.close(); }
  const c = new DatabaseSync(part, { readOnly: true }); let v: number; let ok: boolean; try { v = (c.prepare('PRAGMA user_version').get() as { user_version: number }).user_version; ok = (c.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check === 'ok'; } finally { c.close(); }
  // Another process has brought it forward in the meantime, and made its own copy before that.
  if (v !== have) return; if (!ok) throw new Error('The safety copy of the database is damaged, so it was not upgraded.');
  chmodSync(part, 0o600); let name = `${file}.before-v${to}`; for (let i = 2; existsSync(name); i++) name = `${file}.before-v${to}-${i}`; renameSync(part, name); } finally { drop(); }
}

/** Copies the rows of a database that somebody else may have made into a new one that ALCHEMAX makes itself. Tables are read row by row and never through an index, which could tell another story than its table. */
export function rebuild(from: string, to: string, version: number): void {
  const src = new DatabaseSync(from, { readOnly: true }); const out = new DatabaseSync(to); try {
    if ((src.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check !== 'ok') throw new Error('damaged');
    out.exec('PRAGMA foreign_keys=OFF'); for (const m of MIGRATIONS.slice(0, version)) out.exec(m.sql); const tables = (out.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all() as { name: string }[]).map((t) => t.name);
    out.exec('BEGIN'); for (const t of tables) { out.exec(`DELETE FROM "${t}"`); const cols = (out.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map((c) => `"${c.name}"`); const put = out.prepare(`INSERT INTO "${t}"(rowid,${cols.join(',')}) VALUES(${['?', ...cols.map(() => '?')].join(',')})`); const all = src.prepare(`SELECT rowid AS "rowid ",${cols.join(',')} FROM "${t}" NOT INDEXED ORDER BY rowid`); all.setReadBigInts(true); for (const r of all.iterate() as Iterable<Record<string, SQLInputValue>>) { const v = Object.values(r); if (typeof v[0] === 'bigint' && (v[0] < 0n || v[0] > 1_000_000_000_000n)) throw new Error('row numbers'); put.run(...v); } }
    // A number that was used once is not used again, but nobody can set the counter to its end.
    for (const q of src.prepare('SELECT name, seq FROM sqlite_sequence').all() as { name: string; seq: unknown }[]) if (tables.includes(q.name) && Number.isInteger(q.seq) && (q.seq as number) > 0 && (q.seq as number) <= 1_000_000_000_000) { if (!out.prepare('UPDATE sqlite_sequence SET seq=max(seq, ?) WHERE name=?').run(q.seq as number, q.name).changes) out.prepare('INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)').run(q.name, q.seq as number); }
    out.exec('COMMIT'); if (out.prepare('PRAGMA foreign_key_check').all().length) throw new Error('rows without their project'); out.exec(`PRAGMA user_version=${version}`); if ((out.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check !== 'ok') throw new Error('damaged');
  } finally { src.close(); out.close(); }
}

export function openDb(dir: string, migrations = MIGRATIONS): Db {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, 'alchemax.db');
  const existed = existsSync(file);
  const db = new Db(file);
  chmodSync(file, 0o600);
  const version = () => db.get<{ user_version: number }>('PRAGMA user_version')!.user_version;
  const have = version();
  if (have > migrations.length) { db.close(); throw new Error(`This data was written by a newer ALCHEMAX (schema ${have}, this version knows ${migrations.length}). Update ALCHEMAX to open it.`); }
  if (have < migrations.length) {
    if (existed && have > 0) try { keepCopy(file, migrations.length, have); } catch (e) { db.close(); throw e; }
    db.tx(() => {
      // Read again inside the lock: another process may have migrated first.
      for (let v = version(); v < migrations.length; v++) { db.raw.exec(migrations[v]!.sql); db.raw.exec(`PRAGMA user_version=${v + 1}`); }
    });
  }
  return db;
}
