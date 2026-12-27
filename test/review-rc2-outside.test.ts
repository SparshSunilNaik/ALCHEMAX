// Findings of the independent review of 1.2.0-rc.2, everything that touches the outside. Each test failed before its fix.
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { emptyDoc } from '../src/core/project.ts';
import { makeBackup, restoreBackup } from '../src/server/backup.ts';
import { exportBundle, importBundle } from '../src/server/bundle.ts';
import { layoutOf, MIGRATIONS, openDb } from '../src/server/db.ts';
import { sha256 } from '../src/server/files.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { publicTerms } from '../src/server/research/providers.ts';
import { run, sandboxAvailable } from '../src/server/runner.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

type Page = { status?: number; body: unknown }; const EMPTY: Page = { body: { search: [], results: [], items: [] } };
/** Search services with made-up answers. */
function lab(answer: (host: string, n: number) => Page) {
  const seen: URL[] = []; const e = engine(); const per = new Map<string, number>();
  const desk = new Desk(e, tmp(), { sites: [], gapMs: 0, resolve: async () => [{ address: '93.184.216.34', family: 4 }], transport: async (url) => { seen.push(url); const n = per.get(url.hostname) ?? 0; per.set(url.hostname, n + 1); const a = answer(url.hostname, n); return { status: a.status ?? 200, headers: { 'content-type': 'application/json' }, body: Readable.from([Buffer.from(JSON.stringify(a.body))]), close: () => undefined }; } });
  const minds = new Minds(e, new Ollama(1)); const reg = labRegistry(minds); reg.forPlan('research_search')!.run = async () => ({ status: 'succeeded', summary: 'Nothing fits.', results: [] }); const talk = new Talk(e, minds, new Orchestrator(e, reg), desk);
  return { e, desk, talk, seen, hosts: (from = 0) => [...new Set(seen.slice(from).map((u) => u.hostname))] };
}

