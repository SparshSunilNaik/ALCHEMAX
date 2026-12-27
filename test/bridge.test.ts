import { allowed } from '../src/server/permit.ts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../src/core/project.ts';
import { buildMcp, TASK_INSTRUCTIONS } from '../src/mcp/server.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { ROOT } from '../src/server/engine.ts';
import { Bucket } from '../src/server/http.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const caller = (c: Client) => async (name: string, args: object = {}) => { const r = (await c.callTool({ name, arguments: args as Record<string, unknown> })) as { isError?: boolean; content: { text: string }[] }; const text = r.content[0]!.text; let json: any = null; try { json = JSON.parse(text); } catch { /* words */ } return { error: !!r.isError, text, json }; };
const lab = async (o: { task?: boolean | string; make?: object; name?: string } = {}) => {
  const dir = tmp(); const e = engine({ dir }); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const other = e.store.createProject(emptyDoc('Secret Lamp'), { origin: 'test' }); const { session, code } = e.sessions.create({ projectId: p.id, provider: 'codex', title: 'Power', request: 'Is the supply strong enough?', ...o.make });
  const join = async (task: string | null, name = o.name ?? 'codex-mcp-client') => { const [a, b] = InMemoryTransport.createLinkedPair(); await buildMcp(e, { task, limits: { all: new Bucket(500, 50), write: new Bucket(500, 50) } }).connect(a); const c = new Client({ name, version: '1' }); await c.connect(b); return { c, call: caller(c) }; };
  const first = await join(o.task === false ? null : typeof o.task === 'string' ? o.task : code); return { dir, e, p, other, id: session.id, code, join, s: e.sessions, ...first };
};
const ITEM = { title: 'Ask', reason: 'Open', items: [{ id: 'a', why: 'Not known', op: { op: 'question.add', text: 'How long is the cable?' } }] };

