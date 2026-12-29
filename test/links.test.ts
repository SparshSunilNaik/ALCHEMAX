import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { describe, expect, it } from 'vitest';
import { buildMcp } from '../src/mcp/server.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { Db } from '../src/server/db.ts';
import { ROOT, VERSION } from '../src/server/engine.ts';
import { linked, linkOf, linkView, startIn, unlinked } from '../src/server/links.ts';
import { engine, tmp } from './kit.ts';

const book = () => { const m = new Map<string, string>(); return { m, setting: (k: string, or: string) => m.get(k) ?? or, setSetting: (k: string, v: string) => void m.set(k, v) }; };
const meet = async (e: ReturnType<typeof engine>, name: string, o = {}) => { const server = buildMcp(e, o); const [a, b] = InMemoryTransport.createLinkedPair(); const c = new Client({ name, version: '1' }); await Promise.all([server.connect(a), c.connect(b)]); return c; };
it('a data file that somebody else holds ends the start with the reason, and soon', () => { const f = join(tmp(), 'x.db'); const other = new DatabaseSync(f); other.exec('CREATE TABLE a(x); BEGIN EXCLUSIVE'); const t0 = performance.now(); expect(() => new Db(f)).toThrow(/locked/); expect(performance.now() - t0).toBeLessThan(12_000); other.exec('ROLLBACK'); other.close(); }, 20_000);
describe('the note of a connection', () => {
  it('says that a program is connected, with which version and how many tools, and that it left', async () => {
    const e = engine(); expect(linkView(e.store, 'claude-code', VERSION)).toBeNull(); const c = await meet(e, 'claude-code'); await expect.poll(() => linkView(e.store, 'claude-code', VERSION)).toMatchObject({ open: 1, old: false, version: VERSION, tools: MCP_TOOLS.length }); expect(linkView(e.store, 'codex', VERSION)).toBeNull();
    expect(c.getInstructions()).toContain(`version ${VERSION}`); expect(c.getInstructions()).not.toContain(ROOT); await c.close(); await expect.poll(() => linkView(e.store, 'claude-code', VERSION)?.open).toBe(0);
  });
  it('counts the tools that are really shown', async () => { const e = engine(); const c = await meet(e, 'codex-mcp-client', { short: true }); const n = (await c.listTools()).tools.length; await expect.poll(() => linkView(e.store, 'codex', VERSION)?.tools).toBe(n); expect(n).toBeLessThan(MCP_TOOLS.length); await c.close(); });
  it('leaves no note for a program that nobody knows', async () => { const e = engine(); const c = await meet(e, 'something else'); await c.listTools(); expect(e.store.db.all("SELECT key FROM settings WHERE key LIKE 'link.%'")).toEqual([]); await c.close(); });
  it('does not take a process that is gone, or one from before a restart, for a connection', async () => {
    const b = book(); const p = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)']); linked(b, 'codex', { version: VERSION, tools: 1, pid: p.pid! }); expect(linkView(b, 'codex', VERSION)!.open).toBe(1); p.kill(); await once(p, 'exit'); expect(linkView(b, 'codex', VERSION)!.open).toBe(0);
    b.setSetting('link.codex', JSON.stringify({ at: '2001-01-01T00:00:00.000Z', version: VERSION, tools: 1, open: [{ pid: process.pid, at: '2001-01-01T00:00:00.000Z', version: VERSION, tools: 1 }] })); expect(linkView(b, 'codex', VERSION)!.open).toBe(0);
  });
  it('keeps two windows apart and names a connection from before an update', () => { const b = book(); linked(b, 'codex', { version: 'old', tools: 1, pid: process.ppid }); linked(b, 'codex', { version: VERSION, tools: 2 }); expect(linkView(b, 'codex', VERSION)).toMatchObject({ open: 2, old: true, tools: 2 }); unlinked(b, 'codex', process.ppid); expect(linkView(b, 'codex', VERSION)).toMatchObject({ open: 1, old: false }); });
  it.each(['', '{', '[]', '7', '{"at":"x"}', '{"at":"2026-01-01T00:00:00Z","version":"1","tools":1,"open":[null,{"pid":-1},{"pid":"1"}]}'])('nonsense in the settings is no connection: %j', (s) => { const b = book(); b.setSetting('link.codex', s); expect(linkOf(b, 'codex')?.open ?? []).toEqual([]); });
  it('the command goes to this folder, whatever its name holds', () => { expect(startIn("/a b/it's; rm $(x)", 'claude', false)).toBe("cd '/a b/it'\\''s; rm $(x)' && claude"); const r = spawnSync('sh', ['-c', startIn(ROOT, 'pwd', false)], { encoding: 'utf8' }); expect(r.stdout.trim()).toBe(ROOT); });
});
describe.skipIf(process.platform === 'win32')('the real server process', () => {
  it('is seen by "npm run connection" while it is connected, and not afterwards', async () => {
    const dir = tmp(); const env = { PATH: process.env.PATH ?? '', HOME: dir, ALCHEMAX_DATA: dir }; const c = new Client({ name: 'claude-code', version: '1' }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'src/mcp/server.ts')], env, stderr: 'ignore' })); await c.listTools(); const ask = () => spawnSync(process.execPath, [join(ROOT, 'scripts/connection.ts')], { env, encoding: 'utf8' }).stdout;
    await expect.poll(ask, { timeout: 15_000 }).toMatch(new RegExp(`Claude Code: connected now, ${MCP_TOOLS.length} tools`)); await c.close(); await expect.poll(ask, { timeout: 15_000 }).toMatch(/Claude Code: not connected now, last on/); expect(ask()).toMatch(/Codex: has not connected/);
  }, 40_000);
});
