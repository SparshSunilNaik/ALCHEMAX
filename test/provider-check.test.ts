// "Connected" is six facts. None of them may be concluded from another one, and the questions for the owner stay as they were frozen.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { ladder, LADDER, type Seen } from '../src/core/capabilities.ts';
import { railBudgets } from '../src/core/budget.ts';
import { buildMcp } from '../src/mcp/server.ts';
import { ROOT } from '../src/server/engine.ts';
import { checkedBy, score, SET } from '../src/server/providercheck.ts';
import { example } from '../starters/examples.ts';
import { engine, tmp } from './kit.ts';

const none: Seen = { file: null, version: null, found: false, connected: null, tool: null, checked: null, finished: null }; const shown = (s: Seen) => ladder(s).filter((x) => x.is === 'shown').map((x) => x.rung);
describe('Six facts', () => {
  it('each stands for itself', () => {
    const one: [keyof typeof LADDER, Partial<Seen>][] = [['configured', { file: '.mcp.json' }], ['discovered', { found: true, version: '1.2.3' }], ['connected', { connected: '2026-12-28' }], ['tool', { tool: { on: '2026-12-28', name: 'project_list' } }], ['reasoning', { checked: { on: '2026-12-28', right: 22, of: 24, passed: true, model: null } }], ['workflow', { finished: '2026-12-28' }]];
    expect(shown(none)).toEqual([]); for (const [r, x] of one) expect(shown({ ...none, ...x }), r).toEqual([r]); for (const [r, x] of one) { const all = Object.assign({}, none, ...one.filter(([q]) => q !== r).map(([, y]) => y)) as Seen; void x; expect(shown(all), `without ${r}`).not.toContain(r); }
    expect(ladder({ ...none, checked: { on: 'x', right: 12, of: 24, passed: false, model: null } }).find((x) => x.rung === 'reasoning')!.is).toBe('failed');
  });
  it('a connection without a tool is recorded as a connection', async () => { const e = engine(); const server = buildMcp(e); const [a, b] = InMemoryTransport.createLinkedPair(); const c = new Client({ name: 'codex-mcp-client', version: '1' }); await Promise.all([server.connect(a), c.connect(b)]); await expect.poll(() => e.store.setting('seen.codex', '')).toMatch(/^\d{4}-/); expect(e.store.setting('seen.claude-code', '')).toBe(''); expect(e.store.db.all("SELECT 1 FROM events WHERE type='mcp.call'")).toEqual([]); await c.close(); });
});
describe('The frozen questions', () => {
  it('are the ones the answers belong to', () => { expect(createHash('sha256').update(readFileSync(join(ROOT, 'bench/provider/QUESTIONS.md'), 'utf8').replaceAll('\r\n', '\n')).digest('hex')).toBe(SET.sha256); });
  it('have answers that agree with the records', () => {
    const e = engine(); const [t, d] = [example('temperature', e.store.parts()), example('desk', e.store.parts())]; const wire = (x: typeof t, a: string) => x.connections.flatMap((c) => (`${c.from.ref}.${c.from.pin}` === a ? [`${c.to.ref}.${c.to.pin}`] : `${c.to.ref}.${c.to.pin}` === a ? [`${c.from.ref}.${c.from.pin}`] : [])); const rail = (x: typeof t, id: string) => railBudgets(x, e.store.lookup).find((b) => b.rail.id === id)!;
    const facts: Record<string, string> = {}; facts[1] = wire(t, 'S1.SDA')[0] === 'U1.IO21' ? 'B' : 'x'; facts[2] = wire(t, 'U1.IO21').sort().join() === 'DS1.Data,S1.SDA' ? 'C' : 'x'; facts[3] = t.parts.find((p) => p.ref === 'R1')!.ohms === 330 ? 'B' : 'x'; facts[5] = rail(t, 'v33').capacity === null ? 'D' : 'x'; facts[7] = rail(t, 'v33').typOnly.includes('DS1') ? 'B' : 'x'; facts[8] = wire(t, 'SW1.1')[0] === 'U1.IO19' ? 'B' : 'x';
    facts[10] = d.rails.find((r) => r.id === 'v5')!.partRef === 'U2' ? 'B' : 'x'; facts[11] = rail(d, 'v5').capacity === 5_000_000 ? 'C' : 'x'; facts[12] = wire(d, 'S1.VIN')[0] === 'U3.VOUT' ? 'C' : 'x'; facts[13] = rail(d, 'v5').unknown.includes('FAN1') ? 'D' : 'x'; facts[14] = rail(d, 'v12').capacity === null ? 'D' : 'x'; facts[15] = wire(d, 'S1.SDA')[0] === 'U1.GP4' && wire(d, 'S1.SCL')[0] === 'U1.GP5' ? 'B' : 'x';
    const r = score(facts); expect(r.wrong).toEqual([]); expect(r.right).toBe(Object.keys(facts).length);
  });
  it('need the careful ones as well, and nonsense counts as no answer', () => { expect(score(null)).toMatchObject({ right: 0, passed: false }); expect(score({ 1: 7, 2: 'Z', 3: ['B'] }).missing).toHaveLength(24); expect(SET.care.every((n) => score({}).careless.includes(n))).toBe(true); });
  it('a result counts only for these questions and this program', () => { const dir = tmp(); mkdirSync(join(dir, 'provider-checks')); const put = (x: object) => writeFileSync(join(dir, 'provider-checks', 'codex.json'), JSON.stringify({ provider: 'codex', model: null, on: '2026-12-28T00:00:00.000Z', set: SET.sha256, answers: { 1: 'A' }, ...x })); put({}); expect(checkedBy(dir, 'codex')).toMatchObject({ of: 24, passed: false }); /* A file cannot say itself that it was enough. */ put({ right: 24, passed: true }); expect(checkedBy(dir, 'codex')).toBeNull(); put({}); expect(checkedBy(dir, 'opencode')).toBeNull(); put({ set: 'a'.repeat(64) }); expect(checkedBy(dir, 'codex')).toBeNull(); put({ provider: 'opencode' }); expect(checkedBy(dir, 'codex')).toBeNull(); });
});
