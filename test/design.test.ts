import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CatalogPart, CatalogFile, isController, Rating } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { scaffold, pinDefines } from '../src/core/firmware.ts';
import { draftInvention } from '../src/core/invention.ts';
import { kicadNetlist, kicadSchematic, parseSexp, stableUuid, type Sexp } from '../src/core/kicad.ts';
import { TOPICS } from '../src/core/learn.ts';
import { FRAMEWORKS, ProjectDoc, type ProjectDoc as Doc } from '../src/core/project.ts';
import { assemblySteps, bomCsv, buildNets, connectionCsv } from '../src/core/wiring.ts';
import { ROOT } from '../src/server/engine.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { design, lookup as fake } from './kit.ts';

const cat = ['boards', 'modules', 'power-passives'].flatMap((f) => CatalogFile.parse(JSON.parse(readFileSync(join(ROOT, 'catalog', `${f}.json`), 'utf8'))));
const lookup = (id: string | undefined) => cat.find((p) => p.id === id);
let deck: Doc; beforeAll(() => { deck = cyberdeck(cat); });

describe('catalogue', () => {
  it('has unique ids, a source for each verified figure, and no figure for unknown ones', () => { expect(new Set(cat.map((p) => p.id)).size).toBe(cat.length); for (const p of cat) { for (const [k, r] of Object.entries(p.ratings)) { if (r!.basis === 'verified') expect(r!.src, `${p.id} ${k}`).toMatch(/^https?:/); if (r!.basis === 'unknown') expect(r!.typ ?? r!.min ?? r!.max, `${p.id} ${k}`).toBeUndefined(); } if (p.pinsBasis === 'verified') expect(p.pinsSrc).toBeTruthy(); expect(p.sourceUrl ?? p.datasheetUrl, p.id).toBeTruthy(); } });
  it('covers every family the lab promises', () => { for (const f of ['esp32-board', 'arduino-board', 'raspberry-pi', 'display', 'sensor', 'button', 'encoder', 'motor', 'regulator', 'power', 'passive', 'connector', 'level-shifter', 'usb', 'fan']) expect(cat.some((p) => p.family === f), f).toBe(true); });
  it('refuses a verified figure without a source and an unknown family', () => { expect(Rating.safeParse({ typ: 3, basis: 'verified' }).success).toBe(false); expect(Rating.safeParse({ basis: 'user' }).success).toBe(false); expect(Rating.safeParse({ min: 5, max: 3, basis: 'user' }).success).toBe(false); expect(CatalogPart.safeParse({ ...cat[0], family: 'x' }).success).toBe(false); expect(CatalogPart.safeParse({ ...cat[0], datasheetUrl: 'javascript:alert(1)' }).success).toBe(false); });
  it('knows documented traps', () => { const esp = lookup('esp32-devkitc-v4')!; for (const n of ['IO12', 'IO0', 'IO2']) expect(esp.pins.find((p) => p.name === n)?.strap, n).toBe(true); for (const n of ['IO34', 'IO35']) expect(esp.pins.find((p) => p.name === n)?.dir, n).toBe('in'); expect(isController(lookup('raspberry-pi-5-8gb'))).toBe(true); });
});

