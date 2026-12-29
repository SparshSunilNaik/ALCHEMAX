import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CLASSES } from '../src/core/plan.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { bounded, contractOf, contracts, REACH, REVISIONS, timeOf, toolsPage } from '../src/server/contract.ts';
import { Gateway } from '../src/server/gateway.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { RULES } from '../src/server/permit.ts';
import { run } from '../src/server/runner.ts';
import { MOST_IN } from '../src/mcp/drafting.ts';
import { emptyDoc } from '../src/core/project.ts';
import { engine } from './kit.ts';

/** Read in full by the tool itself, against the same strict forms as everywhere. The list for a program stays short that way. */ const LATER = /^proposal_(?:preview|submit|revise)\.items\[\](?:\.op)? fields$/;

let server: Server | null = null; afterEach(() => { server?.closeAllConnections(); server?.close(); server = null; });
type Node = Record<string, unknown> & { type?: string; properties?: Record<string, Node>; items?: Node; additionalProperties?: Node | boolean };
/** Every text and every list in an input needs an end, and no object may take fields that nobody has thought of. */
function loose(j: Node | undefined, at: string, out: string[] = []): string[] {
  if (!j || typeof j !== 'object') return out; if (j.type === 'string' && !('maxLength' in j) && !j.enum && !('const' in j) && !j.pattern) out.push(`${at} text`); if (j.type === 'array' && !('maxItems' in j)) out.push(`${at} list`); if (j.type === 'object' && j.additionalProperties !== false && !j.propertyNames) out.push(`${at} fields`);
  for (const [k, v] of Object.entries(j.properties ?? {})) loose(v, `${at}.${k}`, out); loose(j.items, `${at}[]`, out); for (const k of ['anyOf', 'oneOf', 'allOf']) for (const v of (j[k] as Node[] | undefined) ?? []) loose(v, at, out); if (typeof j.additionalProperties === 'object') loose(j.additionalProperties, `${at}{}`, out); for (const v of Object.values((j.$defs as Record<string, Node> | undefined) ?? {})) loose(v, `${at}$`, out); return out;
}
describe('the contract of a tool', () => {
  const l = contracts();
  it('exists for every tool of the clients and says everything', () => { expect(l.map((x) => x.id)).toEqual(MCP_TOOLS.map((x) => x.name)); for (const x of l) { expect(x.id).toMatch(/^[a-z][a-z0-9_]+$/); expect(x.purpose.length, x.id).toBeGreaterThan(20); expect(CLASSES).toHaveProperty(x.class); expect(REACH).toHaveProperty(x.reach); expect(REVISIONS).toHaveProperty(x.revision); expect(x.effects, x.id).toMatch(/\.$/); expect(x.onError.length).toBeGreaterThan(10); expect(x.timeoutMs).toBeGreaterThan(0); expect(x.timeoutMs).toBeLessThanOrEqual(930_000); expect(x.output, x.id).toBeTypeOf('object'); } });
  it('is the same as the page in the documentation', () => { expect(readFileSync(join(import.meta.dirname, '..', 'docs', 'TOOLS.md'), 'utf8').replaceAll('\r\n', '\n')).toBe(toolsPage()); });
  it('gives every input an end', () => { expect(l.flatMap((x) => loose(x.input as Node, x.id)).filter((x) => !LATER.test(x))).toEqual([]); });
  it('the inputs that are only described here are read in full by the tool, and have an end too', () => { const names = ['proposal_preview', 'proposal_submit', 'proposal_revise']; const item = (op: object, more: object = {}) => ({ id: 'a', op, ...more }); const e = engine(); const p = e.store.createProject(emptyDoc('Lamp'), { origin: 'test' });
    for (const n of names) { const t = MCP_TOOLS.find((x) => x.name === n)!; const a = (items: unknown[]) => ({ project: p.id, version: 1, ...(n === 'proposal_submit' ? { title: 'x' } : n === 'proposal_revise' ? { id: 'x', why: 'x' } : {}), items }); if (n === 'proposal_preview') delete (a([]) as { version?: number }).version; const long = t.input.safeParse(a([item({ op: 'firmware.file', path: 'src/x.c', text: 'x'.repeat(MOST_IN) })])); expect(long.success, n).toBe(false); }
    const t = MCP_TOOLS.find((x) => x.name === 'proposal_submit')!; const run = (items: unknown[]) => t.run(e, t.input.parse({ project: p.id, version: 1, title: 'x', items }) as never, { desk: null as never }) as Promise<unknown>; return Promise.all([[item({ op: 'question.add', text: 'x', command: 'rm' })], [item({ op: 'question.add', text: 'x' }, { reason: 'x' })], [item({ op: 'shell.run', text: 'x' })], [item({ op: 'question.add', text: 'x'.repeat(2001) })], [item({ op: 'mech.do', do: { do: 'case.start', l: 1e9, w: 1, h: 1 } })]].map((x) => expect(run(x), JSON.stringify(x).slice(0, 120)).rejects.toThrow(/cannot be read/))).then(() => { expect(e.store.proposals(p.id)).toEqual([]); }); });
  it('refuses fields that it does not know, for every tool', () => { for (const t of MCP_TOOLS) { const v = t.input.safeParse({ command: 'rm -rf /' }); expect(v.success, t.name).toBe(false); expect(v.error!.issues.some((i) => i.code === 'unrecognized_keys'), t.name).toBe(true); } });
  it('calls something reading only when it writes nothing', () => { for (const x of l) if (x.grant !== 'read') expect(x.class === 'read' && x.id !== 'task_context', x.id).toBe(false); for (const x of l.filter((y) => y.class === 'entry' || y.class === 'approved')) { expect(x.task, x.id).toBe('never'); expect(x.plans, x.id).toBe(false); } expect(l.filter((x) => x.class === 'simulation').map((x) => x.id)).toEqual(['simulation_run', 'circuit_simulate', 'wiring_simulation_run']); });
  it('agrees with what a task may do', () => { for (const x of l) if (!x.id.startsWith('task_')) expect(x.task === 'never', x.id).toBe(!Object.hasOwn(RULES, x.id)); expect(l.find((x) => x.id === 'proposal_create')).toMatchObject({ revision: 'seen', task: 'propose', costs: { calls: 1, proposals: 1 } }); });
  it('covers the tools of the conversation as well', () => { const e = engine(); for (const x of labRegistry(new Minds(e, new Gateway(e))).list().filter((y) => !y.mcp)) { const c = contractOf(x); expect(c.clients, x.name).toBe(false); expect(c.class === 'approved' || c.class === 'entry', x.name).toBe(false); expect(z.string().min(5).safeParse(c.effects).success, x.name).toBe(true); } });
});
describe('a call that is stopped', () => {
  const alive = (mark: string) => spawnSync('ps', ['-axo', 'command'], { encoding: 'utf8' }).stdout.split('\n').filter((x) => x.includes(mark)).length;
  it.skipIf(process.platform === 'win32')('takes down the program that it has started', async () => {
    const e = engine(); const mark = `alchemax-stop-${process.pid}-${Date.now()}`; const stop = new AbortController(); const work = bounded(e, 'power_budget_calculate', { signal: stop.signal, stopped: 'Stopped by a test.' }, () => e.task('power.budget', { title: 'A long one' }, async (ctx) => { const r = await run(process.execPath, ['-e', `setInterval(()=>{},1000)//${mark}`], { cwd: '/', timeoutMs: 60_000, signal: ctx.signal }); return { ok: r.ended === 'exit', summary: r.ended }; }));
    work.catch(() => undefined); await expect.poll(() => alive(mark), { timeout: 5000 }).toBeGreaterThan(0); stop.abort(); await expect(work).rejects.toThrow('Stopped by a test.'); await expect.poll(() => alive(mark), { timeout: 5000 }).toBe(0);
  });
  it('is stopped when another program has ended the work', async () => { const e = engine(); let over = false; const work = bounded(e, 'project_inspect', { stopped: 'Over.', over: () => over }, () => new Promise(() => undefined)); work.catch(() => undefined); over = true; await expect(work).rejects.toThrow('Over.'); });
  it('knows its time from the contract', () => { expect(timeOf('circuit_simulate')).toBe(60_000); expect(timeOf('research_search')).toBe(90_000); expect(timeOf('project_inspect')).toBe(10_000); });
});
describe('how often one message may ask a model', () => {
  it('has an end, second attempts included, and other messages are not touched', async () => {
    let n = 0; server = createServer((q, r) => { r.setHeader('content-type', 'application/json'); if (q.url !== '/api/chat') return void r.end(JSON.stringify(q.url === '/api/tags' ? { models: [{ name: 'small:1', size: 1 }] } : { capabilities: ['completion'] })); n++; r.end(JSON.stringify({ message: { content: '{"no":1}' } })); }); await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok)); const e = engine(); const g = new Gateway(e, new Ollama((server.address() as AddressInfo).port)); const ask = () => g.ask('ollama', 'small:1', { purpose: 'sort', messages: [{ role: 'user', content: 'x' }], schema: z.object({ yes: z.number() }) }, new AbortController().signal).then(() => 'ok', (x: Error & { kind?: string }) => x.kind);
    // The model never keeps to the form, so each question costs two calls.
    const said = await g.capped(4, async () => { const l = []; for (let i = 0; i < 4; i++) l.push(await ask()); return l; }); expect(said).toEqual(['misfit', 'misfit', 'busy', 'busy']); expect(n).toBe(4); expect(await ask()).toBe('misfit'); expect(n).toBe(6);
    // Work that goes through the queue of jobs counts for the message that has asked for it.
    await g.capped(2, () => e.task('model.propose', { title: 'x' }, async () => { await ask(); return { ok: true, summary: String(await ask()) }; })).then((t) => expect(t.summary).toBe('busy'));
  });
});
