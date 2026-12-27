// The fixes for 1.2.0-rc.3 were attacked once more. This replays what was still open.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as net, type Server as Net } from 'node:net';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { leaveSize, saysNo } from '../src/core/forbid.ts';
import { lookFor } from '../src/core/finding.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { readTask } from '../src/server/bridge.ts';
import { Clients } from '../src/server/clients.ts';
import { redact, redactAll } from '../src/server/context.ts';
import type { Engine } from '../src/server/engine.ts';
import { Gateway } from '../src/server/gateway.ts';
import { callAs } from '../src/server/guard.ts';
import { Handoff, PROMPT } from '../src/server/handoff.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const open: (Server | Net)[] = []; afterEach(() => { for (const s of open.splice(0)) { if ('closeAllConnections' in s) s.closeAllConnections(); s.close(); } }); const nap = (n: number) => new Promise((r) => setTimeout(r, n));
const port = (s: Server | Net) => { open.push(s); return new Promise<number>((ok) => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port))); };
const ALL = { propose: true, calculate: true, owned: true, research: true }; const U = 'https://www.sunon.com/p/klimax'; const page = (t: string, v: string) => `<html><head><title>${t}</title></head><body><h1>Klimax 42 fan</h1><table><tr><td>Operating voltage</td><td>${v}</td></tr></table></body></html>`;
function lab() {
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'on'); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const other = e.store.createProject(emptyDoc('Nightjar', 'Hidden plan'), { origin: 'test' }); const web: Record<string, string> = { 'https://www.sunon.com/all': '<a href="/p/klimax">Klimax 42 fan</a>', [U]: page('Klimax 42 fan', '3.3 V') };
  const desk = new Desk(e, dir, { gapMs: 0, sites: [{ id: 'x', name: 'Sunon', origin: 'maker', hosts: ['sunon.com'], lists: ['https://www.sunon.com/all'], want: /\/p\// }], resolve: async () => [{ address: '93.184.216.34', family: 4 }], transport: async (u) => ({ status: web[u.href] ? 200 : 404, headers: { 'content-type': 'text/html' }, body: Readable.from([Buffer.from(web[u.href] ?? '')]), close: () => {} }) as never });
  const { session, code } = e.sessions.create({ projectId: p.id, provider: 'codex', title: 'T', request: 'Check the power', scope: ALL } as never); e.sessions.open(code, 'codex'); const change = (f: (d: ProjectDoc) => ProjectDoc) => e.store.updateDoc(p.id, null, f, 'owner');
  return { dir, e, p, other, desk, id: session.id, change, call: (n: string, a: object = {}) => callAs(e, session.id, n, a as never, { desk }) };
}
const block = (e: Engine) => { let free!: () => void; const gate = new Promise<void>((r) => { free = r; }); const l = [1, 2].map(() => e.task('demo.pass', { title: 'x' }, async () => { await gate; return { ok: true, summary: '' }; })); return async () => { free(); await Promise.all(l); }; };
/** A conversation whose model always reads the same wish. */
async function chat(w: { kind: string; parts?: string[]; new_part?: string } | null) {
  const p0 = w ? await port(createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => r.end(JSON.stringify(q.url === '/api/tags' ? { models: [{ name: 'm:1', size: 1 }] } : q.url === '/api/show' ? { capabilities: ['completion', 'tools'] } : { message: { content: JSON.stringify(/"sentences"/.test(t) ? { sentences: ['x'] } : { wishes: [{ start: 'zz', parts: [], new_part: '', ...w }] }) } }))); })) : 1;
  const dir = tmp(); const e = engine({ dir }); e.store.setSetting('research.outside', 'off'); if (!w) e.store.setSetting('talk.model', 'off'); const p = e.store.createProject(cyberdeck(e.store.parts()), { origin: 'test' }); const minds = new Minds(e, new Gateway(e, new Ollama(p0))); const t = new Talk(e, minds, new Orchestrator(e, labRegistry(minds)), new Desk(e, dir)); const id = t.create(p.id).id;
  return { e, p, t, id, say: async (x: string) => { t.send(id, x, null); await t.rest(); return e.store.proposals(p.id, true); } };
}

