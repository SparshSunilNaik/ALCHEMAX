import { spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

export interface Lab { url: string; /** Where this ALCHEMAX keeps its data. */ dir: string; key: string; stop: () => Promise<void>; start: () => Promise<void>; post: (path: string, body?: unknown) => Promise<any>; get: (path: string) => Promise<any> }
const root = join(import.meta.dirname, '..');
/** A fresh ALCHEMAX per test, plus two standing rules: no script errors, and no request to anywhere but this computer. */
/** Runs in the page and writes down where the focus was and which field got text. */
function watchTyping() { const log: unknown[] = []; (window as { typing?: unknown }).typing = log; const at = () => Math.round(performance.now()); for (const k of ['focusin', 'focusout', 'beforeinput', 'input']) document.addEventListener(k, (e) => { const t = e.target as HTMLElement | null; if (log.length < 400) log.push([at(), k, t?.id || t?.getAttribute?.('aria-label') || t?.tagName]); }, true); for (const k of ['blur', 'focus']) addEventListener(k, () => log.push([at(), `window ${k}`])); }
export const test = base.extend<{ lab: Lab; page: Page; quiet: { allow: RegExp | null }; web: boolean; model: { reply: (text: string) => object | null; /** Time before each answer, in ms. */ wait?: number } | null; detail: 'guided' | 'advanced' }>({
  web: [false, { option: true }],
  /** Stands in for a local model. Without it no model is there, so that a test never reaches a real one on this computer. Null means that it never answers. */
  model: [null, { option: true }],
  /** Most tests use every instrument. guided.spec.ts looks at what a new user sees. */
  detail: ['advanced', { option: true }],
  lab: async ({ web, model }, use) => {
    let fake: Server | null = null; if (model) { fake = createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { const send = (x: unknown) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); }; if (q.url === '/api/tags') return send({ models: [{ name: 'test-model', size: 1 }] }); if (q.url === '/api/show') return send({ capabilities: ['completion'] }); const a = model.reply((JSON.parse(t) as { messages: { content: string }[] }).messages.map((m) => m.content).join('\n')); if (a) setTimeout(() => send({ message: { content: JSON.stringify(a) } }), model.wait ?? 0); }); }); await new Promise<void>((ok) => fake!.listen(0, '127.0.0.1', ok)); }
    const dir = mkdtempSync(join(tmpdir(), 'alchemax-e2e-')); const bin = `${dir}-bin`; mkdirSync(bin); /* Stand-ins for the AI programs, so that a test never starts a real one. They only know their version. */ for (const n of ['claude', 'codex', 'opencode']) { writeFileSync(join(bin, n), '#!/bin/sh\necho 9.9.9\n'); chmodSync(join(bin, n), 0o755); } let port = 0; let kid: ChildProcess | null = null; let key = '';
    const start = () => new Promise<void>((ok, no) => { let out = ''; kid = spawn(process.execPath, [join(root, web ? 'e2e/web.ts' : 'scripts/start.ts'), '--no-open'], { env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`, ALCHEMAX_DATA: dir, ALCHEMAX_PORT: String(port), ALCHEMAX_OLLAMA_PORT: String(fake ? (fake.address() as AddressInfo).port : 1) } }); kid.stdout!.on('data', (c) => { out += c; const m = /:(\d+)\/open\?key=(\w+)/.exec(out); if (m) { port = Number(m[1]); key = m[2]!; ok(); } }); kid.stderr!.on('data', (c) => (out += c)); kid.on('exit', () => no(new Error(out))); });
    const stop = () => new Promise<void>((ok) => { if (!kid || kid.exitCode !== null) return ok(); kid.once('exit', () => ok()); kid.kill('SIGTERM'); });
    await start(); const url = `http://127.0.0.1:${port}`;
    const call = async (method: string, path: string, body?: unknown) => { const r = await fetch(`${url}/api${path}`, { method, headers: { authorization: `Bearer ${key}`, 'x-alchemax': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return r.json(); };
    await use({ url, dir, get key() { return key; }, start, stop, post: (p, b = {}) => call('POST', p, b), get: (p) => call('GET', p) }); await stop(); fake?.closeAllConnections(); fake?.close(); rmSync(dir, { recursive: true, force: true }); rmSync(bin, { recursive: true, force: true });
  },
  quiet: async ({}, use) => { await use({ allow: null }); },
  page: async ({ page, lab, quiet, detail }, use) => {
    const bad: string[] = []; page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); }); page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(lab.url)) bad.push(`outside request: ${r.url()}`); });
    // An error object is turned into text inside the page, so its message is not lost when the page is left.
    await page.addInitScript(() => { const log = console.error; console.error = (...a: unknown[]) => log(...a.map((v) => (v instanceof Error ? `${v.name}: ${v.message}\n${v.stack ?? ''}` : v))); });
    if (detail === 'advanced') await page.addInitScript(() => { try { if (!localStorage.getItem('alchemax.detail')) localStorage.setItem('alchemax.detail', 'advanced'); } catch { /* not a page of the app */ } });
    await page.addInitScript(watchTyping); await page.goto(`${lab.url}/open?key=${lab.key}`); await expect(page.getByTestId('lab')).toBeVisible(); await use(page);
    // In WebKit a typed text was lost now and then, and nobody has found out why. With this, the next time says where the keyboard was.
    if (test.info().status !== test.info().expectedStatus) await test.info().attach('typing', { body: JSON.stringify(await page.evaluate(() => [document.hasFocus(), document.activeElement?.id || document.activeElement?.tagName, (window as { typing?: unknown }).typing]).catch(String)), contentType: 'application/json' });
    // Firefox reports a font as failed when the page is left while it still loads (2152398850 is NS_BINDING_ABORTED). Any other font error still fails.
    expect(bad.filter((b) => !quiet.allow?.test(b) && !/downloadable font: download failed.*status=2152398850/.test(b))).toEqual([]);
  },
});
export { expect };
/** Stores a design with a mistake that the test needs, as an owner would who has read what does not go together. */
export async function insist(lab: Lab, id: string, version: number, doc: unknown): Promise<Response> { const put = (seen: string[]) => fetch(`${lab.url}/api/projects/${id}/doc`, { method: 'PUT', headers: { authorization: `Bearer ${lab.key}`, 'x-alchemax': '1', 'content-type': 'application/json' }, body: JSON.stringify({ version, doc, seen }) }); const r = await put([]); if (r.status !== 409) return r; const { stops } = await r.json() as { stops?: { key: string }[] }; return put((stops ?? []).map((s) => s.key)); }
export const DECK = '/projects/cyberdeck-prototype-zero';
export const PAGES: [string, string][] = [['Workbench', '/'], ['Projects', '/projects'], ['Studio', '/studio'], ['Electronics', '/electronics'], ['Mechanical', '/mechanical'], ['Firmware', '/firmware'], ['Fabrication', '/fabrication'], ['Components', '/components'], ['Experiments', '/experiments'], ['Intelligence', '/intelligence'], ['Settings', '/settings'], ...['', 'requirements', 'architecture', 'parts', 'sourcing', 'size', 'risks', 'checks', 'assembly', 'proposals', 'notebook', 'history'].map((t): [string, string] => [`Project ${t || 'overview'}`, `${DECK}/${t}`])];
/** Share of canvas pixels that differ from the first one. Zero means nothing was drawn. */
export const painted = (page: Page, sel: string) => page.locator(sel).first().evaluate((c: HTMLCanvasElement) => { const t = document.createElement('canvas'); t.width = 200; t.height = 120; const g = t.getContext('2d')!; g.drawImage(c, 0, 0, 200, 120); const d = g.getImageData(0, 0, 200, 120).data; const s = new Set<string>(); for (let i = 0; i < d.length; i += 4) s.add(`${d[i]! >> 4},${d[i + 1]! >> 4},${d[i + 2]! >> 4}`); return s.size; });
