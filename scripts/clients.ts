// Which AI clients on this computer can find and use the ALCHEMAX tools? Asks the clients themselves, and no model at all, so nothing can be billed.
// Everything runs in a temporary folder with a fictional project: the client gets an empty home of its own, without your login, your settings or your data.
// Usage: npm run clients
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { emptyDoc } from '../src/core/project.ts';
import { Engine, ROOT } from '../src/server/engine.ts';
import { MCP_TOOLS as TOOLS } from '../src/mcp/tools.ts';
import { plantWatch } from '../starters/samples.ts';

const dir = mkdtempSync(join(tmpdir(), 'alchemax-clients-')); const data = join(dir, 'data'); const home = join(dir, 'home'); const work = join(dir, 'work'); for (const d of [data, home, work, join(home, 'codex')]) mkdirSync(d, { recursive: true });
const NAME = 'Greenhouse light'; const server = join(ROOT, 'src/mcp/server.ts'); const e = new Engine(data); e.store.createProject({ ...emptyDoc(NAME), summary: 'A fictional test project' }, { origin: 'test' }); const mine = (x: Engine) => JSON.stringify(x.store.projects().find((p) => p.name === NAME)); const plant = e.store.createProject(plantWatch(e.store.parts()), { origin: 'test' }); const wired = (x: Engine) => JSON.stringify(x.store.project(plant.id).doc); const before = [mine(e), wired(e)].join(); e.close();
// Only what a program needs to start. No keys and no tokens are passed on.
const env = { PATH: process.env.PATH ?? '', HOME: home, TMPDIR: dir, CODEX_HOME: join(home, 'codex'), XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'share'), XDG_STATE_HOME: join(home, 'state'), XDG_CACHE_HOME: join(home, 'cache') };
const version = (cmd: string) => { const r = spawnSync(cmd, ['--version'], { env, encoding: 'utf8', timeout: 20_000 }); return r.status === 0 ? r.stdout.trim().split('\n').at(-1)! : null; };
const say = (ok: boolean | null, what: string, more = '') => console.log(`${ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL'}  ${what}${more ? `\n      ${more}` : ''}`);
let failed = 0; const check = (ok: boolean, what: string, more = '') => { if (!ok) failed++; say(ok, what, more); };

