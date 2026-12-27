// Hands a task to a program that has its own model. ALCHEMAX prepares everything in a folder of its own, and the owner starts the program.
// One exception: OpenCode with a model on this computer may be started from here. It gets an empty home folder, so there is no login that it could use.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { platform, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { goes } from '../core/capabilities.ts';
import { LOCAL_ID, providerOf } from '../core/providers.ts';
import { isOpen, type SessionRow } from '../core/session.ts';
import { TASK_TOOLS } from './bridge.ts';
import { isClient, type ClientId, type Clients } from './clients.ts';
import { packContext, redact, type Context } from './context.ts';
import { ROOT, type Engine } from './engine.ts';
import { UserError } from './files.ts';
import type { Gateway } from './gateway.ts';
import { allowed } from './permit.ts';
import { describeEnd, run } from './runner.ts';
import { alive, NewSession } from './sessions.ts';
import type { Worker } from './worker.ts';

const PREFIX = 'alchemax-task-'; const win = platform() === 'win32';
/** A small model cannot read many descriptions. These are enough to look something up, to calculate and to propose. */
export const SMALL = ['task_context', 'task_finish', 'component_search', 'component_inspect', 'power_budget_calculate'];
export const PROMPT = 'Use the alchemax tools. Call task_context first and do what it asks. When you are done, call task_finish with a short summary.';
export interface Start { /** What to paste into a terminal. Empty for the local model, which has nothing to start outside. */ command: string; /** What that starts, word for word. */ script: string; folder: string; /** ALCHEMAX may start it itself. */ here: boolean }
export const Handover = NewSession.omit({ title: true }).extend({ title: z.string().trim().max(160).default('') });
/** For a shell. Everything between single quotes is taken as it is. */
const sh = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`; const folderOf = (id: string) => join(tmpdir(), PREFIX + id);

const CLOSED = 'ALCHEMAX was closed while it worked. What it had proposed is still there.';
export class Handoff {
  private e: Engine; private g: Gateway; private clients: Clients; private live = new Map<string, Promise<void>>(); private stops = new Set<AbortController>();
  private worker: Worker | null; constructor(e: Engine, g: Gateway, clients: Clients, worker: Worker | null = null) { this.e = e; this.g = g; this.clients = clients; this.worker = worker; }
  /** What the program would get to read first. Shown before anything is prepared. */
  preview(raw: unknown): Context & { request: string; tools: string[] } { const v = this.check(raw); return { ...packContext(this.e, { projectId: v.projectId, request: v.request, scope: v.scope, threadId: v.threadId }), request: redact(v.request), tools: [...TASK_TOOLS, ...allowed(v.scope)] }; }
  private check(raw: unknown) { const v = Handover.safeParse(raw); if (!v.success) throw new UserError(`This task is not complete: ${v.error.issues[0]!.path.join('.')} ${v.error.issues[0]!.message}`); if (!isClient(v.data.provider) && v.data.provider !== LOCAL_ID) throw new UserError('Choose a program that can take over a task.'); return v.data; }

  async prepare(raw: unknown): Promise<{ session: SessionRow; start: Start }> {
    const v = this.check(raw); const title = v.title || (v.request.length > 80 ? `${v.request.slice(0, 77).trimEnd()}...` : v.request);
    if (v.provider === LOCAL_ID) { const m = (await this.g.ollama.models()).models.filter((x) => x.chat && !x.remote); const model = v.model ? m.find((x) => x.name === v.model)?.name : m[0]?.name; if (!model) throw new UserError(v.model ? 'That model is not on this computer.' : 'There is no model on this computer. Start Ollama first.'); const { session } = this.e.sessions.create({ ...v, model, title }); return { session, start: this.start(session)! }; }
    const id = v.provider as ClientId; const p = providerOf(id)!; if (!(await this.clients.find(id))) throw new UserError(`${p.name} is not on this computer.`);
    // Only OpenCode is given a model by ALCHEMAX, and only one that is really here.
    let model: string | null = null; if (id === 'opencode') { const m = (await this.g.ollama.models()).models.filter((x) => x.chat && x.tools && !x.remote); model = v.model ? m.find((x) => x.name === v.model)?.name ?? null : m[0]?.name ?? null; if (!model) throw new UserError(v.model ? 'That model is not on this computer, or it cannot use tools.' : 'OpenCode needs a model on this computer that can use tools. Start Ollama first.'); }
    const { session, code } = this.e.sessions.create({ ...v, model, title });
    try { return { session, start: this.write(session, code) }; } catch (err) { this.e.sessions.end(session.id, 'failed', 'The folder for the task could not be prepared.'); throw err; }
  }
  /** The folder lies outside of ALCHEMAX, so that a program does not find other settings next to it. Only this user can read it. */
  private write(x: SessionRow, code: string): Start {
    const dir = folderOf(x.id); mkdirSync(dir, { mode: 0o700 }); const put = (n: string, t: string, mode = 0o600) => writeFileSync(join(dir, n), t, { mode, flag: 'wx' }); const env: Record<string, string> = { ALCHEMAX_DATA: resolve(this.e.dataDir), ALCHEMAX_TASK_FILE: join(dir, 'code'), ...(x.provider === 'opencode' ? { ALCHEMAX_TASK_SMALL: '1' } : {}) }; const server = join(ROOT, 'src/mcp/server.ts'); const node = process.execPath;
    put('code', code); put('owner', resolve(this.e.dataDir)); put('README.md', `# A task from ALCHEMAX\n\nThis folder belongs to one task. It is deleted when the task is over. The project is not in here: it is read through the tools of ALCHEMAX.\n`); let line: string[];
    if (x.provider === 'claude-code') { put('mcp.json', JSON.stringify({ mcpServers: { alchemax: { command: node, args: [server], env } } }, null, 2)); line = ['claude', PROMPT, '--restricted', '--strict-mcp-config', '--mcp-config', 'mcp.json', '--tools', x.scope.research ? 'WebSearch,WebFetch' : '', '--allowedTools', 'mcp__alchemax', ...(x.scope.research ? ['WebSearch', 'WebFetch'] : [])]; }
    else if (x.provider === 'codex') { const c = (k: string, val: string) => ['-c', `${k}=${val}`]; line = ['codex', '-s', 'read-only', '--disable', 'shell_tool', ...c('mcp_servers.alchemax.command', JSON.stringify(node)), ...c('mcp_servers.alchemax.args', JSON.stringify([server])), ...c('mcp_servers.alchemax.env', `{${Object.entries(env).map(([k, val]) => `${k}=${JSON.stringify(val)}`).join(',')}}`), ...c('mcp_servers.alchemax.default_tools_approval_mode', '"approve"'), ...c('mcp_servers.alchemax.tool_timeout_sec', '100'), ...c('web_search', x.scope.research ? '"live"' : '"disabled"'), PROMPT]; }
    else { put('opencode.json', JSON.stringify(openCode(x, node, server, env), null, 2)); line = ['opencode', '--standalone', '--agent', 'task', '--prompt', PROMPT]; }
    const q = win ? (s: string) => (/^[\w./:=-]+$/.test(s) ? s : `"${s.replaceAll('"', '\\"').replaceAll('%', '%%')}"`) : (s: string) => (/^[\w./:=-]+$/.test(s) ? s : sh(s)); const text = line.map(q).join(' ');
    const script = win ? `@echo off\r\ncd /d "%~dp0"\r\n${text}\r\n` : `#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ${text}\n`; const file = win ? 'start.cmd' : 'start.sh'; put(file, script, 0o700); return this.start(x)!;
  }
  /** How to start it. Gone when the task is over or its folder was cleared away. */
  start(x: SessionRow): Start | null { if (!isOpen(x.state)) return null; if (x.provider === LOCAL_ID) return { command: '', script: '', folder: '', here: true }; if (!isClient(x.provider)) return null; const dir = folderOf(x.id); const f = join(dir, win ? 'start.cmd' : 'start.sh'); if (!existsSync(f)) return null; return { command: win ? `"${f}"` : `sh ${sh(f)}`, script: readFileSync(f, 'utf8'), folder: dir, here: goes(x.provider, 'mediated') && !!x.model }; }

  /** Starts the program itself. Only for one with a model on this computer, and only after a button was pressed. */
  async run(id: string): Promise<SessionRow> {
    const x = this.e.sessions.get(id); if (x.provider === LOCAL_ID && this.worker) { if (this.live.size) throw new UserError('Another task runs right now. A second one would only slow both down.', 429); return this.worker.start(id); } if (x.state !== 'ready' || this.live.has(id)) throw new UserError('This task has been started already.', 409); const st = this.start(x); if (!st?.here || !x.model || x.provider !== 'opencode') throw new UserError('You start this program yourself. ALCHEMAX must not do that for you.', 403);
    const m = (await this.g.ollama.models()).models.find((y) => y.name === x.model); if (!m || m.remote || !m.chat) throw new UserError('Its model is not on this computer any more.', 409); const bin = await this.clients.find('opencode'); if (!bin) throw new UserError('OpenCode is not on this computer.');
    if (this.live.size || this.worker?.busy) throw new UserError('Another task runs right now. A second one would only slow both down.', 429);
    /* Looking for the model took a moment, and the task may be over by now. Its folder holds the rules that hold the program back, so nothing starts without it. */ if (this.e.sessions.get(id).state !== 'ready' || !existsSync(join(st.folder, 'opencode.json'))) throw new UserError('This task is over.', 409);
    const home = join(st.folder, 'home'); mkdirSync(home, { mode: 0o700 }); const mark = (kid = 0) => writeFileSync(join(st.folder, 'here'), `${process.pid} ${kid}`, { mode: 0o600 }); mark(); const env = { HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'share'), XDG_STATE_HOME: join(home, 'state'), XDG_CACHE_HOME: join(home, 'cache'), TMPDIR: st.folder };
    const s = this.e.sessions; const stop = new AbortController(); this.stops.add(stop); const watch = setInterval(() => { try { const y = s.get(id); if (!isOpen(y.state) || y.state === 'paused') stop.abort(); } catch { stop.abort(); } }, 500); s.log(id, 'state', `ALCHEMAX started OpenCode with ${x.model}.`);
    const work = (async () => { try {
      const r = await run(bin.path, ['run', '--standalone', '--agent', 'task', '--model', `ollama/${x.model}`, '--format', 'json', '--title', 'Task', PROMPT], { cwd: st.folder, timeoutMs: x.budget.minutes * 60_000, maxOutput: 4_000_000, env, signal: stop.signal, started: mark }); const said = redact(spoken(r.stdout)); const y = s.get(id); const end = describeEnd(r, x.budget.minutes * 60_000);
      if (y.state === 'paused') { s.end(id, 'interrupted', 'You paused it. OpenCode cannot wait, so this ended the task. What it had proposed is still there.'); return; }
      // Small models often answer without the last step. What they said is then the result, and it is called what it is.
      if (y.state === 'active' && r.ended === 'exit' && r.code === 0 && said) s.move(id, 'done', 'It ended without handing in a result. These are its last words.', 'model', null, { result: { summary: said, open: [] } });
      else if (this.closing && isOpen(y.state)) s.end(id, 'interrupted', CLOSED);
      else if (isOpen(y.state)) { if (said) s.log(id, 'note', `Unchecked: ${said}`); s.end(id, 'failed', y.state === 'ready' ? `OpenCode ended without connecting. ${end}.` : `OpenCode ended without handing in a result. ${end}.`); }
    } catch (err) { console.error(err); s.end(id, 'failed', 'OpenCode could not be started.'); } finally { clearInterval(watch); this.stops.delete(stop); this.live.delete(id); this.tidy(); } })(); this.live.set(id, work); return s.get(id);
  }
  /** Ends what was started from here, with everything that it started itself. */
  close() { this.closing = true; for (const s of this.stops) s.abort(); }
  private closing = false;
  /** After a start: what an ALCHEMAX that is gone had started itself. Nobody will come back with the code, and if the program outlived a hard end, it is ended now. */
  recover() {
    let l: string[] = []; try { l = readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)); } catch { return; }
    for (const n of l) { const id = n.slice(PREFIX.length); if (this.live.has(id)) continue; let pids: number[]; try { const dir = join(tmpdir(), n); const st = lstatSync(dir); if (!st.isDirectory() || (process.getuid && st.uid !== process.getuid()) || readFileSync(join(dir, 'owner'), 'utf8') !== resolve(this.e.dataDir)) continue; pids = readFileSync(join(dir, 'here'), 'utf8').split(' ').map(Number); } catch { continue; }
      const [by = 0, kid = 0] = pids; if (!by || (by !== process.pid && alive(by))) continue; if (kid > 1 && by !== process.pid && ours(kid)) try { process.kill(-kid, 'SIGKILL'); } catch { /* it has just ended */ }
      try { if (isOpen(this.e.sessions.get(id).state)) this.e.sessions.end(id, 'interrupted', CLOSED); } catch { /* deleted */ } }
  }
  /** Stops every task and removes its folder. For the end of a test. */
  clear() { for (const x of this.e.sessions.list(null, true)) this.e.sessions.cancel(x.id); this.tidy(); }
  /** For tests and for closing. */
  async rest() { await Promise.all(this.live.values()); await this.worker?.rest(); }
  /** Removes the folders of tasks that are over. Folders of another copy of the data are left alone. */
  tidy() { const mine = resolve(this.e.dataDir); let l: string[] = []; try { l = readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)); } catch { return; } for (const n of l) try { const dir = join(tmpdir(), n); const st = lstatSync(dir); if (!st.isDirectory() || (process.getuid && st.uid !== process.getuid())) continue; const id = n.slice(PREFIX.length); if (this.live.has(id) || readFileSync(join(dir, 'owner'), 'utf8') !== mine) continue; let open = false; try { open = isOpen(this.e.sessions.get(id).state); } catch { /* deleted */ } if (!open) rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* somebody else's, or already gone */ } }
}
/** The same number may belong to another program by now, so its own command line has to say that it is the one. */
const ours = (pid: number): boolean => { if (win) return false; const r = spawnSync('/bin/ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }); return r.status === 0 && r.stdout.includes('run --standalone --agent task') && r.stdout.includes(PROMPT.slice(0, 40)); };
const openCode = (x: SessionRow, node: string, server: string, env: Record<string, string>) => ({
  $schema: 'https://opencode.ai/config.json', share: 'disabled', autoupdate: false, model: `ollama/${x.model}`, mcp: { servers: { alchemax: { type: 'local', command: [node, server], environment: env } } },
  // The last rule that fits counts: everything is refused, then the few tools of the task are allowed.
  agents: { task: { description: 'Works on one task from ALCHEMAX.', mode: 'primary', permissions: [{ action: '*', resource: '*', effect: 'deny' }, ...SMALL.filter((t) => t.startsWith('task_') || allowed(x.scope).includes(t)).map((t) => ({ action: `alchemax_${t}`, resource: '*', effect: 'allow' }))], request: { body: { reasoning_effort: 'none' } } } },
});
/** The words of the model out of the lines that OpenCode prints. */
function spoken(out: string): string { const t: string[] = []; for (const l of out.split('\n')) try { const j = JSON.parse(l) as { type?: string; part?: { text?: unknown }; text?: unknown }; const s = j.part?.text ?? j.text; if (j.type === 'text' && typeof s === 'string') t.push(s); } catch { /* not a line of JSON */ } return t.join('\n').trim().slice(0, 2000); }
