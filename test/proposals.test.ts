// A proposal is made for one design, says what it touches, is accepted once by the owner, and is there completely or not at all.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sha256 } from '../src/server/files.ts';
import { note } from '../src/server/pending.ts';
import { ROOT, type Engine } from '../src/server/engine.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { example } from '../starters/examples.ts';
import { engine, tmp } from './kit.ts';

const deck = (e: Engine, name = 'Deck') => e.store.createProject({ ...cyberdeck(e.store.parts()), name }, { origin: 'test' }); const items = (...ops: object[]) => ops.map((op, i) => ({ id: `i${i + 1}`, op }));
/** Changes a note of the design, replaces one file and adds another. */
const setUp = () => { const dir = tmp(); const e = engine({ dir }); const p = deck(e); e.fwWrite(p.id, 'src/old.cpp', 'int a = 1;', null); const pr = e.store.addProposal(p.id, { title: 'Files and a requirement', reason: 'r', items: items({ op: 'requirement.add', text: 'It must survive', priority: 'must' }, { op: 'firmware.file', path: 'src/old.cpp', text: 'int a = 2;', replaces: sha256('int a = 1;') }, { op: 'firmware.file', path: 'src/new.cpp', text: 'int b;', replaces: null }) }, { source: 'client', author: 'x', actor: 'mcp' }); return { dir, e, p, pr }; };
const child = (dir: string, id: string, pid: string, when: string) => { const c = spawn(process.execPath, ['--no-warnings', join(ROOT, 'test/killed.ts'), dir, id, pid, when], { stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; let err = ''; c.stdout.on('data', (x) => (out += x)); c.stderr.on('data', (x) => (err += x)); return { c, out: () => out, end: new Promise<{ out: string; signal: string | null; err: string }>((ok) => c.on('close', (_, signal) => ok({ out, signal, err }))) }; };
const text = (e: Engine, id: string, f: string) => { try { return e.fwRead(id, f).text; } catch { return null; } }; const slips = (dir: string) => (existsSync(join(dir, 'pending')) ? readdirSync(join(dir, 'pending')) : []);
const has = (e: Engine, id: string) => e.store.project(id).doc.requirements.some((r) => r.text === 'It must survive');

describe('A program that dies while a proposal is applied', () => {
  it('between two files: nothing of it is left, and it can be accepted again', async () => {
    const { dir, e, p, pr } = setUp(); e.close(); const r = await child(dir, p.id, pr.id, 'first file').end; expect([r.signal, r.err]).toEqual(['SIGKILL', '']); expect(slips(dir)).toHaveLength(1);
    const b = engine({ dir }); expect([text(b, p.id, 'src/old.cpp'), text(b, p.id, 'src/new.cpp'), has(b, p.id), b.store.project(p.id).version]).toEqual(['int a = 1;', null, false, p.version]); expect(b.store.proposal(p.id, pr.id).decisions).toEqual({}); expect(slips(dir)).toEqual([]);
    b.decide(p.id, pr.id, p.version, ['i1', 'i2', 'i3'], []); expect([text(b, p.id, 'src/old.cpp'), text(b, p.id, 'src/new.cpp'), has(b, p.id)]).toEqual(['int a = 2;', 'int b;', true]); expect(slips(dir)).toEqual([]);
  });
  it('right after it counts: everything is there, once', async () => {
    const { dir, e, p, pr } = setUp(); e.close(); expect((await child(dir, p.id, pr.id, 'after commit').end).signal).toBe('SIGKILL');
    const b = engine({ dir }); expect([text(b, p.id, 'src/old.cpp'), text(b, p.id, 'src/new.cpp'), has(b, p.id), b.store.project(p.id).version]).toEqual(['int a = 2;', 'int b;', true, p.version + 1]); expect(slips(dir)).toEqual([]); expect(() => b.decide(p.id, pr.id, p.version + 1, ['i1'], [])).toThrow('already decided');
  });
  it('a file that somebody changed since is left alone', () => {
    const { dir, e, p, pr } = setUp(); note(dir, { project: p.id, proposal: pr.id, items: ['i2'], files: [{ path: 'src/old.cpp', before: Buffer.from('int a = 1;').toString('base64'), text: 'int a = 2;' }] }); e.fwWrite(p.id, 'src/old.cpp', 'mine', sha256('int a = 1;')); e.close(); const b = engine({ dir }); expect(text(b, p.id, 'src/old.cpp')).toBe('mine'); expect(slips(dir)).toEqual([]);
  });
  it('a note that cannot be read changes nothing and is kept, and one of a running program waits', async () => {
    const { dir, e, p, pr } = setUp(); note(dir, { project: p.id, proposal: pr.id, items: ['i3'], files: [{ path: '../../out.cpp', before: null, text: 'x' }] }); const f = join(dir, 'pending', slips(dir)[0]!); const { writeFileSync } = await import('node:fs'); writeFileSync(f, '{"v":1'); e.close(); const b = engine({ dir }); expect(slips(dir)[0]).toContain('.unread'); b.close();
    const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)']); try { writeFileSync(f, JSON.stringify({ v: 1, pid: other.pid, project: p.id, proposal: pr.id, items: ['i3'], files: [{ path: 'src/new.cpp', before: null, text: 'int b;' }] })); const c = engine({ dir }); expect(slips(dir)).toHaveLength(2); c.close(); /* The number of a program is used again after a while. */ const old = new Date(Date.now() - 600_000); utimesSync(f, old, old); engine({ dir }); expect(slips(dir)).toHaveLength(1); } finally { other.kill('SIGKILL'); }
  });
});

describe('A proposal counts once', () => {
  it('also when two programs accept it at the same moment', async () => {
    const { dir, e, p, pr } = setUp(); const l = [1, 2, 3].map(() => child(dir, p.id, pr.id, 'race')); await expect.poll(() => l.every((x) => x.out().includes('ready')), { timeout: 15_000 }).toBe(true); for (const x of l) x.c.stdin.write('go\n'); const r = await Promise.all(l.map((x) => x.end));
    expect(r.filter((x) => x.out.includes('accepted'))).toHaveLength(1); expect(r.filter((x) => x.out.includes('refused'))).toHaveLength(2); expect(e.store.project(p.id).version).toBe(p.version + 1); expect(e.store.project(p.id).doc.requirements.filter((x) => x.text === 'It must survive')).toHaveLength(1); expect(text(e, p.id, 'src/old.cpp')).toBe('int a = 2;');
  });
  it('and never for another project, under another text or after it was changed', () => {
    const { e, p, pr } = setUp(); const q = deck(e, 'Other'); expect(() => e.decide(q.id, pr.id, q.version, ['i1'], [])).toThrow(); expect(() => e.store.db.run('UPDATE proposals SET items=? WHERE id=?', '[]', pr.id)).toThrow('cannot be changed'); expect(() => e.store.db.run('UPDATE proposals SET project_id=? WHERE id=?', q.id, pr.id)).toThrow('cannot be changed'); expect(e.store.project(q.id).version).toBe(q.version);
  });
  it('one without a fingerprint holds only for the design it was made for', () => {
    const { e, p } = setUp(); const pr = e.store.addProposal(p.id, { title: 'Fan', reason: 'r', items: items({ op: 'part.reject', ref: 'FAN1' }) }, { source: 'rules', author: '', actor: 'system' }); e.store.db.run('UPDATE proposals SET basis=NULL WHERE id=?', pr.id); expect(e.preview(p.id, pr.id).card.valid).toBe(true);
    const n = e.store.updateDoc(p.id, p.version, (d) => ({ ...d, summary: `${d.summary} More.` })); const look = e.preview(p.id, pr.id); expect(look.card.valid).toBe(false); expect(() => e.decide(p.id, pr.id, n.version, ['i1'], [])).toThrow('changed after this was worked out');
  });
});

describe('What a proposal says about itself', () => {
  it('names its project, its design, what it touches and who may accept it', () => {
    const { e } = setUp(); const p = e.store.createProject(example('led', e.store.parts()), { origin: 'test' }); const pr = e.store.addProposal(p.id, { title: 'Out', reason: 'r', items: items({ op: 'part.reject', ref: 'R1' }) }, { source: 'client', author: 'x', actor: 'mcp' }); const c = e.preview(p.id, pr.id).card;
    expect(c).toMatchObject({ project: { id: p.id }, madeFor: { designVersion: p.version }, designNow: p.version, valid: true, operations: ['part.reject'] }); expect(c.touches.parts).toContain('R1'); /* Its wires were not named, and they go with it all the same. */ expect(c.touches.pins).toEqual(expect.arrayContaining(['R1 1', 'R1 2', 'D1 A'])); expect(c.touches.nets.length).toBeGreaterThan(0); expect(c.decision.by).toContain('No program can accept');
  });
  it('no tool for programs decides about one', () => { const src = readFileSync(join(ROOT, 'src/mcp/tools.ts'), 'utf8'); expect(src).not.toMatch(/\.decide\(|decideProposal|\.undo\(/); });
});
