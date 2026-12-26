import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { checkBackup, inUse, makeBackup, restoreBackup } from '../src/server/backup.ts';
import { Bundle, exportBundle, importBundle } from '../src/server/bundle.ts';
import { MIGRATIONS } from '../src/server/db.ts';
import { Engine, ROOT } from '../src/server/engine.ts';
import { sha256 } from '../src/server/files.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { bare, engine, tmp } from './kit.ts';

/** A fictional project with something of every kind in it. */
async function full(dir = tmp()) {
  const e = new Engine(dir); const s = e.store; const p = s.createProject({ ...cyberdeck(s.parts()), name: 'Fictional deck' }, { origin: 'test' }); const id = p.id;
  s.updateDoc(id, null, (d) => ({ ...d, placement: [{ ref: 'U1', dx: 5, dy: 5, turn: 90 }], annotations: [{ id: 'n1', kind: 'note', text: 'Check the fan', on: 'part', target: 'U1', status: 'open', created: '2026-01-01T00:00:00.000Z', basis: 'user' }], circuits: [{ id: 'c1', name: 'Divider', basis: 'user', analysis: { kind: 'dc' }, elements: [{ kind: 'voltage', id: 'V1', a: 'in', b: '0', volts: 5 }, { kind: 'resistor', id: 'R1', a: 'in', b: '0', ohms: 100 }] }] }) as never);
  s.createRevision(id, 'First', ''); expect((await e.enclosure(id)).status).toBe('succeeded'); await e.fwCreate(id, 'portable-c'); s.recordMeasurement(id, { name: '5 V rail', value: 5.08, unit: 'V', uncertainty: 0.01, expected: 5.1, tolerance: 0.1, instrument: 'Fictional meter' }, 'owner'); const st = s.project(id).doc.steps[0]!; s.assembly(id, st.id, 'done', { confirmed: st.criteria ?? [] }); await e.advise(id, 'assembly'); s.addNote(id, { kind: 'observation', title: 'Quiet', body: 'No noise' }, 'owner'); return { e, s, id, dir };
}
const picture = (e: Engine, id: string) => { const s = e.store; const p = s.project(id); return JSON.parse(JSON.stringify({ p, r: s.revisions(id), docs: s.revisions(id).map((r) => s.revisionDoc(id, r.number)), ev: s.evidenceList(id), m: s.measurements(id), a: s.assemblyLog(id), pr: s.proposals(id), n: s.notes(id), art: s.artifacts(id), files: e.fwFiles(id) })); };