describe('invention studio', () => {
  it('turns the example into a structured draft', () => { const d = draftInvention('Build a portable cyberdeck with an ESP32 front panel, rotary encoder and status display.', cat); ProjectDoc.parse(d.doc); expect(d.doc.requirements.length).toBeGreaterThan(2); expect(d.doc.parts.some((p) => p.componentId?.startsWith('esp32'))).toBe(true); expect(d.doc.parts.some((p) => lookup(p.componentId)?.family === 'encoder')).toBe(true); expect(d.doc.unknowns.length).toBeGreaterThan(0); expect(d.doc.risks.length).toBeGreaterThan(0); expect(d.doc.checks.every((c) => c.status === 'pending')).toBe(true); });
  it('wires its drafts without rule errors', () => { for (const t of ['ESP32 weather station with a temperature sensor and OLED display', 'Arduino Uno with two buttons', 'Raspberry Pi Pico with an encoder and a status LED']) { const d = draftInvention(t, cat); expect(runChecks(d.doc, lookup).findings.filter((f) => f.severity === 'error').map((f) => f.title), t).toEqual([]); } });
  it('says that a servo is too much for a USB port', () => { const d = draftInvention('Arduino Uno with a servo and two buttons', cat); expect(runChecks(d.doc, lookup).findings.filter((f) => f.severity === 'error').map((f) => f.title)).toEqual(['5 V input is overloaded at peak']); });
  it('accepts nothing on your behalf', () => { const d = draftInvention('ESP32 lamp with a button', cat); for (const r of [...d.doc.requirements, ...d.doc.unknowns]) expect(r.status).toBe('proposed'); expect(d.doc.requirements.filter((r) => r.basis === 'verified' && !r.source)).toEqual([]); });
  it('says what it did not understand', () => { const d = draftInvention('Make a quantum flux teleporter', cat); expect(d.doc.parts.length).toBe(0); expect(d.notUnderstood.length + d.decisions.length).toBeGreaterThan(0); });
  it('never puts another board in the place of the one you named', () => {
    const b = (t: string, g = {}) => { const d = draftInvention(t, cat, g); return [d.doc.parts[0]!.name, d.doc.parts[0]!.componentId ?? null] as const; }; expect(b('A media player with my Raspberry Pi 3 and a touch display')).toEqual(['Raspberry Pi 3', null]); expect(b('A media player with a pi 3 model b')).toEqual(['Raspberry Pi 3 Model B', 'raspberry-pi-3-model-b']); expect(b('A media player with a Raspberry Pi 4')[1]).toBeNull(); expect(b('A plant monitor with a Raspberry Pi Pico W and a light sensor')[1]).toBe('raspberry-pi-pico-w'); expect(b('A player with a Raspberry Pi 5')[1]).toBe('raspberry-pi-5-8gb');
    const d = draftInvention('A media player with my Raspberry Pi 3', cat); expect(d.doc.rails[0]!.maxMa).toBeUndefined(); expect(d.doc.unknowns.map((u) => u.text).join()).toMatch(/Which Raspberry Pi 3 it is/); expect(d.doc.firmware).toBeNull(); expect(d.boards.some((x) => x.chosen)).toBe(false); expect(d.boards.slice(0, 3).map((x) => x.name).sort()).toEqual(['Raspberry Pi 3 Model A+', 'Raspberry Pi 3 Model B', 'Raspberry Pi 3 Model B+']); expect(draftInvention('A player with a touch display', cat).boards.some((x) => /Pi 3/.test(x.name))).toBe(false); expect(draftInvention('Something that plays music', cat, { own: [{ name: 'Raspberry Pi 3' }] }).doc.parts[0]).toMatchObject({ name: 'Raspberry Pi 3' }); expect(draftInvention('A player with a touch display', cat).boards.find((x) => /Zero 2/.test(x.name))!.con.join()).toMatch(/Touch Display 2.* is not made for it/);
  });
  it('uses the shelf, the answers and the chosen board', () => {
    const own = [{ name: 'XIAO', componentId: 'seeed-xiao-esp32c3' }, { name: 'Odd relay board' }]; const d = draftInvention('A clock with an OLED display and Wi-Fi', cat, { own, place: 'desk', power: 'USB powered', limits: ['No soldering'], budget: { amount: 2000, currency: 'INR' } }); expect(d.doc.parts[0]!.componentId).toBe('seeed-xiao-esp32c3'); expect(d.boards[0]).toMatchObject({ chosen: true, owned: true }); expect(d.doc.requirements).toContainEqual(expect.objectContaining({ text: 'No soldering', kind: 'constraint', status: 'proposed' })); expect(d.doc.parts.some((p) => p.name === 'Odd relay board' && !p.componentId)).toBe(true); expect(d.doc.budget.amount).toBe(2000); expect(d.notUnderstood).toEqual([]); expect(d.heard).toContainEqual({ phrase: 'clock', meaning: 'Shows the time' });
    expect(draftInvention('A clock with an OLED display and Wi-Fi', cat, { own, board: 'raspberry-pi-pico-w' }).doc.parts[0]!.componentId).toBe('raspberry-pi-pico-w'); expect(draftInvention('', cat, { own }).doc.parts.length).toBeGreaterThan(1);
  });
  it('gives the same draft for the same words', () => expect(draftInvention('ESP32 with an OLED display', cat)).toEqual(draftInvention('ESP32 with an OLED display', cat)));
});

