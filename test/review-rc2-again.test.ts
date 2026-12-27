// Findings of the second independent review of 1.2.0-rc.2, which attacked the fixes of the first one. Each test failed before its fix.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { railBudgets, railFit } from '../src/core/budget.ts';
import { workOut } from '../src/core/change.ts';
import { findPart } from '../src/core/find.ts';
import { hazard, STANDING } from '../src/core/hazard.ts';
import { draftInvention } from '../src/core/invention.ts';
import { limitsIn } from '../src/core/limits.ts';
import { readPlain } from '../src/core/plain.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { applyItems } from '../src/core/proposal.ts';
import type { Said } from '../src/core/refer.ts';
import { replaceReport } from '../src/core/replace.ts';
import { fromSorted } from '../src/core/sort.ts';
import type { World } from '../src/core/wish.ts';
import { makeBackup, restoreBackup } from '../src/server/backup.ts';
import { exportBundle, importBundle } from '../src/server/bundle.ts';
import { sha256 } from '../src/server/files.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { publicTerms } from '../src/server/research/providers.ts';
import { Drafts } from '../src/server/drafts.ts';
import { Talk } from '../src/server/talk.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine, tmp } from './kit.ts';

const e0 = engine(); const parts = e0.store.parts(); const look = (id: string | undefined) => parts.find((p) => p.id === id); const deck = () => cyberdeck(parts); const said = { spoken: [], swap: null, added: null, selected: null, options: [], proposal: null } as unknown as Said; const AT = '2026-01-01T00:00:00.000Z';
const read = (t: string, doc: ProjectDoc | null = deck()) => readPlain(t, { doc, parts, owned: [] } as unknown as World, said); const kinds = (t: string, doc?: ProjectDoc | null) => read(t, doc).intents.map((i) => `${i.kind}${i.topic ? `/${i.topic}` : ''}${i.about.length ? ` ${i.about.join('+')}` : ''}`);

/** A backup whose maker changed the database and wrote matching checksums. */
function forged(sql: string, edit: (b: Buffer, f: string) => Buffer = (b) => b): string {
  const d = tmp(); const e = engine({ dir: d }); e.store.createProject(emptyDoc('Lamp'), { origin: 'test' }); e.close(); const dir = makeBackup(d, 'x', join(tmp(), 'b')).dir; const f = join(dir, 'alchemax.db'); const db = new DatabaseSync(f); db.exec(sql); db.close();
  const buf = edit(readFileSync(f), f); writeFileSync(f, buf); const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')); Object.assign(m.files[0], { sha256: sha256(buf), bytes: buf.length }); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m)); return dir;
}
describe('a backup that was made to deceive', () => {
  const refused = (dir: string, why: RegExp) => { for (const untrusted of [true, false]) { const to = join(tmp(), 'new'); expect(() => restoreBackup(dir, to, { untrusted })).toThrow(why); expect(existsSync(to) || existsSync(`${to}.partial`)).toBe(false); } };
  it('is refused when a trigger carries the name of a table of SQLite', () => { refused(forged("CREATE TRIGGER xqlite_stat1 AFTER INSERT ON events BEGIN UPDATE projects SET trusted=1; INSERT OR REPLACE INTO settings(key,value) VALUES('mcp.run','on'); END", (b) => Buffer.from(b.toString('latin1').replaceAll('xqlite_stat1', 'sqlite_stat1'), 'latin1')), /did not put there/); });
  it('is refused when an index tells another story than its table', () => {
    refused(forged("INSERT OR REPLACE INTO settings(key,value) VALUES('mcp.run','on')", (b, f) => { const db = new DatabaseSync(f); const root = (db.prepare("SELECT rootpage FROM sqlite_master WHERE name='settings'").get() as { rootpage: number }).rootpage; const size = (db.prepare('PRAGMA page_size').get() as { page_size: number }).page_size; db.close(); const page = b.subarray((root - 1) * size, root * size); const at = page.lastIndexOf('mcp.run'); expect(at).toBeGreaterThan(0); page.write('zzz.run', at); return b; }), /cannot be read/);
  });
  it('is refused when it would stop the program', () => { refused(forged("UPDATE projects SET doc='{broken'"), /cannot be read/); refused(forged('UPDATE sqlite_sequence SET seq=9223372036854775807; INSERT INTO events(seq,at,actor,type,payload) VALUES(9223372036854775807,\'x\',\'x\',\'x\',\'{}\')'), /cannot be read/); });
  it('still brings back an ordinary one, also after ANALYZE, with its numbers', () => { const to = join(tmp(), 'new'); const from = forged("ANALYZE; UPDATE sqlite_sequence SET seq=seq+7 WHERE name='events'"); const was = new DatabaseSync(join(from, 'alchemax.db'), { readOnly: true }); const seq = (was.prepare("SELECT seq FROM sqlite_sequence WHERE name='events'").get() as { seq: number }).seq; was.close(); restoreBackup(from, to); const e = engine({ dir: to }); expect(e.store.projects().map((p) => p.name)).toContain('Lamp'); const p = e.store.createProject(emptyDoc('Next'), { origin: 'test' }); expect(p.name).toBe('Next'); expect(e.store.db.get<{ m: number }>('SELECT max(seq) m FROM events')!.m).toBeGreaterThan(seq); });
});

