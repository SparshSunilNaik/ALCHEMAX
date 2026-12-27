import { describe, expect, it } from 'vitest';
import { newsOf, TOOL_CREW } from '../src/core/crew.ts';
import { ENGINEER_IDS, type LabEvent } from '../src/core/events.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { callAs } from '../src/server/guard.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Director } from '../src/web/crew/director.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

function lab(provider = 'codex') { const dir = tmp(); const e = engine({ dir }); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const { session, code } = e.sessions.create({ projectId: p.id, provider, title: 'Look', request: 'Look at it' }); e.sessions.open(code, 'codex-mcp-client'); const desk = new Desk(e, dir); return { e, p, id: session.id, call: (n: string, a: object = {}) => callAs(e, session.id, n, { project: p.id, ...a }, { desk }) }; }
const events = (e: ReturnType<typeof engine>, from = 0) => e.store.events({ after: from }) as LabEvent[];

describe('the engineers and work that somebody else asked for', () => {
  it('has somebody for every tool, and nobody for a tool that does not exist', () => { expect(Object.keys(TOOL_CREW).sort()).toEqual(MCP_TOOLS.map((t) => t.name).sort()); for (const [id] of Object.values(TOOL_CREW)) expect(ENGINEER_IDS).toContain(id); expect(newsOf('constructor', true, 'codex')).toEqual([]); expect(newsOf('shell', true, 'codex')).toEqual([]); });
  it('says who asked, and never believes a name that a program gives itself', () => { expect(newsOf('component_inspect', true, 'codex')).toEqual([['scout', 'Codex read a part']]); expect(newsOf('component_inspect', true, undefined)).toEqual([['scout', 'an AI client read a part']]); expect(newsOf('wiring_connect', false, 'claude-code')).toEqual([['flux', 'Claude Code was refused']]); });
  it('shows a tool that starts a job only as that job, with the name of who asked', async () => {
    const l = lab(); const from = l.e.store.lastSeq(); await l.call('power_budget_calculate'); const ev = events(l.e, from).filter((x) => x.type.startsWith('task.')); expect(ev.map((x) => [x.type, (x.payload as { by?: string }).by])).toEqual([['task.queued', 'codex'], ['task.running', 'codex'], ['task.succeeded', 'codex']]); expect(newsOf('power_budget_calculate', true, 'codex')).toEqual([]);
    const d = new Director({ seq: from, reduced: true }); d.feed(ev[0]!); d.step(20); expect(d.actor('volt').job).toMatchObject({ by: 'codex' }); expect(d.actors.filter((a) => a.job)).toHaveLength(1);
    expect(l.e.store.engineers().find((x) => x.id === 'volt')!.lastDone).toMatchObject({ provider: 'codex', session: l.id, tool: 'power_budget_calculate', actor: 'mcp' });
  });
  it('nobody moves for a call that never happened', () => { const d = new Director({ seq: 5, reduced: true }); d.step(5000); expect(d.actors.every((a) => !a.job && !a.news)).toBe(true); d.feed({ seq: 4, type: 'mcp.call', payload: { tool: 'component_inspect', ok: true, client: 'x', provider: 'codex' } } as unknown as LabEvent); expect(d.actor('scout').news).toBe(''); });
  it('shows a question and a proposal as something that waits for the owner', async () => {
    const l = lab(); await l.call('project_inspect'); await l.call('proposal_create', { proposal: { title: 'Ask about the cable', reason: 'It matters', items: [{ id: 'a', why: 'Not known', op: { op: 'question.add', text: 'How long is the cable?' } }] } }); expect(l.e.store.engineers().find((x) => x.id === 'scout')!.waiting).toMatchObject([{ title: 'Ask about the cable', projectId: l.p.id }]); expect(l.e.store.engineers().find((x) => x.id === 'volt')!.waiting).toEqual([]);
    const from = l.e.store.lastSeq(); l.e.sessions.ask(l.id, 'How long?'); const d = new Director({ seq: from, reduced: true }); for (const x of events(l.e, from)) d.feed(x); expect(d.actor('scout').news).toBe('Codex has a question for you');
  });
});
