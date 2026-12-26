// Uses ALCHEMAX without a break on a temporary, fictional workspace and watches memory, errors and speed. Usage: node scripts/endurance.ts [minutes, 30 by default]
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from '@playwright/test';
import { ROOT, VERSION } from '../src/server/engine.ts';

const minutes = Number(process.argv[2] ?? 30); const dir = mkdtempSync(join(tmpdir(), 'alchemax-endurance-')); const port = 4791; const base = `http://127.0.0.1:${port}`; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); const DECK = 'cyberdeck-prototype-zero';
const problems: string[] = []; const bad = (x: string) => { if (problems.length < 50) problems.push(x.slice(0, 300)); console.log(`PROBLEM ${x.slice(0, 300)}`); };
const boot = async () => { const app = spawn(process.execPath, ['--no-warnings', join(ROOT, 'scripts/start.ts'), '--no-open'], { env: { ...process.env, ALCHEMAX_DATA: dir, ALCHEMAX_PORT: String(port) }, stdio: ['ignore', 'ignore', 'pipe'] }); app.stderr.on('data', (d) => bad(`server: ${d}`)); for (let i = 0; i < 2000; i++) { try { await fetch(base); return app; } catch { await wait(20); } } throw new Error('ALCHEMAX did not start'); };
execFileSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: ROOT, stdio: 'ignore' });
let app = await boot(); const key = readFileSync(join(dir, 'session-token'), 'utf8').trim(); const rss = () => Math.round(Number(execFileSync('/bin/ps', ['-o', 'rss=', '-p', String(app.pid)]).toString()) / 1024);
const call = async (method: string, path: string, body?: unknown) => { const r = await fetch(`${base}/api${path}`, { method, headers: { authorization: `Bearer ${key}`, 'x-alchemax': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); const j = await r.json() as any; if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${j.error ?? ''}`); return j; };
const mcp = new Client({ name: 'endurance', version: '1' }); await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'src/mcp/server.ts')], env: { ...(process.env as Record<string, string>), ALCHEMAX_DATA: dir }, stderr: 'ignore' }));
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); let planned = false; page.on('pageerror', (e) => bad(`page: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !planned && !/ERR_CONNECTION_REFUSED|Failed to load resource/.test(m.text())) bad(`console: ${m.text()}`); });
await page.goto(`${base}/open?key=${key}`); await page.waitForSelector('.tpart'); const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable'); const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = (await cdp.send('Performance.getMetrics')).metrics; const g = (n: string) => m.find((x) => x.name === n)!.value; return { mb: Math.round(g('JSHeapUsedSize') / 1e5) / 10, nodes: g('Nodes') }; };
const doc = async () => (await call('GET', `/projects/${DECK}`)).project; let n = 0; const time: number[] = [];
const ACTS: [string, () => Promise<unknown>][] = [
  ['edit', async () => { const p = await doc(); await call('PUT', `/projects/${DECK}/doc`, { version: p.version, doc: { ...p.doc, summary: `Fictional change ${n}` } }); }], ['undo', async () => call('POST', `/projects/${DECK}/undo`, { version: (await doc()).version })],
  ['check', () => call('POST', `/projects/${DECK}/validate`)], ['read by AI client', () => mcp.callTool({ name: 'validation_explain', arguments: { project: DECK } })], ['circuit', () => call('POST', '/simulate', { projectId: null, model: 'rc', engine: 'ngspice', params: {} })],
  ['drag', async () => { await page.goto(base); await page.waitForSelector('.tpart'); const s = page.locator('.lens input').first(); await s.focus(); for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight'); for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft'); }],
  ['solid model', () => call('POST', `/projects/${DECK}/enclosure`)], ['pages', async () => { for (const p of ['/electronics', '/fabrication', `/projects/${DECK}/assembly`, '/experiments', '/']) { await page.goto(base + p); await page.waitForSelector('main'); } }], ['write by AI client', () => mcp.callTool({ name: 'requirements_update', arguments: { project: DECK, requirements: [{ id: 'r1', text: `Fictional wording ${n}` }] } })],
];
const start = Date.now(); const end = start + minutes * 60_000; const samples: { min: number; rss: number; heap: number; nodes: number; db: number; p95: number }[] = []; let next = start; let restarted = false;
try {
  while (Date.now() < end) {
    const [name, act] = ACTS[n % ACTS.length]!; const t = performance.now(); try { await act(); } catch (e) { bad(`${name}: ${(e as Error).message}`); } n++;
    const t1 = performance.now(); await call('GET', `/projects/${DECK}/analysis`); time.push(performance.now() - t1);
    if (Date.now() >= next) { const h = await heap(); const s = [...time.splice(0)].sort((a, b) => a - b); samples.push({ min: Math.round((Date.now() - start) / 6000) / 10, rss: rss(), heap: h.mb, nodes: h.nodes, db: Math.round(['', '-wal'].reduce((t, x) => t + (statSync(join(dir, `alchemax.db${x}`), { throwIfNoEntry: false })?.size ?? 0), 0) / 1e5) / 10, p95: Math.round(s[Math.floor(s.length * 0.95)] ?? 0) }); const x = samples.at(-1)!; console.log(`${x.min} min  server ${x.rss} MB  page ${x.heap} MB, ${x.nodes} nodes  database ${x.db} MB  rules p95 ${x.p95} ms  ${n} actions`); next = Date.now() + Math.max(10_000, (minutes * 60_000) / 15); }
    // Halfway, the server goes away and comes back. The open window has to recover by itself.
    if (!restarted && Date.now() > start + (minutes * 60_000) / 2) { restarted = true; planned = true; await page.goto(base); await page.waitForSelector('.tpart'); await new Promise<void>((r) => { app.once('exit', () => r()); app.kill('SIGKILL'); }); await wait(4000); app = await boot(); await wait(6000); planned = false; const mark = `After restart ${n}`; const p = await doc(); await call('PUT', `/projects/${DECK}/doc`, { version: p.version, doc: { ...p.doc, parts: p.doc.parts.map((q: { ref: string }) => (q.ref === 'U1' ? { ...q, role: mark } : q)) } }); const sees = await page.evaluate(async () => { const r = await fetch('/api/state'); return r.ok; }); if (!sees) bad('the window lost its session after a restart'); if (!(await page.locator('.tpart').count())) bad('the table was empty after a restart'); console.log('server killed and restarted, window still works'); }
    await wait(Math.max(0, 2300 - (performance.now() - t)));
  }
  const p = await doc(); if (p.doc.parts.length < 10) bad('parts went missing'); const i = await call('POST', `/projects/${DECK}/integrity`); if (i.damaged) bad(`${i.damaged} files damaged`); const st = await call('GET', '/tasks'); const stuck = (Array.isArray(st) ? st : st.tasks ?? []).filter((x: { status: string }) => x.status === 'running' || x.status === 'queued').length; if (stuck > 1) bad(`${stuck} jobs did not end`);
  const settled = samples.slice(Math.floor(samples.length / 4)); console.log(`\nALCHEMAX ${VERSION}: ${n} actions in ${minutes} minutes, ${problems.length} problems. Server memory ${settled[0]?.rss} to ${settled.at(-1)?.rss} MB, page ${settled[0]?.heap} to ${settled.at(-1)?.heap} MB.`);
} finally { await mcp.close().catch(() => {}); await browser.close(); await new Promise<void>((r) => { app.once('exit', () => r()); app.kill('SIGTERM'); }); rmSync(dir, { recursive: true, force: true }); }
process.exit(problems.length ? 1 : 0);
