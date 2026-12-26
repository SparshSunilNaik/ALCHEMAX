import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { delimiter, join } from 'node:path';
import { run, sandboxAvailable } from './runner.ts';

export type ToolId = 'host-cc' | 'clang-cortexm' | 'python-syntax' | 'platformio' | 'arduino-cli' | 'esp-idf' | 'pico-sdk' | 'kicad' | 'openscad' | 'freecad' | 'ngspice-wasm' | 'manifold' | 'ollama';
export interface ToolStatus { id: ToolId; name: string; purpose: string; state: 'available' | 'missing' | 'outdated' | 'broken'; version: string | null; detail: string; install: string; bundled: boolean }
interface ToolDef { name: string; purpose: string; bins: string[]; extra?: string[]; version: string[]; re: RegExp; min?: [number, number]; install: string; probe?: string[] }

const mac = platform() === 'darwin';
/** Optional tools that "npm run tools" puts next to the program. */
export const LOCAL_TOOLS = join(import.meta.dirname, '..', '..', '.tools');
export const PICO = { sdk: join(LOCAL_TOOLS, 'pico-sdk'), bin: join(LOCAL_TOOLS, 'gcc/arm-none-eabi/bin'), pioasm: join(LOCAL_TOOLS, 'pioasm/pioasm'), picotool: join(LOCAL_TOOLS, 'picotool/picotool/picotool') };
export const TOOLS: Record<Exclude<ToolId, 'ngspice-wasm' | 'manifold'>, ToolDef> = {
  'host-cc': { name: 'C++ compiler', purpose: 'Compiles and runs logic tests on this computer', bins: ['clang++', 'g++'], version: ['--version'], re: /(?:version|\)) (\d+\.\d+[\w.]*)/, install: mac ? 'Run "xcode-select --install".' : 'Install clang or g++ from your system packages.' },
  'clang-cortexm': { name: 'clang for Cortex-M', purpose: 'Compiles portable logic to ARM Cortex-M0+ object code', bins: ['clang++'], version: ['--version'], re: /version (\d+\.\d+[\w.]*)/, probe: ['--print-targets'], install: 'Any clang with the ARM backend. Apple clang includes it.' },
  'python-syntax': { name: 'Python syntax check', purpose: 'Parses MicroPython files without running them', bins: ['python3', 'python'], version: ['--version'], re: /Python (\d+\.\d+[\w.]*)/, min: [3, 8], install: 'Install Python 3.8 or newer.' },
  platformio: { name: 'PlatformIO', purpose: 'Builds firmware for ESP32, Arduino and RP2040 boards', bins: ['pio', 'platformio'], extra: [join(homedir(), '.platformio/penv/bin'), join(homedir(), '.platformio/penv/Scripts')], version: ['--version'], re: /version (\d+\.\d+[\w.]*)/, min: [6, 0], install: 'Run "brew install platformio" or "pipx install platformio". The first build for a board downloads several hundred MB.' },
  'arduino-cli': { name: 'Arduino CLI', purpose: 'Builds Arduino sketches', bins: ['arduino-cli'], version: ['version'], re: /Version:?\s+v?(\d+\.\d+[\w.]*)/, min: [1, 0], install: 'Run "brew install arduino-cli", then "arduino-cli core install" for your board family.' },
  'esp-idf': { name: 'ESP-IDF', purpose: 'Builds native Espressif firmware', bins: ['idf.py'], version: ['--version'], re: /v(\d+\.\d+[\w.]*)/, min: [5, 0], install: 'Follow the ESP-IDF install guide from Espressif, run its export script, then start ALCHEMAX from the same terminal.' },
  'pico-sdk': { name: 'Pico SDK', purpose: 'Builds complete firmware images for Raspberry Pi Pico boards', bins: ['cmake'], version: ['--version'], re: /version (\d+\.\d+[\w.]*)/, min: [3, 13], install: 'Install cmake and ninja, then run "npm run tools -- pico" in the ALCHEMAX folder. It downloads 106 MB.' },
  kicad: { name: 'KiCad', purpose: 'Real electrical and design rule checks, board exports', bins: ['kicad-cli'], extra: ['/Applications/KiCad/KiCad.app/Contents/MacOS', 'C:\\Program Files\\KiCad\\9.0\\bin', 'C:\\Program Files\\KiCad\\8.0\\bin'], version: ['version'], re: /(\d+\.\d+[\w.]*)/, min: [8, 0], install: mac ? 'Run "brew install --cask kicad", or download it from kicad.org.' : 'Download it from kicad.org.' },
  openscad: { name: 'OpenSCAD', purpose: 'Opens and re-renders the parametric enclosure source', bins: ['openscad', 'OpenSCAD'], extra: ['/Applications/OpenSCAD.app/Contents/MacOS', join(LOCAL_TOOLS, 'openscad/OpenSCAD.app/Contents/MacOS')], version: ['--version'], re: /version (\d+\.\d+[\w.]*)/, install: mac ? 'Run "npm run tools -- openscad" in the ALCHEMAX folder. It downloads 75 MB.' : 'Download it from openscad.org.' },
  freecad: { name: 'FreeCAD', purpose: 'Optional. For hand-made mechanical design from the exported files', bins: ['freecadcmd', 'FreeCADCmd'], extra: ['/Applications/FreeCAD.app/Contents/Resources/bin', '/Applications/FreeCAD.app/Contents/MacOS'], version: ['--version'], re: /(\d+\.\d+[\w.]*)/, install: mac ? 'Run "brew install --cask freecad".' : 'Download it from freecad.org.' },
  ollama: { name: 'Ollama', purpose: 'Runs local language models for suggestions', bins: ['ollama'], extra: ['/usr/local/bin'], version: ['--version'], re: /version is (\d+\.\d+[\w.]*)/, install: 'Download it from ollama.com, then pull a small model yourself.' },
};

