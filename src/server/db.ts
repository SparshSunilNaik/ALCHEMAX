import { chmodSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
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
];

export class Db {
  raw: DatabaseSync;
  private depth = 0;
  constructor(file: string) {
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA synchronous=NORMAL;');
  }
  all<T>(sql: string, ...p: SQLInputValue[]): T[] { return this.raw.prepare(sql).all(...p) as T[]; }
  get<T>(sql: string, ...p: SQLInputValue[]): T | undefined { return this.raw.prepare(sql).get(...p) as T | undefined; }
  run(sql: string, ...p: SQLInputValue[]) { return this.raw.prepare(sql).run(...p); }
  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.raw.exec('BEGIN IMMEDIATE'); this.depth++;
    try { const r = fn(); this.raw.exec('COMMIT'); return r; } catch (e) { this.raw.exec('ROLLBACK'); throw e; } finally { this.depth--; }
  }
  close() { this.raw.close(); }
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
    if (existed && have > 0) { db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)'); copyFileSync(file, `${file}.before-v${migrations.length}`); }
    db.tx(() => {
      // Read again inside the lock: another process may have migrated first.
      for (let v = version(); v < migrations.length; v++) { db.raw.exec(migrations[v]!.sql); db.raw.exec(`PRAGMA user_version=${v + 1}`); }
    });
  }
  return db;
}
