import { execFile, spawn } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { UserError } from './files.ts';

export interface RunResult { code: number | null; stdout: string; stderr: string; ms: number; ended: 'exit' | 'timeout' | 'cancelled' | 'output-limit' | 'memory' | 'disk' | 'spawn-error' }
export interface RunOptions { cwd: string; timeoutMs: number; maxOutput?: number; /** Stop the program when it and everything it started hold more memory than this together. Every run has a limit. Looked at several times a second, not on Windows. */ maxMemMb?: number; /** The same for what a confined program writes into its folder. */ maxDiskMb?: number; /** The program may not start others, so nothing of it can outlive its time. Only with a sandbox. */ alone?: boolean; signal?: AbortSignal | undefined; /** Hears the number of the process as soon as it runs. */ started?: (pid: number) => void; stdin?: string | Buffer; env?: Record<string, string>; /** More folders a confined program may read, for example a compiler inside the home folder. */ readable?: string[]; /** Confine on macOS: only system folders and this one can be read, only this one can be written, no network, no other programs' processes. */ sandboxDir?: string }

const SANDBOX = '/usr/bin/sandbox-exec';
/** Where macOS, Xcode and Homebrew keep programs and libraries. */
const SYSTEM = ['/usr', '/bin', '/sbin', '/System', '/Library', '/opt', '/Applications', '/private/etc', '/private/var/db', '/private/var/select'];
export const sandboxAvailable = () => process.platform === 'darwin' && existsSync(SANDBOX);
const quote = (s: string) => `"${s.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** What a program may hold when its caller names no limit, in MB. A build with several compilers side by side stays far below. */
const MEMORY = 6000; const DISK = 2000;
/** Bytes in a folder. Links are not followed. */
function weight(dir: string): number { let sum = 0; let left = 20_000; const walk = (d: string) => { let l; try { l = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const x of l) { if (left-- <= 0) return; const f = join(d, x.name); if (x.isDirectory()) walk(f); else if (x.isFile()) try { sum += lstatSync(f).size; } catch { /* it is gone again */ } } }; walk(dir); return sum; }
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
    const env: Record<string, string> = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: homedir(), TMPDIR: tmpdir(), LANG: 'en_US.UTF-8', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? '', PATHEXT: process.env.PATHEXT ?? '' } : {}), ...o.env };
    const posix = process.platform !== 'win32';
    const child = spawn(cmd, argv, { cwd: o.cwd, env, shell: false, detached: posix, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let ended: RunResult['ended'] = 'exit'; let size = 0; const out: Buffer[] = []; const err: Buffer[] = []; let done = false;
    const kill = (why: RunResult['ended']) => {
      if (ended !== 'exit') return;
      ended = why;
      // The whole process group, so compilers started by a build tool die too.
      try { if (posix && child.pid) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { /* already gone */ }
    };
    const timer = setTimeout(() => kill('timeout'), o.timeoutMs); try { if (child.pid) o.started?.(child.pid); } catch (e) { err.push(Buffer.from((e instanceof Error && e.message) || 'The start could not be noted')); kill('spawn-error'); } let asking = false;
    const most = o.maxMemMb ?? MEMORY; let looks = 0;
    const scale = posix && child.pid ? setInterval(() => {
      if (asking || done) return; asking = true; /* The program leads a group of its own, and what it starts belongs to that group. */
      execFile('/bin/ps', ['-axo', 'pgid=,rss='], { timeout: 2000, maxBuffer: 4_000_000 }, (e, text) => { asking = false; if (e || done) return; let kb = 0; for (const l of text.split('\n')) { const [g, r] = l.trim().split(/\s+/); if (Number(g) === child.pid) kb += Number(r) || 0; } if (kb / 1024 > most) kill('memory'); });
      if (o.sandboxDir && looks++ % 4 === 0 && weight(o.sandboxDir) > (o.maxDiskMb ?? DISK) * 1e6) kill('disk');
    }, o.maxMemMb ? 80 : 250) : null;
    const abort = () => kill('cancelled');
    o.signal?.addEventListener('abort', abort, { once: true });
    const take = (to: Buffer[]) => (b: Buffer) => { const room = max - size; if (room > 0) to.push(b.length > room ? b.subarray(0, room) : b); size += b.length; if (size > max) kill('output-limit'); };
    child.stdout.on('data', take(out)); child.stderr.on('data', take(err));
    const finish = (code: number | null) => { if (done) return; done = true; clearTimeout(timer); if (scale) clearInterval(scale); o.signal?.removeEventListener('abort', abort); resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), ms: Date.now() - t0, ended }); };
    child.on('error', (e) => { ended = 'spawn-error'; err.push(Buffer.from(e.message)); finish(null); });
    child.on('close', finish);
    // A program that got away can keep the output open for ever. The result does not wait for it.
    child.on('exit', (code) => { /* What it started ends with it. */ try { if (posix && child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* nothing was left */ } setTimeout(() => { if (done) return; child.stdout.destroy(); child.stderr.destroy(); finish(code); }, 1500).unref(); });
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
    case 'disk': return 'Stopped because it wrote too much to the disk';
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