describe('research', () => {
  it('keeps the review of a task and that of the owner apart, in both directions', async () => {
    const l = lab(); await l.desk.lists(true); const its = ((await l.call('research_document_add', { url: U, name: 'Klimax 42' })).result as { dossier: string }).dossier; const mine = ((await l.desk.addUrl(U, { dossierId: null, query: 'Klimax 42', name: 'Klimax 42', projectId: l.other.id })).result as { dossierId: string }).dossierId; expect(mine).not.toBe(its);
    // The owner may still take over the one of the task. From then on it is theirs.
    expect((await l.call('research_inspect', { id: its })).text).toContain('3.3 V'); await l.desk.addFile(Buffer.from(page('Private draft for Nightjar', '4.7 V')), { dossierId: its, query: 'Klimax 42', projectId: l.other.id, title: 'draft.html' }); await expect(l.call('research_inspect', { id: its })).rejects.toThrow(/started itself/); await expect(l.call('research_document_add', { url: U, name: 'Klimax 42', dossier: its })).rejects.toThrow(/started itself/);
  });
});
describe('a job that had to wait', () => {
  it.each(['tests', 'assembly', 'firmware'] as const)('works out %s on the design as it is then', async (topic) => { const l = lab(); l.change((d) => ({ ...d, steps: [] })); const free = block(l.e); const wait = l.e.advise(l.p.id, topic); l.change((d) => ({ ...d, parts: d.parts.map((x) => (['ENC1', 'FAN1'].includes(x.ref) ? { ...x, status: 'rejected' as const } : x)), connections: d.connections.filter((c) => ![c.from.ref, c.to.ref].some((r) => ['ENC1', 'FAN1'].includes(r))) })); await free(); const items = (t: { result: unknown }) => l.e.store.proposal(l.p.id, (t.result as { proposalId: string }).proposalId).items; const late = items(await wait); expect(late).toEqual(items(await l.e.advise(l.p.id, topic))); });
  it('stores nothing for an AI program that has read another version', async () => { const l = lab(); readTask(l.e, l.id); const free = block(l.e); const wait = l.call('replacement_propose', { project: l.p.id, ref: 'U1', componentId: 'raspberry-pi-zero-2-w' }).catch((e: Error) => e.message); await nap(50); l.change((d) => ({ ...d, summary: 'Another one' })); await free(); expect(await wait).toMatch(/has changed since you read it/); expect(l.e.store.proposals(l.p.id)).toEqual([]); });
});
describe('a "no" in many forms', () => {
  it.each(['The enclosure must not become smaller', 'Please no smaller enclosure', 'There is no need to make the enclosure smaller', 'Do not, under any circumstances, make the enclosure smaller', 'Do not ever, please, make the enclosure smaller', 'It would be wrong to make the enclosure smaller', 'Making the enclosure smaller is a bad idea', 'Avoid making the enclosure smaller', 'I forbid you to make the enclosure smaller', 'Making the enclosure smaller is out of the question', 'Make the enclosure smaller? No.', 'Make the enclosure not smaller', 'make the enclosure smaller - never!', 'Under no circumstances make the enclosure smaller', 'We can not make the enclosure smaller', 'Please don t make the enclosure smaller', "Please do n't make the enclosure smaller", 'Nobody wants the enclosure smaller', 'I am against making the enclosure smaller', "Why would you make the enclosure smaller? Don't", 'I said why, do not make the enclosure smaller', 'Do not make the enclosure so small', 'The enclosure is not too big, do not make it smaller', 'Add a BME280? No!', 'Connecting ENC1 to U1 is a bad idea'])('without a model: %s', async (s) => { expect(await (await chat(null)).say(s)).toEqual([]); });
  it.each(['Make the enclosure smaller', "Don't forget to make the enclosure smaller", "Please don't hesitate to make the enclosure smaller", 'Do not make the display bigger. Make the enclosure smaller', 'Make the enclosure smaller but do not make it flat', "Why don't we make the enclosure smaller?", 'Remove the fan that I do not need and make the enclosure smaller', 'Add a BME280', 'Connect ENC1 to U1'])('and a wish is still one: %s', async (s) => { expect((await (await chat(null)).say(s)).length, s).toBe(1); });
  it.each([['I forbid a BME280 in there', { kind: 'add', new_part: 'BME280' }], ['a BME280 in there? forget it', { kind: 'add', new_part: 'BME280' }], ['please skip the BME280 thing', { kind: 'add', new_part: 'BME280' }], ['no tinier box thing for me', { kind: 'smaller' }], ['hands off the size of that box thing', { kind: 'smaller' }], ['leave that whirly thing alone please', { kind: 'remove', parts: ['FAN1'] }], ['I forbid a cable from that knob to the big computer', { kind: 'connect', parts: ['ENC1', 'U1'] }]])('with a model that missed it: %s', async (s, w) => { expect(await (await chat(w)).say(s)).toEqual([]); });
  it.each(["the case is not small enough, make it smaller", "I can't fit it in my bag so make the case smaller", 'make the case smaller, but not too small', "I do not want to make a big thing of it, make the enclosure smaller", 'No, make the enclosure smaller'])('does not see one in: %s', (s) => { expect(leaveSize(s)).toBe(false); });
  it('takes no long message to read', () => { for (const s of ['do not '.repeat(3000), 'make it smaller, '.repeat(1500), 'no, '.repeat(4000), 'keep '.repeat(4000), `do not ${'a '.repeat(6000)}`]) { const t0 = performance.now(); leaveSize(s, true); saysNo(s); expect(performance.now() - t0, s.slice(0, 12)).toBeLessThan(400); } });
});
it('a question in between does not lose the mark of the model', async () => { const l = await chat({ kind: 'add', new_part: 'sensor' }); await l.say('the weather, a sensor, you get me'); const q = l.t.threads.state(l.id).pending; expect(q?.read).toBe(true); const open1 = await l.say(q!.options.find((o) => /BME280/.test(o.name))?.name ?? 'BME280'); expect(open1).toHaveLength(1); expect(open1[0]!.reason).toContain('A local model read your message'); });

