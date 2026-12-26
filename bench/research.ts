// Real component questions to the real services. Only public part names leave this computer. Needs a connection, so results change from day to day.
// What counts as right was written down before the first run: the product of the question, not a relative of it, among the first three hits.
// Usage: node bench/research.ts [--out results.json] [--web]    With --web the search services are asked too, with a pause between two questions.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Engine } from '../src/server/engine.ts';
import { Desk } from '../src/server/research/desk.ts';

const args = process.argv.slice(2); const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined; const web = args.includes('--web');
/** question, what the title or address of a right hit says, and what makes a hit wrong */
const Q: [string, RegExp, RegExp?][] = [
  ['Raspberry Pi 3 Model B', /raspberry[ -]pi[ -]3[ -]model[ -]b(?!\+|-plus| plus)/i], ['Raspberry Pi 3 Model B+', /raspberry[ -]pi[ -]3[ -]model[ -]b(\+|-plus| plus)/i], ['Raspberry Pi 5 8GB', /raspberry[ -]pi[ -]5/i, /case|cooler|bumper|hat\b/i],
  ['Raspberry Pi Zero 2 W', /zero[ -]2[ -]w/i], ['ESP32-S3-DevKitC-1', /esp32-s3-devkitc-1/i], ['ESP32-C3 development board', /esp32-c3/i], ['Seeed XIAO ESP32C6', /xiao[ -]esp32-?c6/i], ['Raspberry Pi Pico 2 W', /pico[ -]2[ -]?w|pico-2/i], ['Raspberry Pi Pico WH', /pico[ -]?w?h/i],
  ['SSD1306 OLED 128x64', /oled|ssd1306/i], ['SH1106 1.3 inch OLED', /sh1106/i], ['TPS63020 buck-boost converter', /tps63020/i], ['LM2596 step-down module', /lm2596/i], ['AMS1117-3.3 regulator', /ams1117/i], ['EC11 rotary encoder', /ec11|rotary.*encoder/i], ['PEC11R rotary encoder', /pec11/i],
  ['BME280 temperature sensor', /bme280/i], ['DS18B20 waterproof', /ds18b20/i], ['SHT45 humidity sensor', /sht45/i], ['microSD breakout board', /micro ?sd/i], ['Raspberry Pi M.2 HAT+', /m\.?2[ -]hat/i], ['Raspberry Pi 27W USB-C power supply', /27 ?w.*(power|usb)/i],
  ['Raspberry Pi Active Cooler', /active[ -]cooler/i], ['INA219 current sensor', /ina219/i], ['ZX9999Q does not exist', /zx9999q/i],
];
/** Read for real, to see what can be taken out with a source. */
const READ = ['Raspberry Pi 3 Model B+', 'ESP32-S3-DevKitC-1', 'BME280 temperature sensor', 'INA219 current sensor', 'Raspberry Pi Active Cooler', 'DS18B20 waterproof'];
const dir = mkdtempSync(join(tmpdir(), 'alchemax-live-')); const e = new Engine(dir); e.store.setSetting('research.outside', 'on'); const desk = new Desk(e, dir); const pause = (ms: number) => new Promise((r) => setTimeout(r, ms)); const rows: Record<string, unknown>[] = []; const who: Record<string, { asked: number; answered: number; live: number; found: number; says: string }> = {}; const best = new Map<string, string>();
const t00 = performance.now();
for (const [q, right, wrong] of Q) {
  const t0 = performance.now(); const r = (await desk.search(q, web)).result; const hits = r?.hits ?? []; const ok = (h: { title: string; url: string }) => (right.test(h.title) || right.test(decodeURIComponent(h.url))) && !wrong?.test(h.title); const at = hits.findIndex(ok); const first = hits.filter((h) => h.origin === 'maker').find(ok); if (at >= 0) best.set(q, (first ?? hits[at]!).url);
  for (const a of r?.asked ?? []) { const w = (who[a.name] ??= { asked: 0, answered: 0, live: 0, found: 0, says: '' }); w.asked++; if (a.ok) w.answered++; else w.says = a.says; if (a.from === 'live') w.live++; if (a.count) w.found++; }
  const none = q.startsWith('ZX'); rows.push({ question: q, sent: r?.sent ?? null, hits: hits.length, place: at < 0 ? null : at + 1, right: none ? at < 0 : at >= 0 && at < 3, maker: !!first, exactMarked: at >= 0 && hits[at]!.exact, askedWhich: !!r?.family, ms: Math.round(performance.now() - t0), first: hits.slice(0, 3).map((h) => `${h.title} (${h.provider}, ${h.origin})`) });
  const x = rows.at(-1)!; console.log(`${x['right'] ? 'right' : 'WRONG'}  ${q}: place ${x['place'] ?? '-'} of ${hits.length}${first ? ', page of the maker' : ''}, ${x['ms']} ms${x['right'] ? '' : ` | ${(x['first'] as string[]).join(' | ')}`}`); if (web) await pause(2500);
}
const read: Record<string, unknown>[] = [];
await Promise.all(READ.map(async (q) => {
  const url = best.get(q); if (!url) { read.push({ question: q, ok: false, says: 'No page was found' }); return; } const t0 = performance.now();
  try { const id = await desk.addUrl(url, { dossierId: null, query: q, projectId: null }); const row = e.store.dossiers().find((d) => d.doc.query === q); const f = row?.doc.facts ?? []; read.push({ question: q, url, ok: !!row, says: id.summary ?? '', values: f.length, withSource: f.filter((x) => x.original && x.where && x.docId).length, alreadyVerified: f.filter((x) => x.status === 'approved').length, example: f[0] ? `${f[0].key}: "${f[0].original}" (${f[0].where})`.slice(0, 200) : null, datasheets: row?.doc.documents.flatMap((m) => m.links).length ?? 0, ms: Math.round(performance.now() - t0) }); }
  catch (err) { read.push({ question: q, url, ok: false, says: (err as Error).message }); }
}));
console.log('\nPages read'); for (const x of read) console.log(' ', JSON.stringify(x));
const again = performance.now(); await desk.search(Q[0]![0], false); const ms = rows.map((r) => r['ms'] as number).sort((a, b) => a - b);
const total = { date: new Date().toISOString().slice(0, 10), questions: rows.length, right: rows.filter((r) => r['right']).length, withPageOfMaker: rows.filter((r) => r['maker']).length, firstQuestionMs: rows[0]!['ms'], medianMs: ms[ms.length >> 1], repeatedMs: Math.round(performance.now() - again), seconds: Math.round((performance.now() - t00) / 1000), general: desk.general ?? false };
console.log('\n', JSON.stringify(total), '\n', JSON.stringify(who, null, 1)); if (out) writeFileSync(out, `${JSON.stringify({ total, services: who, questions: rows, read }, null, 1)}\n`); e.close(); rmSync(dir, { recursive: true, force: true });
