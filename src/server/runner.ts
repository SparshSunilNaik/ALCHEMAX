import { execFile, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statfsSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { UserError } from './files.ts';

export interface RunResult { code: number | null; stdout: string; stderr: string; ms: number; ended: 'exit' | 'timeout' | 'cancelled' | 'output-limit' | 'memory' | 'disk' | 'spawn-error' }
export interface RunOptions { cwd: string; timeoutMs: number; maxOutput?: number; /** Stop the program when it and everything it started hold more memory than this together. Every run has a limit. Looked at several times a second, not on Windows. */ maxMemMb?: number; /** The same for what a confined program writes into its folder, with files that have no name any more. */ maxDiskMb?: number; /** The program may not start others, so nothing of it can outlive its time. Only with a sandbox. */ alone?: boolean; signal?: AbortSignal | undefined; /** Hears the number of the process as soon as it runs. */ started?: (pid: number) => void; stdin?: string | Buffer; env?: Record<string, string>; /** More folders a confined program may read, for example a compiler inside the home folder. */ readable?: string[]; /** Confine on macOS: only system folders and this one can be read, only this one can be written, no network, no other programs' processes. */ sandboxDir?: string }

const SANDBOX = '/usr/bin/sandbox-exec';
/** Where macOS, Xcode and Homebrew keep programs and libraries. */
const SYSTEM = ['/usr', '/bin', '/sbin', '/System', '/Library', '/opt', '/Applications', '/private/etc', '/private/var/db', '/private/var/select'];
export const sandboxAvailable = () => process.platform === 'darwin' && existsSync(SANDBOX);
const quote = (s: string) => `"${s.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** What a program may hold when its caller names no limit, in MB. A build with several compilers side by side stays far below. */
const MEMORY = 6000; const DISK = 2000;
/** Bytes in a folder. Links are not followed. Nobody counts for ever: with more entries than this the answer is that it is too much, and never that the rest weighs nothing. */
const ENTRIES = 20_000;
function weight(dir: string): number { let sum = 0; let left = ENTRIES; const walk = (d: string) => { let l; try { l = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const x of l) { if (left-- <= 0) { sum = Infinity; return; } const f = join(d, x.name); if (x.isDirectory()) walk(f); else if (x.isFile()) try { sum += lstatSync(f).size; } catch { /* it is gone again */ } if (sum === Infinity) return; } }; walk(dir); return sum; }
/** Free bytes on the drive that holds this folder, or null when it does not say. */
const freeSpace = (dir: string): number | null => { try { const s = statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return null; } };

// Everything below looks at a running program from outside. It sees moments and not everything in between, so it stops an accident and slows down malice. It is no wall. The wall is the sandbox.
export interface Seen { pid: number; parent: number; group: number; uid: number; kb: number; since: string }
const PS = ['-axo', 'pid=,ppid=,pgid=,uid=,rss=,lstart=']; /* The answer names no time zone, and this program may run in another one than the computer. So both sides speak of the same one. */ const PLAIN = { LC_ALL: 'C', PATH: '/usr/bin:/bin', TZ: 'UTC' }; const began = (x: Seen) => Date.parse(`${x.since} UTC`);
const table = (text: string): Seen[] => text.split('\n').flatMap((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(l); return m ? [{ pid: Number(m[1]), parent: Number(m[2]), group: Number(m[3]), uid: Number(m[4]), kb: Number(m[5]), since: m[6]! }] : []; });
const ask = (file: string, args: string[]): Promise<string | null> => new Promise((res) => { execFile(file, args, { timeout: 2000, maxBuffer: 8_000_000, env: PLAIN }, (e, text) => res(e && !text ? null : text)); });
/** Which of these programs carry the mark of this run in their surroundings, and which only work in the folder that was made for it. macOS does not show the surroundings of its own programs, so there the folder is a hint. */
async function marked(pids: number[], mark: string, home: string): Promise<{ sure: number[]; near: number[] }> {
  if (!pids.length) return { sure: [], near: [] }; const at = (d: string) => d === home || d.startsWith(`${home}/`);
  if (process.platform === 'linux') return { sure: pids.filter((p) => { try { return readFileSync(`/proc/${p}/environ`, 'latin1').includes(mark); } catch { /* it is gone, or not ours */ return false; } }), near: pids.filter((p) => { try { return at(readlinkSync(`/proc/${p}/cwd`)); } catch { return false; } }) };
  const [text, dirs] = await Promise.all([ask('/bin/ps', ['-Eww', '-o', 'pid=,command=', '-p', pids.join()]), ask('/usr/sbin/lsof', ['-nP', '-a', '-p', pids.join(), '-d', 'cwd', '-F', 'n'])]); const sure = (text ?? '').split('\n').flatMap((l) => { const p = /^\s*(\d+)\s/.exec(l); return p && l.includes(mark) ? [Number(p[1])] : []; });
  const near: number[] = []; let pid = 0; for (const l of (dirs ?? '').split('\n')) { if (l[0] === 'p') pid = Number(l.slice(1)); else if (l[0] === 'n' && at(l.slice(1))) near.push(pid); } return { sure, near };
}
/** Bytes in files that these programs hold open and that have no name any more. No folder lists them. */
async function nameless(pids: number[]): Promise<number> {
  const files = new Map<string, number>(); if (!pids.length) return 0;
  if (process.platform === 'linux') { for (const p of pids) { let l: string[]; try { l = readdirSync(`/proc/${p}/fd`); } catch { continue; } for (const n of l) try { const f = `/proc/${p}/fd/${n}`; if (!readlinkSync(f).endsWith(' (deleted)')) continue; const s = statSync(f); if (s.isFile()) files.set(`${s.dev} ${s.ino}`, s.size); } catch { /* closed again */ } } }
  else { let [dev, ino, type, bytes] = ['', '', '', 0]; const add = () => { if (type === 'REG') files.set(`${dev} ${ino}`, bytes); [dev, ino, type, bytes] = ['', '', '', 0]; }; for (const l of (await ask('/usr/sbin/lsof', ['-nP', '-a', '-p', pids.join(), '+L1', '-F', 'ftDis']) ?? '').split('\n')) { const v = l.slice(1); if (l[0] === 'f' || l[0] === 'p') add(); else if (l[0] === 't') type = v; else if (l[0] === 'D') dev = v; else if (l[0] === 'i') ino = v; else if (l[0] === 's') bytes = Number(v) || 0; } add(); }
  return [...files.values()].reduce((a, b) => a + b, 0);
}
/** Everything that came from one program: its group, its children and theirs, and what was seen as such before, also after it left the group or its parent ended. */
export class Kin {
  private known = new Map<number, string>(); private groups = new Set<number>(); private over = false; private looked = false; private strangers = new Map<number, string>(); private t0 = Date.now(); private first: number; private mark: string; private home: string | null;
  constructor(first: number, mark: string, home: string | null) { this.first = first; this.mark = mark; this.home = home; this.groups.add(first); }
  /** The program itself has ended. From here on its number may belong to somebody else. */
  ended() { this.over = true; }
  /** A number is only the same program when it also began at the same moment. A group is only the same one while somebody in it is known, because its number is used again as well. */
  find(all: Seen[]): Seen[] {
    const ours = (x: Seen) => this.known.get(x.pid) === x.since || x.pid === this.first && !this.over && !this.known.has(x.pid);
    for (const g of [...this.groups]) { const l = all.filter((x) => x.group === g); /* The own group, looked at for the first time after its leader ended: a number in use as a group is not given away. */ const fresh = g === this.first && !this.looked && !all.some((x) => x.pid === g && !ours(x)); if (!l.some(ours) && !(fresh && l.length)) this.groups.delete(g); } this.looked = true;
    const mine = new Set(all.filter((x) => ours(x) || this.groups.has(x.group)).map((x) => x.pid)); for (let more = true; more; ) { more = false; for (const x of all) if (!mine.has(x.pid) && mine.has(x.parent)) { mine.add(x.pid); more = true; } }
    mine.delete(process.pid); const l = all.filter((x) => mine.has(x.pid)); for (const x of l) { this.known.set(x.pid, x.since); if (mine.has(x.group)) this.groups.add(x.group); } return l;
  }
  /** Looks again. A program that left between two looks is still found when it kept the mark it was started with, or still works in the folder of this run. Null when the list could not be read. */
  async look(): Promise<Seen[] | null> {
    const text = await ask('/bin/ps', PS); if (text === null) return null; const all = table(text); const mine = this.find(all); const has = new Set(mine.map((x) => x.pid)); const me = process.getuid?.();
    /* Only for a confined run. An ordinary program may open a browser for the owner, and that inherits the mark and has to stay. */ if (!this.home) return mine; const fresh = all.filter((x) => !has.has(x.pid) && x.pid !== process.pid && x.uid === me && this.strangers.get(x.pid) !== x.since && !(began(x) < this.t0 - 2000)); for (const x of fresh) this.strangers.set(x.pid, x.since);
    const m = await marked(fresh.map((x) => x.pid), this.mark, this.home); /* Somebody may look into that folder while the run is going on. Only a program whose parent is gone, as after a double start, counts for the folder alone. The others are looked at again, because their parent may still go. */ const more = new Set(m.sure); for (const x of fresh) if (m.near.includes(x.pid) && !more.has(x.pid)) { if (x.parent <= 1) more.add(x.pid); else this.strangers.delete(x.pid); } if (!more.size) return mine; for (const x of all) if (more.has(x.pid)) this.known.set(x.pid, x.since); return this.find(all);
  }
  /** Remembers who belongs to it while the parents are still there. It waits, because the next step ends them. */
  remember() { try { this.find(table(execFileSync('/bin/ps', PS, { timeout: 2000, maxBuffer: 8_000_000, env: PLAIN, encoding: 'utf8' }))); } catch { /* then what was seen before has to do */ } }
  /** Ends whatever is left. What starts another one while it is being ended is met in the next round. */
  async end() { for (let i = 0; i < 4; i++) { const l = (await this.look())?.filter((x) => x.pid !== this.first) ?? []; if (!l.length) return; for (const x of l) try { process.kill(x.pid, 'SIGKILL'); } catch { /* it is gone */ } } }
}
/** Reads what a program wrote. Its size is looked at first, and a link is not followed. */
export function readMade(file: string, max = 60_000_000): Buffer { const s = lstatSync(file); if (!s.isFile()) throw new UserError(`${basename(file)} is not an ordinary file, so it was not read.`); if (s.size > max) throw new UserError(`${basename(file)} is larger than ${Math.round(max / 1e6)} MB, so it was not read.`); return readFileSync(file); }

/** Runs one program without a shell. Callers pass an absolute path from the tool registry and arguments they built themselves. */
export function run(file: string, args: string[], o: RunOptions): Promise<RunResult> {
  const max = o.maxOutput ?? 1_000_000; const t0 = Date.now();
  let cmd = file; let argv = args;
  if (o.sandboxDir && sandboxAvailable()) {
    const work = quote(realpathSync(o.sandboxDir));
    // Everything that is not named here is refused: network, system services, other temporary folders, other disks, other processes.
    const read = [...SYSTEM.filter((d) => existsSync(d)), ...(o.readable ?? [])].map((d) => `(subpath ${quote(realpathSync(d))})`).concat(existsSync(file) ? [`(literal ${quote(realpathSync(file))})`] : []).join(' ');
    const profile = `(version 1)(deny default)${o.alone ? '' : '(allow process-fork)'}(allow process-exec* ${read} (subpath ${work}))(allow signal (target same-sandbox))(allow process-info* (target same-sandbox))(allow sysctl-read)(allow file-read-metadata)(allow file-read* (literal "/") ${read} (subpath ${work}) (subpath "/dev/fd") (literal "/dev/null") (literal "/dev/zero") (literal "/dev/random") (literal "/dev/urandom"))(allow file-write* (subpath ${work}) (literal "/dev/null"))`;
    argv = ['-p', profile, file, ...args]; cmd = SANDBOX;
  }
  return new Promise((resolve) => {
    if (o.signal?.aborted) return resolve({ code: null, stdout: '', stderr: '', ms: 0, ended: 'cancelled' });
    const env: Record<string, string> = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: homedir(), TMPDIR: tmpdir(), LANG: 'en_US.UTF-8', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? '', PATHEXT: process.env.PATHEXT ?? '' } : {}), ...o.env, ALCHEMAX_RUN: randomUUID() };
    const posix = process.platform !== 'win32';
    const child = spawn(cmd, argv, { cwd: o.cwd, env, shell: false, detached: posix, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let ended: RunResult['ended'] = 'exit'; let size = 0; const out: Buffer[] = []; const err: Buffer[] = []; let done = false; const kin = posix && child.pid ? new Kin(child.pid, `ALCHEMAX_RUN=${env.ALCHEMAX_RUN!}`, /* A folder that nobody else works in. */ o.sandboxDir ? realpathSync(o.sandboxDir) : null) : null;
    const kill = (why: RunResult['ended']) => {
      if (ended !== 'exit') return;
      ended = why; /* One that may start nothing has nobody to look for. */ if (!(o.alone && o.sandboxDir && sandboxAvailable())) kin?.remember();
      // The whole process group, so compilers started by a build tool die too.
      try { if (posix && child.pid) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { /* already gone */ }
    };
    const timer = setTimeout(() => kill('timeout'), o.timeoutMs); try { if (child.pid) o.started?.(child.pid); } catch (e) { err.push(Buffer.from((e instanceof Error && e.message) || 'The start could not be noted')); kill('spawn-error'); } let asking = false;
    const most = o.maxMemMb ?? MEMORY; const room = (o.maxDiskMb ?? DISK) * 1e6; const free = o.sandboxDir ? freeSpace(o.sandboxDir) : null; let looks = 0;
    const scale = kin ? setInterval(() => {
      if (asking || done) return; asking = true; const disk = o.sandboxDir && looks++ % 4 === 0 ? o.sandboxDir : null;
      void (async () => {
        const l = await kin.look(); if (done) return; if (l && l.reduce((n, x) => n + x.kb, 0) / 1024 > most) return kill('memory'); if (!disk) return;
        const named = weight(disk); if (named > room || named + await nameless((l ?? []).map((x) => x.pid)) > room) return kill('disk');
        /* The last net. Other programs use the drive too, so they get at least two gigabytes, unless it is nearly full. */ const now = freeSpace(disk); if (free !== null && now !== null && free - now > room && (now < 1e9 || free - now > room + Math.max(2e9, room))) kill('disk');
      })().catch(() => { /* the next look asks again */ }).finally(() => { asking = false; });
    }, o.maxMemMb ? 80 : 250) : null;
    const abort = () => kill('cancelled');
    o.signal?.addEventListener('abort', abort, { once: true });
    const take = (to: Buffer[]) => (b: Buffer) => { const room = max - size; if (room > 0) to.push(b.length > room ? b.subarray(0, room) : b); size += b.length; if (size > max) kill('output-limit'); };
    child.stdout.on('data', take(out)); child.stderr.on('data', take(err));
    /* Whatever left the group ends with it as well, before anybody hears of the result. */ let swept: Promise<void> | null = null; const sweep = () => (swept ??= kin && !(o.alone && o.sandboxDir && sandboxAvailable()) ? kin.end().catch(() => {}) : Promise.resolve());
    const finish = (code: number | null) => { if (done) return; done = true; clearTimeout(timer); if (scale) clearInterval(scale); o.signal?.removeEventListener('abort', abort); resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), ms: Date.now() - t0, ended }); };
    child.on('error', (e) => { ended = 'spawn-error'; err.push(Buffer.from(e.message)); finish(null); });
    child.on('close', (code) => { void sweep().then(() => finish(code)); });
    // A program that got away can keep the output open for ever. The result does not wait for it.
    child.on('exit', (code) => { kin?.ended(); /* What it started ends with it. */ try { if (posix && child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* nothing was left */ } void sweep(); setTimeout(() => { if (done) return; child.stdout.destroy(); child.stderr.destroy(); void sweep().then(() => finish(code)); }, 1500).unref(); });
    child.stdin.on('error', () => { /* the program closed its input early */ });
    child.stdin.end(o.stdin ?? '');
  });
}

export function describeEnd(r: RunResult, timeoutMs: number): string {
  switch (r.ended) {
    case 'timeout': return `Stopped after ${Math.round(timeoutMs / 1000)} s without finishing`;
    case 'cancelled': return 'Cancelled';
    case 'output-limit': return 'Stopped because it printed too much output';
    case 'memory': return 'Stopped because it needed too much memory';
    case 'disk': return 'Stopped because it wrote too much to the disk, or too many files';
    case 'spawn-error': return `Could not start: ${r.stderr.slice(0, 200)}`;
    default: return `Exit code ${r.code}`;
  }
}
/** Removes personal paths before output is stored, shown or handed to a model. */
export function scrub(text: string, dirs: string[] = []): string {
  let t = text;
  // macOS shows temporary folders under /private as well.
  for (const d of dirs.flatMap((x) => [x, `/private${x}`]).sort((a, b) => b.length - a.length)) t = t.replaceAll(d + '/', '').replaceAll(d, '.');
  // eslint-disable-next-line no-control-regex
  return t.replaceAll(homedir(), '~').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}
