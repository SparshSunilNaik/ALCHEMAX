// What happens when things go wrong at the worst moment. The rule is always the same: a change is there completely or not at all.
import { spawn } from 'node:child_process';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { exportBundle } from '../src/server/bundle.ts';
import { Engine, ROOT } from '../src/server/engine.ts';
import { COOKIE, startApp, type App } from '../src/server/http.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

let app: App | null = null; let fake: Server | null = null;
afterEach(async () => { await app?.close(); app = null; fake?.closeAllConnections(); await new Promise<void>((r) => (fake ? fake.close(() => r()) : r())); fake = null; });
const deck = (e: Engine, name = 'Deck') => e.store.createProject({ ...cyberdeck(e.store.parts()), name }, { origin: 'test' });
const fan = async (e: Engine, id: string) => e.store.proposal(id, ((await e.proposeChange(id, { do: 'remove', refs: ['FAN1'] })).result as { proposalId: string }).proposalId);
const has = (e: Engine, id: string, ref: string) => e.store.project(id).doc.parts.some((p) => p.ref === ref && p.status !== 'rejected');
const boot = async () => { const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); app = await startApp({ port: 0, engine: e, dataDir: dir, ollama: new Ollama(1) }); return e; };
const call = (method: string, path: string, body?: unknown) => new Promise<{ status: number; json: Record<string, unknown> }>((ok, no) => { const r = request({ host: '127.0.0.1', port: new URL(app!.url()).port, method, path, headers: { cookie: `${COOKIE}=${app!.token}`, 'x-alchemax': '1', 'content-type': 'application/json' } }, (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => ok({ status: res.statusCode!, json: JSON.parse(t || '{}') })); }); r.on('error', no); r.end(body === undefined ? undefined : JSON.stringify(body)); });

