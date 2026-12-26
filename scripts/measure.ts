// Measures ALCHEMAX on this computer with a temporary data folder. Usage: node scripts/measure.ts
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { ROOT } from '../src/server/engine.ts';

const dir = mkdtempSync(join(tmpdir(), 'alchemax-measure-')); const port = 4790;
const base = `http://127.0.0.1:${port}`; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mid = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!; const p95 = (a: number[]) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))]!;
const rows: [string, string][] = []; const say = (k: string, v: string) => { rows.push([k, v]); console.log(`${k}: ${v}`); };
const start = async () => { const t = performance.now(); const app = spawn(process.execPath, ['--no-warnings', join(ROOT, 'scripts/start.ts'), '--no-open'], { env: { ...process.env, ALCHEMAX_DATA: dir, ALCHEMAX_PORT: String(port), ALCHEMAX_OLLAMA_PORT: '1' }, stdio: 'ignore' }); for (;;) { try { await fetch(base); return { app, ms: performance.now() - t }; } catch { await wait(5); } } };
const stop = (a: ReturnType<typeof spawn>) => new Promise<void>((r) => { a.once('exit', () => r()); a.kill('SIGTERM'); });
const ps = (pid: number, what: string) => execFileSync('/bin/ps', ['-o', `${what}=`, '-p', String(pid)]).toString().trim();
const cpuSec = (pid: number) => ps(pid, 'time').split(':').reduce((s, x) => s * 60 + Number(x), 0);

try {
  const first = await start(); say('First start, new data folder', `${Math.round(first.ms)} ms`); await stop(first.app);
  const times: number[] = []; for (let i = 0; i < 4; i++) { const s = await start(); times.push(s.ms); await stop(s.app); } say('Later starts, median of 4', `${Math.round(mid(times))} ms`);
  const { app } = await start(); const pid = app.pid!; const key = readFileSync(join(dir, 'session-token'), 'utf8').trim(); const head = { authorization: `Bearer ${key}`, 'x-alchemax': '1', 'content-type': 'application/json' };
  const time = async (n: number, f: () => Promise<unknown>) => { const a: number[] = []; for (let i = 0; i < n; i++) { const t = performance.now(); await f(); a.push(performance.now() - t); } return a; };
  const get = (p: string) => fetch(base + p, { headers: head }).then((r) => r.text()); const post = (p: string, b: unknown = {}) => fetch(base + p, { method: 'POST', headers: head, body: JSON.stringify(b) }).then(async (r) => { if (!r.ok) throw new Error(`${p} ${r.status}`); return r.json(); });
  const an = await time(50, () => get('/api/projects/cyberdeck-prototype-zero/analysis')); say('All electrical rules and budgets on the Cyberdeck, 50 requests', `median ${mid(an).toFixed(1)} ms, 95 % under ${p95(an).toFixed(1)} ms`);
  const spice = await time(3, () => post('/api/simulate', { projectId: null, model: 'rc', engine: 'ngspice', params: {} })); say('ngspice RC run, median of 3', `${Math.round(mid(spice))} ms`);
  const { thread } = (await post('/api/threads', { project: 'cyberdeck-prototype-zero' })) as { thread: { id: string } }; const ask = async (text: string) => { await post(`/api/threads/${thread.id}/messages`, { text, selected: null }); while (JSON.parse(await get(`/api/threads/${thread.id}`)).busy) await wait(2); };
  const q = await time(5, () => ask('How much power does it need?')); say('A question in words, median of 5', `${Math.round(mid(q))} ms`); const ch = await time(5, () => ask('Remove the NVMe storage')); say('A change in words, to its proposal, median of 5', `${Math.round(mid(ch))} ms`);
  await wait(12_000); // the program allows a limited number of jobs in a short time
  const enc = await time(3, () => post('/api/projects/cyberdeck-prototype-zero/enclosure')); say('Cyberdeck enclosure model, median of 3', `${Math.round(mid(enc))} ms`);

  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const page = await c.newPage(); await page.goto(`${base}/open?key=${key}`); await page.waitForSelector('[data-testid=lab]');
  const load: number[] = []; for (let i = 0; i < 5; i++) { const t = performance.now(); await page.goto(base); await page.waitForSelector('.who[data-engineer=probe]'); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); load.push(performance.now() - t); } say('Workbench visible, warm cache, median of 5', `${Math.round(mid(load))} ms`);
  const lat = await page.evaluate(async () => { const out: number[] = []; for (let i = 0; i < 5; i++) { await new Promise<void>((done) => { const es = new EventSource('/api/stream'); es.onopen = () => { const t = performance.now(); es.onmessage = (m) => { if (!String(m.data).includes('stage')) return; out.push(performance.now() - t); es.close(); done(); }; void fetch('/api/projects/cyberdeck-prototype-zero/stage', { method: 'POST', headers: { 'x-alchemax': '1', 'content-type': 'application/json' }, body: JSON.stringify({ stage: i % 2 ? 'architecture' : 'design' }) }); }; }); } return out; });
  say('From a change to its event in the browser, median of 5', `${mid(lat).toFixed(1)} ms`);
  const cdp = await c.newCDPSession(page); await cdp.send('Performance.enable'); const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])) as Record<string, number>;
  // The page counts its own requests for frames, so resting really can be told from drawing.
  await page.addInitScript(() => { const w = window as unknown as { asked: number }; w.asked = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { w.asked++; return raf(f); }; });
  const rest = async (name: string, mode: 'Living' | 'Focus') => { await page.goto(base); await page.getByRole('button', { name: mode, exact: true }).click(); await wait(4000); const a = await metric(); const n0 = await page.evaluate(() => (window as unknown as { asked: number }).asked); const cpu = cpuSec(pid); await wait(12_000); const z = await metric(); const n1 = await page.evaluate(() => (window as unknown as { asked: number }).asked); say(`${name}, main thread busy`, `${(((z.TaskDuration! - a.TaskDuration!) / 12) * 100).toFixed(1)} % over 12 s`); say(`${name}, frames asked for`, `${((n1 - n0) / 12).toFixed(1)} per second`); return { heap: z.JSHeapUsedSize!, cpu: ((cpuSec(pid) - cpu) / 12) * 100 }; };
  await rest('Focus mode at rest', 'Focus'); const l = await rest('Living mode, engineers strolling', 'Living'); say('Page memory (JavaScript heap)', `${Math.round(l.heap / 1e6)} MB`); say('Server CPU with one window open', `${l.cpu.toFixed(1)} % of one core`);
  const drag = await page.evaluate(async () => { const s = document.querySelector<HTMLInputElement>('.lens input')!; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; const gaps: number[] = []; let last = performance.now(); for (let i = 0; i < 240; i++) { set.call(s, String(Math.round(50 + 50 * Math.sin(i / 12)))); s.dispatchEvent(new Event('input', { bubbles: true })); await new Promise<void>((r) => requestAnimationFrame((t) => { gaps.push(t - last); last = t; r(); })); } return gaps.slice(1); });
  say('Pulling the invention apart', `${(1000 / (drag.reduce((x, y) => x + y, 0) / drag.length)).toFixed(0)} frames per second, ${drag.filter((g) => g > 34).length} of ${drag.length} slower than 34 ms`);
  say('Server memory', `${Math.round(Number(ps(pid, 'rss')) / 1024)} MB`);
  await b.close(); await stop(app); console.log(`\n${cpus()[0]?.model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB, Node ${process.versions.node}, headless Chromium`);
} finally { rmSync(dir, { recursive: true, force: true }); }