describe('wiring', () => {
  it('joins wires into nets', () => { const n = buildNets(design({ parts: ['U1=mcu3', 'U2=i2cdev', 'U3=i2cdev'], wires: ['U1.GND-U2.GND:ground', 'U2.GND-U3.GND:ground', 'U1.IO1-U2.SDA:i2c'] }), fake); expect(n).toHaveLength(2); expect(n.find((x) => x.kind === 'ground')!.pins).toHaveLength(3); });
  it('protects spreadsheets from formulas in names', () => { const d = structuredClone(deck); d.parts[0]!.name = '=HYPERLINK("http://x")'; d.parts[0]!.note = '+1'; const b = bomCsv(d, lookup); expect(b).not.toMatch(/(^|,)"?=HYPERLINK/m); expect(connectionCsv(deck, lookup).split('\n').length).toBeGreaterThan(deck.connections.length); });
  it('starts assembly with power off and grounds before signals', () => { const s = assemblySteps(deck, lookup); const t = s.map((x) => `${x.title} ${x.detail}`.toLowerCase()); const at = (re: RegExp) => t.findIndex((x) => re.test(x)); expect(at(/unplug|power off|disconnect/)).toBeGreaterThanOrEqual(0); expect(at(/ground/)).toBeLessThan(at(/i2c|signal/) + 1); expect(s.every((x) => x.verify)).toBe(true); });
});

describe('firmware', () => {
  it.each(FRAMEWORKS)('writes a %s project from the wiring', (f) => { const files = scaffold(deck, lookup, f); expect(Object.keys(files).length).toBeGreaterThan(1); for (const [p, t] of Object.entries(files)) { expect(p).not.toMatch(/\.\.|^\//); expect(t.length).toBeGreaterThan(0); } });
  it('keeps pin numbers equal to the wiring', () => { const defs = pinDefines(deck, lookup); expect(defs.length).toBeGreaterThan(4); expect(new Set(defs.map((d) => d.name)).size).toBe(defs.length); for (const d of defs) if (d.gpio) expect(d.pin).toContain(d.gpio); });
  it('cannot be broken by names that contain code', () => { const d = structuredClone(deck); d.name = '*/ #error x\n"'; d.parts[0]!.name = '*/ int main(){}'; for (const t of Object.values(scaffold(d, lookup, 'pio-arduino'))) expect(t).not.toMatch(/^\s*#error x/m); });
});

describe('KiCad files', () => {
  const find = (s: Sexp, k: string): Sexp[][] => (Array.isArray(s) ? [...(s[0] === k ? [s] : []), ...s.flatMap((x) => find(x, k))] : []);
  it('contain every part and every net', () => { const s = parseSexp(kicadSchematic(deck, lookup)); expect((s as Sexp[])[0]).toBe('kicad_sch'); const refs = JSON.stringify(s); for (const p of deck.parts) expect(refs, p.ref).toContain(p.ref); expect(find(parseSexp(kicadNetlist(deck, lookup)), 'net').length).toBe(buildNets(deck, lookup).length); });
  it('are the same each time', () => { expect(kicadSchematic(deck, lookup)).toBe(kicadSchematic(deck, lookup)); expect(stableUuid('a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[45][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); });
  it('escape quotes in names', () => { const d = structuredClone(deck); d.parts[0]!.name = 'a"b\\c (x)'; expect(() => parseSexp(kicadSchematic(d, lookup))).not.toThrow(); expect(JSON.stringify(parseSexp(kicadSchematic(d, lookup)))).toContain('a\\"b'); });
  it.each(['', '(', ')', '(a))', '("x', '('.repeat(500)])('refuses %j', (t) => expect(() => parseSexp(t)).toThrow());
});

describe('the Cyberdeck', () => {
  it('passes its own rules without errors and names what is unknown', () => { const r = runChecks(deck, lookup); expect(r.counts.error).toBe(0); expect(r.counts.unknown).toBeGreaterThan(0); });
  it('contains no battery circuit', () => { expect(deck.parts.some((p) => /batter|li-?ion|lipo|charger/i.test(p.name))).toBe(false); expect(JSON.stringify(deck.risks)).toMatch(/batter/i); });
  it('claims nothing as tested', () => { expect(deck.checks.every((c) => c.status === 'pending')).toBe(true); expect(deck.steps.every((s) => !s.done)).toBe(true); });
});
it('explains every topic at three levels', () => { expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length); for (const t of TOPICS) for (const l of ['beginner', 'intermediate', 'advanced'] as const) expect(t[l].length, t.id).toBeGreaterThan(20); });