export function findBinary(def: { bins: string[]; extra?: string[] }, path = process.env.PATH ?? ''): string | null {
  const exts = platform() === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of [...path.split(delimiter), ...(def.extra ?? [])]) {
    if (!dir || !(dir.startsWith('/') || /^[A-Za-z]:/.test(dir))) continue; // never a relative PATH entry
    for (const b of def.bins) for (const e of exts) { const f = join(dir, b + e); try { if (existsSync(f) && statSync(f).isFile()) { accessSync(f, constants.X_OK); return f; } } catch { /* not executable */ } }
  }
  return null;
}
export const versionOk = (v: string, min?: [number, number]) => { if (!min) return true; const [a = 0, b = 0] = v.split('.').map(Number); return a > min[0] || (a === min[0] && b >= min[1]); };

export class Toolbox {
  private cache = new Map<string, { at: number; s: ToolStatus; bin: string | null }>();
  path: string | undefined; private bundled: Record<'ngspice-wasm' | 'manifold', string>;
  constructor(bundled: Record<'ngspice-wasm' | 'manifold', string>, path?: string) { this.bundled = bundled; this.path = path; }
  async status(id: ToolId, fresh = false): Promise<{ s: ToolStatus; bin: string | null }> {
    const hit = this.cache.get(id);
    if (hit && !fresh && Date.now() - hit.at < 60_000) return hit;
    const r = await this.detect(id);
    this.cache.set(id, { at: Date.now(), ...r }); return r;
  }
  private async detect(id: ToolId): Promise<{ s: ToolStatus; bin: string | null }> {
    if (id === 'ngspice-wasm') return { bin: process.execPath, s: { id, name: 'ngspice', purpose: 'SPICE circuit simulation', state: 'available', version: this.bundled[id], detail: 'Included as WebAssembly (eecircuit-engine). Runs in a locked-down child process.', install: '', bundled: true } };
    if (id === 'manifold') return { bin: process.execPath, s: { id, name: 'Manifold', purpose: 'Solid geometry for enclosures', state: 'available', version: this.bundled[id], detail: 'Included as WebAssembly. Produces watertight printable meshes.', install: '', bundled: true } };
    const d = TOOLS[id]; const base = { id, name: d.name, purpose: d.purpose, install: d.install, bundled: false };
    const bin = findBinary(d, this.path);
    if (!bin) return { bin: null, s: { ...base, state: 'missing', version: null, detail: 'Not found on this computer.' } };
    const r = await run(bin, d.version, { cwd: '/', timeoutMs: 20_000, maxOutput: 20_000 });
    const v = d.re.exec(`${r.stdout}\n${r.stderr}`)?.[1] ?? null;
    if (r.ended !== 'exit' || !v) return { bin: null, s: { ...base, state: 'broken', version: null, detail: 'Found, but it did not report a version when asked.' } };
    if (!versionOk(v, d.min)) return { bin: null, s: { ...base, state: 'outdated', version: v, detail: `ALCHEMAX needs ${d.min!.join('.')} or newer.` } };
    if (d.probe) { const p = await run(bin, d.probe, { cwd: '/', timeoutMs: 20_000, maxOutput: 60_000 }); if (!/^\s*thumb\s/m.test(p.stdout)) return { bin: null, s: { ...base, state: 'missing', version: v, detail: 'This clang was built without the ARM backend.' } }; }
    if (id === 'pico-sdk') {
      const gcc = findBinary({ bins: ['arm-none-eabi-gcc'], extra: [PICO.bin] }, ''); const sdk = join(PICO.sdk, 'pico_sdk_version.cmake'); if (!gcc || !existsSync(sdk) || !existsSync(PICO.picotool) || !findBinary({ bins: ['ninja'] }, this.path)) return { bin: null, s: { ...base, state: 'missing', version: null, detail: 'The SDK, its compiler or ninja is not here yet.' } };
      const text = readFileSync(sdk, 'utf8'); const part = (k: string) => new RegExp(`PICO_SDK_VERSION_${k} (\\d+)`).exec(text)?.[1] ?? '?'; const g = await run(gcc, ['-dumpfullversion'], { cwd: '/', timeoutMs: 20_000 });
      return { bin, s: { ...base, state: 'available', version: `${part('MAJOR')}.${part('MINOR')}.${part('REVISION')}`, detail: `With GCC ${g.stdout.trim()} and cmake ${v}. Builds without network, in a closed folder.` } };
    }
    const detail = id === 'host-cc' ? (sandboxAvailable() ? 'Tests run without network and can only write in their own folder.' : 'Tests run with your normal user rights on this system.') : 'Ready.';
    return { bin, s: { ...base, state: 'available', version: v, detail } };
  }
  async all(fresh = false): Promise<ToolStatus[]> { const ids: ToolId[] = ['ngspice-wasm', 'manifold', ...(Object.keys(TOOLS) as (keyof typeof TOOLS)[])]; return (await Promise.all(ids.map((i) => this.status(i, fresh)))).map((x) => x.s); }
}
