// Runs one choice of checks. Usage: npm run test:quick, test:engineering, test:security, test:standard, test:full or test:release. "--list" only shows what would run.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filesOf, SLOW, TIERS, type Step, type Tier, type TierName } from './tiers.ts';

const root = join(import.meta.dirname, '..'); const name = process.argv[2] as TierName; const tier: Tier | undefined = Object.hasOwn(TIERS, name ?? '') ? TIERS[name] : undefined; const list = process.argv.includes('--list');
if (!tier) { console.error(`Choose one of these:\n${Object.entries(TIERS).map(([k, t]) => `  ${k.padEnd(12)} ${t.says}`).join('\n')}`); process.exit(2); }
const files = filesOf(tier); const node = process.execPath; const bin = (p: string) => join(root, 'node_modules', p);
interface Ran { ok: boolean; out: string; s: number }
const run = (cmd: string, args: string[], cwd = root, env: NodeJS.ProcessEnv = process.env): Promise<Ran> => new Promise((done) => { const t = performance.now(); let out = ''; const p = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' && cmd === 'npm' }); const take = (b: Buffer) => { out = (out + b.toString()).slice(-400_000); }; p.stdout.on('data', take); p.stderr.on('data', take); p.on('error', (e) => { out += e.message; }); p.on('close', (code) => done({ ok: code === 0, out, s: (performance.now() - t) / 1000 })); });
/** A copy of what git would hand to somebody else, installed and started from nothing. */
const fresh = async (): Promise<Ran> => { const t = performance.now(); const dir = mkdtempSync(join(tmpdir(), 'alchemax-fresh-')); try {
  for (const f of execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: root, maxBuffer: 50e6 }).toString().split('\0').filter(Boolean)) cpSync(join(root, f), join(dir, f), { recursive: true });
  let out = ''; for (const [c, a] of [['npm', ['ci', '--no-audit', '--no-fund']], ['npm', ['run', 'typecheck']], ['npm', ['test']]] as const) { const r = await run(c, [...a], dir); out += r.out; if (!r.ok) return { ok: false, out, s: (performance.now() - t) / 1000 }; }
  /* It has to start as well, on data of its own. */ const app = spawn(node, ['--no-warnings', 'scripts/start.ts', '--no-open'], { cwd: dir, env: { ...process.env, ALCHEMAX_DATA: join(dir, 'data'), ALCHEMAX_PORT: '4793' }, stdio: 'ignore' }); let up = false; for (let i = 0; i < 60 && !up; i++) { await new Promise((r) => setTimeout(r, 500)); up = await fetch('http://127.0.0.1:4793/').then((r) => r.status < 500, () => false); } app.kill(); await new Promise((r) => setTimeout(r, 500));
  return { ok: up, out: `${out}\n${up ? 'It started.' : 'It did not start within 30 seconds.'}`, s: (performance.now() - t) / 1000 }; } finally { rmSync(dir, { recursive: true, force: true }); } };
const DO: Record<Step, [string, () => Promise<Ran>]> = {
  types: ['Types', () => run(node, [bin('typescript/bin/tsc'), '--noEmit'])], build: ['Build', () => run(node, [bin('vite/bin/vite.js'), 'build', '--logLevel', 'warn'])],
  units: [`Unit and integration tests, ${files.length} files`, () => run(node, [bin('vitest/vitest.mjs'), 'run', ...(tier.units === 'all' ? [] : files.map((f) => `test/${f}.test.ts`))])],
  browsers: [`Browser tests in ${tier.browsers.join(', ')}`, () => run(node, [bin('@playwright/test/cli.js'), 'test', '--reporter=line', ...tier.browsers.map((b) => `--project=${b}`)])],
  scan: ['Scan for private data', () => run(node, ['scripts/scan-public.ts'])], catalog: ['Component catalogue', () => run(node, ['scripts/check-catalog.ts'])], demonstrations: ['Demonstrations with circuits', () => run(node, ['scripts/demonstrate-circuit.ts'])], stories: ['All demonstrations: conversation, circuits, integrity, six inventions', async () => { const a = await run(node, ['--no-warnings', 'scripts/demonstrate.ts']); /* The second one goes through the circuits as well. */ const b = await run(node, ['--no-warnings', 'scripts/demonstrate-integrity.ts']); /* Six inventions from a sentence to the export, with real solids, a real compiler and the real simulator where they are installed. */ const c = await run(node, ['--no-warnings', 'scripts/demonstrate-invention.ts']); return { ok: a.ok && b.ok && c.ok, out: `${a.out}\n${b.out}\n${c.out}`, s: a.s + b.s + c.s }; }],
  audit: ['Known vulnerabilities, asks the npm registry', () => run('npm', ['audit'])], fresh: ['A fresh copy: install, types, tests, start', fresh], endurance: ['30 minutes without a pause', () => run(node, ['scripts/endurance.ts', '30'])],
};
if (list) { console.log(`${name}: ${tier.says}.\n${tier.steps.map((s) => `  ${DO[s][0]}`).join('\n')}\n${tier.not}`); process.exit(0); }
const plain = (s: string) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''); const count = (s: string) => [...plain(s).matchAll(/^\s*(?:Tests\s+.*|\d+ (?:passed|failed|skipped|flaky).*|\d+ done, .*|.*\d+ of \d+.*|ALCHEMAX .* actions in .*)$/gm)].slice(-4).map((m) => m[0].trim()).join(', ');
const start = performance.now(); const bad: string[] = []; const one = async (s: Step) => { const r = await DO[s][1](); console.log(`${r.ok ? 'passed' : 'FAILED'}  ${DO[s][0]}  ${r.s.toFixed(1)} s${['units', 'browsers', 'demonstrations', 'stories'].includes(s) && count(r.out) ? `  (${count(r.out)})` : ''}`); if (!r.ok) { bad.push(DO[s][0]); console.log(plain(r.out).split('\n').slice(-80).join('\n')); } };
/* Types and build look at files only and run together. Unit tests and browsers each fill the computer, so they take turns. */
const first: Step[] = tier.steps.filter((s) => s === 'types' || s === 'build'); await Promise.all(first.map(one)); for (const s of tier.steps) if (!first.includes(s) && !(s === 'browsers' && bad.includes(DO.build[0]))) await one(s);
console.log(`\n${bad.length ? `Failed: ${bad.join(', ')}.` : `Everything in "${name}" passed.`} ${((performance.now() - start) / 1000).toFixed(0)} s.`); console.log(tier.not); if (tier.units === 'fast') console.log(`Slow tests that did not run: ${SLOW.join(', ')}.`); process.exit(bad.length ? 1 : 0);
