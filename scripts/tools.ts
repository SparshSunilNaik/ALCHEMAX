// Fetches optional build tools into .tools inside this folder. Nothing is installed on the system, and nothing is downloaded unless you name it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HOME = join(import.meta.dirname, '..', '.tools'); const DL = join(HOME, 'dl');
const PICO = 'https://github.com/earlephilhower/pico-quick-toolchain/releases/download/5.0.0/aarch64-apple-darwin20.4';
const FILES = {
  gcc: { url: `${PICO}.arm-none-eabi-78c24be.260719.tar.gz`, file: 'gcc.tar.gz', mb: 104, sha256: 'f061035dbc2573003947518363121a997409ea5241dcf63a55c05b5e50da3f3d' },
  pioasm: { url: `${PICO}.pioasm-98a542c1.260719.tar.gz`, file: 'pioasm.tar.gz', mb: 1, sha256: '95fd300d469d842fca63979f9ac581c8e3dc96150a835b9b72ffbce2dcecc550' },
  picotool: { url: `${PICO}.picotool-6f6458d.260719.tar.gz`, file: 'picotool.tar.gz', mb: 1, sha256: 'ca419e1c3cbfcbbf3b75580a6286a9a3799a4003a8900f143182fe68dae514e7' },
  openscad: { url: 'https://files.openscad.org/snapshots/OpenSCAD-2026.12.26.dmg', file: 'openscad.dmg', mb: 75, sha256: '39d7514a53a3284a00db5aaa486c5c9de5b80eaa3de2095d13ed6a7f78f55eb6' },
} as const;
const SDK = { url: 'https://github.com/raspberrypi/pico-sdk.git', tag: '2.3.1', commit: '079c6f39023649b154152db30f1d781e884879bc' };
const say = (s: string) => console.log(s); const run = (file: string, args: string[], cwd = HOME) => execFileSync(file, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

/** A file counts only with the expected checksum. A wrong one is deleted and never unpacked. */
async function fetchFile(k: keyof typeof FILES): Promise<string> {
  const f = FILES[k]; const path = join(DL, f.file); const sum = (b: Buffer) => createHash('sha256').update(b).digest('hex'); if (existsSync(path) && sum(readFileSync(path)) === f.sha256) { say(`  ${k}: already here`); return path; }
  say(`  ${k}: downloading ${f.mb} MB from ${new URL(f.url).host}`); const r = await fetch(f.url); if (!r.ok) throw new Error(`${f.url} answered ${r.status}. The file may have been replaced by a newer one. See docs/FIRMWARE.md and docs/MECHANICAL.md for installing by hand.`);
  const b = Buffer.from(await r.arrayBuffer()); if (sum(b) !== f.sha256) throw new Error(`${k} does not have the expected checksum, so it was thrown away.`); writeFileSync(`${path}.part`, b); renameSync(`${path}.part`, path); return path;
}
async function unpack(k: 'gcc' | 'pioasm' | 'picotool') { const f = await fetchFile(k); const to = join(HOME, k); rmSync(to, { recursive: true, force: true }); mkdirSync(to); run('/usr/bin/tar', ['xzf', f, '-C', to, '--no-same-owner']); }
const GROUPS: Record<string, { about: string; go: () => Promise<void> }> = {
  pico: { about: 'Complete firmware images for Raspberry Pi Pico boards. 106 MB download plus the SDK source, about 450 MB on disk. Also needs cmake and ninja', go: async () => {
    await Promise.all([unpack('gcc'), unpack('pioasm'), unpack('picotool')]); const at = join(HOME, 'pico-sdk'); const head = () => run('git', ['-C', at, 'rev-parse', 'HEAD']);
    if (!existsSync(at)) { say(`  pico-sdk: fetching ${SDK.tag}`); run('git', ['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', SDK.tag, SDK.url, at]); } if (head() !== SDK.commit) throw new Error('.tools/pico-sdk is not the expected version. Move it away and run this again.');
  } },
  openscad: { about: 'A second CAD program that checks enclosures independently. 75 MB download, about 180 MB on disk', go: async () => {
    const f = await fetchFile('openscad'); const at = mkdtempSync(join(DL, 'mount-')); run('/usr/bin/hdiutil', ['attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', at, f]);
    try { const to = join(HOME, 'openscad'); rmSync(to, { recursive: true, force: true }); mkdirSync(to); cpSync(join(at, 'OpenSCAD.app'), join(to, 'OpenSCAD.app'), { recursive: true, verbatimSymlinks: true }); run('/usr/bin/codesign', ['--verify', '--deep', join(to, 'OpenSCAD.app')]); } finally { run('/usr/bin/hdiutil', ['detach', '-quiet', at]); rmSync(at, { recursive: true, force: true }); }
  } },
};
const want = process.argv.slice(2);
if (!want.length || want.some((w) => !GROUPS[w])) { say('Usage: npm run tools -- pico openscad\n'); for (const [k, g] of Object.entries(GROUPS)) say(`  ${k.padEnd(9)} ${g.about}`); process.exit(want.length ? 1 : 0); }
if (process.platform !== 'darwin' || process.arch !== 'arm64') { say('This script knows checked downloads for Macs with Apple silicon only. docs/FIRMWARE.md and docs/MECHANICAL.md explain how to install the tools by hand.'); process.exit(1); }
mkdirSync(DL, { recursive: true });
try { for (const w of new Set(want)) { say(w); await GROUPS[w]!.go(); say(`${w} is ready.`); } } catch (e) { console.error((e as Error).message); process.exit(1); }
