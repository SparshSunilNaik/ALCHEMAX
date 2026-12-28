// Files cannot take part in a change of the database. So what is about to be written, and what was there before, is put down first. When the program dies in between, the next start reads it and makes both sides agree again.
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { inside, placeInside, sha256 } from './files.ts';

const Slip = z.object({ v: z.literal(1), pid: z.number().int(), project: z.string().max(60), proposal: z.string().max(60), items: z.array(z.string().max(60)).min(1).max(200), files: z.array(z.object({ path: z.string().min(1).max(400), before: z.string().nullable(), text: z.string() }).strict()).min(1).max(200) }).strict();
export type Slip = z.infer<typeof Slip>;
const folder = (dataDir: string) => join(dataDir, 'pending');
/** Durable before anything else happens. A slip that is only half written has another name and is never read. */
export function note(dataDir: string, slip: Omit<Slip, 'v' | 'pid'>): () => void {
  const dir = folder(dataDir); mkdirSync(dir, { recursive: true, mode: 0o700 }); const name = join(dir, randomUUID()); const fd = openSync(`${name}.part`, 'wx', 0o600);
  try { writeFileSync(fd, JSON.stringify({ v: 1, pid: process.pid, ...slip })); fsyncSync(fd); } catch (e) { closeSync(fd); rmSync(`${name}.part`, { force: true }); throw e; }
  closeSync(fd); renameSync(`${name}.part`, `${name}.json`); return () => rmSync(`${name}.json`, { force: true });
}
const alive = (pid: number) => { if (pid === process.pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
export type Settled = { path: string; project: string; how: 'written' | 'taken back' | 'left alone' | 'set aside' };
/** Finishes or takes back what a program that is gone left behind. A file that somebody changed since is not touched, and is named. One slip that cannot be settled is set aside and never keeps the program from starting. */
export function settlePending(dataDir: string, o: { root: (project: string) => string | null; /** What became of these items, and null when no proposal of this project asked for exactly these files. */ accepted: (slip: Slip) => boolean | null }): Settled[] {
  const dir = folder(dataDir); if (!existsSync(dir)) return []; const out: Settled[] = []; let names: string[]; try { names = readdirSync(dir); } catch { return []; }
  for (const f of names) {
    const m = /^([\w-]+)\.(?:json|(\d+)\.taken)$/.exec(f); if (!m || m[2] && alive(Number(m[2]))) continue; const full = join(dir, f); let slip: Slip; let written: number;
    try { written = statSync(full).mtimeMs; slip = Slip.parse(JSON.parse(readFileSync(full, 'utf8'))); } catch { /* Nobody can say what it meant. It is kept for a person to look at. When it is gone, another start has it. */ aside(full); continue; }
    /* Deciding takes moments. After some minutes the number of the program belongs to another one. */ if (alive(slip.pid) && Date.now() - written < 300_000) continue;
    /* Nobody can tell yet what became of it. The note stays, and the next start looks again. */ let root: string | null; try { root = o.root(slip.project); } catch { out.push({ path: slip.files[0]!.path, project: slip.project, how: 'set aside' }); continue; }
    /* Two starts at once: whoever gives it the new name settles it. */ const mine = join(dir, `${m[1]}.${process.pid}.taken`); try { renameSync(full, mine); } catch { continue; }
    try {
      if (!root) { rmSync(mine, { force: true }); continue; } const done = o.accepted(slip); if (done === null) { out.push({ path: slip.files[0]!.path, project: slip.project, how: 'set aside' }); aside(mine); continue; }
      for (const x of slip.files) {
        const at = inside(root, x.path); const now = existsSync(at) ? sha256(readFileSync(at)) : null; const [old, neu] = [x.before === null ? null : sha256(Buffer.from(x.before, 'base64')), sha256(Buffer.from(x.text))]; const [want, other] = done ? [neu, old] : [old, neu];
        if (now === want) continue; /* The files are written before the change counts. So when it counts and the place was touched since, somebody deleted the file or put the old one back, and wanted it so. */ if (now !== other || done && touched(at) > written) { out.push({ path: x.path, project: slip.project, how: 'left alone' }); continue; }
        /* It may be saved in this very moment, so it is only replaced while it is still what was just read. */ const put = (data: Buffer | string) => { const ok = placeInside(root, x.path, data, now); out.push({ path: x.path, project: slip.project, how: !ok ? 'left alone' : done ? 'written' : 'taken back' }); };
        if (done) put(x.text); else if (x.before === null) { /* Nothing is ever deleted here. */ const keep = join(dir, 'kept'); mkdirSync(keep, { recursive: true, mode: 0o700 }); const copy = join(keep, `${m[1]}-${x.path.replace(/[^\w.-]+/g, '_').slice(-120)}`); writeFileSync(copy, readFileSync(at), { mode: 0o600 }); rmSync(at, { force: true }); out.push({ path: x.path, project: slip.project, how: 'taken back' }); } else put(Buffer.from(x.before, 'base64'));
      }
      rmSync(mine, { force: true });
    } catch { /* The folder is read-only, a path became a link, the disk is full. The rest of the program works all the same. */ out.push({ path: slip.files[0]!.path, project: slip.project, how: 'set aside' }); aside(mine); }
  }
  return out;
}
/** When this place was touched last. A file that is gone leaves its trace in the folder it was in, or in the one above when that is gone too. A file that is put back with its old date has a new one all the same, which nobody sets by hand. */
const touched = (at: string): number => { for (let d = at; ; d = dirname(d)) { try { const s = statSync(d); return Math.max(s.mtimeMs, s.ctimeMs); } catch { if (dirname(d) === d) return Infinity; } } };
const aside = (full: string) => { try { renameSync(full, `${full}.unread`); } catch { /* it is gone, or nobody may write here */ } };
