import { createHash, randomUUID } from 'node:crypto';
import { constants, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

export class UserError extends Error {
  status: number; /** What a page needs to ask the owner about it. */ data: { stops?: unknown[] } | undefined;
  constructor(message: string, status = 400, data?: { stops?: unknown[] }) { super(message); this.status = status; this.data = data; }
}
export const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9_. +-]{0,79}$/;
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
/** Accepts a plain relative path. Rejects traversal, absolute paths, hidden files, odd characters and Windows device names. */
export function cleanRel(p: string): string {
  if (typeof p !== 'string' || p.length > 240 || p.includes('\\') || p.includes('\0')) throw new UserError('That file path is not allowed');
  const parts = p.split('/');
  if (!parts.length || parts.length > 8) throw new UserError('That file path is not allowed');
  for (const s of parts) if (!SEGMENT.test(s) || s.includes('..') || /[. ]$/.test(s) || DEVICE.test(s)) throw new UserError(`"${p.slice(0, 80)}" is not an allowed file path. Use letters, digits, dots and dashes.`);
  return parts.join('/');
}
/** Resolves inside root and refuses symlinks on the way, so a planted link cannot lead out. */
export function inside(root: string, rel: string): string {
  const base = realpathSync(root); const full = resolve(base, cleanRel(rel));
  if (full !== base && !full.startsWith(base + sep)) throw new UserError('That file path is outside the project');
  let cur = base;
  for (const s of relative(base, full).split(sep)) { cur = join(cur, s); if (!existsSync(cur)) { let link = false; try { link = lstatSync(cur).isSymbolicLink(); } catch { /* does not exist */ } if (link) throw new UserError('Links are not allowed in a project'); break; } if (lstatSync(cur).isSymbolicLink()) throw new UserError('Links are not allowed in a project'); }
  return full;
}
export function writeInside(root: string, rel: string, data: Buffer | string): string {
  const f = inside(root, rel);
  mkdirSync(dirname(f), { recursive: true });
  const tmp = join(dirname(f), `.tmp-${randomUUID()}`);
  try { writeFileSync(tmp, data, { flag: 'wx' }); renameSync(tmp, f); } catch (e) { rmSync(tmp, { force: true }); throw e; }
  return f;
}
/** Replaces a file only while it is still the one that was expected, and null expects that there is none. Says no instead of writing over anything else. */
export function placeInside(root: string, rel: string, data: Buffer | string, expected: string | null): boolean {
  const f = inside(root, rel); mkdirSync(dirname(f), { recursive: true }); const tmp = join(dirname(f), `.tmp-${randomUUID()}`);
  try {
    writeFileSync(tmp, data, { flag: 'wx' });
    if (expected !== null) { if (!existsSync(f) || sha256(readFileSync(f)) !== expected) return false; renameSync(tmp, f); return true; }
    /* A new name is taken only when it is free. Some drives know no links, so there the copy asks for the same. */ try { linkSync(tmp, f); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false; try { copyFileSync(tmp, f, constants.COPYFILE_EXCL); } catch (x) { if ((x as NodeJS.ErrnoException).code === 'EEXIST') return false; throw x; } } return true;
  } finally { rmSync(tmp, { force: true }); }
}
const seen = new Map<string, { at: string; sum: string }>();
/** Walks a folder. What cannot be looked at is named in `blind`, by path and by why: a link, a folder nobody may read, more than can be listed. A file or folder that goes away in the middle is simply not there. */
function walk(root: string, skip: RegExp, deepest: number, most: number, /** Hears of every file and folder that is skipped by its name. */ left?: (path: string) => void): { files: { path: string; bytes: number }[]; blind: { path: string; why: 'link' | 'locked' | 'many' | 'odd' }[] } {
  const files: { path: string; bytes: number }[] = []; const blind: { path: string; why: 'link' | 'locked' | 'many' | 'odd' }[] = []; const gone = (e: unknown) => ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '');
  const into = (d: string, rel: string, depth: number): boolean => {
    let l; try { l = readdirSync(d, { withFileTypes: true }); } catch (e) { if (!gone(e)) blind.push({ path: rel || '.', why: 'locked' }); return true; }
    for (const e of l) {
      const r = rel ? `${rel}/${e.name}` : e.name; if (e.name.startsWith('.') || skip.test(r)) { left?.(r); continue; } if (files.length >= most) { blind.push({ path: rel || '.', why: 'many' }); return false; }
      if (e.isSymbolicLink()) blind.push({ path: r, why: 'link' }); else if (e.isDirectory()) { if (depth >= deepest) blind.push({ path: r, why: 'many' }); else if (!into(join(d, e.name), r, depth + 1)) return false; }
      else if (e.isFile()) { try { files.push({ path: r, bytes: lstatSync(join(d, e.name)).size }); } catch (x) { if (!gone(x)) blind.push({ path: r, why: 'locked' }); } } else blind.push({ path: r, why: 'odd' });
    } return true;
  };
  /* The folder itself may be a link that the owner set. What is behind it is seen all the same. */ into(root, '', 0);
  return { files: files.sort((a, b) => a.path.localeCompare(b.path)), blind };
}
/** Path and checksum of every file below a folder, however deep. A file that did not change is not read twice. What nobody can compare gets a value that begins with a question mark and never counts as the same. */
export function fingerprints(root: string, skip: RegExp): Record<string, string> {
  const { files, blind } = walk(root, skip, 60, 5000); const out: Record<string, string> = Object.fromEntries(blind.map((b) => [b.path, `?${b.why}`])); if (seen.size > 20_000) seen.clear();
  for (const { path } of files) { const f = join(root, path); try { const s = lstatSync(f, { bigint: true }); const at = `${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}`; let e = seen.get(f); /* Two writes in the same tick of the clock look alike, so a file that is this young is always read. */ if (!e || e.at !== at || Date.now() - Number(s.ctimeNs / 1_000_000n) < 2000) { e = { at, sum: sha256(readFileSync(f)) }; seen.set(f, e); } out[path] = e.sum; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') out[path] = '?locked'; } }
  return out;
}
/** The file below a folder that was written, renamed or put there last, and when. The clock of the drive says it, which nobody sets by hand, unlike the date that a program shows. A file that is gone leaves no trace here. */
export function lastTouched(root: string, skip: RegExp): { path: string; at: string } | null { let last: { path: string; at: number } | null = null; for (const { path } of walk(root, skip, 60, 5000).files) try { const at = lstatSync(join(root, path)).ctimeMs; if (!last || at > last.at) last = { path, at }; } catch { /* it is gone again */ } return last && { path: last.path, at: new Date(last.at).toISOString() }; }
/** The files below a folder, and everything beside them that is not in the list, with the reason. */
export function survey(root: string, skip: RegExp, most: number): { files: { path: string; bytes: number }[]; left: { path: string; why: string }[] } {
  const left: { path: string; why: string }[] = []; const { files, blind } = walk(root, skip, 60, most, (path) => { left.push({ path, why: basename(path).startsWith('.') ? 'hidden' : 'made by a build tool' }); }); const WHY = { link: 'a link', locked: 'cannot be read', many: 'too many files or folders', odd: 'not an ordinary file' };
  const ok = files.filter((f) => { try { cleanRel(f.path); return true; } catch { left.push({ path: f.path, why: 'its path is too long or too deep, or has a sign that not every computer allows' }); return false; } }); return { files: ok, left: [...blind.map((b) => ({ path: b.path, why: WHY[b.why] })), ...left] };
}
/** The files below a folder, without links. A folder that cannot be read is an error, because a list that leaves it out would pass for complete. */
export function listFiles(root: string, skip: RegExp = /^$/): { path: string; bytes: number }[] { const { files, blind } = walk(root, skip, 8, 5001); const no = blind.find((b) => b.why === 'locked'); if (no) throw new UserError(`${no.path === '.' ? basename(root) : no.path} cannot be read. Look at who may open it, or move it out of the project.`); return files; }
export const readInside = (root: string, rel: string) => { const f = inside(root, rel); if (!existsSync(f)) throw new UserError('That file does not exist', 404); return readFileSync(f); };
