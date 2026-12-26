import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

export interface Lab { url: string; key: string; stop: () => Promise<void>; start: () => Promise<void>; post: (path: string, body?: unknown) => Promise<any>; get: (path: string) => Promise<any> }
const root = join(import.meta.dirname, '..');
/** A fresh ALCHEMAX per test, plus two standing rules: no script errors, and no request to anywhere but this computer. */
export const test = base.extend<{ lab: Lab; page: Page; quiet: { allow: RegExp | null }; web: boolean; detail: 'guided' | 'advanced' }>({
  web: [false, { option: true }],
  /** Most tests use every instrument. guided.spec.ts looks at what a new user sees. */
  detail: ['advanced', { option: true }],
  lab: async ({ web }, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'alchemax-e2e-')); let port = 0; let kid: ChildProcess | null = null; let key = '';
    const start = () => new Promise<void>((ok, no) => { let out = ''; kid = spawn(process.execPath, [join(root, web ? 'e2e/web.ts' : 'scripts/start.ts'), '--no-open'], { env: { ...process.env, ALCHEMAX_DATA: dir, ALCHEMAX_PORT: String(port) } }); kid.stdout!.on('data', (c) => { out += c; const m = /:(\d+)\/open\?key=(\w+)/.exec(out); if (m) { port = Number(m[1]); key = m[2]!; ok(); } }); kid.stderr!.on('data', (c) => (out += c)); kid.on('exit', () => no(new Error(out))); });
    const stop = () => new Promise<void>((ok) => { if (!kid || kid.exitCode !== null) return ok(); kid.once('exit', () => ok()); kid.kill('SIGTERM'); });
    await start(); const url = `http://127.0.0.1:${port}`;
    const call = async (method: string, path: string, body?: unknown) => { const r = await fetch(`${url}/api${path}`, { method, headers: { authorization: `Bearer ${key}`, 'x-alchemax': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return r.json(); };
    await use({ url, get key() { return key; }, start, stop, post: (p, b = {}) => call('POST', p, b), get: (p) => call('GET', p) }); await stop(); rmSync(dir, { recursive: true, force: true });
  },
  quiet: async ({}, use) => { await use({ allow: null }); },
  page: async ({ page, lab, quiet, detail }, use) => {
    const bad: string[] = []; page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); }); page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(lab.url)) bad.push(`outside request: ${r.url()}`); });
    // An error object is turned into text inside the page, so its message is not lost when the page is left.
    await page.addInitScript(() => { const log = console.error; console.error = (...a: unknown[]) => log(...a.map((v) => (v instanceof Error ? `${v.name}: ${v.message}\n${v.stack ?? ''}` : v))); });
    if (detail === 'advanced') await page.addInitScript(() => { try { if (!localStorage.getItem('alchemax.detail')) localStorage.setItem('alchemax.detail', 'advanced'); } catch { /* not a page of the app */ } });
    await page.goto(`${lab.url}/open?key=${lab.key}`); await expect(page.getByTestId('lab')).toBeVisible(); await use(page);
    // Firefox reports a font as failed when the page is left while it still loads (2152398850 is NS_BINDING_ABORTED). Any other font error still fails.
    expect(bad.filter((b) => !quiet.allow?.test(b) && !/downloadable font: download failed.*status=2152398850/.test(b))).toEqual([]);
  },
});
export { expect };
export const DECK = '/projects/cyberdeck-prototype-zero';
export const PAGES: [string, string][] = [['Workbench', '/'], ['Projects', '/projects'], ['Studio', '/studio'], ['Electronics', '/electronics'], ['Firmware', '/firmware'], ['Fabrication', '/fabrication'], ['Components', '/components'], ['Experiments', '/experiments'], ['Intelligence', '/intelligence'], ['Settings', '/settings'], ...['', 'requirements', 'architecture', 'parts', 'sourcing', 'size', 'risks', 'checks', 'assembly', 'proposals', 'notebook', 'history'].map((t): [string, string] => [`Project ${t || 'overview'}`, `${DECK}/${t}`])];
/** Share of canvas pixels that differ from the first one. Zero means nothing was drawn. */
export const painted = (page: Page, sel: string) => page.locator(sel).first().evaluate((c: HTMLCanvasElement) => { const t = document.createElement('canvas'); t.width = 200; t.height = 120; const g = t.getContext('2d')!; g.drawImage(c, 0, 0, 200, 120); const d = g.getImageData(0, 0, 200, 120).data; const s = new Set<string>(); for (let i = 0; i < d.length; i += 4) s.add(`${d[i]! >> 4},${d[i + 1]! >> 4},${d[i + 2]! >> 4}`); return s.size; });
