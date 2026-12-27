import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLOSED, ROOT } from '../src/server/engine.ts';
import { run } from '../src/server/runner.ts';
import { tmp } from './kit.ts';

const inside = async (code: string) => { const r = await run(process.execPath, [...CLOSED, '--input-type=module', '-e', code], { cwd: ROOT, timeoutMs: 20_000 }); return `${r.stdout}${r.stderr}`; };
describe('the closed process for foreign data', () => {
  it('reaches no network, also not this computer', async () => { let came = 0; const s = createServer((c) => { came++; c.destroy(); }); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok)); const port = (s.address() as AddressInfo).port; const said = await inside(`import net from 'node:net'; try { const c = net.connect(${port}, '127.0.0.1'); c.on('connect', () => console.log('CONNECTED')); c.on('error', (e) => console.log(e.code)); } catch (e) { console.log(e.code); }`); const web = await inside(`try { await fetch('http://127.0.0.1:${port}/'); console.log('CONNECTED'); } catch (e) { console.log(e.cause?.code ?? e.code ?? String(e.cause ?? e)); }`); s.close(); expect(said).toContain('ERR_ACCESS_DENIED'); expect(web).toContain('ERR_ACCESS_DENIED'); expect(came).toBe(0); });
  it('writes nothing, starts nothing and reads nothing else', async () => { const f = join(tmp(), 'x'); expect(await inside(`import fs from 'node:fs'; try { fs.writeFileSync(${JSON.stringify(f)}, 'x'); console.log('WROTE'); } catch (e) { console.log(e.code); }`)).toContain('ERR_ACCESS_DENIED'); expect(await inside("import c from 'node:child_process'; try { c.execFileSync('/bin/echo', ['x']); console.log('STARTED'); } catch (e) { console.log(e.code); }")).toContain('ERR_ACCESS_DENIED'); expect(await inside("import fs from 'node:fs'; import os from 'node:os'; try { fs.readdirSync(os.homedir()); console.log('READ'); } catch (e) { console.log(e.code); }")).toContain('ERR_ACCESS_DENIED'); });
  it('gets no variables of the owner', async () => { process.env.ALCHEMAX_TEST_SECRET = 'visible'; expect(await inside('console.log(JSON.stringify(process.env))')).not.toContain('visible'); delete process.env.ALCHEMAX_TEST_SECRET; });
  it('is the reason for the version that is asked for', () => { expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).engines.node).toBe('>=25'); expect(spawnSync(process.execPath, ['--help'], { encoding: 'utf8' }).stdout).toContain('--allow-net'); });
});