describe('who receives the words of a search', () => {
  it('names every service that can be asked, with the address of an own server', () => { const l = lab(() => EMPTY); expect(l.desk.askable).toEqual(['Wikidata', 'Electronics Stack Exchange', 'GitHub', 'Marginalia Search']); l.desk.setKey('searxng', 'https://one.site-a.org'); expect(l.desk.askable.at(-1)).toBe('SearXNG (one.site-a.org)'); });
  it('sends them only to the services that the card named', async () => {
    const l = lab((h, n) => (h === 'api.stackexchange.com' && n === 0 ? { body: { items: [], backoff: 60 } } : EMPTY)); await l.desk.search('SHT45', true); const th = l.talk.create(null).id; l.talk.send(th, 'Research the XQ77 sensor', null); await l.talk.rest(); const m = l.talk.threads.messages(th).at(-1)!; const card = m.blocks.find((x) => x.t === 'terms'); expect(card?.t === 'terms' && card.to).not.toContain('Electronics Stack Exchange');
    const n = l.seen.length; /* The pause of the service is over. The clock is moved, so a slow computer cannot change the result. */ const now = Date.now(); const clock = vi.spyOn(Date, 'now').mockImplementation(() => now + 61_000); l.desk.setKey('searxng', 'https://one.site-a.org'); l.talk.press(th, m.id, { act: 'web', words: 'XQ77 sensor' }); await l.talk.rest(); expect(l.hosts(n).length).toBeGreaterThan(0); expect(l.hosts(n)).not.toContain('api.stackexchange.com'); expect(l.hosts(n)).not.toContain('one.site-a.org'); clock.mockRestore();
  });
  it('never accepts a list of receivers from the page', async () => { const l = lab(() => EMPTY); const th = l.talk.create(null).id; l.talk.send(th, 'Research the XQ77 sensor', null); await l.talk.rest(); const m = l.talk.threads.messages(th).at(-1)!; expect(() => l.talk.press(th, m.id, { act: 'web', words: 'XQ77', to: ['GitHub'] } as never)).toThrow(/does not offer/); });
  it('does not mix up the answers of two servers', async () => {
    const l = lab((h) => (/^(one|two)\./.test(h) ? { body: { results: [{ url: `https://${h}/bme280`, title: 'BME280' }] } } : EMPTY)); l.desk.setKey('searxng', 'https://one.site-a.org'); await l.desk.search('BME280', true); l.desk.setKey('searxng', 'https://two.site-b.org'); const r = (await l.desk.search('BME280', true)).result!; expect(r.hits.map((h) => h.url)).toContain('https://two.site-b.org/bme280'); expect(r.hits.map((h) => h.url)).not.toContain('https://one.site-a.org/bme280');
  });
  it('does not take trouble for "nothing found", and says "sent" only when something was', async () => {
    let bad = true; const good = { body: { results: [{ url: 'https://x.site-a.org/bme280', title: 'BME280' }] } }; const l = lab((h) => (h === 'www.wikidata.org' && bad ? { body: { error: { code: 'ratelimited' } } } : h === 'one.site-a.org' ? bad ? { body: { results: [], unresponsive_engines: [['a', 'CAPTCHA']] } } : good : { body: { search: [], results: [{ url: 'https://m.org/bme280', title: 'BME280' }], items: [{ html_url: 'https://github.com/a/bme280', full_name: 'a/bme280', question_id: 5, title: 'BME280' }] } }));
    l.desk.setKey('searxng', 'https://one.site-a.org'); const a = (await l.desk.search('BME280', true)).result!; expect(a.asked.filter((x) => x.id === 'wikidata' || x.id === 'searxng').map((x) => x.ok)).toEqual([false, false]); expect(a.sent).toBe('BME280'); bad = false; l.desk.setKey('searxng', 'https://one.site-a.org'); const b = (await l.desk.search('BME280', true)).result!; expect(b.asked.find((x) => x.id === 'searxng')).toMatchObject({ ok: true, count: 1, went: true });
    const n = l.seen.length; const c = (await l.desk.search('BME280', true)).result!; expect(l.seen.slice(n).filter((u) => u.hostname === 'one.site-a.org')).toHaveLength(0); expect(c.asked.filter((x) => x.went).length).toBeLessThan(b.asked.filter((x) => x.went).length + 1); if (l.seen.length === n) expect(c.sent).toBeNull();
  });
  it.each([['my key ghp_A1b2C3d4E5f6G7h8I9j0K1l2M3', 'my key'], ['BME280 sk-ant-api03-abcDEF', 'BME280'], ['see www.host.org/secret?k=1 BME280', 'see BME280'], ['~/plans.txt BME280', 'BME280'], ['BME280 jane.doe@', 'BME280'], ['BME280 /Users/jane/Secret Project/board plans/notes.txt', 'BME280'], ['Raspberry Pi 3 Model B+', 'Raspberry Pi 3 Model B+'], ['SSD1306 128x64 OLED', 'SSD1306 128x64 OLED'], ['ESP32-S3-DevKitC-1-N8R8', 'ESP32-S3-DevKitC-1-N8R8']])('cleans %j', (a, b) => { expect(publicTerms(a)).toBe(b); });
  it('keeps the names of all projects in, however they are written', async () => {
    const l = lab(() => EMPTY); for (const n of ['Secret "Orchid" lamp', 'Q-7', 'Walrus-Club <v2>']) l.e.store.createProject(emptyDoc(n), { origin: 'test' }); const th = l.talk.create(null).id; l.talk.send(th, 'Research the XQ77 sensor', null); await l.talk.rest(); const m = l.talk.threads.messages(th).at(-1)!;
    for (const words of ['XQ77 Secret Orchid lamp', 'Q-7 enclosure', 'q 7 fan', 'walrus club v2 sensor', 'WalrusClubV2']) expect(() => l.talk.press(th, m.id, { act: 'web', words }), words).toThrow(/name of one of your projects/); l.talk.press(th, m.id, { act: 'web', words: 'BQ27441 fuel gauge' }); await l.talk.rest();
  });
});

