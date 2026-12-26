// One test for each finding of the security review before 1.0, so that none of them comes back.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { makeBackup, restoreBackup } from '../src/server/backup.ts';
import { exportBundle, importBundle } from '../src/server/bundle.ts';
import { Engine, parseDiagnostics, steersBuild } from '../src/server/engine.ts';
import { run, sandboxAvailable } from '../src/server/runner.ts';
import { engine, tmp } from './kit.ts';

const project = (e: Engine, x: object = {}, o: { trusted?: boolean } = {}) => e.store.createProject(ProjectDoc.parse({ ...emptyDoc('Fictional'), ...x }), { origin: 'test', ...o });
describe('findings of the security review', () => {
  it.runIf(sandboxAvailable())('a confined program reads only system folders and its own, and cannot reach other programs', async () => {
    const box = tmp(); const other = tmp(); writeFileSync(join(other, 'note.txt'), 'NEIGHBOUR'); writeFileSync(join(box, 'mine.txt'), 'MINE'); const o = { cwd: box, timeoutMs: 10_000, sandboxDir: box }; const mine = spawn('/bin/sleep', ['20']);
    try {
      expect((await run('/bin/cat', [join(box, 'mine.txt')], o)).stdout).toBe('MINE'); const r = await run('/bin/cat', [join(other, 'note.txt')], o); expect(r.stdout).toBe(''); expect(r.code).not.toBe(0); expect((await run('/usr/bin/touch', [join(other, 'new')], o)).code).not.toBe(0); expect(existsSync(join(other, 'new'))).toBe(false);
      expect((await run('/bin/kill', ['-0', String(mine.pid)], o)).code).not.toBe(0); expect(mine.exitCode).toBeNull();
    } finally { mine.kill(); }
  });
  it('an AI client cannot write files that steer a build, but can write sources', () => {
    const e = engine(); const p = project(e); for (const f of ['platformio.ini', 'CMakeLists.txt', 'main/CMakeLists.txt', 'x.cmake', 'sdkconfig.json', 'main/idf_component.yml']) expect(() => e.fwWrite(p.id, f, 'x', null, 'mcp'), f).toThrow(/proposal_create/); e.fwWrite(p.id, 'src/a.cpp', 'int a;', null, 'mcp'); e.fwWrite(p.id, 'main.py', 'x = 1', null, 'mcp');
    e.fwWrite(p.id, 'platformio.ini', '[env]', null); expect(() => e.fwWrite(p.id, 'extra.py', 'x = 1', null, 'mcp')).toThrow(/proposal_create/); expect(steersBuild('src/notes.txt', [])).toBe(false);
  });
  it('a crafted build log is read quickly', () => { const t = performance.now(); parseDiagnostics([`ld:${' '.repeat(100_000)}`, `/ld:${' error'.repeat(20_000)}`, ...Array.from({ length: 20_000 }, () => `xError: ${'line '.repeat(4)}`)].join('\n')); expect(performance.now() - t).toBeLessThan(1000); expect(parseDiagnostics('/usr/bin/ld: error: undefined symbol: main')[0]).toMatchObject({ file: 'linker', message: 'undefined symbol: main' }); });
  it('an old revision from a file brings no foreign results back', () => {
    const e = engine(); const p = project(e, { checks: [{ id: 'c1', text: 'Measured', method: 'inspection', status: 'pass' }], steps: [{ id: 's1', title: 'Built', detail: '', done: true }], milestones: [{ id: 'm1', title: 'Stage', goal: '', criteria: [], status: 'done' }] }); e.store.createRevision(p.id, 'Done'); const o = engine(); const q = importBundle(o.store, JSON.parse(JSON.stringify(exportBundle(e.store, p.id, 'x')))); o.store.updateDoc(q.id, null, (d) => ({ ...d, steps: [], checks: [], milestones: [] }));
    const d = o.store.restoreRevision(q.id, 1).doc; expect([d.checks[0]!.status, d.steps[0]!.done, d.milestones[0]!.status]).toEqual(['pending', false, 'open']);
  });
  it('a backup from somebody else can be restored without its trust, and its folder names are checked', () => {
    const dir = tmp(); const e = engine({ dir }); const p = project(e); e.store.setSetting('mcp.run', 'on'); e.close(); const b = join(tmp(), 'b'); makeBackup(dir, 'x', b); const to = join(tmp(), 'r'); restoreBackup(b, to, { untrusted: true }); const e2 = new Engine(to); expect(e2.store.project(p.id).trusted).toBe(false); expect([e2.store.setting('mcp.run', 'off'), e2.store.setting('mcp.write', 'on')]).toEqual(['off', 'off']); e2.close();
    const keep = join(to, 'keep'); mkdirSync(keep); const db = new DatabaseSync(join(to, 'alchemax.db')); db.exec("UPDATE projects SET slug='../keep', archived=1"); db.close(); const e3 = new Engine(to); expect(() => e3.store.projectDir(e3.store.project(p.id))).toThrow(/folder name/); expect(() => e3.store.deleteProject(p.id)).toThrow(/folder name/); expect(existsSync(keep)).toBe(true); e3.close();
  });
  it.skipIf(process.platform === 'win32')('a program that leaves something running in the background does not hold up a job', async () => { const t = Date.now(); const r = await run('/bin/sh', ['-c', 'sleep 15 & echo done'], { cwd: tmp(), timeoutMs: 12_000 }); expect(r).toMatchObject({ code: 0, ended: 'exit' }); expect(r.stdout).toBe('done\n'); expect(Date.now() - t).toBeLessThan(6000); });
  it('an imported project has to be trusted before KiCad opens it', () => { const e = engine(); const p = project(e, {}, { trusted: false }); expect(() => e.pcbCheck(p.id, 'a.kicad_sch')).toThrow(/trusted/); expect(() => e.pcbExport(p.id, 'a.kicad_pcb')).toThrow(/trusted/); });
  it('build folders are recognised in any spelling, so nothing hides in them', () => { const e = engine(); const p = project(e); for (const f of ['Build/x.cpp', '.PIO/x.ini']) expect(() => e.fwWrite(p.id, f, 'x', null)).toThrow(); const b = JSON.parse(JSON.stringify(exportBundle(e.store, p.id, 'x'))); expect(b.files).toEqual([]); });
});