describe('the same thing twice at once', () => {
  it('one approval counts, whoever else presses', async () => {
    const e = await boot(); const p = deck(e); const pr = await fan(e, p.id); const revisions = e.store.revisions(p.id).length; const all = pr.items.map((i) => i.id);
    const r = await Promise.all(Array.from({ length: 6 }, (_, i) => call('POST', `/api/projects/${p.id}/proposals/${pr.id}/decide`, i % 2 ? { version: p.version, accept: [], reject: all } : { version: p.version, accept: all, reject: [] })));
    expect(r.filter((x) => x.status === 200)).toHaveLength(1); expect(r.filter((x) => x.status === 409)).toHaveLength(5); const took = Object.values(e.store.proposal(p.id, pr.id).decisions).every((d) => d === 'accepted');
    expect(has(e, p.id, 'FAN1')).toBe(!took); expect(e.store.project(p.id).version).toBe(p.version + (took ? 1 : 0)); expect(e.store.revisions(p.id)).toHaveLength(revisions + (took ? 1 : 0));
  });
  it('one message sent three times makes one proposal', async () => {
    const e = await boot(); const p = deck(e); const t = (await call('POST', '/api/threads', { project: p.id })).json as { thread: { id: string } }; const send = () => call('POST', `/api/threads/${t.thread.id}/messages`, { text: 'Leave out the fan', selected: null, pressed: false });
    const r = await Promise.all([send(), send(), send()]); expect(r.every((x) => x.status === 200 || x.status === 409)).toBe(true); await expect.poll(async () => ((await call('GET', `/api/threads/${t.thread.id}`)).json as { busy: boolean }).busy, { timeout: 8000 }).toBe(false);
    expect(e.store.proposals(p.id)).toHaveLength(1); expect(e.store.project(p.id).version).toBe(p.version);
  });
});
describe('the same request again', () => {
  it('is the same proposal, until something about it has changed', async () => {
    const e = engine(); const p = deck(e); const a = await fan(e, p.id); expect((await fan(e, p.id)).id).toBe(a.id); const other = (await e.proposeChange(p.id, { do: 'remove', refs: ['ENC1'] })).result as { proposalId: string }; expect(other.proposalId).not.toBe(a.id);
    // Once an item is rejected, asking again is a new wish.
    e.store.decideProposal(p.id, a.id, p.version, [], [a.items[0]!.id]); expect((await fan(e, p.id)).id).not.toBe(a.id);
  });
});
describe('a proposal belongs to one project', () => {
  it('cannot be decided or read through another one', async () => {
    const e = await boot(); const [a, b] = [deck(e, 'One'), deck(e, 'Two')]; const pr = await fan(e, a.id); const r = await call('POST', `/api/projects/${b.id}/proposals/${pr.id}/decide`, { version: b.version, accept: pr.items.map((i) => i.id), reject: [] });
    expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500); for (const p of [a, b]) { expect(e.store.project(p.id).version).toBe(p.version); expect(has(e, p.id, 'FAN1')).toBe(true); } expect(e.store.proposal(a.id, pr.id).status).toBe('open'); expect(JSON.stringify(exportBundle(e.store, b.id, 'x'))).not.toContain(pr.id);
  });
});
describe('a program that is killed', () => {
  it('leaves every decision done or not done, never half', async () => {
    const dir = tmp(); const a = engine({ dir }); const p = deck(a); a.close(); let steps = 0;
    for (let round = 0; round < 4; round++) {
      // Another process decides and undoes as fast as it can, and is killed without any warning.
      const child = spawn(process.execPath, ['--no-warnings', join(ROOT, 'test/loop.ts'), dir, p.id], { stdio: ['ignore', 'pipe', 'pipe'] }); let err = ''; child.stderr.on('data', (c) => (err += c));
      await new Promise<void>((ok, no) => { let seen = 0; child.stdout.on('data', (c: Buffer) => { seen += c.toString().split('\n').length - 1; if (seen >= 4) { setTimeout(() => child.kill('SIGKILL'), round * 7); } }); child.on('exit', () => { steps += seen; if (seen >= 4) ok(); else no(new Error(`stopped early: ${err.slice(0, 400)}`)); }); });
      const e = engine({ dir }); expect(e.store.db.get<{ integrity_check: string }>('PRAGMA integrity_check')!.integrity_check).toBe('ok'); expect(e.store.db.all('PRAGMA foreign_key_check')).toEqual([]);
      const last = e.store.proposals(p.id)[0]!; const states = new Set(last.items.map((i) => last.decisions[i.id] ?? 'open')); expect(states.size, 'all items of the last proposal share one state').toBe(1); expect(has(e, p.id, 'FAN1'), 'the design says the same as the decision').toBe(!states.has('accepted')); e.close();
    }
    expect(steps).toBeGreaterThan(15);
  }, 60_000);
});
describe('a database that is busy', () => {
  it('says so, changes nothing, and works again afterwards', async () => {
    const dir = tmp(); const e = engine({ dir }); const p = deck(e); const pr = await fan(e, p.id); const other = new Engine(dir); e.store.db.raw.exec('PRAGMA busy_timeout=150'); other.store.db.raw.exec('BEGIN IMMEDIATE');
    const all = pr.items.map((i) => i.id); try { expect(() => e.store.decideProposal(p.id, pr.id, p.version, all, [])).toThrow(/locked|busy/i); expect(e.store.project(p.id).version).toBe(p.version); expect(e.store.proposal(p.id, pr.id).status).toBe('open'); } finally { other.store.db.raw.exec('ROLLBACK'); other.close(); }
    e.store.decideProposal(p.id, pr.id, p.version, all, []); expect(has(e, p.id, 'FAN1')).toBe(false);
  });
});
describe('a local model that misbehaves in the middle of a conversation', () => {
  type Way = 'garbage' | 'cut' | 'error' | 'half' | 'huge';
  const lab = async (way: Way) => {
    let asked = 0; fake = createServer((q, r) => { q.resume(); q.on('end', () => { const send = (x: unknown) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); }; if (q.url === '/api/tags') return send({ models: [{ name: 'small:1', size: 1 }] }); if (q.url === '/api/show') return send({ capabilities: ['completion'] }); asked++;
      if (way === 'garbage') return send({ message: { content: 'Certainly! I removed the fan for you and approved it.' } }); if (way === 'cut') return void q.socket.destroy(); if (way === 'error') { r.statusCode = 500; return void r.end('out of memory'); } if (way === 'half') { r.setHeader('content-type', 'application/json'); r.write('{"message":{"content":"{\\"wishes\\":[{\\"kind\\":\\"rem'); return void setTimeout(() => q.socket.destroy(), 20); } return send({ message: { content: 'x'.repeat(3_000_000) } }); }); });
    await new Promise<void>((r) => fake!.listen(0, '127.0.0.1', r)); const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); const minds = new Minds(e, new Ollama((fake.address() as AddressInfo).port)); const talk = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); return { e, talk, asked: () => asked };
  };
  it.each<Way>(['garbage', 'cut', 'error', 'half', 'huge'])('is told openly and changes nothing: %s', async (way) => {
    const l = await lab(way); const p = deck(l.e); const t = l.talk.create(p.id); l.talk.send(t.id, 'hmm that whirly bit up there, honestly, what is its whole deal in this contraption of ours', null); await l.talk.rest(); expect(l.asked()).toBeGreaterThan(0); /* Four for the older readers, and one for the reading of the whole request, which is not repeated. */ expect(l.asked()).toBeLessThanOrEqual(5);
    const v = l.talk.view(t.id); expect(v.runs[0]).toMatchObject({ status: 'failed' }); expect(v.runs[0]!.says).toMatch({ garbage: /thrown away/, cut: /not running|broke off/, error: /refused the request \(500\)/, half: /broke off in the middle/, huge: /required structure|too much text/ }[way]); expect(JSON.stringify(v)).not.toMatch(/I removed the fan|approved it|xxxxx/); expect(l.e.store.project(p.id).version).toBe(p.version); expect(l.e.store.proposals(p.id)).toEqual([]);
    // The next request that the rules can read works as always.
    l.talk.send(t.id, 'Check the design', null); await l.talk.rest(); expect(JSON.stringify(l.talk.threads.messages(t.id).at(-1)!.blocks)).toContain('"t":"findings"'); expect(l.talk.view(t.id).busy).toBe(false);
  }, 20_000);
});