describe('backup and restore', () => {
  it('gives back everything, from a running database, into another folder', async () => {
    const { e, id, dir } = await full(); writeFileSync(join(dir, 'session-token'), 'secret'); const before = picture(e, id); const { dir: b, manifest } = makeBackup(dir, '1.0.0'); expect(manifest).toMatchObject({ projects: 1, schema: MIGRATIONS.length }); expect(readdirSync(b).sort()).toEqual(['alchemax.db', 'manifest.json', 'projects']); expect(existsSync(join(b, 'session-token'))).toBe(false);
    e.store.updateDoc(id, null, (d) => ({ ...d, summary: 'Changed after the backup' })); const to = join(tmp(), 'restored'); expect(restoreBackup(b, to).kept).toBeNull(); const e2 = new Engine(to); expect(picture(e2, id)).toEqual(before); expect(e2.integrity(id).damaged).toBe(0); expect(e.store.project(id).doc.summary).toBe('Changed after the backup');
    // What cannot be edited still cannot be edited in the copy.
    expect(() => e2.store.db.run("UPDATE evidence SET title='x'")).toThrow(/cannot be changed/); e.close(); e2.close();
  });
  it('never overwrites: not a backup, not a folder with something in it, not data in use', async () => {
    const { e, dir } = await full(); const b = join(tmp(), 'b'); makeBackup(dir, 'x', b); expect(() => makeBackup(dir, 'x', b)).toThrow(/already exists/); const other = tmp(); writeFileSync(join(other, 'holiday.txt'), 'x'); expect(() => restoreBackup(b, other)).toThrow(/already contains/); expect(() => restoreBackup(b, other, { replace: true })).toThrow(/not an ALCHEMAX data folder/); expect(readFileSync(join(other, 'holiday.txt'), 'utf8')).toBe('x');
    expect(inUse(dir)).toBe(true); expect(() => restoreBackup(b, dir, { replace: true })).toThrow(/running/); e.close(); expect(inUse(dir)).toBe(false); expect(() => restoreBackup(b, dir)).toThrow(/already contains/); const r = restoreBackup(b, dir, { replace: true }); expect(existsSync(join(r.kept!, 'alchemax.db'))).toBe(true); const e2 = new Engine(dir); expect(e2.store.projects()).toHaveLength(1); e2.close();
  });
  it('refuses a damaged, incomplete or tampered backup', async () => {
    const { e, dir } = await full(); const make = () => { const b = join(tmp(), 'b'); makeBackup(dir, 'x', b); return b; }; const to = () => join(tmp(), 'r'); const list = (b: string, f: (m: { files: { path: string; sha256: string }[]; schema: number }) => void) => { const p = join(b, 'manifest.json'); const m = JSON.parse(readFileSync(p, 'utf8')); f(m); writeFileSync(p, JSON.stringify(m)); };
    let b = make(); const f = join(b, checkBackup(b).files.at(-1)!.path); writeFileSync(f, 'other'); expect(() => restoreBackup(b, to())).toThrow(/missing or damaged/); b = make(); writeFileSync(join(b, 'manifest.json'), '{'); expect(() => checkBackup(b)).toThrow(/not an ALCHEMAX backup/); b = make(); list(b, (m) => { m.schema = 99; }); expect(() => checkBackup(b)).toThrow(/newer/); b = make(); list(b, (m) => { m.files.push({ ...m.files[0]!, path: 'projects/../../x' }); }); expect(() => checkBackup(b)).toThrow(/not allowed/); b = make(); const t = to(); mkdirSync(`${t}.partial`); expect(() => restoreBackup(b, t)).toThrow(/did not finish/); expect(existsSync(t)).toBe(false); e.close();
  });
  it('says so when a project folder holds a link, and leaves no half backup behind', async () => { const { e, s, id, dir } = await full(); symlinkSync('/etc/hosts', join(s.projectDir(s.project(id)), 'link')); const b = join(tmp(), 'b'); expect(() => makeBackup(dir, 'x', b)).toThrow(/link/); expect(existsSync(b) || existsSync(`${b}.partial`)).toBe(false); e.close(); });
  it.each(['0.9.0', '0.9.1', '1.0.0'])('brings data from %s forward after a restore', (v) => { const dir = tmp(); const raw = new DatabaseSync(join(dir, 'alchemax.db')); raw.exec(readFileSync(join(ROOT, `test/fixtures/data-${v}.sql`), 'utf8')); const names = raw.prepare('SELECT name FROM projects ORDER BY name').all(); raw.close(); const b = join(tmp(), 'b'); expect(makeBackup(dir, v, b).manifest.schema).toBeLessThan(MIGRATIONS.length); const to = join(tmp(), 'r'); restoreBackup(b, to); const e = new Engine(to); expect(e.store.projects().map((p) => p.name).sort()).toEqual(names.map((n) => (n as { name: string }).name)); expect(existsSync(join(to, `alchemax.db.before-v${MIGRATIONS.length}`))).toBe(true); e.close(); });
  it('works from the command line, and does not replace without a person', async () => { const { e, dir } = await full(); e.close(); const b = join(tmp(), 'b'); const run = (s: string, ...a: string[]) => spawnSync(process.execPath, [join(ROOT, 'scripts', s), ...a], { env: { ...process.env, ALCHEMAX_DATA: dir }, encoding: 'utf8' }); expect(run('backup.ts', b).stdout).toMatch(/Backed up 1 projects/); expect(run('backup.ts', '--check', b).stdout).toMatch(/Intact/); const no = run('restore.ts', b, dir, '--replace'); expect(no.status).toBe(1); expect(no.stderr).toMatch(/by hand/); const to = join(tmp(), 'r'); expect(run('restore.ts', b, to).stdout).toMatch(/Restored/); expect(existsSync(join(to, 'alchemax.db'))).toBe(true); });
});
describe('moving one project as a file', () => {
  it('takes a researched part along with its sources, but not a link to a review that stays here', () => {
    const e = engine(); const s = e.store; const part = s.saveUserPart({ id: 'found-one', family: 'sensor', name: 'Found one', manufacturer: 'Acme', mpn: 'F1', summary: '', confidence: 'partial', ratings: { supplyV: { typ: 3.3, basis: 'verified', src: 'https://acme.com/f1' } }, research: { dossierId: 'rs_1', approved: '2026-12-26T00:00:00.000Z', missing: ['Own current'], documents: [{ title: 'Found one', url: 'https://acme.com/f1', sha256: 'a'.repeat(64), pages: null, origin: 'maker', retrieved: '2026-12-26T00:00:00.000Z' }] } });
    const p = s.createProject({ ...cyberdeck(s.parts()), name: 'Carrier' }, { origin: 'test' }); s.updateDoc(p.id, null, (d) => ({ ...d, parts: [...d.parts, { ...cyberdeck(s.parts()).parts[0]!, ref: 'X1', name: part.name, componentId: part.id }] })); const b = JSON.parse(JSON.stringify(exportBundle(s, p.id, 'x'))); expect(JSON.stringify(b)).not.toContain('rs_1');
    const o = engine().store; importBundle(o, b); expect(o.lookup('found-one')).toMatchObject({ ratings: { supplyV: { typ: 3.3 } }, research: { missing: ['Own current'] } }); expect(() => importBundle(s, b, { allowDuplicate: true })).not.toThrow();
  });
  it('carries the whole design, and counts nothing it cannot vouch for', async () => {
    const { e, s, id } = await full(); const b = JSON.parse(JSON.stringify(exportBundle(s, id, 'x'))); expect(Bundle.parse(b).version).toBe(3); expect(JSON.stringify(b)).not.toContain(e.store.projectDir(s.project(id))); const o = engine(); const q = importBundle(o.store, b); const d = o.store.project(q.id).doc; const was = s.project(id).doc;
    const open = { ...was, steps: was.steps.map((x) => ({ ...x, done: false })) }; expect(bare(d)).toEqual(bare(open)); expect(d.parts.every((x) => x.currentBasis !== 'verified' && x.basis !== 'user')).toBe(true); expect(was.steps[0]!.done).toBe(true); expect(o.store.project(q.id).trusted).toBe(false); expect(o.store.revisions(q.id)).toHaveLength(1); expect([o.store.measurements(q.id), o.store.evidenceList(q.id), o.store.assemblyLog(q.id), o.store.proposals(q.id)]).toEqual([[], [], [], []]);
    const h = JSON.parse(readFileSync(join(o.store.projectDir(o.store.project(q.id)), 'artifacts/imported-history.json'), 'utf8')); expect([h.measurements.length, h.assembly.length, h.proposals.length]).toEqual([1, 1, 1]); expect(h.measurements[0]).toMatchObject({ value: 5.08, uncertainty: 0.01 }); e.close();
  });
  it('still reads version 1, and refuses a later one', async () => {
    const { e, s, id } = await full(); const v2 = exportBundle(s, id, 'x'); const { assembly: _a, proposals: _p, ...history } = v2.history; const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v));
    const { placement: _1, annotations: _2, circuits: _3, milestones: _4, ...oldDoc } = v2.project.doc as Record<string, unknown>; const body = { ...v2, version: 1, history, project: { ...v2.project, doc: oldDoc } }; const old = { ...body, hash: sha256(stable({ ...body, exported: undefined, hash: undefined })) }; const o = engine(); expect(importBundle(o.store, JSON.parse(JSON.stringify(old))).doc).toMatchObject({ circuits: [], milestones: [] }); expect(() => importBundle(o.store, { ...old, version: 4 })).toThrow(/newer/); e.close();
  });
});