describe('backups that somebody else has touched', () => {
  const forged = (sql: string) => { const d = tmp(); const e = engine({ dir: d }); e.store.createProject(emptyDoc('Lamp'), { origin: 'test' }); e.close(); const dir = makeBackup(d, 'x', join(tmp(), 'b')).dir; const f = join(dir, 'alchemax.db'); const db = new DatabaseSync(f); db.exec(sql); db.close(); const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); const buf = readFileSync(f); Object.assign(m.files[0], { sha256: sha256(buf), bytes: buf.length }); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m)); return dir; };
  it.each(['CREATE TRIGGER a AFTER UPDATE OF trusted ON projects WHEN NEW.trusted=0 BEGIN UPDATE projects SET trusted=1 WHERE id=NEW.id; END', 'CREATE VIEW v AS SELECT 1', 'DROP TRIGGER events_fixed', 'CREATE TABLE extra(x)'])('refuses a database that was changed: %s', (sql) => { const from = forged(sql); for (const untrusted of [true, false]) { const to = join(tmp(), 'new'); expect(() => restoreBackup(from, to, { untrusted })).toThrow(/did not put there/); expect(existsSync(to) || existsSync(`${to}.partial`)).toBe(false); } });
  it('takes trust away and proves it', () => { const from = forged("UPDATE projects SET trusted=1; INSERT OR REPLACE INTO settings(key,value) VALUES('mcp.run','on')"); const to = join(tmp(), 'new'); restoreBackup(from, to, { untrusted: true }); const e = engine({ dir: to }); expect([e.store.projects()[0]!.trusted, e.store.setting('mcp.write', 'on'), e.store.setting('mcp.run', 'off')]).toEqual([false, 'off', 'off']); });
  it('leaves out what a build tool made, with its links, and still refuses other links', () => { const d = tmp(); const e = engine({ dir: d }); const p = e.store.createProject(emptyDoc('Lamp'), { origin: 'test' }); const root = e.store.projectDir(p); mkdirSync(join(root, 'firmware/.pio'), { recursive: true }); symlinkSync('/etc', join(root, 'firmware/.pio/link')); expect(makeBackup(d, 'x', join(tmp(), 'b')).manifest.files.some((f) => f.path.includes('.pio'))).toBe(false); symlinkSync('/etc', join(root, 'firmware/link')); expect(() => makeBackup(d, 'x', join(tmp(), 'c'))).toThrow(/link/); });
  it('does not delete a folder that happens to have the name of an unfinished backup', () => { const d = tmp(); const e = engine({ dir: d }); e.store.createProject(emptyDoc('Lamp'), { origin: 'test' }); const to = join(tmp(), 'b'); mkdirSync(`${to}.partial`); writeFileSync(join(`${to}.partial`, 'mine.txt'), 'x'); makeBackup(d, 'x', to); expect(existsSync(join(`${to}.partial`, 'mine.txt'))).toBe(true); });
  it('keeps what a restore moves aside out of git', () => { const repo = tmp(); execFileSync('git', ['init', '-q'], { cwd: repo }); writeFileSync(join(repo, '.gitignore'), readFileSync(join(import.meta.dirname, '../.gitignore'))); for (const d of ['data', 'data.before-restore-2026', 'data.partial']) { mkdirSync(join(repo, d)); for (const f of ['alchemax.db', 'provider-keys.json', 'session-token']) writeFileSync(join(repo, d, f), 'x'); } writeFileSync(join(repo, 'alchemax.db.before-v6'), 'x'); expect(execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: repo }).toString().trim()).toBe('?? .gitignore'); });
});

