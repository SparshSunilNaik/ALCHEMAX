import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { match } from '../src/core/identity.ts';
import { symbolList } from '../src/server/research/providers.ts';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

type Page = { status?: number; body: unknown };
/** The search services with made-up answers. Every address that is asked for is written down. */
function lab(answer: (host: string, n: number) => Page) {
  const seen: string[] = []; const e = engine(); const dir = mkdtempSync(join(tmpdir(), 'alx-sv-')); const per = new Map<string, number>();
  const desk = new Desk(e, dir, { sites: [], gapMs: 0, resolve: async () => [{ address: '93.184.216.34', family: 4 }], transport: async (url) => { if (url.pathname === '/robots.txt') return { status: 404, headers: {}, body: Readable.from([]), close: () => undefined }; seen.push(url.href); const n = per.get(url.hostname) ?? 0; per.set(url.hostname, n + 1); const a = answer(url.hostname, n); return { status: a.status ?? 200, headers: { 'content-type': 'application/json' }, body: Readable.from([Buffer.from(JSON.stringify(a.body))]), close: () => undefined }; } });
  return { e, desk, seen, dir, to: (h: string) => seen.filter((u) => new URL(u).hostname === h).length };
}
const stack = { items: [{ question_id: 7, title: 'BME280 &amp; 5&#181;A sleep', has_accepted_answer: true }, { question_id: 7, title: 'BME280 again' }, { question_id: 'x', title: 'bad' }], quota_remaining: 200 };
const hub = { items: [{ html_url: 'https://github.com/acme/bme280', full_name: 'acme/bme280', description: 'A <b>driver</b>' }, { html_url: 'javascript:alert(1)', full_name: 'bad/bme280' }] };
const good = (h: string): Page => ({ body: h === 'api.stackexchange.com' ? stack : h === 'api.github.com' ? hub : { search: [], results: [] } });

