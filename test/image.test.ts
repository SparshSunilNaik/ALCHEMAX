import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootCrc, inspectImage, PICO_BOARDS, readElf, readUf2 } from '../src/core/image.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { inspectStl } from '../src/core/mesh.ts';
import { stl } from '../src/server/shapes.ts';
import { sandboxAvailable } from '../src/server/runner.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const pico = PICO_BOARDS['raspberry-pi-pico']!;
/** A tiny image put together by hand, so every field is known. */
function image(o: { family?: number; stack?: number; reset?: number; crc?: number; ram?: number; machine?: number } = {}) {
  const bin = Buffer.alloc(512); for (let i = 0; i < 252; i++) bin[i] = i; bin.writeUInt32LE(o.crc ?? bootCrc(bin.subarray(0, 252)), 252); bin.writeUInt32LE(o.stack ?? 0x20042000, 256); bin.writeUInt32LE(o.reset ?? 0x10000111, 260);
  const uf2 = Buffer.alloc(1024); for (const n of [0, 1]) { const b = n * 512; [0x0a324655, 0x9e5d5157, 0x2000, 0x10000000 + n * 256, 256, n, 2, o.family ?? pico.family].forEach((x, i) => uf2.writeUInt32LE(x >>> 0, b + i * 4)); bin.copy(uf2, b + 32, n * 256, n * 256 + 256); uf2.writeUInt32LE(0x0ab16f30, b + 508); }
  const elf = Buffer.alloc(52 + 64); elf.write('\x7fELF', 0, 'latin1'); elf[4] = 1; elf[5] = 1; elf.writeUInt16LE(2, 16); elf.writeUInt16LE(o.machine ?? 40, 18); elf.writeUInt32LE(0x10000110, 24); elf.writeUInt32LE(52, 28); elf.writeUInt16LE(32, 42); elf.writeUInt16LE(2, 44); [1, 0, 0x10000000, 0x10000000, 512, 512].forEach((x, i) => elf.writeUInt32LE(x, 52 + i * 4)); [1, 0, 0x20000000, 0x20000000, 0, o.ram ?? 1000].forEach((x, i) => elf.writeUInt32LE(x, 84 + i * 4));
  return { bin, uf2, elf };
}
describe('inspecting a firmware image', () => {
  it('accepts a sound one and reports its numbers', () => { expect(inspectImage(pico, image())).toMatchObject({ ok: true, problems: [], flashBytes: 512, ramBytes: 1000, uf2Blocks: 2, stack: '0x20042000', reset: '0x10000111' }); });
  it('uses the checksum the chip uses', () => { expect(bootCrc(Buffer.from('123456789'))).toBe(0x0376e6e7); }); // CRC-32/MPEG-2 check value
  it.each([[{ family: 0xe48bff59 }, 'not marked for RP2040'], [{ stack: 0x30000000 }, 'stack address'], [{ reset: 0x10000110 }, 'Thumb code'], [{ crc: 1 }, 'wrong checksum'], [{ ram: 300 * 1024 }, 'more memory'], [{ machine: 62 }, 'not for ARM']] as const)('refuses %o', (o, why) => { const r = inspectImage(pico, image(o)); expect(r.ok).toBe(false); expect(r.problems.join()).toContain(why); });
  it('notices files that are cut off, mixed up or not firmware', () => { const f = image(); expect(readUf2(f.uf2.subarray(0, 512)).problems).toEqual(['The UF2 file ends early']); expect(readUf2(f.uf2.subarray(0, 700)).problems).toHaveLength(1); const x = Buffer.from(f.uf2); x[40]! ^= 1; expect(inspectImage(pico, { ...f, uf2: x }).problems).toContain('The BIN and UF2 files do not contain the same program'); expect(readElf(Buffer.from('hello')).problems).toHaveLength(1); expect(inspectImage(pico, { elf: Buffer.alloc(0), bin: Buffer.alloc(0), uf2: Buffer.alloc(0) }).ok).toBe(false); });
});
describe('measuring a mesh', () => {
  const cube = { positions: [0, 0, 0, 10, 0, 0, 10, 20, 0, 0, 20, 0, 0, 0, 5, 10, 0, 5, 10, 20, 5, 0, 20, 5], triangles: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
  it('finds size and volume of a box', () => expect(inspectStl(stl(cube))).toEqual({ triangles: 12, sizeMm: [10, 20, 5], volumeMm3: 1000, openEdges: 0, problems: [] }));
  it('finds a hole, an inside-out surface and a cut-off file', () => { expect(inspectStl(stl({ ...cube, triangles: cube.triangles.slice(3) })).openEdges).toBe(3); const t = cube.triangles; expect(inspectStl(stl({ ...cube, triangles: t.map((_, i) => t[i - (i % 3) + [0, 2, 1][i % 3]!]!) })).problems).toEqual(['The surface encloses no volume']); expect(inspectStl(stl(cube).subarray(0, 300)).problems).toHaveLength(1); });
});

/** The real toolchain. Skipped, and reported as skipped, where "npm run tools" has not been used. */
const e0 = engine(); const sdk = !!(await e0.tools.status('pico-sdk')).bin; const scad = !!(await e0.tools.status('openscad')).bin;
const panel = (part: string) => { const e = engine(); const p = e.store.createProject(ProjectDoc.parse({ ...emptyDoc('Fictional panel'), parts: [{ ref: 'U1', name: 'Board', componentId: part, basis: 'user' }] }), { origin: 'test' }); return { e, p }; };
describe.runIf(sdk)('complete firmware images with the real Pico SDK', () => {
  it.each(Object.keys(PICO_BOARDS))('links, inspects and reproduces an image for %s', async (part) => {
    const { e, p } = panel(part); await e.fwCreate(p.id, 'pico-sdk'); const t = await e.build(p.id, 'pico-sdk'); expect(t.summary).toMatch(/A second build gave the same file\. It has not been flashed/); const ev = e.store.evidence(t.evidenceId!); const o = ev.outputs as { image: { ok: boolean; reproducible: boolean; chip: string; flashBytes: number }; artifacts: { name: string; sha256: string }[] };
    expect(ev).toMatchObject({ kind: 'firmware-build', level: 'toolrun', outcome: 'pass' }); expect(o.image).toMatchObject({ ok: true, reproducible: true, chip: PICO_BOARDS[part]!.chip }); expect(o.artifacts.map((a) => a.name.split('.').at(-1))).toEqual(['uf2', 'bin', 'elf']); expect(JSON.stringify(ev)).not.toContain(homedir()); const f = e.store.artifacts(p.id).find((a) => a.path.endsWith('.uf2'))!; expect(readUf2(readFileSync(join(e.store.projectDir(p), f.path))).problems).toEqual([]);
  }, 60_000);
  it('fails on a mistake, and never runs the project\'s own build file', async () => {
    const { e, p } = panel('raspberry-pi-pico'); await e.fwCreate(p.id, 'pico-sdk'); const mark = join(e.store.projectDir(p), 'ran'); const c = e.fwRead(p.id, 'CMakeLists.txt'); e.fwWrite(p.id, 'CMakeLists.txt', `file(WRITE "${mark}" x)\nexecute_process(COMMAND touch "${mark}")\n`, c.sha256); const m = e.fwRead(p.id, 'src/main.cpp'); e.fwWrite(p.id, 'src/main.cpp', m.text.replace('stdio_init_all();', 'stdio_init_al();'), m.sha256);
    const t = await e.build(p.id, 'pico-sdk'); expect(t.status).toBe('failed'); expect(t.summary).toContain('stdio_init_al'); expect(existsSync(mark)).toBe(false); expect(e.store.artifacts(p.id).some((a) => a.kind === 'firmware')).toBe(false);
  }, 60_000);
  it.runIf(sandboxAvailable())('cannot read private files or reach outside while building', async () => { const { e, p } = panel('raspberry-pi-pico'); await e.fwCreate(p.id, 'pico-sdk'); const secret = join(e.store.projectDir(p), 'secret.h'); writeFileSync(secret, '#error TOPSECRET\n'); const near = join(homedir(), '.zshrc'); const m = e.fwRead(p.id, 'src/main.cpp'); e.fwWrite(p.id, 'src/main.cpp', `#include "${near}"\n${m.text}`, m.sha256); const t = await e.build(p.id, 'pico-sdk'); expect(t.status).toBe('failed'); expect(JSON.stringify(e.store.evidence(t.evidenceId!))).toMatch(/not permitted|No such file/); }, 60_000);
  it('needs a supported board and a trusted project', async () => { const { e, p } = panel('raspberry-pi-pico'); await e.fwCreate(p.id, 'pico-sdk'); e.store.setTrusted(p.id, false); expect((await e.build(p.id, 'pico-sdk')).summary).toMatch(/imported/); const q = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); await e.fwCreate(q.id, 'pico-sdk'); expect((await e.build(q.id, 'pico-sdk')).summary).toMatch(/no Raspberry Pi Pico board/); });
});
describe.runIf(scad)('the real OpenSCAD', () => {
  it('builds the same enclosure as the built-in geometry', async () => { const e = engine(); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const t = await e.scadRender(p.id); expect(t.summary).toMatch(/built the same solids/); const o = e.store.evidence(t.evidenceId!).outputs as Record<'base' | 'lid', { sizeMm: number[]; agrees: boolean; openEdges: number }>; const x = p.doc.enclosure!; expect(o.base).toMatchObject({ agrees: true, openEdges: 0 }); expect(o.lid.agrees).toBe(true); expect(o.base.sizeMm).toEqual([x.inner.l + 2 * x.wall, x.inner.w + 2 * x.wall, x.inner.h + x.floor]); }, 90_000);
});