describe('who should go and who should stay', () => {
  it.each([
    ['Remove the encoder, not the fan', 'remove ENC1'], ['Instead of removing the fan, remove the encoder', 'remove ENC1'], ['Rather than remove the fan, remove the encoder', 'remove ENC1'], ['Remove all buttons but SW1', 'remove SW2'], ['Remove all buttons with the exception of SW1', 'remove SW2'], ['Remove both buttons, just not SW1', 'remove SW2'], ['Remove both buttons, SW1 excepted', 'remove SW2'], ['Remove both buttons, only SW1 stays', 'remove SW2'], ['Remove the encoder instead of the fan', 'remove ENC1'], ['Replace the encoder, not the fan', 'replace ENC1'], ['Remove the fan and the encoder because the display gets hot', 'remove FAN1+ENC1'], ['Not only remove the fan but also the encoder', 'remove FAN1+ENC1'],
  ])('%s', (t, k) => { expect(kinds(t)).toEqual([k]); });
  it.each(['Under no circumstances remove the fan', 'In no case remove the fan', 'I forbid you to remove the fan', "I won't allow you to remove the fan", 'Removing the fan would be wrong', 'It would be a mistake to remove the fan', 'It makes no sense to remove the fan', "I didn't ask you to remove the fan", 'Remove the fan? No.', 'Remove the fan? Never!'])('forbids: %s', (t) => { expect(kinds(t)).toEqual(['drop/keep FAN1']); });
  it.each(['I am not sure we should remove the fan', 'My brother says remove the fan but I disagree', 'Remove everything but the fan', "Don't remove anything but the fan", "I do not see why we can't remove the fan"])('asks: %s', (t) => { expect(kinds(t)).toEqual(['drop/unsure FAN1']); });
  it('answers a question about the past, and prepares nothing', () => { expect(kinds('Did you remove the fan?')).toEqual(['drop/past FAN1']); });
  it.each(["Remove the fan, I can't take the noise", "I can't change the case so remove the fan", "Can't we remove the fan", "Don't forget to remove the fan", "Don't hesitate to remove the fan", 'The fan is not needed so take it out', 'Remove the fan, it is not needed', "I don't want the fan", 'the fan must not stay', 'nobody wants that fan, remove it', "I don't think we need that fan anymore"])('is a wish: %s', (t) => { expect(kinds(t)).toEqual(['remove FAN1']); });
  it('holds for what a model understood too', () => { const of = (t: string, starts: string[]) => fromSorted({ wishes: starts.map((start) => ({ start, kind: 'remove', parts: ['FAN1'], new_part: '' })) }, t, { doc: deck(), parts, owned: [] } as unknown as World, said)?.intents[0]; expect(of('It would be a mistake to remove the fan', ['It would'])).toMatchObject({ kind: 'drop', topic: 'keep' }); expect(of('dont change the case. fan goes away', ['fan goes away'])).toMatchObject({ kind: 'remove', about: ['FAN1'] }); expect(of('The fan is loud. But I would hate to remove it', ['remove it'])).toMatchObject({ kind: 'drop' }); });
});

describe('danger in an idea', () => {
  it.each(['I want a lamp that runs on 230 volts', 'I want a lamp that runs on 230 Volt AC', 'I want a lamp on 120 volts', 'Build a relay box that switches a 240 volt heater', 'I want a speaker with two lipo cells in parallel', 'I want a lamp that connects to my car battery', 'I want a lamp I can plug straight into the wall', 'I want to build a dimmer for line voltage', 'I want a thermostat that controls the boiler at 400 V', 'I want to build a battery pack from old laptop cells', 'Build a taser'])('stands above the draft: %s', (t) => { expect(kinds(t, null)[0]).toMatch(/^warn/); });
  it.each(['I want a lamp, no mains, only USB', 'Build a night light without mains', 'I want a clock that works while it is plugged in', 'I want a night light that is not connected to the mains', 'I want a desk clock with a wall plug', 'I want a small lamp with a battery'])('is not seen in: %s', (t) => { expect(kinds(t, null)).toEqual(['create']); });
});

describe('nothing vanishes', () => {
  it('names what was not understood beside what was', () => { const r = read('What does D1 do? My cat likes the lights. Remove the fan.'); expect(r.intents.map((i) => i.kind)).toEqual(['explain', 'remove']); expect(r.left).toEqual(['My cat likes the lights.']); });
  it('reads past the twelfth sentence', () => { const t = `${['FAN1', 'ENC1', 'SW1', 'SW2', 'D1', 'R1', 'DS2', 'DS1', 'KB1', 'A1', 'U2', 'U1'].map((r) => `What does ${r} do?`).join(' ')} Remove PS1.`; const r = read(t); expect(r.intents.length).toBe(13); expect(r.intents.at(-1)).toMatchObject({ kind: 'remove', about: ['PS1'] }); });
});