describe('Search services without a key', () => {
  it('reads discussions and projects, and keeps out what is not a web address', async () => {
    const l = lab(good); const r = (await l.desk.search('BME280', true)).result!; const urls = r.hits.map((h) => h.url);
    expect(urls.filter((u) => u.includes('stackexchange'))).toEqual(['https://electronics.stackexchange.com/questions/7']); expect(r.hits.find((h) => h.provider === 'stackexchange')!.title).toBe('BME280 & 5µA sleep'); expect(r.hits.find((h) => h.provider === 'github')).toMatchObject({ url: 'https://github.com/acme/bme280', note: 'A driver' }); expect(urls.some((u) => u.startsWith('javascript'))).toBe(false); expect(r.hits.every((h) => h.origin !== 'maker')).toBe(true);
  });
  it('sends nothing without the consent of the owner', async () => { const l = lab(good); const r = (await l.desk.search('BME280', false)).result!; expect(l.seen).toEqual([]); expect(r.sent).toBeNull(); });
  it('uses the answer of today again instead of asking twice', async () => { const l = lab(good); await l.desk.search('BME280', true); const n = l.seen.length; const r = (await l.desk.search('bme280', true)).result!; expect(l.seen.length).toBe(n); expect(r.hits.some((h) => h.provider === 'github')).toBe(true); expect(r.asked.find((a) => a.id === 'github')!.says).toContain('Nothing was sent'); expect(readdirSync(join(l.dir, 'cache', 'answers')).every((f) => /^[0-9a-f]{40}\.json$/.test(f))).toBe(true); });
  it('goes on when one service fails, and names it', async () => { const l = lab((h) => (h === 'api.github.com' ? { status: 500, body: {} } : good(h))); const r = (await l.desk.search('BME280', true)).result!; expect(r.asked.find((a) => a.id === 'github')).toMatchObject({ ok: false, count: 0 }); expect(r.hits.some((h) => h.provider === 'stackexchange')).toBe(true); expect(l.desk.status().providers.find((p) => p.id === 'github')!.state).toBe('failed'); });
  it('leaves a service alone that has reached its limit', async () => { const l = lab((h) => (h === 'api.github.com' ? { status: 403, body: { message: 'API rate limit exceeded' } } : good(h))); await l.desk.search('BME280', true); expect(l.desk.status().providers.find((p) => p.id === 'github')!.state).toBe('resting'); const r = (await l.desk.search('SHT45', true)).result!; expect(l.to('api.github.com')).toBe(1); expect(r.asked.find((a) => a.id === 'github')!.says).toContain('pause'); });
  it('keeps to a pause that a service asks for', async () => { const l = lab((h) => (h === 'api.stackexchange.com' ? { body: { ...stack, backoff: 30 } } : good(h))); await l.desk.search('BME280', true); await l.desk.search('SHT45', true); expect(l.to('api.stackexchange.com')).toBe(1); });
  it('checks every service with one harmless word', async () => { const l = lab(good); const t = await l.desk.check(); expect(t).toMatchObject({ status: 'succeeded' }); expect(t.summary).toMatch(/^2 of \d services/); expect(l.seen.every((u) => u.includes('BME280'))).toBe(true); l.e.store.setSetting('research.outside', 'off'); expect((await l.desk.check()).status).toBe('failed'); });
});
describe('A search outside from a conversation', () => {
  const plan = { goal: 'Search', steps: [{ id: 'web', tool: 'web_look', title: 'Search outside', input: { words: 'BME280' } }] };
  it('runs only after the owner has pressed the button for it', async () => {
    const l = lab(good); const o = new Orchestrator(l.e, labRegistry()); const base = { projectId: null, extra: { desk: l.desk, actor: 'owner' as const } };
    await expect((async () => o.run(plan, base))()).rejects.toThrow(); expect(l.seen).toEqual([]); await expect((async () => o.run(plan, { ...base, pressed: 'rule_propose' }))()).rejects.toThrow(); expect(l.seen).toEqual([]);
    const r = await o.run(plan, { ...base, pressed: 'web_look' }); expect(r.run.status).toBe('done'); const b = r.blocks.flatMap((x) => x.blocks); expect(b.find((x) => x.t === 'hits')).toMatchObject({ note: 'Sent: "BME280".' });
  });
  it('is offered with the exact words after the lists on this computer, and not when outside sources are off', async () => {
    const l = lab(good); const minds = new Minds(l.e, new Ollama(1)); const reg = labRegistry(minds); reg.forPlan('research_search').run = async () => ({ status: 'succeeded', summary: 'Nothing fits.', results: [{ title: 'XQ77', url: 'https://maker.example/xq77', exactName: true }] }); const t = new Talk(l.e, minds, new Orchestrator(l.e, reg), l.desk); const p = l.e.store.createProject(cyberdeck(l.e.store.parts()), { origin: 'test' }); const th = t.create(p.id).id;
    t.send(th, 'Research the XQ77 sensor of someone@example.org', null); await t.rest(); expect(l.seen).toEqual([]); const m = t.threads.messages(th).at(-1)!; expect(m.blocks.find((x) => x.t === 'terms')).toMatchObject({ words: 'XQ77 sensor of', to: expect.arrayContaining(['GitHub']) });
    // The owner may change the words. They are cleaned again, and nothing else can be slipped in.
    expect(() => t.press(th, m.id, { act: 'web', words: `XQ77 for ${p.name}` })).toThrow(/name of one of your projects/); expect(() => t.press(th, m.id, { act: 'web', words: 'me@example.org' })).toThrow(/Nothing is left/); expect(() => t.press(th, m.id, { act: 'web', words: 'XQ77', more: 1 } as never)).toThrow(/does not offer/); expect(() => t.press(th, m.id, { act: 'undo', version: 1 })).toThrow(/does not offer/); expect(l.seen).toEqual([]); expect(m.blocks.find((x) => x.t === 'hits')).toMatchObject({ items: [{ exact: true }] });
    t.press(th, m.id, { act: 'web', words: 'XQ77 humidity sensor someone@example.org' }); await t.rest(); expect(l.seen.some((u) => decodeURIComponent(u).replaceAll('+', ' ').includes('XQ77 humidity sensor'))).toBe(true); expect(l.seen.length).toBeGreaterThan(0); expect(l.seen.every((u) => !u.includes('example') && !decodeURIComponent(u).includes(p.name))).toBe(true); expect(JSON.stringify(t.threads.messages(th).at(-1)!.blocks)).toContain('Sent: ');
    l.e.store.setSetting('research.outside', 'off'); const n = l.seen.length; t.send(th, 'Research the XQ78 sensor', null); await t.rest(); expect(l.seen.length).toBe(n); expect(JSON.stringify(t.threads.messages(th).at(-1)!.blocks)).not.toContain('"terms"');
  });

  it('reads part names and datasheet addresses out of a packed symbol library', () => {
    const file = (name: string, body: string) => { const h = Buffer.alloc(512); h.write(name, 0, 'latin1'); h.write(Buffer.byteLength(body).toString(8).padStart(11, '0'), 124, 'latin1'); const b = Buffer.alloc(Math.ceil(Buffer.byteLength(body) / 512) * 512); b.write(body); return Buffer.concat([h, b]); };
    const dcm = '#\n$CMP XQ100-5\nD 5V step-down regulator\nK buck\nF http://www.ti.com/lit/ds/symlink/xq100.pdf\n$ENDCMP\n#\n$CMP BAD1\nD odd\nF file:///etc/passwd\n$ENDCMP\n$CMP BAD2\nF http://127.0.0.1/x.pdf\n$ENDCMP\n$CMP BAD3\nF https://a:b@example.com/x.pdf\n$ENDCMP\n$CMP BAD4\nF ~\n$ENDCMP\n';
    const packed = gzipSync(Buffer.concat([file('k/readme.md', '$CMP NO\nF https://example.com/\n'), file('k/Reg.dcm', dcm), Buffer.alloc(1024)])); expect(symbolList(packed)).toEqual([['https://www.ti.com/lit/ds/symlink/xq100.pdf', 'XQ100-5', '5V step-down regulator buck']]);
    expect(symbolList(gzipSync(Buffer.from('not an archive')))).toEqual([]); expect(() => symbolList(gzipSync(Buffer.alloc(90_000_000)))).toThrow(); expect(() => symbolList(Buffer.from('nothing packed'))).toThrow();
    expect(match('XQ100 5V regulator', 'XQ100-5', '5V step-down regulator buck').score).toBeGreaterThan(38); expect(match('XQ100 12V regulator', 'XQ100-5', '5V step-down regulator buck').score).toBeLessThan(38);
  });
});
