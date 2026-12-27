import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../src/core/project.ts';
import { NEXT, OPEN, SESSION_STATES, type SessionState } from '../src/core/session.ts';
import { makeBackup, restoreBackup } from '../src/server/backup.ts';
import { Engine } from '../src/server/engine.ts';
import { engine, tmp } from './kit.ts';

const lab = (dir = tmp()) => { const e = engine({ dir }); const p = e.store.createProject(emptyDoc('Lamp'), { origin: 'test' }); const start = (x: object = {}) => e.sessions.create({ projectId: p.id, provider: 'codex', title: 'Look', request: 'Look at the lamp', ...x }); return { e, p, start, s: e.sessions, dir }; };
const past = (e: Engine, id: string, col: 'until' | 'created') => { const db = e.store.db; if (col === 'created') db.raw.exec('DROP TRIGGER sessions_fixed'); db.run(`UPDATE sessions SET ${col}=? WHERE id=?`, new Date(Date.now() - 48 * 3_600_000).toISOString(), id); };

describe('sessions', () => {
  it('goes from a prepared request to a result, and writes down each step', () => {
    const { s, start, e, p } = lab(); const { session, code } = start(); expect(session).toMatchObject({ projectId: p.id, state: 'ready', provider: 'codex', baseVersion: 1, scope: { propose: true, calculate: true, owned: false, research: false } });
    expect(s.open(code, 'codex-mcp-client')).toMatchObject({ state: 'active', client: 'codex-mcp-client' }); s.ask(session.id, 'Which voltage?', ['5 V', '12 V']); expect(s.get(session.id)).toMatchObject({ state: 'asking', question: { options: ['5 V', '12 V'] } }); s.answer(session.id, '5 V'); s.finish(session.id, 'It fits', ['Measure it']);
    expect(s.get(session.id)).toMatchObject({ state: 'done', question: null, result: { summary: 'It fits', open: ['Measure it'] } }); expect(s.lines(session.id).map((l) => l.kind)).toEqual(['state', 'state', 'state', 'ask', 'state', 'answer', 'state']);
    const news = e.store.events({ projectId: p.id }).filter((x) => x.type === 'session.state'); expect(news.length).toBe(5); expect(JSON.stringify(news)).not.toMatch(/Look at the lamp|voltage/);
  });
  it('knows every way from one state to another, and none out of the end', () => {
    const { s, start, e } = lab(); const all = Object.keys(SESSION_STATES) as SessionState[];
    for (const from of all) for (const to of all) { const { session: x } = start(); e.store.db.run('UPDATE sessions SET state=? WHERE id=?', from, x.id); if (NEXT[from].includes(to)) expect(s.move(x.id, to, 'x').state).toBe(to); else expect(() => s.move(x.id, to, 'x'), `${from} to ${to}`).toThrow(/over|not possible/); s.remove(x.id); }
    for (const x of all.filter((y) => !OPEN.includes(y))) expect(NEXT[x]).toEqual([]);
  });
  it('gives the code out once and keeps only a fingerprint', () => { const { s, start, e } = lab(); const { session, code } = start(); expect(JSON.stringify(e.store.db.all('SELECT * FROM sessions'))).not.toContain(code); expect(s.get(session.id)).not.toHaveProperty('code'); expect(JSON.stringify(s.get(session.id))).not.toContain(code); expect(() => s.byCode('wrong')).toThrow(/belongs to no open session/); s.cancel(session.id); expect(() => s.open(code, 'x')).toThrow(/belongs to no open session/); });
  it('lets a client come back with what it has used', () => { const { s, start } = lab(); const { session, code } = start(); s.open(code, 'a'); s.spend(session.id, { calls: 3 }); expect(s.open(code, 'a')).toMatchObject({ state: 'active', used: { calls: 3 } }); expect(s.lines(session.id).some((l) => l.text === 'a connected again.')).toBe(true); });
  it('takes from the budget in one step, or not at all', () => {
    const { s, start } = lab(); const { session: x, code } = start({ budget: { calls: 2, context: 100 } }); expect(() => s.spend(x.id, { calls: 1 })).toThrow(/over|answer|run/); s.open(code, 'a'); s.spend(x.id, { calls: 1, context: 60 }); expect(() => s.spend(x.id, { calls: 1, context: 60 })).toThrow(/characters it may read, 100/); expect(s.get(x.id).used).toMatchObject({ calls: 1, context: 60 }); s.spend(x.id, { calls: 1 }); expect(() => s.spend(x.id, { calls: 1 })).toThrow(/tool calls, 2 in all/);
  });
  it('cannot be given better terms later', () => { const { start, e } = lab(); const { session } = start(); for (const c of ['scope', 'budget', 'project_id', 'request', 'provider']) expect(() => e.store.db.run(`UPDATE sessions SET ${c}='{}' WHERE id=?`, session.id), c).toThrow(/cannot be changed/); });
  it('refuses budgets and scopes beyond the limits', () => { const { start } = lab(); expect(() => start({ budget: { calls: 9999 } })).toThrow(/not valid/); expect(() => start({ scope: { shell: true } })).toThrow(/not valid/); expect(() => start({ provider: 'nobody' })).toThrow(/not known/); expect(() => start({ threadId: 'th-other' })).toThrow(/another project/); });
  it('stops the clock while it is paused, and keeps a question through a pause', () => {
    const { s, start, e } = lab(); const { session: x, code } = start({ budget: { minutes: 10 } }); s.open(code, 'a'); e.store.db.run('UPDATE sessions SET until=? WHERE id=?', new Date(Date.now() + 60_000).toISOString(), x.id); s.ask(x.id, 'Which?'); expect(s.get(x.id).until).toBeNull(); s.pause(x.id); expect(() => s.answer(x.id, 'a')).toThrow(); expect(s.resume(x.id)).toMatchObject({ state: 'asking', question: { text: 'Which?' } }); const y = s.answer(x.id, 'this'); const left = Date.parse(y.until!) - Date.now(); expect(left).toBeGreaterThan(50_000); expect(left).toBeLessThan(61_000);
  });
  it('ends when the time is used up, or when nobody comes', () => { const { s, start, e } = lab(); const a = start(); s.open(a.code, 'a'); past(e, a.session.id, 'until'); expect(() => s.spend(a.session.id, { calls: 1 })).toThrow(/time was used up/); const b = start(); past(e, b.session.id, 'created'); expect(s.get(b.session.id).state).toBe('expired'); });
  it('belongs to one project and goes with it', () => { const { s, start, e } = lab(); const { session: x } = start(); const other = e.store.createProject(emptyDoc('Other'), { origin: 'test' }); expect(s.list(other.id)).toEqual([]); expect(() => s.get(x.id, other.id)).toThrow(/does not exist/); });
  it('does not pile up', () => { const { s, start, e } = lab(); for (let i = 0; i < 10; i++) start(); expect(() => start()).toThrow(/Ten sessions/); for (const x of s.list(null)) s.cancel(x.id); for (let i = 0; i < 62; i++) s.cancel(start().session.id); expect(s.list(null).length).toBeLessThanOrEqual(62); expect(s.clear(null)).toBeGreaterThan(50); expect(s.list(null)).toEqual([]); expect(e.store.db.get('SELECT count(*) AS n FROM session_log')).toEqual({ n: 0 }); });
  it('is stopped from another program', async () => {
    const { s, start, dir } = lab(); const { session: x, code } = start(); s.open(code, 'a'); const w = s.worker(x.id); const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { Engine } from ${JSON.stringify(join(import.meta.dirname, '../src/server/engine.ts'))}; const e = new Engine(${JSON.stringify(dir)}); e.sessions.cancel(${JSON.stringify(x.id)}); e.close();`], { encoding: 'utf8' }); expect(r.status, r.stderr).toBe(0); await expect.poll(() => w.signal.aborted, { timeout: 3000 }).toBe(true); w.release(); expect(() => s.spend(x.id, { calls: 1 })).toThrow(/You stopped it/);
  });
  it('is called interrupted when its program is gone, but a client may come back', () => { const { s, start, e } = lab(); const a = start({ provider: 'ollama' }); s.open(a.code, 'lab'); s.worker(a.session.id).release(); e.store.db.run('UPDATE sessions SET held=1, pid=999999 WHERE id=?', a.session.id); const b = start(); s.open(b.code, 'codex'); s.recover(); expect(s.get(a.session.id).state).toBe('interrupted'); expect(s.get(b.session.id).state).toBe('active'); });
  it('opens nothing after a restore', () => { const { s, start, dir } = lab(); const { session: x, code } = start(); s.open(code, 'a'); const { dir: b } = makeBackup(dir, '1.2.0'); const to = join(tmp(), 'back'); restoreBackup(b, to); const e2 = new Engine(to); try { expect(e2.sessions.get(x.id)).toMatchObject({ state: 'interrupted', until: null }); expect(() => e2.sessions.open(code, 'a')).toThrow(/no open session/); } finally { e2.close(); } expect(s.get(x.id).state).toBe('active'); });
  it('lists the states in the event exactly as they are', () => { const t = readFileSync(join(import.meta.dirname, '../src/core/events.ts'), 'utf8'); for (const x of Object.keys(SESSION_STATES)) expect(t).toContain(`'${x}'`); });
});
