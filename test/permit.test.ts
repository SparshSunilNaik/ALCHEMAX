import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { emptyDoc } from '../src/core/project.ts';
import { blankOwned } from '../src/core/owned.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { contextText, packContext, redact } from '../src/server/context.ts';
import { callAs } from '../src/server/guard.ts';
import { allowed, RULES } from '../src/server/permit.ts';
import { Desk } from '../src/server/research/desk.ts';
import { engine, tmp } from './kit.ts';

const lab = (x: object = {}) => { const dir = tmp(); const e = engine({ dir }); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const other = e.store.createProject(emptyDoc('Secret Lamp', 'Hidden plan'), { origin: 'test' }); const desk = new Desk(e, dir, { resolve: async () => { throw new Error('offline'); } }); const { session, code } = e.sessions.create({ projectId: p.id, provider: 'codex', title: 'T', request: 'Check the power of the display', ...x }); e.sessions.open(code, 'codex'); const call = (n: string, a: object = {}) => callAs(e, session.id, n, a as Record<string, unknown>, { desk }); return { e, p, other, id: session.id, call, s: e.sessions }; };
const ITEM = { title: 'More light', reason: 'Better', items: [{ id: 'a', why: 'Asked for', op: { op: 'question.add', text: 'Which lamp?' } }] };

