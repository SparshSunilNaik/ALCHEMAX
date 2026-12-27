import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { fill, Plan, PLAN_MAX } from '../src/core/plan.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Loose, Registry, type Entry } from '../src/server/registry.ts';
import { Orchestrator, type RunRow } from '../src/server/orchestrator.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const entry = (name: string, run: Entry['run'], x: Partial<Entry> = {}): Entry => ({ name, title: name, purpose: 'For a test', input: z.object({ v: z.unknown().optional() }).strict(), output: Loose, needs: [], class: 'read', grant: 'read', effects: 'Nothing.', evidence: null, onError: '', timeoutMs: 1000, retries: 0, job: null, inPlans: true, mcp: false, run, ...x });
const sleep = (ms: number, s?: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
function lab(more: Entry[] = []) { const e = engine(); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const o = new Orchestrator(e, new Registry(more)); const extra = { desk: new Desk(e, e.dataDir), actor: 'owner' as const }; return { e, p, o, extra, go: (steps: object[], x: Partial<Parameters<Orchestrator['run']>[1]> = {}) => o.run({ goal: 'Test', steps: steps as never }, { projectId: p.id, extra, ...x }) }; }
const step = (id: string, tool: string, x: object = {}) => ({ id, tool, title: `Do ${id}`, ...x });

describe('a plan', () => {
  it('has a limit and no loops', () => {
    expect(Plan.safeParse({ goal: 'x', steps: Array.from({ length: PLAN_MAX + 1 }, (_, i) => step(`s${i}`, 'project_list')) }).success).toBe(false); expect(Plan.safeParse({ goal: 'x', steps: [step('a', 'x_y', { needs: ['b'] }), step('b', 'x_y')] }).success).toBe(false); expect(Plan.safeParse({ goal: 'x', steps: [step('a', 'x_y', { needs: ['a'] })] }).success).toBe(false); expect(Plan.safeParse({ goal: 'x', steps: [step('a', 'x_y'), step('a', 'x_y')] }).success).toBe(false);
    expect(Plan.safeParse({ goal: 'x', steps: [step('a', 'x_y'), step('b', 'x_y', { input: { v: { $from: 'a.id' } } })] }).success, 'a link needs the step it points to').toBe(false); expect(Plan.safeParse({ goal: 'x', steps: [step('a', 'rm -rf /')] }).success).toBe(false);
  });
  it('fills links from results and fails when there is nothing', () => { const r = new Map<string, unknown>([['a', { list: [{ id: 7 }] }]]); expect(fill({ x: [{ $from: 'a.list.0.id' }] }, r)).toEqual({ x: [7] }); expect(() => fill({ $from: 'a.nope' }, r)).toThrow('did not give'); expect(() => fill({ $from: 'a.constructor' }, r)).toThrow(); });
});
describe('the registry', () => {
  it('knows all tools of the AI clients and describes each one', () => { const all = new Registry().list(); expect(all.filter((x) => x.mcp).map((x) => x.name)).toEqual(MCP_TOOLS.map((t) => t.name)); for (const x of all) { expect(x.purpose.length).toBeGreaterThan(5); expect(x.effects).toBeTruthy(); expect(x.onError).toBeTruthy(); expect(x.timeoutMs).toBeGreaterThan(0); if (x.grant !== 'read') expect(x.effects, x.name).not.toBe(x.class === 'proposal' && x.name === 'invention_draft' ? '' : 'Nothing.'); } });
  it('lets no plan change a design or start a build tool', () => { const r = new Registry(); for (const n of ['requirements_update', 'component_add_to_project', 'wiring_connect', 'enclosure_generate', 'firmware_file_write', 'firmware_build', 'pcb_check', 'project_revision_create', 'hardware_measurement_record', 'evidence_inspect']) expect(() => r.forPlan(n), n).toThrow('only runs when you start it yourself'); expect(() => r.forPlan('shell')).toThrow('There is no tool'); for (const x of r.list().filter((y) => y.inPlans)) expect(['read', 'research', 'calculation', 'simulation', 'suggestion', 'proposal']).toContain(x.class); });
  it('retries nothing that writes', () => { for (const x of new Registry().list()) if (x.retries) expect(['research', 'read']).toContain(x.class); });
});
describe('the runner', () => {
  it('runs real tools in order, keeps their evidence and starts real jobs', async () => {
    const l = lab(); const r = await l.go([step('budget', 'power_budget_calculate', { input: { project: l.p.id } }), step('check', 'validation_run', { input: { project: l.p.id }, needs: ['budget'] })]); expect(r.run.status).toBe('done'); const [a, b] = r.run.steps; expect(a!.evidence).toHaveLength(1); expect(b!.tasks).toHaveLength(1); expect(l.e.store.task(b!.tasks[0]!)).toMatchObject({ engineer: 'volt', actor: 'owner', status: 'succeeded' }); expect(l.o.get(r.run.id).steps.map((s) => s.state)).toEqual(['done', 'done']); expect(l.e.store.project(l.p.id).version).toBe(l.p.version);
  });
  it('waits for what a step needs and runs the rest side by side', async () => {
    const log: string[] = []; let at = 0; let most = 0; const slow = (n: string, v: unknown = {}) => entry(n, async () => { at++; most = Math.max(most, at); log.push(`${n}>`); await sleep(30); log.push(`<${n}`); at--; return v as object; }); const l = lab([slow('one_a', { id: 'x1' }), slow('one_b'), slow('one_c'), entry('one_d', (_c, a: { v: unknown }) => ({ got: a.v }))]);
    const r = await l.go([step('a', 'one_a'), step('b', 'one_b'), step('c', 'one_c'), step('d', 'one_d', { needs: ['a'], input: { v: { $from: 'a.id' } } })]); expect(r.results.get('d')).toEqual({ got: 'x1' }); expect(most).toBe(2); expect(log.indexOf('<one_a')).toBeGreaterThan(-1);
  });
  it('never calls a run finished when an essential step failed', async () => {
    const bad = entry('bad_one', () => { throw new Error('secret path /x/y'); }); const l = lab([bad, entry('good_one', () => ({}))]); const err = console.error; console.error = () => {};
    try { const r = await l.go([step('a', 'bad_one'), step('b', 'good_one', { needs: ['a'] }), step('c', 'good_one')]); expect(r.run.status).toBe('failed'); expect(r.run.steps.map((s) => s.state)).toEqual(['failed', 'skipped', 'done']); expect(JSON.stringify(r.run)).not.toContain('secret path'); const q = await l.go([step('a', 'bad_one', { essential: false }), step('c', 'good_one')]); expect(q.run.status).toBe('partial'); } finally { console.error = err; }
  });
  it('stops a tool that hangs, also one that ignores the signal', async () => { const l = lab([entry('hang_on', () => new Promise(() => {}), { timeoutMs: 60 })]); const r = await l.go([step('a', 'hang_on')]); expect(r.run).toMatchObject({ status: 'failed', steps: [{ state: 'failed', tries: 1 }] }); expect(r.run.says).toContain('took longer'); });
  it('has a limit for the whole run', async () => { const l = lab([entry('nap_time', async (c) => { await sleep(400, c.signal); return {}; }, { timeoutMs: 5000 })]); const r = await l.go([step('a', 'nap_time'), step('b', 'nap_time', { needs: ['a'] })], { totalMs: 80 }); expect(r.run.status).toBe('cancelled'); expect(r.run.says).toContain('too long'); });
  it('tries again only as often as the tool allows', async () => { let n = 0; const l = lab([entry('net_try', () => { if (++n < 2) throw new z.ZodError([]); return { ok: 1 }; }, { retries: 1 }), entry('net_never', () => { n++; throw new z.ZodError([]); }, { retries: 1 })]); const err = console.error; console.error = () => {}; try { expect((await l.go([step('a', 'net_try')])).run.steps[0]).toMatchObject({ state: 'done', tries: 2 }); n = 0; expect((await l.go([step('a', 'net_never')])).run.steps[0]).toMatchObject({ state: 'failed', tries: 2 }); expect(n).toBe(2); } finally { console.error = err; } });
  it('cancels the run together with the job behind it', async () => {
    const l = lab(); l.o.registry.add(entry('long_job', (c) => c.engine.task('demo.pass', { title: 'Long work' }, async (t) => { await sleep(5000, t.signal); return { ok: true, summary: 'never' }; }), { timeoutMs: 9000 })); let row: RunRow | undefined; const p = l.go([step('a', 'long_job'), step('b', 'long_job', { needs: ['a'] })], { onChange: (r) => { row = r; } }); await sleep(60); l.o.cancel(row!.id); const r = await p; expect(r.run.status).toBe('cancelled'); expect(r.run.steps.map((s) => s.state)).toEqual(['cancelled', 'cancelled']); await sleep(20); expect(l.e.store.task(r.run.steps[0]!.tasks[0]!).status).toBe('cancelled'); expect(l.o.busy).toBe(0);
  });
  it('refuses another project, unknown input and a broken answer', async () => { const l = lab([entry('odd_answer', () => 'text')]); const other = l.e.store.createProject(cyberdeck(l.e.store.parts()), { origin: 'test' }); expect((await l.go([step('a', 'project_inspect', { input: { project: other.id } })])).run.says).toContain('may only touch the project'); expect((await l.go([step('a', 'project_inspect', { input: { project: l.p.id, extra: 1 } })])).run.says).toContain('cannot use'); expect((await l.go([step('a', 'odd_answer')])).run.says).toContain('expected form'); });
  it('says that a run was interrupted when ALCHEMAX stopped in the middle', () => { const l = lab(); l.e.store.db.run("INSERT INTO runs(id,project_id,goal,status,steps,pid,created) VALUES('run_x',?,'Test','running',?,?,?)", l.p.id, JSON.stringify([{ id: 'a', tool: 'x', title: 'A', class: 'read', state: 'running', says: '', tries: 1, ms: 0, essential: true, tasks: [], evidence: [] }]), 999_999, new Date().toISOString()); l.o.recover(); expect(l.o.get('run_x')).toMatchObject({ status: 'interrupted', steps: [{ state: 'cancelled' }] }); });
});
