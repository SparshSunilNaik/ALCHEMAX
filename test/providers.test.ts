import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPS, CLAIMS, goes, matrix, PROOFS, stateOf } from '../src/core/capabilities.ts';
import { PROVIDERS, providerOf } from '../src/core/providers.ts';
import { clientOf, Clients } from '../src/server/clients.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { providerViews } from '../src/server/providers.ts';
import { engine } from './kit.ts';

const bin = (name: string, says: string) => { const d = mkdtempSync(join(tmpdir(), 'alchemax-bin-')); const f = join(d, name); writeFileSync(f, `#!/bin/sh\necho "$HOME" >> ${d}/homes\necho "$@" >> ${d}/args\necho "${says}"\n`); chmodSync(f, 0o755); return d; };
describe('the registry', () => {
  it('describes every provider completely, with a source for what was only read', () => {
    for (const p of PROVIDERS) { expect(Object.keys(CLAIMS[p.id]!).sort(), p.id).toEqual(Object.keys(CAPS).sort()); for (const [k, c] of Object.entries(CLAIMS[p.id]!)) { expect(c.says.length, `${p.id} ${k}`).toBeGreaterThan(5); if (c.how === 'docs') expect(c.source, `${p.id} ${k}`).toMatch(/^https:\/\//); else expect(c.source).toBeUndefined(); } }
  });
  it('does not claim a test that did not happen', () => { expect(Object.values(CLAIMS['claude-code']!).some((c) => c.how === 'run')).toBe(false); expect(PROOFS['claude-code']!.some((x) => x.ok)).toBe(false); expect(PROOFS.codex!.some((x) => x.step === 'task')).toBe(false); });
  it('is the same as the page in the documentation', () => { expect(readFileSync(join(import.meta.dirname, '..', 'docs', 'PROVIDER_MATRIX.md'), 'utf8').replaceAll('\r\n', '\n')).toBe(matrix(PROVIDERS)); });
  it('keeps the ways apart', () => { expect(goes('claude-code', 'external')).toBe(true); for (const w of ['direct', 'mediated', 'built-in'] as const) expect(goes('claude-code', w)).toBe(false); expect(goes('ollama', 'direct')).toBe(true); expect(goes('codex', 'mediated')).toBe(false); });
  it('calls prepared, used and finished by different names', () => {
    const f = { installed: true, prepared: true, usedTool: false, finished: false, tested: null, off: false }; const c = providerOf('codex')!; expect(stateOf(c, f)).toBe('prepared'); expect(stateOf(c, { ...f, usedTool: true })).toBe('used'); expect(stateOf(c, { ...f, usedTool: true, finished: true })).toBe('worked'); expect(stateOf(c, { ...f, installed: false, finished: true })).toBe('absent');
    const l = providerOf('ollama')!; expect(stateOf(l, f)).toBe('untested'); expect(stateOf(l, { ...f, tested: true })).toBe('tested'); expect(stateOf(l, { ...f, tested: false })).toBe('failed'); expect(stateOf(l, { ...f, off: true })).toBe('off'); expect(stateOf(providerOf('rules')!, { ...f, installed: false })).toBe('ready');
  });
});
describe('the programs on this computer', () => {
  it('asks for a version only, with an empty home', async () => { const d = bin('codex', 'codex-cli 9.8.7'); const c = new Clients(d); expect(await c.find('codex')).toEqual({ path: join(d, 'codex'), version: '9.8.7' }); expect(await c.find('codex')).toMatchObject({ version: '9.8.7' }); expect(readFileSync(join(d, 'args'), 'utf8')).toBe('--version\n'); expect(readFileSync(join(d, 'homes'), 'utf8')).toMatch(/alchemax-version-/); });
  it('finds nothing where nothing is', async () => { expect(await new Clients('/nowhere').find('claude-code')).toBeNull(); });
  it('knows a client by the name it gives', () => { expect(['claude-code', 'codex-mcp-client', 'opencode', 'My own'].map(clientOf)).toEqual(['claude-code', 'codex', 'opencode', null]); });
});
describe('where a provider stands', () => {
  it('says what is there and what happened', async () => {
    const e = engine(); const d = bin('codex', 'codex-cli 9.8.7'); const v = async () => providerViews(e, new Minds(e, new Ollama(1)), new Clients(d)); const of = async (id: string) => (await v()).providers.find((p) => p.id === id)!;
    expect((await v()).providers.map((p) => [p.id, p.state])).toEqual([['rules', 'ready'], ['ollama', 'absent'], ['claude-code', 'absent'], ['codex', 'prepared'], ['opencode', 'absent']]); expect((await of('ollama')).says).toBe('Ollama is not running.');
    e.store.emit('mcp.call', { tool: 'project_list', ok: false, client: 'codex' }, { actor: 'mcp' }); expect((await of('codex')).state).toBe('prepared'); e.store.emit('mcp.call', { tool: 'project_list', ok: true, client: 'codex' }, { actor: 'mcp' }); const c = await of('codex'); expect(c.state).toBe('used'); expect(c.proofs[0]).toMatchObject({ by: 'here', step: 'tool', says: 'It used the tool project_list.' });
  });
});
