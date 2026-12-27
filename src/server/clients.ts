// The AI programs on this computer. Looking for them never starts a session: a program is asked for its version and nothing else.
import { platform } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { run } from './runner.ts';
import { findBinary } from './tools.ts';

export type ClientId = 'claude-code' | 'codex' | 'opencode';
export const CLIENTS: Record<ClientId, { bins: string[]; extra: string[]; version: RegExp; /** How it names itself when it connects. The name is only a claim. */ match: RegExp; file: string; site: string }> = {
  'claude-code': { bins: ['claude'], extra: [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'], version: /(\d+\.\d+\.\d+)/, match: /claude/i, file: '.mcp.json', site: 'https://code.claude.com/docs' },
  codex: { bins: ['codex'], extra: [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'], version: /(\d+\.\d+\.\d+)/, match: /codex/i, file: '.codex/config.toml', site: 'https://developers.openai.com/codex' },
  opencode: { bins: ['opencode'], extra: [join(homedir(), '.opencode/bin'), '/opt/homebrew/bin', '/usr/local/bin'], version: /(\d+\.\d+\.\d+)/, match: /opencode/i, file: 'opencode.json', site: 'https://opencode.ai/docs' },
};
export const CLIENT_IDS = Object.keys(CLIENTS) as ClientId[]; export const isClient = (x: string): x is ClientId => Object.hasOwn(CLIENTS, x);
export const clientOf = (name: string): ClientId | null => CLIENT_IDS.find((c) => CLIENTS[c].match.test(name)) ?? null;
export interface Found { path: string; version: string | null }

export class Clients {
  private path: string | undefined; private cache = new Map<ClientId, { at: number; f: Promise<Found | null> }>();
  constructor(path?: string) { this.path = path; }
  /** Looked up at most every five minutes. The program gets an empty home, so it cannot even read a login. */
  find(id: ClientId): Promise<Found | null> { const hit = this.cache.get(id); if (hit && Date.now() - hit.at < 300_000) return hit.f; const f = this.look(id); this.cache.set(id, { at: Date.now(), f }); return f; }
  private async look(id: ClientId): Promise<Found | null> {
    const c = CLIENTS[id]; const bin = findBinary(this.path === undefined ? c : { bins: c.bins }, this.path); if (!bin) return null; const home = mkdtempSync(join(tmpdir(), 'alchemax-version-'));
    try { const r = await run(bin, ['--version'], { cwd: home, timeoutMs: 15_000, maxOutput: 20_000, env: { HOME: home, ...(platform() === 'win32' ? { USERPROFILE: home } : {}) } }); return { path: bin, version: r.ended === 'exit' ? c.version.exec(r.stdout)?.[1] ?? null : null }; } finally { rmSync(home, { recursive: true, force: true, maxRetries: 3 }); }
  }
}