describe('a client with a task', () => {
  it('works from the request to the result, and the owner sees each step', async () => {
    const l = await lab(); expect(l.s.get(l.id)).toMatchObject({ state: 'ready', connected: false }); const t = (await l.call('task_context')).json; expect(t).toMatchObject({ request: 'Is the supply strong enough?', project: l.p.id, version: 1 }); expect(t.context.map((x: any) => x.about)).toContain('Supply rails'); expect(t.left['Tool calls']).toBe(39); expect(l.s.get(l.id)).toMatchObject({ state: 'active', client: 'codex-mcp-client', connected: true });
    expect((await l.call('power_budget_calculate', { project: l.p.id })).error).toBe(false); expect((await l.call('task_progress', { text: 'The budget is calculated' })).error).toBe(false); const pr = (await l.call('proposal_create', { project: l.p.id, proposal: ITEM })).json; expect(l.e.store.proposal(l.p.id, pr.proposalId)).toMatchObject({ author: 'Codex', status: 'open' });
    const r = await l.call('task_finish', { summary: 'It is strong enough on paper', open: ['The fan is unknown'] }); expect(r.json).toMatchObject({ state: 'done', proposals: [pr.proposalId] }); expect(l.s.lines(l.id).map((x) => x.kind)).toEqual(['state', 'state', 'call', 'call', 'note', 'proposal', 'state']); expect((await l.call('project_inspect', { project: l.p.id })).text).toMatch(/over/); expect(l.e.store.project(l.p.id).version).toBe(1);
    const calls = l.e.store.events({ type: 'mcp.call' } as never).filter((x) => x.type === 'mcp.call'); expect(calls.every((x) => (x.payload as { session?: string }).session === l.id && x.projectId === l.p.id)).toBe(true); expect(JSON.stringify(calls)).not.toContain('strong enough');
  });
  it('sees only the tools of its task', async () => { const l = await lab({ make: { scope: { propose: false, calculate: false } } }); const n = (await l.c.listTools()).tools.map((t) => t.name); expect(n).toContain('task_context'); expect(n).toContain('project_inspect'); for (const x of ['proposal_create', 'validation_run', 'owned_inspect', 'research_search', 'firmware_build', 'requirements_update', 'task_open']) expect(n).not.toContain(x); expect(n.filter((x) => !x.startsWith('task_')).sort()).toEqual(allowed({ propose: false, calculate: false, owned: false, research: false }).sort()); expect(n).not.toContain('wiring_simulation_run'); expect(n.length).toBe(28); expect((await l.call('requirements_update', { project: l.p.id, requirements: [{ text: 'x' }] })).error).toBe(true); });
  it.each([['a wrong code', 'x'.repeat(32)], ['no code at all', '']])('gets nothing with %s, not even what an open connection may read', async (_n, task) => { const l = await lab({ task }); for (const t of ['project_list', 'component_search', 'task_context', 'project_inspect']) { const r = await l.call(t, t === 'project_inspect' ? { project: l.p.id } : {}).catch((e: Error) => ({ error: true, text: e.message })); expect(r.error, t).toBe(true); expect(r.text).not.toContain('Secret Lamp'); } expect((await l.c.listTools()).tools.length).toBe(4); });
  it('asks the owner and goes on with the answer', async () => { const l = await lab(); await l.call('task_context'); const w = l.call('task_ask', { question: 'Which supply?', options: ['27 W', '15 W'] }); await expect.poll(() => l.s.get(l.id).state).toBe('asking'); expect((await l.call('project_inspect', { project: l.p.id })).text).toMatch(/waits for an answer/); l.s.answer(l.id, '27 W'); expect((await w).json).toEqual({ answered: true, answer: '27 W' }); expect((await l.call('task_context')).json.questions).toEqual([{ 'you asked': 'Which supply?' }, { 'the owner answered': '27 W' }]); });
  it('is told when the owner stops the task while it waits', async () => { const l = await lab(); await l.call('task_context'); const w = l.call('task_ask', { question: 'Which supply?' }); await expect.poll(() => l.s.get(l.id).state).toBe('asking'); l.s.cancel(l.id); expect((await w).text).toMatch(/You stopped it|over/); });
  it('can come back after its connection broke, with the same limits', async () => { const l = await lab(); await l.call('task_context'); await l.c.close(); await expect.poll(() => l.s.get(l.id).connected).toBe(false); expect(l.s.get(l.id).state).toBe('active'); const k = await l.join(l.code); expect((await k.call('task_context')).json.left['Tool calls']).toBe(38); expect(l.s.lines(l.id).map((x) => x.text).join(' ')).toMatch(/connection ended.*connected again/); });
  it('says when the client is not the one the task was made for', async () => { const l = await lab({ name: 'Something else' }); await l.call('task_context'); expect(l.s.lines(l.id).some((x) => /calls itself "Something else". The task was made for Codex/.test(x.text))).toBe(true); });
  it('obeys the switch for all clients as well', async () => { const l = await lab(); await l.call('task_context'); l.e.store.setSetting('mcp.write', 'off'); expect((await l.call('proposal_create', { project: l.p.id, proposal: ITEM })).text).toMatch(/only read/); expect((await l.call('task_finish', { summary: 'Not possible', done: false })).json.state).toBe('failed'); });
});
describe('an open connection', () => {
  it('works as before, and can take over one task for good', async () => {
    const l = await lab({ task: false }); expect((await l.c.listTools()).tools.length).toBe(MCP_TOOLS.length); expect((await l.call('project_list')).text).toContain('Secret Lamp'); expect((await l.call('task_context')).text).toMatch(/does not work on a task/); expect((await l.call('task_open', { code: 'y'.repeat(20) })).error).toBe(true);
    expect((await l.call('task_open', { code: l.code })).json.request).toBe('Is the supply strong enough?'); expect((await l.call('project_list')).text).not.toContain('Secret Lamp'); expect((await l.call('requirements_update', { project: l.p.id, requirements: [{ text: 'x' }] })).text).toMatch(/proposal_create/); expect((await l.call('task_open', { code: l.code })).text).toMatch(/already works/); l.s.cancel(l.id); expect((await l.call('project_list')).error).toBe(true);
  });
  it('can be switched off, so that only tasks are possible', async () => { const l = await lab({ task: false }); l.e.store.setSetting('mcp.free', 'off'); expect((await l.call('project_list')).text).toMatch(/only work on tasks/); expect((await l.call('task_open', { code: l.code })).error).toBe(false); expect((await l.call('project_list')).error).toBe(false); });
});
it('the instructions fit into what clients read', () => { expect(TASK_INSTRUCTIONS.length).toBeLessThan(2000); });
it('works as a program of its own, and ends its connection when it is closed', async () => {
  const l = await lab({ task: false }); const t = new StdioClientTransport({ command: process.execPath, args: [`${ROOT}/src/mcp/server.ts`], env: { PATH: process.env.PATH ?? '', ALCHEMAX_DATA: l.dir, ALCHEMAX_TASK: l.code }, stderr: 'ignore' }); const c = new Client({ name: 'opencode', version: '1' }); await c.connect(t); const call = caller(c); expect((await call('task_context')).json.project).toBe(l.p.id); expect(l.s.get(l.id)).toMatchObject({ state: 'active', connected: true }); await c.close(); await expect.poll(() => l.s.get(l.id).connected, { timeout: 5000 }).toBe(false);
});
