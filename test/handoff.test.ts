import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyDoc } from '../src/core/project.ts';
import { Clients } from '../src/server/clients.ts';
import { ROOT } from '../src/server/engine.ts';
import { Gateway } from '../src/server/gateway.ts';
import { Handoff, PROMPT } from '../src/server/handoff.ts';
import { Ollama } from '../src/server/ollama.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

let server: Server | null = null; const hands: Handoff[] = []; afterEach(() => { for (const h of hands.splice(0)) { try { h.clear(); } catch { /* closed */ } } server?.closeAllConnections(); server?.close(); server = null; });
/** Stands in for OpenCode: reads its settings, connects to the tools and does what the script says. */
const FAKE = (does: string) => `import { readFileSync, writeFileSync } from 'node:fs';
import { Client } from '${ROOT}/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '${ROOT}/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
if (process.argv.includes('--version')) { console.log('2.5.1'); process.exit(0); }
writeFileSync('seen.json', JSON.stringify({ args: process.argv.slice(2), env: process.env }));
const m = JSON.parse(readFileSync('opencode.json', 'utf8')).mcp.servers.alchemax; const c = new Client({ name: 'opencode', version: '1' });
const connect = () => c.connect(new StdioClientTransport({ command: m.command[0], args: m.command.slice(1), env: { ...process.env, ...m.environment } })); const call = async (name, a = {}) => (await c.callTool({ name, arguments: a })).content[0].text;
${does}
await c.close();`;
async function lab(does = '', models: object[] = [{ name: 'small:1', size: 1 }]) {
  const bin = mkdtempSync(join(tmpdir(), 'alchemax-bin-')); writeFileSync(join(bin, 'fake.mjs'), FAKE(does)); for (const n of ['claude', 'codex', 'opencode']) { writeFileSync(join(bin, n), n === 'opencode' ? `#!/bin/sh\nexec "${process.execPath}" "${bin}/fake.mjs" "$@"\n` : '#!/bin/sh\necho 1.2.3\n'); chmodSync(join(bin, n), 0o755); }
  server = createServer((q, r) => { r.setHeader('content-type', 'application/json'); q.resume(); r.end(JSON.stringify(q.url === '/api/tags' ? { models } : { capabilities: ['completion', 'tools'] })); }); await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
  const dir = tmp(); const e = engine({ dir }); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); e.store.createProject(emptyDoc('Secret Lamp'), { origin: 'test' }); const h = new Handoff(e, new Gateway(e, new Ollama((server.address() as AddressInfo).port)), new Clients(bin)); hands.push(h); return { e, p, h, bin, s: e.sessions, ask: (provider: string, x: object = {}) => ({ projectId: p.id, provider, request: 'Is the supply strong enough for the display?', ...x }) };
}
describe('a task that is handed over', () => {
  it('shows first what would be read, and prepares nothing by that', async () => { const l = await lab(); const v = l.h.preview(l.ask('codex')); expect(v.sections.length).toBeGreaterThan(4); expect(v.leftOut).toContain('Other projects'); expect(JSON.stringify(v)).not.toContain('Secret Lamp'); expect(l.s.list(null)).toEqual([]); });
  it.each(['claude-code', 'codex', 'opencode'])('is prepared for %s in a folder that only the owner can read, without the code in the command', async (id) => {
    const l = await lab(); const { session: x, start } = await l.h.prepare(l.ask(id)); try {
      expect(x.state).toBe('ready'); expect(start.folder.startsWith(ROOT)).toBe(false); expect(statSync(start.folder).mode & 0o777).toBe(0o700); const code = readFileSync(join(start.folder, 'code'), 'utf8'); expect(statSync(join(start.folder, 'code')).mode & 0o777).toBe(0o600); for (const t of [start.command, start.script, ...['mcp.json', 'opencode.json'].filter((f) => existsSync(join(start.folder, f))).map((f) => readFileSync(join(start.folder, f), 'utf8'))]) expect(t).not.toContain(code);
      expect(start.here).toBe(id === 'opencode'); expect(spawnSync('/bin/sh', ['-n', join(start.folder, 'start.sh')]).status).toBe(0); expect(start.script).toContain(PROMPT);
      if (id === 'claude-code') { expect(start.script).toMatch(/--restricted --strict-mcp-config --mcp-config mcp\.json --tools '' --allowedTools mcp__alchemax\n/); expect(start.script).not.toMatch(/bypass|dangerously|-p /); } if (id === 'codex') { expect(start.script).toMatch(/-s read-only --disable shell_tool/); expect(start.script).toContain('web_search="disabled"'); expect(start.script).not.toMatch(/bypass|danger/); }
    } finally { l.s.cancel(x.id); l.h.tidy(); } expect(existsSync(start.folder)).toBe(false); expect(l.h.start(l.s.get(x.id))).toBeNull();
  });
  it('lets a program search the web only when the owner has allowed research', async () => { const l = await lab(); const a = await l.h.prepare(l.ask('claude-code', { scope: { research: true } })); expect(a.start.script).toContain("--tools 'WebSearch,WebFetch'"); const b = await l.h.prepare(l.ask('codex', { scope: { research: true } })); expect(b.start.script).toContain('web_search="live"'); for (const x of [a, b]) l.s.cancel(x.session.id); l.h.tidy(); });
  it('refuses what cannot take a task, and a program that is not there', async () => { const l = await lab(); await expect(l.h.prepare(l.ask('ollama'))).rejects.toThrow(/take over a task/); await expect(l.h.prepare(l.ask('codex', { scope: { shell: true } }))).rejects.toThrow(/not complete/); const h = new Handoff(l.e, new Gateway(l.e, new Ollama(1)), new Clients('/nowhere')); await expect(h.prepare(l.ask('codex'))).rejects.toThrow(/not on this computer/); });
  it('gives OpenCode no model that runs elsewhere', async () => { const l = await lab('', [{ name: 'big:cloud', size: 1, remote_host: 'https://ollama.com' }]); await expect(l.h.prepare(l.ask('opencode'))).rejects.toThrow(/needs a model on this computer/); await expect(l.h.prepare(l.ask('opencode', { model: 'big:cloud' }))).rejects.toThrow(/not on this computer/); });
  it('keeps odd words of a request out of the command', async () => { const l = await lab(); const { session: x, start } = await l.h.prepare(l.ask('codex', { request: "'; rm -rf ~; echo $(id) `id` \"" })); expect(start.script).not.toMatch(/rm -rf|\$\(id\)/); expect(readFileSync(join(start.folder, 'README.md'), 'utf8')).not.toContain('rm -rf'); l.s.cancel(x.id); l.h.tidy(); });
  it('leaves the folders of another copy of the data alone', async () => { const l = await lab(); const other = join(tmpdir(), `alchemax-task-other${Date.now()}`); mkdirSync(other); writeFileSync(join(other, 'owner'), '/somewhere/else'); l.h.tidy(); expect(existsSync(other)).toBe(true); rmSync(other, { recursive: true }); });
});
describe('a program that ALCHEMAX starts itself', () => {
  it('works on the task without any login or setting of the owner', async () => {
    const l = await lab(`await connect(); const names = (await c.listTools()).tools.map((t) => t.name); const t = await call('task_context'); await call('task_finish', { summary: 'Tools: ' + names.sort().join(' ') + ' chars ' + t.length }); console.log(JSON.stringify({ type: 'text', part: { text: 'All done' } }));`); process.env.SECRET_OF_OWNER = 'x1'; const { session: x, start } = await l.h.prepare(l.ask('opencode')); await l.h.run(x.id);
    await expect.poll(() => existsSync(join(start.folder, 'seen.json')), { timeout: 8000 }).toBe(true); const seen = JSON.parse(readFileSync(join(start.folder, 'seen.json'), 'utf8')) as { args: string[]; env: Record<string, string> }; await l.h.rest(); delete process.env.SECRET_OF_OWNER; const y = l.s.get(x.id); expect(y).toMatchObject({ state: 'done', client: 'opencode' }); expect(y.result!.summary).toMatch(/^Tools: component_inspect component_search power_budget_calculate task_context task_finish chars/);
    expect(seen.args.slice(0, 7)).toEqual(['run', '--standalone', '--agent', 'task', '--model', 'ollama/small:1', '--format']); expect(seen.args).not.toContain('--auto'); expect(seen.env.HOME).toContain(start.folder); expect(JSON.stringify(seen.env)).not.toMatch(/SECRET_OF_OWNER|API_KEY|TOKEN/); expect(existsSync(start.folder)).toBe(false); expect(l.s.lastDone('opencode')).toBeTruthy(); expect(l.s.lastDone('codex')).toBeNull();
  });
  it('takes the last words of a model that forgets to hand in, and says that it did', async () => { const l = await lab(`await connect(); await call('task_context'); console.log(JSON.stringify({ type: 'text', part: { text: 'It is 5 A' } }));`); const { session: x } = await l.h.prepare(l.ask('opencode')); await l.h.run(x.id); await l.h.rest(); expect(l.s.get(x.id)).toMatchObject({ state: 'done', says: expect.stringMatching(/without handing in/), result: { summary: 'It is 5 A' } }); });
  it('says so when it ends without a result', async () => { const l = await lab('process.exit(3);'); const { session: x } = await l.h.prepare(l.ask('opencode')); await l.h.run(x.id); await l.h.rest(); expect(l.s.get(x.id)).toMatchObject({ state: 'failed' }); expect(l.s.get(x.id).says).toMatch(/without connecting. Exit code 3/); });
  it('ends with everything it has started when the owner stops the task', async () => {
    const l = await lab(`import('node:child_process').then(({ spawn }) => { const k = spawn('/bin/sleep', ['60']); writeFileSync('kid', String(k.pid)); }); await connect(); await call('task_context'); await new Promise((r) => setTimeout(r, 60000));`); const { session: x, start } = await l.h.prepare(l.ask('opencode')); await l.h.run(x.id); await expect.poll(() => l.s.get(x.id).state, { timeout: 8000 }).toBe('active'); const kid = Number(readFileSync(join(start.folder, 'kid'), 'utf8')); expect(() => process.kill(kid, 0)).not.toThrow(); await expect(l.h.run(x.id)).rejects.toThrow(/started already/); l.s.cancel(x.id); await l.h.rest(); await expect.poll(() => { try { process.kill(kid, 0); return true; } catch { return false; } }).toBe(false); expect(l.s.get(x.id).state).toBe('cancelled');
  });
  it('never starts Claude Code or Codex', async () => { const l = await lab(); for (const id of ['claude-code', 'codex']) { const { session: x } = await l.h.prepare(l.ask(id)); await expect(l.h.run(x.id)).rejects.toThrow(/You start this program yourself/); l.s.cancel(x.id); } l.h.tidy(); });
});
