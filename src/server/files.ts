import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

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
export function listFiles(root: string, skip: RegExp = /^$/): { path: string; bytes: number }[] {
  if (!existsSync(root)) return [];
  const out: { path: string; bytes: number }[] = [];
  const walk = (d: string, rel: string, depth: number) => {
    if (depth > 8) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith('.') || skip.test(r) || e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(join(d, e.name), r, depth + 1); else if (e.isFile()) out.push({ path: r, bytes: lstatSync(join(d, e.name)).size });
      if (out.length > 5000) return;
    }
  };
  walk(root, '', 0);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}
export const readInside = (root: string, rel: string) => { const f = inside(root, rel); if (!existsSync(f)) throw new UserError('That file does not exist', 404); return readFileSync(f); };