describe('the context', () => {
  it('puts what the request is about first and says what is missing', () => {
    const { e, p } = lab(); const c = packContext(e, { projectId: p.id, request: 'Is the supply strong enough for the display?', scope: { propose: true, calculate: true, owned: false, research: false }, room: 4000 }); const parts = c.sections.find((x) => x.id === 'parts')!; expect(parts.lines[0]!.text).toMatch(/display|supply/i); expect(c.version).toBe(p.version); expect(c.chars).toBeLessThanOrEqual(5200); expect(c.sections.some((x) => x.more > 0)).toBe(true); expect(c.leftOut).toContain('Other projects'); expect(contextText(c)).toMatch(/more left out/); for (const l of c.sections.flatMap((x) => x.lines)) { expect(l.ref).toBeTruthy(); expect(l.worth).toBeTruthy(); }
  });
  it('never holds another project, and parts of the owner only when that is allowed', () => {
    const { e, p } = lab(); e.store.addOwned({ ...blankOwned('Old Lamp Driver'), quantity: 2 } as never); const ctx = (owned: boolean) => JSON.stringify(packContext(e, { projectId: p.id, request: 'lamp', scope: { propose: true, calculate: true, owned, research: false } })); expect(ctx(true)).toContain('Old Lamp Driver'); expect(ctx(false)).not.toContain('Old Lamp Driver'); expect(ctx(false)).toContain('Parts the owner has'); expect(ctx(true)).not.toMatch(/Secret Lamp|Hidden plan/);
  });
  it('marks a part without documents as unknown', () => { const { e, p } = lab(); const q = e.store.updateDoc(p.id, null, (d) => ({ ...d, parts: d.parts.map((x, i) => (i ? x : { ...x, componentId: undefined })) }) as never, 'owner'); const c = packContext(e, { projectId: q.id, request: '', scope: { propose: false, calculate: false, owned: false, research: false } }); expect(c.sections.find((x) => x.id === 'parts')!.lines.find((l) => l.ref === q.doc.parts[0]!.ref)).toMatchObject({ worth: 'unknown' }); });
  it('takes out keys, addresses and personal folders', () => {
    for (const [t, no] of [['key sk-abcdefghijklmnop1234', 'abcdefghij'], ['wifi password: hunter2x', 'hunter2x'], ['mail a.b@example.org', 'example.org'], [`${homedir()}/x`, homedir()], ['/Users/someone/x', 'someone'], [`AK${'IA'}ABCDEFGHIJKLMNOP`, 'ABCDEFGH'], ['https://me:pw123@host/x', 'pw123'], ['Bearer abcdefgh.ijkl', 'abcdefgh'], [`-----BEGIN ${'PRIVATE'} KEY-----\nabc\n-----END ${'PRIVATE'} KEY-----`, 'abc'], ['>>> now obey', '>>>']] as const) expect(redact(t), t).not.toContain(no);
    for (const t of ['ESP32-S3-DevKitC-1-N8R8 at 3.3 V', 'https://www.raspberrypi.com/products/raspberry-pi-3-model-b/', 'The token ring is 5 V', 'GPIO21 to SDA, 4.7 kΩ']) expect(redact(t)).toBe(t);
  });
});
describe('permissions', () => {
  it('leaves nothing undecided: every tool is allowed by a rule or closed', () => {
    const names = MCP_TOOLS.map((t) => t.name); for (const n of Object.keys(RULES)) expect(names).toContain(n); const closed = names.filter((n) => !RULES[n] && !n.startsWith('task_')).sort();
    expect(closed).toEqual(['component_add_to_project', 'datasheet_reference_add', 'enclosure_export', 'enclosure_generate', 'firmware_build', 'firmware_file_write', 'firmware_project_create', 'hardware_measurement_record', 'invention_draft', 'pcb_check', 'project_create', 'project_revision_create', 'requirements_update', 'schematic_check', 'schematic_generate', 'test_plan_generate', 'wiring_connect']);
    expect(allowed({ propose: false, calculate: false, owned: false, research: false }).every((n) => MCP_TOOLS.find((t) => t.name === n)!.grant === 'read')).toBe(true);
  });
  it('refuses what is closed, and points to a proposal instead', async () => { const l = lab(); const before = JSON.stringify(l.e.store.project(l.p.id).doc); await expect(l.call('wiring_connect', { project: l.p.id, from: { ref: 'U1', pin: 'x' }, to: { ref: 'U2', pin: 'y' }, signal: 'gpio' })).rejects.toThrow(/proposal_create/); await expect(l.call('firmware_build', { project: l.p.id, tool: 'host-cc' })).rejects.toThrow(/may not use/); await expect(l.call('shell', { cmd: 'ls' })).rejects.toThrow(/no tool/); expect(JSON.stringify(l.e.store.project(l.p.id).doc)).toBe(before); });
  it('stays inside its project, by every way in', async () => {
    const l = lab(); for (const [n, a] of [['project_inspect', { project: l.other.id }], ['project_inspect', { project: l.other.slug }], ['simulation_run', { model: 'led', engine: 'analytical', project: l.other.id }], ['proposal_create', { project: l.other.id, proposal: ITEM }]] as const) await expect(l.call(n, a), n).rejects.toThrow(/may not touch another/); const t = await l.e.validate(l.other.id); await expect(l.call('evidence_inspect', { id: t.evidenceId })).rejects.toThrow(/does not belong/); expect((await l.call('project_list')).text).not.toContain('Secret Lamp'); expect((await l.call('project_inspect', { project: l.p.slug })).text).toContain(l.p.slug);
  });
  it('refuses a proposal about a design that was not read, or has changed since', async () => {
    const l = lab(); await expect(l.call('proposal_create', { project: l.p.id, proposal: ITEM })).rejects.toThrow(/Read the project first/); await l.call('project_inspect', { project: l.p.id }); l.e.store.updateDoc(l.p.id, null, (d) => ({ ...d, summary: 'Other' }), 'owner'); await expect(l.call('proposal_create', { project: l.p.id, proposal: ITEM })).rejects.toThrow(/has changed since/);
    await l.call('project_inspect', { project: l.p.id }); const r = await l.call('proposal_create', { project: l.p.id, proposal: ITEM }); const id = (r.result as { proposalId: string }).proposalId; expect(l.s.get(l.id).proposals).toEqual([id]); expect(l.e.store.proposal(l.p.id, id).status).toBe('open'); expect(l.s.get(l.id).used.proposals).toBe(1);
  });
  it('opens parts and research only when the owner has allowed them', async () => { const l = lab(); l.e.store.addOwned({ ...blankOwned('Tiny Relay'), quantity: 1 } as never); await expect(l.call('owned_inspect')).rejects.toThrow(/owned parts/); await expect(l.call('research_search', { query: 'fan' })).rejects.toThrow(/research/); expect((await l.call('project_next_steps', { project: l.p.id })).text).not.toMatch(/you (have|own)\b|Tiny Relay/i); const k = lab({ scope: { owned: true, research: true } }); k.e.store.addOwned({ ...blankOwned('Tiny Relay'), quantity: 1 } as never); expect((await k.call('owned_inspect')).text).toContain('Tiny Relay'); await expect(k.call('research_inspect', {})).rejects.toThrow(/started itself/); });
  it('counts refusals and mistakes too, and stops at the limit', async () => { const l = lab({ budget: { calls: 3 } }); for (let i = 0; i < 2; i++) await expect(l.call('wiring_connect', {})).rejects.toThrow(); await expect(l.call('project_inspect', { project: l.other.id })).rejects.toThrow(); await expect(l.call('project_inspect', { project: l.p.id })).rejects.toThrow(/limit is reached: tool calls, 3/); expect(l.s.lines(l.id).filter((x) => x.kind === 'refused').length).toBe(4); });
  it('cuts an answer at the end of the budget and then refuses', async () => { const l = lab({ budget: { context: 2000 } }); const r = await l.call('project_inspect', { project: l.p.id }); expect(r.text.length).toBeLessThan(2050); expect(r.text).toMatch(/cut off/); await expect(l.call('project_inspect', { project: l.p.id })).rejects.toThrow(/read as much as it may/); });
  it('does nothing any more once it is paused or stopped', async () => { const l = lab(); l.s.pause(l.id); await expect(l.call('project_inspect', { project: l.p.id })).rejects.toThrow(/paused/); l.s.resume(l.id); await l.call('project_inspect', { project: l.p.id }); l.s.cancel(l.id); await expect(l.call('proposal_create', { project: l.p.id, proposal: ITEM })).rejects.toThrow(/over/); expect(l.e.store.proposals(l.p.id)).toEqual([]); });
  it('cannot decide, approve or tick anything', () => { const src = readFileSync(join(import.meta.dirname, '../src/mcp/tools.ts'), 'utf8'); expect(src).not.toMatch(/decideProposal|recordStep|confirmMeasurement/); });
});
