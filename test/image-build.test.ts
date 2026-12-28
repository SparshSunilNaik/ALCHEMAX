import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PICO_BOARDS, readUf2 } from '../src/core/image.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { engine } from './kit.ts';

// Each image is built twice with the real Pico SDK, to see that the second one is the same. Nothing takes longer, so these have a file of their own and run beside the others. Skipped, and reported as skipped, where "npm run tools" has not been used.
const e0 = engine(); const sdk = !!(await e0.tools.status('pico-sdk')).bin;
const panel = (part: string) => { const e = engine(); const p = e.store.createProject(ProjectDoc.parse({ ...emptyDoc('Fictional panel'), parts: [{ ref: 'U1', name: 'Board', componentId: part, basis: 'user' }] }), { origin: 'test' }); return { e, p }; };
describe.runIf(sdk)('complete firmware images with the real Pico SDK', () => {
  it.each(Object.keys(PICO_BOARDS))('links, inspects and reproduces an image for %s', async (part) => {
    const { e, p } = panel(part); await e.fwCreate(p.id, 'pico-sdk'); const t = await e.build(p.id, 'pico-sdk'); expect(t.summary).toMatch(/A second build gave the same file\. It has not been flashed/); const ev = e.store.evidence(t.evidenceId!); const o = ev.outputs as { image: { ok: boolean; reproducible: boolean; chip: string; flashBytes: number }; artifacts: { name: string; sha256: string }[] };
    expect(ev).toMatchObject({ kind: 'firmware-build', level: 'toolrun', outcome: 'pass' }); expect(o.image).toMatchObject({ ok: true, reproducible: true, chip: PICO_BOARDS[part]!.chip }); expect(o.artifacts.map((a) => a.name.split('.').at(-1))).toEqual(['uf2', 'bin', 'elf']); expect(JSON.stringify(ev)).not.toContain(homedir()); const f = e.store.artifacts(p.id).find((a) => a.path.endsWith('.uf2'))!; expect(readUf2(readFileSync(join(e.store.projectDir(p), f.path))).problems).toEqual([]);
  }, 60_000);
});
