// Files cannot take part in a change of the database. So what is about to be written, and what was there before, is put down first. When the program dies in between, the next start reads it and makes both sides agree again.
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { inside, sha256, writeInside } from './files.ts';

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
/** Finishes or takes back what a program that is gone left behind. A file that somebody changed since is not touched, and is named. */
export function settlePending(dataDir: string, o: { root: (project: string) => string | null; accepted: (project: string, proposal: string, items: string[]) => boolean }): { path: string; project: string; how: 'written' | 'taken back' | 'left alone' }[] {
  const dir = folder(dataDir); if (!existsSync(dir)) return []; const out: ReturnType<typeof settlePending> = [];
  for (const f of readdirSync(dir)) {
    const full = join(dir, f); if (!f.endsWith('.json')) continue; let slip: Slip; try { slip = Slip.parse(JSON.parse(readFileSync(full, 'utf8'))); } catch { /* Nobody can say what it meant. It is kept for a person to look at. */ renameSync(full, `${full}.unread`); continue; }
    /* Deciding takes moments. After some minutes the number of the program belongs to another one. */ if (alive(slip.pid) && Date.now() - statSync(full).mtimeMs < 300_000) continue; const root = o.root(slip.project); if (!root) { rmSync(full); continue; } const done = o.accepted(slip.project, slip.proposal, slip.items);
    for (const x of slip.files) {
      const at = inside(root, x.path); const now = existsSync(at) ? sha256(readFileSync(at)) : null; const [old, neu] = [x.before === null ? null : sha256(Buffer.from(x.before, 'base64')), sha256(Buffer.from(x.text))]; const [want, other] = done ? [neu, old] : [old, neu];
      if (now === want) continue; if (now !== other) { out.push({ path: x.path, project: slip.project, how: 'left alone' }); continue; }
      if (done) writeInside(root, x.path, x.text); else if (x.before === null) rmSync(at, { force: true }); else writeInside(root, x.path, Buffer.from(x.before, 'base64')); out.push({ path: x.path, project: slip.project, how: done ? 'written' : 'taken back' });
    }
    rmSync(full);
  }
  return out;
}