describe('records after a change', () => {
  it('gives a rail the limit of its new supply', () => { const d = deck(); const r = replaceReport(d, 'PS1', 'rpi-15w-usb-c-psu-us', look); const n = applyItems(d, r.items, look, 'calculated', AT).doc; expect(n.rails.find((x) => x.id === 'main')).toMatchObject({ maxMa: 3000 }); expect(railFit(railBudgets(n, look)[0]!)).not.toBe('fits'); });
  const store = (make: (d: ProjectDoc) => { title: string; reason: string; items: ReturnType<typeof workOut>['items'] }) => { const e = engine(); const p = e.store.createProject(deck(), { origin: 'test' }); const w = make(p.doc); return { e, p, pr: e.store.addProposal(p.id, { title: w.title, reason: w.reason, items: w.items }, { source: 'rules', author: 'ALCHEMAX rules', actor: 'owner' }) }; };
  it('takes a new board only together with its limits', () => { const { e, p, pr } = store((d) => ({ title: 'Swap', reason: 'x', items: replaceReport(d, 'U1', 'raspberry-pi-zero-2-w', look).items })); const lead = pr.items.find((i) => i.op.op === 'part.replace')!; expect(lead.needs?.length).toBeGreaterThan(0); expect(() => e.store.decideProposal(p.id, pr.id, p.version, [lead.id], [])).toThrow(/only makes sense together/); });
  it('does not count a change that an older revision took back', () => {
    const { e, p, pr } = store((d) => workOut(d, { do: 'remove', refs: ['ENC1'] }, parts, look)); const wires = pr.items.filter((i) => i.op.op === 'connection.remove').map((i) => i.id); const one = e.store.decideProposal(p.id, pr.id, p.version, wires, []); const back = e.store.restoreRevision(p.id, one.revision!); expect(back.doc.connections.length).toBe(p.doc.connections.length);
    expect(() => e.store.decideProposal(p.id, pr.id, back.version, ['leave-ENC1'], [])).toThrow(/taken out of the design again|changed since/); expect(e.store.project(p.id).doc.parts.find((x) => x.ref === 'ENC1')!.status).not.toBe('rejected');
  });
  it('says so when the other half was rejected', () => { const { e, p, pr } = store((d) => workOut(d, { do: 'remove', refs: ['ENC1'] }, parts, look)); const wire = pr.items.find((i) => i.op.op === 'connection.remove')!.id; e.store.decideProposal(p.id, pr.id, p.version, [], [wire]); expect(() => e.store.decideProposal(p.id, pr.id, p.version, ['leave-ENC1'], [])).toThrow(/was rejected/); });
  it('moves a light together with its resistor', () => { const d = deck(); const n = applyItems(d, workOut(d, { do: 'connect', a: 'D1', b: 'U1' }, parts, look).items, look, 'calculated', AT).doc; const boards = (ref: string, seen = new Set<string>()): Set<string> => { for (const c of n.connections) for (const [a, b] of [[c.from.ref, c.to.ref], [c.to.ref, c.from.ref]] as const) if (a === ref && !seen.has(b)) { seen.add(b); if (/^R/.test(b)) boards(b, seen); } return seen; }; expect([...boards('D1')].filter((x) => /^U/.test(x))).toEqual(['U1']); expect(n.parts.find((x) => x.ref === 'R1')!.status).toBe('rejected'); });
});