/** Ends a client and everything it started, and waits until it is gone. */
const end = async (p: ChildProcess) => { if (p.exitCode !== null || p.signalCode !== null || !p.pid) return; const gone = new Promise<void>((ok) => p.once('exit', () => ok())); const group = (s: NodeJS.Signals) => { try { process.kill(-p.pid!, s); } catch { /* already gone */ } }; group('SIGTERM'); await Promise.race([gone, new Promise((r) => setTimeout(r, 4000))]); group('SIGKILL'); await Promise.race([gone, new Promise((r) => setTimeout(r, 2000))]); };
/** Codex has a server of its own that connects to MCP servers. It is asked to list and to call the tools, without a model. */
async function codex() {
  const v = version('codex'); if (!v) return say(null, 'Codex is not installed.');
  const p = spawn('codex', ['app-server', '-c', 'mcp_servers.alchemax.command="node"', '-c', `mcp_servers.alchemax.args=${JSON.stringify([server])}`, '-c', `mcp_servers.alchemax.env={ALCHEMAX_DATA=${JSON.stringify(data)}}`, '-c', 'mcp_servers.alchemax.startup_timeout_sec=20'], { cwd: work, env, stdio: ['pipe', 'pipe', 'ignore'], detached: true });
  const waits = new Map<number, (m: { result?: unknown; error?: { message: string } }) => void>(); let n = 0; createInterface({ input: p.stdout }).on('line', (l) => { try { const m = JSON.parse(l) as { id?: number; method?: string; result?: unknown; error?: { message: string } }; if (typeof m.id === 'number' && !m.method) { waits.get(m.id)?.(m); waits.delete(m.id); } else if (m.id !== undefined && m.method) p.stdin.write(`${JSON.stringify({ id: m.id, error: { code: -32601, message: 'Not offered here' } })}\n`); } catch { /* not a message */ } });
  const ask = <T>(method: string, params: unknown) => new Promise<T>((ok, no) => { const id = ++n; const t = setTimeout(() => no(new Error(`${method} did not answer in 30 s`)), 30_000); waits.set(id, (m) => { clearTimeout(t); if (m.error) no(new Error(m.error.message)); else ok(m.result as T); }); p.stdin.write(`${JSON.stringify({ id, method, params })}\n`); });
  try {
    await ask('initialize', { clientInfo: { name: 'alchemax-check', title: 'ALCHEMAX check', version: '1' }, capabilities: { experimentalApi: true } }); p.stdin.write(`${JSON.stringify({ method: 'initialized' })}\n`);
    const { thread } = await ask<{ thread: { id: string } }>('thread/start', { cwd: work, ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never' });
    const list = await ask<{ data: { name: string; tools: Record<string, unknown> }[] }>('mcpServerStatus/list', { threadId: thread.id }); const found = Object.keys(list.data.find((x) => x.name === 'alchemax')?.tools ?? {}).length; check(found === TOOLS.length, `${v}: finds the tools`, `${found} of ${TOOLS.length}`);
    const r = await ask<{ content: { text?: string }[]; isError?: boolean }>('mcpServer/tool/call', { threadId: thread.id, server: 'alchemax', tool: 'project_list', arguments: {} }); const text = r.content.map((x) => x.text ?? '').join(''); check(!r.isError && text.includes(NAME), `${v}: runs a tool that only reads`, `project_list answered with ${text.includes(NAME) ? 'the fictional project' : text.slice(0, 160)}`);
    // The circuit of a second fictional project, read and simulated through the same client.
    const use = async (tool: string, args: object = {}) => { const x = await ask<{ content: { text?: string }[]; isError?: boolean }>('mcpServer/tool/call', { threadId: thread.id, server: 'alchemax', tool, arguments: { project: plant.id, ...args } }); return { bad: !!x.isError, text: x.content.map((c) => c.text ?? '').join('') }; };
    for (const [tool, args, want] of [['circuit_inspect', { about: 'pins', part: 'U1', limit: 5 }, 'evidence'], ['power_rails_inspect', { part: 'M1' }, 'cannot be judged'], ['interface_check', { a: 'U1', b: 'M1', interface: 'pwm' }, 'verdict'], ['wiring_simulation_prepare', {}, 'netlist'], ['wiring_simulation_run', { version: plant.version }, 'ngspice']] as const) { const x = await use(tool, args); check(!x.bad && x.text.includes(want), `${v}: runs ${tool}`, x.bad ? x.text.slice(0, 200) : `${x.text.length} characters`); }
    const no = await use('wiring_simulation_run', { version: plant.version + 7 }); check(no.bad && /Prepare the simulation again/.test(no.text), `${v}: is refused a run for another version of the design`);
  } catch (x) { check(false, `${v}: did not get through`, (x as Error).message); } finally { p.stdin.end(); await end(p); }
}

/** OpenCode names the state of each MCP server. It offers no way to call a tool without a session of a model. */
async function opencode() {
  const v = version('opencode'); if (!v) return say(null, 'OpenCode is not installed.');
  writeFileSync(join(work, 'opencode.json'), JSON.stringify({ $schema: 'https://opencode.ai/config.json', share: 'disabled', autoupdate: false, mcp: { servers: { alchemax: { type: 'local', command: ['node', server], environment: { ALCHEMAX_DATA: data } } } } }));
  const p = spawn('opencode', ['serve', '--hostname', '127.0.0.1', '--port', '0'], { cwd: work, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true }); let out = ''; p.stdout.on('data', (b: Buffer) => { out += b.toString(); }); let state = 'It did not start.';
  try {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1000)); const at = /http:\/\/127\.0\.0\.1:\d+/.exec(out)?.[0]; const word = /password\W*(\S+)/i.exec(out)?.[1]; if (!at) continue;
      const r = await fetch(`${at}/api/mcp?directory=${encodeURIComponent(work)}`, { headers: word ? { authorization: `Basic ${Buffer.from(`opencode:${word}`).toString('base64')}` } : {}, signal: AbortSignal.timeout(10_000) }).then((x) => x.json() as Promise<{ data?: { name: string; status: { status: string } }[] }>).catch(() => null); state = r?.data?.find((x) => x.name === 'alchemax')?.status.status ?? 'It does not name the server.'; if (state === 'connected' || state === 'failed') break;
    }
  } finally { await end(p); }
  check(state === 'connected', `${v}: connects`, state); say(null, `${v}: running a tool needs a model, so it is not tried here.`);
}

try {
  await codex(); await opencode(); const c = version('claude'); say(null, c ? `Claude Code ${c}: not tried. It has no way to do this without a session, which counts towards your plan. docs/AI_INTEGRATIONS.md has the steps to try it yourself.` : 'Claude Code is not installed.');
  const again = new Engine(data); check([mine(again), wired(again)].join() === before, 'The fictional projects are unchanged'); again.close();
} finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
process.exit(failed ? 1 : 0);