describe('what is taken out of a text', () => {
  const W = ['hunter', '22x'].join('');
  it.each([`const char* wifiPass = "${W}";`, `mqttPass = "${W}"`, `char pwd[] = "${W}"`, `#define WIFI_PWD "${W}"`, `WiFi.begin("ssid","${W}")`, `WiFi.begin(ssid, "${W}")`, `client.connect("id", "user", "${W}")`, `String password("${W}")`, `password{"${W}"}`, `pass = F("${W}")`, `private_key: ${W}`, `password is: ${W}`, `password = String("${W}")`, `std::string token = std::string("${W}")`, `password = "a\\"${W}"`, `api key: ${W}`, `API_KEY_1='${W}'`, `secret => "${W}"`, `<password>${W}</password>`, `-----BEGIN PGP ${'PRIVATE'} KEY BLOCK-----\n${W}\n-----END PGP ${'PRIVATE'} KEY BLOCK-----`])('%s', (t) => { expect(redact(t)).not.toContain('22x'); });
  it('also when the name stands beside it', () => { expect(JSON.stringify(redactAll({ wifiPassword: W, a: [{ mqtt_pass: W }] }))).not.toContain(W); });
  it.each(['PASS_EN = GPIO14', 'pass_fet: IRLML6402', 'Passive: 4k7', 'Passband: 20Hz', 'QPSK = 250kbps', 'tokens: 4096', '5V@2.5A', 'Low-pass: 100Hz', 'Key: SW1', 'https://www.raspberrypi.com/documentation/computers/Raspberry/Pi5/hardware/specs/page.html', 'int x = getToken(line)'])('but not: %s', (t) => { expect(redact(t)).toBe(t); });
  it('quickly', () => { for (const t of ['pass = '.repeat(40_000), 'pass="'.repeat(40_000), 'WiFi.begin('.repeat(25_000), '.connect("'.repeat(25_000), `pass${' '.repeat(250_000)}`, `pass="${'\\'.repeat(250_000)}`, 'a@'.repeat(120_000)]) { const t0 = performance.now(); redact(t); expect(performance.now() - t0, t.slice(0, 10)).toBeLessThan(1500); } });
});
describe('a value in a quote', () => {
  const look = (text: string, quote: string, property: 'supplyMa' | 'supplyV') => lookFor({ title: 'Klimax 42', blocks: [{ page: null, text }] as never }, { quote, name: 'Klimax 42', property });
  it.each([['Supply current max. 35 mA', '35 mA'], ['Supply current: 5 mA per MHz', 'Supply current: 5 mA'], ['Supply current: 5 mA per channel', 'Supply current: 5 mA per channel'], ['Supply current: 3 x 35 mA', '35 mA'], ['Supply current: 2 * 35 mA', 'Supply current: 2 * 35 mA'], ['Input: minus 5 V', '5 V'], ['Input: (-)5 V', '5 V']])('is no plain number: %s', (text, quote) => { expect(look(text, quote, /V$/.test(quote) ? 'supplyV' : 'supplyMa').value).toBeNull(); });
  it('is read when the statement is whole', () => { expect(look('It is small. Supply current max. 35 mA. It is red.', 'Supply current max. 35 mA', 'supplyMa').value).toBe('at most 35 mA'); expect(look('The Klimax 42 draws 35 mA. It is red.', 'The Klimax 42 draws 35 mA', 'supplyMa').value).toBe('35 mA'); });
});
describe('a strange model server', () => {
  const S = z.object({ a: z.string() }); const go = (o: Ollama, ms = 1000) => o.chat('m:1', [{ role: 'user', content: 'secret words' }], S, new AbortController().signal, { ms });
  it('cannot hold a request for ever with an upgrade', async () => { const p = await port(net((c) => { c.on('error', () => undefined); c.once('data', () => c.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n{}')); })); const t0 = Date.now(); await expect(go(new Ollama(p))).rejects.toThrow(); expect(Date.now() - t0).toBeLessThan(3000); });
  it.each<[string, number, string]>([['says that it runs elsewhere', 200, '{"remote_host":"https://ollama.com:443","capabilities":["completion"]}'], ['gives an error', 500, '{}'], ['answers with an odd type', 200, '{"remote_host":["https://ollama.com"]}'], ['answers with far too much', 200, JSON.stringify({ license: 'x'.repeat(4_100_000) })]])('gets no word when a model %s', async (_n, status, show) => { let words = 0; const p = await port(createServer((q, r) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { if (q.url === '/api/tags') return void r.end('{"models":[{"name":"m:1","size":1}]}'); if (q.url === '/api/show') { r.statusCode = status; return void r.end(show); } if (t.includes('secret words')) words++; r.end('{"message":{"content":"{\\"a\\":\\"x\\"}"}}'); }); })); const o = new Ollama(p); await expect(go(o)).rejects.toThrow(); expect(words).toBe(0); expect((await o.models()).models[0]!.chat).toBe(false); });
});
describe('what was deleted', () => {
  const has = (dir: string, w: string) => ['alchemax.db', 'alchemax.db-wal'].some((f) => { try { return readFileSync(join(dir, f)).includes(w); } catch { return false; } });
  it('is gone from the files after clearing as well', async () => { const l = await chat(null); const dir = l.e.dataDir; await l.say('What about the zanzibarquokka thing?'); l.t.memory.add(l.p.id, { kind: 'preference', text: 'I like quokkamarine' } as never); expect(has(dir, 'zanzibarquokka')).toBe(true); await l.t.clear(l.id); expect(has(dir, 'zanzibarquokka')).toBe(false); expect(has(dir, 'quokkamarine')).toBe(true); l.t.memory.clear(l.p.id); expect(has(dir, 'quokkamarine')).toBe(false); });
  it('does not stop the program while another one reads, and goes a little later', async () => { const l = await chat(null); const dir = l.e.dataDir; await l.say('What about the zanzibarquokka thing?'); const r = new DatabaseSync(join(dir, 'alchemax.db'), { readOnly: true }); r.exec('BEGIN'); r.prepare('SELECT count(*) FROM messages').get(); const t0 = Date.now(); await l.t.remove(l.id); expect(Date.now() - t0).toBeLessThan(1000); r.exec('COMMIT'); r.close(); await expect.poll(() => has(dir, 'zanzibarquokka'), { timeout: 8000 }).toBe(false); }, 12_000);
});
describe.skipIf(process.platform === 'win32')('after a hard end', () => {
  it('ends the program that was left running, and no other one', async () => {
    const l = lab(); const h = new Handoff(l.e, new Gateway(l.e, new Ollama(1)), new Clients('/nowhere')); const gone = spawnSync('/usr/bin/true').pid; const bin = mkdtempSync(join(tmpdir(), 'alchemax-bin-')); const wait = join(bin, 'wait.mjs'); writeFileSync(wait, 'setInterval(() => {}, 1000)'); const kids = [['run', '--standalone', '--agent', 'task', '--model', 'ollama/m', PROMPT], ['something', 'else']].map((a) => spawn(process.execPath, [wait, ...a], { detached: true, stdio: 'ignore' })); await nap(300); const lives = (k: { pid?: number | undefined }) => spawnSync('/bin/ps', ['-o', 'stat=', '-p', String(k.pid)], { encoding: 'utf8' }).stdout.trim().replace(/^Z.*/, '') !== '';
    try { const ids = kids.map((k) => { const { session } = l.e.sessions.create({ projectId: l.p.id, provider: 'opencode', model: 'm', title: 'T', request: 'Check the power' } as never); const dir = join(tmpdir(), `alchemax-task-${session.id}`); mkdirSync(dir, { mode: 0o700 }); writeFileSync(join(dir, 'owner'), resolve(l.e.dataDir)); writeFileSync(join(dir, 'here'), `${gone} ${k.pid}`); return session.id; }); h.recover(); await nap(200); expect(lives(kids[0]!)).toBe(false); expect(lives(kids[1]!)).toBe(true); for (const id of ids) expect(l.e.sessions.get(id).state).toBe('interrupted'); h.tidy(); } finally { for (const k of kids) try { process.kill(-k.pid!, 'SIGKILL'); } catch { /* gone */ } }
  });
});
it('a program that only reads its task is shown as connected', () => { const l = lab(); l.e.sessions.left(l.id); expect(l.e.sessions.get(l.id).connected).toBe(false); readTask(l.e, l.id); expect(l.e.sessions.get(l.id).connected).toBe(true); });