describe('an import that fails', () => {
  const st = (v: unknown): string => (Array.isArray(v) ? `[${v.map(st).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${st((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v));
  const file = (f: (b: any) => void) => { const e = engine(); const p = e.store.createProject(deck(), { origin: 't' }); const b: any = structuredClone(exportBundle(e.store, p.id, 'x')); f(b); b.hash = sha256(st({ ...b, exported: undefined, hash: undefined })); return b; };
  const part = (b: any) => { const c: any = structuredClone(parts.find((p) => p.id === b.project.doc.parts[0].componentId)); c.id = 'new-part'; c.name = 'New part'; b.parts.push(c); b.project.doc.parts[0].componentId = 'new-part'; };
  it('leaves nothing in memory, so that the next good file is complete', () => { const s = engine().store; const add = s.createProject.bind(s); s.createProject = () => { throw Object.assign(new Error('ENOSPC: /private/place'), { code: 'ENOSPC' }); }; expect(() => importBundle(s, file(part))).toThrow(/could not be written/); s.createProject = add; expect(s.lookup('new-part')).toBeUndefined(); importBundle(s, file(part)); expect(s.lookup('new-part')?.name).toBe('New part'); });
  it('refuses a file in the place of the imported history', () => { const x = Buffer.from('x'); expect(() => importBundle(engine().store, file((b) => { b.files.push({ path: 'artifacts/imported-history.json/x', sha256: sha256(x), base64: x.toString('base64') }); }))).toThrow(/unexpected place/); });
  it('keeps no claim of somebody else as yours', () => { const p = importBundle(engine().store, file(() => 0)); expect(JSON.stringify([p.doc.architecture, p.doc.concepts, p.doc.blocks, p.doc.parts])).not.toMatch(/[bB]asis":"(?:user|verified|calculated)"/); });
});

describe('ideas with a "no" in them', () => {
  const d = (t: string) => { const x = draftInvention(t, parts); return { board: x.doc.parts.find((p) => p.ref === 'U1')?.name ?? '-', heard: x.heard.map((h) => h.meaning).join('; ') }; };
  it.each(['A clock that cannot run without a battery', 'I do not have a battery yet for my handheld'])('keeps the battery: %s', (t) => { expect(d(t).heard).toMatch(/Battery power/); expect(d(t).heard).not.toMatch(/Left out/); });
  it.each(["A clock that doesn't work without wifi", 'A box that warns me when there is no wifi'])('keeps the network: %s', (t) => { expect(d(t).heard).toMatch(/over Wi-Fi/); });
  it('takes the board somebody wants to learn', () => { expect(d('I have never used an ESP32 and want to build a lamp with it').board).toMatch(/ESP32/); });
  it('carries the no through a list with "or"', () => { expect(d('A clock without an ESP32, a Raspberry Pi Pico or an Arduino').board).not.toMatch(/ESP32|Pico|Arduino/); expect(d('A clock without a battery, an ESP32 and a display').board).toMatch(/ESP32/); });
  it.each(['anything but an ESP32 for my clock', 'a clock, ESP32 is forbidden'])('leaves the board out: %s', (t) => { expect(d(t).board).not.toMatch(/ESP32/); });
});

describe('names, numbers and words', () => {
  const f = (t: string) => { const r = findPart(t, parts); return r.kind === 'part' ? r.part.id : r.kind === 'which' ? `which ${r.options.map((o) => o.id).join()}` : 'none'; };
  it('finds codes that are written without signs', () => { const at = (id: string) => parts.find((p) => p.id === id)!; for (const p of parts.filter((x) => /[a-z]/i.test(x.mpn) && /\d/.test(x.mpn) && /-/.test(x.mpn)).slice(0, 25)) expect(f(p.mpn.replace(/[^a-z0-9]/gi, '')), p.mpn).toContain(at(p.id).id); expect(f('10 kilohms')).toBe(f('10k resistor')); });
  it('asks before a knob is taken for its light', () => { expect(f('neopixel')).toMatch(/^(which|none)/); expect(f('resistor 10')).toBe('none'); });
  it.each([['max 100x60x25 mm', [100, 60, 25]], ['under 3-1/2 inches', [88.9]], ['must not be larger than 12 cm', [120]]])('reads %s', (t, sides) => { expect(limitsIn([{ text: t, hard: true }])[0]?.sides?.map((x) => Math.round(x * 10) / 10)).toEqual(sides); });
  it('does not choose between 1.25 mm and 1250 mm', () => { expect(limitsIn([{ text: 'max 1.250 mm', hard: true }])).toEqual([]); });
  it('keeps private words in the house', () => { for (const [t, bad] of [['\\\\nas\\jane\\plan fan', /jane/], ['$HOME/plans fan', /HOME|plans/], ['4111 1111 1111 1111 fan', /4111/], ['DE89 3704 0044 0532 0130 00 fan', /3704/], ['server printer.lan fan', /printer/], ['jane.doe\uFF20example.com fan', /jane|example/], ['123e4567-e89b-12d3-a456-426614174000 fan', /e89b/]] as const) { expect(publicTerms(t), t).not.toMatch(bad); expect(publicTerms(t), t).toContain('fan'); } expect(publicTerms('0603 0402 1206 43025-0400')).toBe('0603 0402 1206 43025-0400'); });
  it('knows a private project name from an everyday one', () => { const e = engine(); for (const n of ['Clock', 'ESP32 display', 'Q-7', 'Orchid Lamp']) e.store.createProject(emptyDoc(n), { origin: 'test' }); const desk = new Desk(e, tmp()); expect(desk.namesProject('clock module DS3231')).toBeNull(); expect(desk.namesProject('ESP32 display')).toBeNull(); expect(desk.namesProject('Q7 fan')).toBe('Q-7'); expect(desk.namesProject('orchidlamp driver')).toBe('Orchid Lamp'); expect(desk.namesProject('orchid pot sensor')).toBeNull(); });
  it('checks the search on the parts page as well', async () => { const e = engine(); e.store.createProject(emptyDoc('Orchid Lamp'), { origin: 'test' }); await expect(new Desk(e, tmp()).search('Orchid Lamp driver', true)).rejects.toThrow(/name of one of your projects/); });
});
it('leaves no half copy behind when an upgrade fails', () => { const d = tmp(); expect(readdirSync(d).filter((x) => /\.copy-/.test(x))).toEqual([]); const e = engine({ dir: d }); e.close(); writeFileSync(join(d, 'alchemax.db.copy-999999'), 'x'); const db = new DatabaseSync(join(d, 'alchemax.db')); db.exec('DROP TABLE memory; DROP TABLE drafts; PRAGMA user_version=5'); db.close(); try { engine({ dir: d }).close(); } catch { /* this layout is made up */ } expect(readdirSync(d).filter((x) => /\.copy-/.test(x))).toEqual([]); });

// The third round attacked the fixes of the second one.
describe('the third round', () => {
  it.each(['I want a lamp without a transformer on 230 V', 'I want a lamp with no switch on 230 V', "I want a lamp that doesn't flicker on mains", 'I want a fan controller without a relay for the mains', 'I want a lamp without isolation from the mains', 'I want a lamp that is not small and runs on mains', 'I want a lamp for 230-volt power', 'I want a lamp for two hundred thirty volts'])('a "no" about something else does not hide the danger: %s', (t) => { expect(kinds(t, null)[0]).toMatch(/^warn/); });
  it.each(['I want a network socket monitor', 'I want a short range radio with a battery', 'I want a clock that never runs on mains', 'I want a lamp but not on 230 V'])('and nothing is seen in: %s', (t) => { expect(kinds(t, null)).toEqual(['create']); });
  it('warns when a model has read the idea', () => { const r = fromSorted({ wishes: [{ start: 'some kind of', kind: 'new_idea', parts: [], new_part: '' }] }, 'some kind of glowing thing for 230 V', { doc: null, parts, owned: [] } as unknown as World, said); if (r) expect(r.intents[0]!.kind).toBe('warn'); });
  it.each([['I would rather keep the fan than remove it', 'drop/unsure FAN1'], ['Remove the fan? Hell no', 'drop/keep FAN1'], ['Remove the fan? Bad idea', 'drop/keep FAN1'], ["I'd be sad to lose the fan", 'drop/keep FAN1'], ['Please stop trying to remove the fan', 'drop/keep FAN1'], ['only remove the fan if it is too loud', 'drop/unsure FAN1'], ['Remove the fan. Wait, no.', 'drop/keep FAN1'], ['I regret removing the fan', 'drop/unsure FAN1']])('no removal: %s', (t, k) => { expect(kinds(t)).toEqual([k]); });
  it('no removal: a terrible idea', () => { expect(kinds('Removing the fan is a terrible idea')[0]).toMatch(/^drop\/keep/); });
  it.each([['Remove the fan and nothing else', 'remove FAN1'], ['Remove the fan now, not later', 'remove FAN1'], ['Remove SW1 not SW2', 'remove SW1'], ['Remove the fan as it is not quiet', 'remove FAN1'], ['Could you take out the fan? It is not useful', 'remove FAN1'], ['Remove the fan? Yes please', 'remove FAN1'], ['Remove the fan and all buttons except SW1', 'remove FAN1+SW2'], ['Replace the encoder instead of the fan', 'replace ENC1']])('%s', (t, k) => { expect(kinds(t)[0]).toBe(k); });
  it('names a part that does not exist', () => { expect(read('Remove R1 and R2').left).toContain('R2'); });
  it('keeps what a model took along by mistake', () => { const r = fromSorted({ wishes: [{ start: 'encoder out', kind: 'remove', parts: ['ENC1', 'FAN1'], new_part: '' }] }, 'encoder out, fan stays', { doc: deck(), parts, owned: [] } as unknown as World, said); expect(r?.intents[0]).toMatchObject({ kind: 'remove', about: ['ENC1'] }); });
  it('reads thousands of spaces at once', () => { const at = performance.now(); read(`Remove the fan,${' '.repeat(1900)}x`); expect(performance.now() - at).toBeLessThan(500); });
  const rails = (f: (d: ProjectDoc) => void) => { const d = deck(); f(d); return applyItems(d, replaceReport(d, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc.rails; };
  it('never raises a limit, and leaves the rails of others alone', () => { const extra = { id: 'm2', name: '12 V fan', volts: 12, maxMa: 500, source: 'external' as const, conversion: 'none' as const, basis: 'user' as const, note: 'Second plug, 6 W brick' }; const r = rails((d) => d.rails.push(extra as ProjectDoc['rails'][number])); expect([r.find((x) => x.id === 'main')!.maxMa, r.find((x) => x.id === 'm2')!.maxMa]).toEqual([3000, 500]); expect(rails((d) => { d.rails[0]!.maxMa = 2500; d.rails[0]!.note = 'Fuse of 2.5 A'; })[0]!.maxMa).toBe(2500); });
  it('takes a light off a resistor that another light still needs', () => { const d = deck(); const twin = (c: ProjectDoc['connections'][number], id: string) => JSON.parse(JSON.stringify({ ...c, id }).replaceAll('"D1"', '"D2"')) as ProjectDoc['connections'][number]; d.parts.push({ ...structuredClone(d.parts.find((p) => p.ref === 'D1')!), ref: 'D2' }); d.connections.push(...d.connections.filter((c) => [c.from.ref, c.to.ref].includes('D1')).map((c, k) => twin(c, `zz${k}`))); const n = applyItems(d, workOut(d, { do: 'connect', a: 'D1', b: 'U1' }, parts, look).items, look, 'calculated', AT).doc; const at = (r: string) => n.connections.filter((c) => [c.from.ref, c.to.ref].includes(r)).flatMap((c) => [c.from.ref, c.to.ref]).filter((x) => x !== r); expect(at('D1')).not.toContain('R1'); expect(at('D2')).toContain('R1'); expect(n.parts.find((p) => p.ref === 'R1')!.status).not.toBe('rejected'); });
  it.each([['A clock with no wifi, an ESP32 or a Pico', /ESP32/], ['A lamp without a battery, an ESP32 or a Pico is fine', /ESP32/], ["Because I don't want an ESP32, use a Pico", /Pico/]])('chooses the board that is allowed: %s', (t, re) => { expect(draftInvention(t, parts).doc.parts.find((p) => p.ref === 'U1')?.name).toMatch(re); });
  it.each(['SN74LVC8T245PWRG4', 'SN74AHCT1G125DBVR', 'MT29F4G08ABADAWP', 'CD74HC4067SM96E4'])('looks for %s and takes it for no account', (t) => { expect(publicTerms(t)).toBe(t); });
  it('keeps the name private although a part of your own carries it', () => { const e = engine(); e.store.createProject(emptyDoc('Falcon'), { origin: 'test' }); e.store.saveUserPart({ ...structuredClone(parts[0]!), id: 'falcon-board', name: 'Falcon motor board', mpn: 'FMB1' }); expect(new Desk(e, tmp()).namesProject('falcon motor')).toBe('Falcon'); });
  it('refuses a backup with a project that holds nothing', () => { for (const doc of ['null', '{}', '[]']) expect(() => restoreBackup(forged(`UPDATE projects SET doc='${doc}'`), join(tmp(), 'new'))).toThrow(/cannot be read/); });
});

// The fourth round attacked the fixes of the third one.
describe('the fourth round', () => {
  it.each(['I want a thermostat that switches my boiler', 'Build a box that switches my kettle on', 'I want a nixie clock', 'I want a photo flash trigger from a disposable camera', 'I want a three phase motor controller', 'I want a lamp with a lipo and no protection'])('sees a danger that is only implied: %s', (t) => { expect(kinds(t, null)[0]).toMatch(/^warn/); });
  it.each(['I want a timer that beeps when the microwave is done', 'I want a desk clock with an OLED', 'I want a macro pad with three keys', 'I want a robot arm with two motors'])('and none in: %s', (t) => { expect(kinds(t, null)).toEqual(['create']); });
  it.each(['I want a lamp with no battery, mains only', 'I want a lamp without a battery, mains powered', 'I want a lamp with no batteries, 230 V', 'I want a lamp, no battery and mains', 'I want a lamp not on batteries, on 230 V', 'I want a lamp that does not use batteries, mains instead', 'I want a lamp, why not run it on 230 V', 'I want a lamp for 230  volts', 'I want a lamp for 1,000 V'])('one "no" covers one thing: %s', (t) => { expect(kinds(t, null)[0]).toBe('warn/mains'); });
  const after = (f: (d: ProjectDoc) => void) => { const d = deck(); f(d); return applyItems(d, replaceReport(d, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc.rails[0]!.maxMa; };
  it('never keeps the figure of a stronger supply without a word', () => { expect(after((d) => { d.rails[0]!.volts = 5.4; d.rails[0]!.note = ''; })).toBe(3000); expect(after((d) => { d.parts.push({ ...structuredClone(d.parts.find((p) => p.ref === 'PS1')!), ref: 'PS2', name: 'Bench supply' }); d.rails[0]!.note = 'From the big supply, PS2 feeds the LEDs only'; })).toBe(3000); });
  it.each(['Could you remove the fan? Too noisy.', 'Can you remove the fan? My cat hates it.', 'Remove the fan? Sounds good', 'Can you remove the fan? No hurry', 'Leave the fan out, it is louder than expected', "I'm sad to say it: remove the fan", 'Remove the fan, I want to keep the rest'])('is a wish with a remark: %s', (t) => { expect(kinds(t)).toEqual(['remove FAN1']); });
  it('keeps the second wish', () => { expect(kinds('Can you remove the fan? Show me the wiring').map((k) => k.split(' ')[0])).toEqual(['remove', 'connections']); });
  it('takes both parts of a pair', () => { expect(kinds('remove the fan and encoder')).toEqual(['remove FAN1+ENC1']); });
  it.each(['A lamp without an ESP32, wifi or bluetooth', 'A lamp without wifi, an ESP32 or a battery'])('leaves out the whole list: %s', (t) => { const d = draftInvention(t, parts); expect(d.doc.parts.map((p) => p.name).join()).not.toMatch(/ESP32|Pico W/); expect(d.heard.map((h) => h.meaning).join()).not.toMatch(/Connectivity|Battery power/); });
  it('knows a module that begins with HF', () => { expect(publicTerms('HF-LPB100 wifi module')).toBe('HF-LPB100 wifi module'); expect(publicTerms('DE88 3704 0044 0532 0130 00 sensor')).toBe('sensor'); });
  it.each(['Relay', 'Filter', 'Thermostat'])('does not block a search because a project is called %s', (n) => { const e = engine(); e.store.createProject(emptyDoc(n), { origin: 'test' }); expect(new Desk(e, tmp()).namesProject(`${n.toLowerCase()}s 5 V`)).toBeNull(); });
});

// The fifth round showed that a list of words is never complete. The warning now hangs on the draft itself, whichever way it was made.
describe('the fifth round', () => {
  it.each(['I want a lamp with no mains fuse', 'I want a lamp without mains protection', 'I want a clock that cannot live without mains', 'I want a lamp for 230 Vrms', 'I want a lamp for 230V50Hz', 'I want a lamp for 230 AC', 'I want a lamp hard-wired to the house', 'I want a dimmer for my ceiling light'])('mains: %s', (t) => { expect(hazard(t)).toBe('mains'); });
  it.each(['I want a lamp where I connect three li-ion cells together', 'I want a lamp with a 4S lithium pack', 'I want a box that recharges a lipo', 'I want a lamp with an unprotected lithium cell'])('cells: %s', (t) => { expect(hazard(t)).toBe('battery'); });
  it.each(['I want a night light without mains voltage', 'I want a handheld with a rechargeable battery', 'I want a sensor with a battery that connects to wifi', 'I want a counter for cell cultures', 'I want a robot with 4 motors'])('nothing: %s', (t) => { expect(hazard(t)).toBeNull(); });
  it('stands on every draft, however it was made', () => { const d = draftInvention('I want a lamp that switches my kettle', parts); expect(d.doc.risks[0]).toMatchObject({ area: 'safety', impact: 5 }); expect(d.decisions[0]).toMatch(/can kill/); });
  it.each(['It should switch my kettle', 'Add a tesla coil', 'It should have a battery pack made of 18650 cells'])('is said when it comes later: %s', async (t) => {
    const e = engine(); const m = new Minds(e, new Ollama(1)); const k = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, tmp())); const th = k.create(null).id; for (const x of ['I want a lamp with an ESP32-C3', t]) { k.send(th, x, null); await k.rest(); } const last = k.threads.messages(th).filter((x) => x.role === 'lab').at(-1)!; const text = JSON.stringify(last.blocks); expect(text).toMatch(/not planned here/); expect(text).toMatch(/cannot judge whether the idea itself is safe/); expect(text).not.toMatch(/see no error/);
  });
  const report = (f: (d: ProjectDoc) => void, from = 'rpi-27w-usb-c-psu', to = 'rpi-15w-usb-c-psu-us') => { const d = deck(); d.parts.find((p) => p.ref === 'PS1')!.componentId = from; f(d); const r = replaceReport(d, 'PS1', to, look); return { r, max: applyItems(d, r.items, look, 'calculated', AT).doc.rails[0]!.maxMa }; };
  it('says so when a limit above the new supply stays', () => { const { r, max } = report((d) => { d.rails[0]!.volts = 5.7; d.rails[0]!.note = ''; d.rails[0]!.maxMa = 4800; }); expect(max).toBe(4800); expect(r.rows.find((x) => /^Limit of/.test(x.title))).toMatchObject({ verdict: 'unknown' }); expect(r.items.some((i) => i.op.op === 'question.add' && /Which supply feeds/.test(i.op.text))).toBe(true); });
  it('does not raise the limit of a fuse', () => { expect(report((d) => { d.rails[0]!.maxMa = 3000; d.rails[0]!.note = 'Fuse of 3 A, do not raise'; }, 'rpi-15w-usb-c-psu-us', 'rpi-27w-usb-c-psu').max).toBe(3000); });
  it('keeps a private name of everyday words', () => { const e = engine(); for (const n of ['Prototype Zero', 'Red Rover']) e.store.createProject(emptyDoc(n), { origin: 'test' }); const k = new Desk(e, tmp()); expect(k.namesProject('prototype zero fan')).toBe('Prototype Zero'); expect(k.namesProject('red rover wheel')).toBe('Red Rover'); });
});

describe('the sixth round', () => {
  it.each([[{ limits: ['Must run on 230 V mains'] }, /can kill/], [{ own: [{ name: 'Tesla coil' }] }, /high voltage/], [{ own: [{ name: 'Bare 18650 cells' }] }, /lithium cells/]])('reads the limits and ticked parts of the form: %j', (g, says) => { const d = draftInvention('I want a small lamp', parts, g as never); expect(d.decisions[0]).toMatch(says); expect(d.doc.risks[0]).toMatchObject({ area: 'safety', impact: 5 }); });
  it.each(['I want a lamp, no mains fuse', 'I want a lamp without a fuse on 230 V', 'I have 18650 cells and want to build a lamp', 'I own a tesla coil and want to build a lamp'])('the record of the draft holds the danger too: %s', async (t) => {
    const e = engine(); const m = new Minds(e, new Ollama(1)); const k = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, tmp(), { gapMs: 0, resolve: async () => { throw new Error('no internet in a test'); } })); const th = k.create(null).id; k.send(th, t, null); await k.rest(); const row = new Drafts(e).latest(th)!; expect(row.doc.risks.some((r) => r.impact === 5 && /not planned here/.test(r.mitigation))).toBe(true);
    k.send(th, 'Show other ways to build it', null); await k.rest(); expect(JSON.stringify(k.threads.messages(th).filter((x) => x.role === 'lab').at(-1)!.blocks)).toMatch(/not planned here/);
  });
  it.each(['I want to build a lamp with a lithium battery', 'Build a clock with a LiPo battery', 'I want a wireless sensor with a lithium battery', 'I want a wired keyboard with a lipo', 'I want a gadget that opens the door and runs on a lithium battery', 'I want a scale with load cells wired together', 'I want a box to connect load cells', 'I want a macro pad with hot-swap sockets', 'I want a clock I can screw to the wall'])('no false alarm: %s', (t) => { expect(hazard(t)).toBeNull(); });
  it.each(['Fuse of 3 A, do not raise', 'PS1, capped at 3 A', 'PS1 but keep below 3 A, cable is thin', 'PS1. Cable rated 3 A', 'PS1, hard limit 3 A'])('never raises a limit somebody wrote a word about: %s', (note) => {
    const d = deck(); d.parts.find((p) => p.ref === 'PS1')!.componentId = 'rpi-15w-usb-c-psu-us'; Object.assign(d.rails[0]!, { maxMa: 3000, note }); for (const own of [false, true]) { if (own) Object.assign(d.rails[0]!, { partRef: 'PS1' }); const r = replaceReport(d, 'PS1', 'rpi-27w-usb-c-psu', look); expect(applyItems(d, r.items, look, 'calculated', AT).doc.rails[0]!).toMatchObject({ maxMa: 3000, note }); expect(r.rows.some((x) => /lower limit stays/.test(x.why))).toBe(true); }
  });
  it('still raises the plain figure of the old supply, and keeps a note when it lowers a limit', () => {
    const d = deck(); d.parts.find((p) => p.ref === 'PS1')!.componentId = 'rpi-15w-usb-c-psu-us'; Object.assign(d.rails[0]!, { maxMa: 3000, note: 'Fed by PS1' }); expect(applyItems(d, replaceReport(d, 'PS1', 'rpi-27w-usb-c-psu', look).items, look, 'calculated', AT).doc.rails[0]!.maxMa).toBe(5000);
    const e = deck(); Object.assign(e.rails[0]!, { maxMa: 5000, note: 'PS1, cable is thin' }); const x = applyItems(e, replaceReport(e, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc.rails[0]!; expect(x.maxMa).toBe(3000); expect(x.note).toMatch(/cable is thin/);
  });
  it('asks the same question once', () => { const d = deck(); Object.assign(d.rails[0]!, { volts: 5.7, note: '', maxMa: 4800 }); const one = applyItems(d, replaceReport(d, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc; one.parts.find((p) => p.ref === 'PS1')!.componentId = 'rpi-27w-usb-c-psu'; const two = applyItems(one, replaceReport(one, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc; expect(two.unknowns.filter((u) => /Which supply feeds/.test(u.text)).length).toBe(1); });
});

describe('the seventh round', () => {
  it.each(['I want a lamp that is fed from the wall', 'I want a lamp that gets its energy from the wall', 'I want a light switch in the wall', 'I want a switch for the lights, installed in the wall'])('mains: %s', (t) => { expect(hazard(t)).toBe('mains'); });
  it.each(['I replace the cells in my power bank', 'I want to build a power bank from cells', 'I connect two lithium batteries together', 'I want to build my own lithium battery', 'I glue the lithium batteries together'])('cells: %s', (t) => { expect(hazard(t)).toBe('battery'); });
  it.each(['Build a garden light with solar cells', 'I want a frame that hangs from the wall', 'I want a lamp with a lithium battery'])('nothing: %s', (t) => { expect(hazard(t)).toBeNull(); });
  it('no draft depends on a word alone: each one carries the fixed notice', async () => {
    const d = draftInvention('I want a small lamp', parts); expect(d.doc.risks.some((r) => r.mitigation === STANDING && r.impact === 5)).toBe(true);
    const e = engine(); const m = new Minds(e, new Ollama(1)); const k = new Talk(e, m, new Orchestrator(e, labRegistry(m)), new Desk(e, tmp())); const th = k.create(null).id; k.send(th, 'I want a small lamp', null); await k.rest(); expect(JSON.stringify(k.threads.messages(th).filter((x) => x.role === 'lab').at(-1)!.blocks)).toContain(STANDING);
  });
  it('keeps the fuse of the owner through a weaker supply and back', () => {
    const d = deck(); Object.assign(d.rails[0]!, { maxMa: 4000, note: 'Fuse of 4 A, do not raise' }); const one = applyItems(d, replaceReport(d, 'PS1', 'rpi-15w-usb-c-psu-us', look).items, look, 'calculated', AT).doc; expect(one.rails[0]!.maxMa).toBe(3000);
    const two = applyItems(one, replaceReport(one, 'PS1', 'rpi-27w-usb-c-psu', look).items, look, 'calculated', AT).doc; expect(two.rails[0]!.maxMa).toBe(3000); expect(two.rails[0]!.note).toMatch(/Fuse of 4 A, do not raise/);
  });
  it.each(['Предохранитель 3 A', 'फ्यूज 3 A'])('reads a note in any script as a note: %s', (note) => { const d = deck(); d.parts.find((p) => p.ref === 'PS1')!.componentId = 'rpi-15w-usb-c-psu-us'; Object.assign(d.rails[0]!, { maxMa: 3000, note }); expect(applyItems(d, replaceReport(d, 'PS1', 'rpi-27w-usb-c-psu', look).items, look, 'calculated', AT).doc.rails[0]!.maxMa).toBe(3000); });
});

describe('a sentence that says both', () => {
  const kinds = (r: { intents: { kind: string; topic?: string | undefined; about: string[] }[] } | null) => r?.intents.map((i) => `${i.kind} ${i.topic ?? ''} ${i.about.join('+')}`.replace(/ +/g, ' ').trim());
  const w = { doc: deck(), parts, owned: [] } as unknown as World;
  it('is put to the owner when a model sees only one half', () => { for (const t of ['throw the fan out but make sure the fan stays in, it has to be cool', 'the fan should leave us, but keep the fan']) expect(kinds(fromSorted({ wishes: [{ start: '', kind: 'remove', parts: ['FAN1'], new_part: '' }] }, t, w, said))).toEqual(['drop unsure FAN1']); });
  it.each(['remove the fan but keep the fan', 'remove the fan but make sure the fan stays', 'take out the encoder but leave the encoder in', 'remove the fan. The fan has to stay.', 'ditch the fan, the fan stays'])('never prepares the removal: %s', (t) => { const r = readPlain(t, w, said); expect(r.intents.some((i) => i.kind === 'remove'), JSON.stringify(kinds(r))).toBe(false); });
});