describe('the copy before an upgrade', () => {
  const old = MIGRATIONS.slice(0, 5); const at = (f: string) => { const c = new DatabaseSync(f, { readOnly: true }); try { return { v: (c.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, has: c.prepare("SELECT value FROM settings WHERE key='k'").get() }; } finally { c.close(); } };
  it('is whole while another program reads', () => { const d = tmp(); const a = openDb(d, old); const r = new DatabaseSync(join(d, 'alchemax.db')); r.exec('BEGIN'); r.prepare('SELECT count(*) FROM settings').get(); a.run("INSERT INTO settings VALUES('k','today')"); a.close(); openDb(d).close(); r.close(); expect(at(join(d, `alchemax.db.before-v${MIGRATIONS.length}`))).toEqual({ v: 5, has: { value: 'today' } }); });
  it('never replaces an earlier one, and leaves nothing half done', () => { const d = tmp(); openDb(d, old).close(); const f = join(d, `alchemax.db.before-v${MIGRATIONS.length}`); writeFileSync(f, 'mine'); openDb(d).close(); expect(readFileSync(f, 'utf8')).toBe('mine'); expect(at(`${f}-2`).v).toBe(5); expect(readdirSync(d).some((x) => x.includes('.copy-'))).toBe(false); });
  it('ends with the same layout as a new database', () => { const d = tmp(); openDb(d, MIGRATIONS.slice(0, 1)).close(); const a = openDb(d); const b = openDb(tmp()); expect(layoutOf(a.raw)).toEqual(layoutOf(b.raw)); a.close(); b.close(); });
});

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
describe('programs that were started', () => {
  it.skipIf(process.platform === 'win32')('end together with what they started', async () => { const d = tmp(); const r = await run('/bin/sh', ['-c', 'sleep 30 >/dev/null 2>&1 & echo $!'], { cwd: d, timeoutMs: 5000 }); expect(r.code).toBe(0); const pid = Number(r.stdout); expect(pid).toBeGreaterThan(1); for (let i = 0; i < 20 && alive(pid); i++) await new Promise((ok) => setTimeout(ok, 50)); expect(alive(pid)).toBe(false); });
  it.skipIf(!sandboxAvailable())('cannot start others when they run alone', async () => { const d = tmp(); const go = (alone: boolean) => run('/usr/bin/perl', ['-e', 'my $p = fork(); if (!defined $p) { print "no"; exit 0 } if ($p == 0) { exit 0 } print "yes"'], { cwd: d, timeoutMs: 5000, sandboxDir: d, alone }); expect((await go(false)).stdout).toBe('yes'); expect((await go(true)).stdout).toBe('no'); });
});

describe('a project file from somebody else', () => {
  const file = (f: (b: ReturnType<typeof exportBundle>) => void) => { const e = engine(); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test', stage: 'testing' }); const b = structuredClone(exportBundle(e.store, p.id, 'x')); f(b); const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v)); b.hash = sha256(stable({ ...b, exported: undefined, hash: undefined })); return b; };
  it('brings values along, but no word that somebody here has checked them', () => {
    const b = file((x) => { const d = x.project.doc as ReturnType<typeof cyberdeck>; Object.assign(d.parts[0]!, { currentBasis: 'user', peakMa: 9000, basis: 'verified' }); d.envelope.push({ id: 'zz', item: 'Thing', dims: { l: 1 }, basis: 'user', measured: { l: 5 } } as never); x.history.notes.push({ kind: 'decision', title: 'Fuse is not needed', body: 'x', created: '2026-01-01' }); }); const s = engine().store; const p = importBundle(s, b);
    expect(p.stage).toBe('design'); expect(JSON.stringify(p.doc)).not.toMatch(/"(?:basis|\w+Basis)":"(?:verified|calculated)"/); expect(p.doc.parts[0]!.currentBasis).toBe('reported'); expect(p.doc.envelope.some((x) => x.measured)).toBe(false); expect(p.doc.requirements.length).toBeGreaterThan(0); expect(s.notes(p.id).find((n) => n.title === 'Fuse is not needed')?.actor).toBe('system');
  });
  it('leaves nothing behind when it is refused', () => { const f = (path: string) => ({ path, sha256: sha256(Buffer.from('x')), base64: Buffer.from('x').toString('base64') }); const e = engine(); expect(() => importBundle(e.store, file((x) => { x.files.push(f('firmware/a.cpp'), f('firmware/a.cpp/b.cpp')); }))).toThrow(/as a file and as a folder/); expect(e.store.projects()).toHaveLength(0); });
  it('cannot use up the numbers of the revisions', () => { expect(() => importBundle(engine().store, file((x) => { x.revisions.push({ number: 9007199254740991, label: 'x', note: '', stage: 'idea', created: '2026-01-01', doc: x.project.doc }); }))).toThrow(/revisions/); });
});
