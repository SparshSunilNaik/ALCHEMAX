// One record that cannot be read never takes the others along. It is left out, it is named, and it stays in the database as it is.
import { UserError } from './files.ts';

/** What could not be read, by table and id, in words for the owner. It belongs to one database. */
const found = new WeakMap<object, Map<string, string>>();
const note = (db: object, key: string, what: string | null) => { let m = found.get(db); if (!m) found.set(db, m = new Map()); if (what === null) m.delete(key); else if (!m.has(key)) { m.set(key, what); console.error(`${what} is damaged and was left out.`); } };
export const damaged = (db: object): string[] => [...(found.get(db)?.values() ?? [])].slice(0, 50);
/** All rows that can be read. */
export function sound<R extends object, T>(db: object, rows: R[], read: (r: R) => T, name: (r: R) => [table: string, id: string, what: string]): T[] {
  return rows.flatMap((r) => { const [table, id, what] = name(r); try { const x = read(r); note(db, `${table} ${id}`, null); return [x]; } catch { note(db, `${table} ${id}`, what); return []; } });
}
/** What an entry of the log says. One that is damaged says nothing. */
export const opened = (text: string): object => { try { const v = JSON.parse(text) as unknown; return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
/** One row that somebody asked for. */
export function readable<T>(read: () => T, what: string): T { try { return read(); } catch (e) { if (e instanceof UserError) throw e; throw new UserError(`${what} is damaged and cannot be read. Restore it from a backup.`, 500); } }
