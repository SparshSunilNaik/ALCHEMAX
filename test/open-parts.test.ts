// What nobody knows yet can be proposed as unknown: a part without an exact model, what the build may cost, and how the firmware is set up. And the three models of the Raspberry Pi 3, with what the documents of the maker say and nothing more.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { bom } from '../src/core/bom.ts';
import { identify } from '../src/core/owned.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, type ProjectDoc } from '../src/core/project.ts';
import { applyItems, FirstProposalInput, opTitle, ProposalInput, type Op, type ProposalItem } from '../src/core/proposal.ts';
import { replaceReport } from '../src/core/replace.ts';
import { stands, trace, spots } from '../src/core/trace.ts';
import { contradictions } from '../src/core/verdict.ts';
import { buildMcp } from '../src/mcp/server.ts';
import type { Engine } from '../src/server/engine.ts';
import { Bucket } from '../src/server/http.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function start(doc?: ProjectDoc) {
  const e = engine({ dir: tmp() }); const p = e.store.createProject(doc ?? emptyDoc('Timer'), { origin: 'test' }); const [a, b] = InMemoryTransport.createLinkedPair(); await buildMcp(e, { limits: { all: new Bucket(900, 90), write: new Bucket(900, 90) } }).connect(a); const c = new Client({ name: 'any-program', version: '1' }); await c.connect(b);
  const call = async (name: string, args: object = {}) => { const r = (await c.callTool({ name, arguments: { project: p.id, ...args } as Record<string, unknown> })) as { isError?: boolean; content: { text: string }[] }; const text = r.content[0]!.text; let json: Any = null; try { json = JSON.parse(text); } catch { /* words */ } return { error: !!r.isError, text, json }; };
  const hand = async (items: object[], more: object = {}) => { const r = await call('proposal_submit', { version: e.store.project(p.id).version, title: 'A design', items, ...more }); expect(r.error, r.text).toBe(false); return r.json; };
  const take = (pid: string, ids?: string[]) => { const pr = e.store.proposal(p.id, pid); const l = ids ?? pr.items.map((i) => i.id); return e.decide(p.id, pid, e.store.project(p.id).version, l, []); };
  return { e, id: p.id, call, hand, take, doc: () => e.store.project(p.id).doc };
}
const it1 = (op: Op, id = 'a'): ProposalItem => ({ id, op, why: '' }); const AT = '2026-12-29T00:00:00.000Z';
const open = (id: string, ref: string, name: string, more: object = {}) => ({ id, op: { op: 'part.open', ref, name, ...more }, why: 'The brief names no exact model' });
const run = (e: Engine, d: ProjectDoc, ...ops: Op[]) => applyItems(d, ops.map((o, i) => it1(o, `i${i}`)), e.store.lookup, 'ai', AT);

describe('a part of which nobody knows the model', () => {
  it('comes into the design as a name with a question, and with no pin, limit or size', async () => {
    const t = await start(); const r = await t.hand([open('u', 'U1', 'ESP32 board', { role: 'Runs the timer', tell: 'Read the print on the metal can.' }), open('b1', 'SW1', 'Push button'), open('b2', 'SW2', 'Push button')]); expect(r.failed).toEqual([]);
    expect(r.newFindings.filter((f: Any) => /no exact part yet/.test(f.title))).toHaveLength(3); expect(r.newFindings.every((f: Any) => f.severity === 'unknown')).toBe(true); expect(t.doc().parts).toEqual([]);
    t.take(r.proposalId); const u = t.doc().parts[0]!; expect(u).toMatchObject({ ref: 'U1', name: 'ESP32 board', basis: 'ai', currentBasis: 'unknown', costBasis: 'unknown' }); for (const k of ['componentId', 'pins', 'typMa', 'peakMa', 'unitCost']) expect(u).not.toHaveProperty(k);
    expect(t.doc().unknowns.map((x) => [x.text.split(':')[0], x.basis, x.note])).toEqual([['Which ESP32 board U1 is', 'unknown', 'How to find out, as an AI program says: Read the print on the metal can.'], ['Which Push button SW1 is', 'unknown', undefined], ['Which Push button SW2 is', 'unknown', undefined]]);
  });
  it('is settled by naming the part, whatever it is called by then, or by leaving it out. What was written at the question stays, and the first item still stands', async () => {
    const t = await start(); const a = (await t.hand([open('b1', 'SW1', 'Push button'), open('b2', 'SW2', 'Push button')])).proposalId; t.take(a); const set = async (ref: string) => t.take((await t.hand([{ id: 's', op: { op: 'part.set', ref, componentId: 'omron-b3f-1000' }, why: 'Printed on it' }])).proposalId);
    t.e.store.updateDoc(t.id, null, (d) => ({ ...d, parts: d.parts.map((x) => ({ ...x, name: 'Red button' })), unknowns: d.unknowns.map((u) => ({ ...u, note: 'I ordered it in May' })) }), 'owner'); await set('SW1'); expect(t.doc().unknowns.map((u) => u.basis)).toEqual(['ai', 'unknown']); expect(t.doc().unknowns[0]!.note).toMatch(/^Settled\. It is .*\nBefore that: I ordered it in May$/s); t.take((await t.hand([{ id: 'r', op: { op: 'part.reject', ref: 'SW2' }, why: 'One is enough' }])).proposalId); expect(t.doc().unknowns[1]).toMatchObject({ basis: 'ai', note: expect.stringMatching(/^SW2 was left out/) });
    const e = t.e; const d0 = emptyDoc('x'); const op: Op = { op: 'part.open', ref: 'SW1', name: 'Push button', role: '', qty: 1 }; const d1 = run(e, d0, op).doc; const was = trace(d1, spots(d0, d1, op)); expect(stands(d1, was)).toBe(true); expect(stands(run(e, d1, { op: 'part.set', ref: 'SW1', componentId: 'omron-b3f-1000' }).doc, was)).toBe(true); expect(stands(run(e, d1, { op: 'part.reject', ref: 'SW1' }).doc, was)).toBe(false);
  });
  it('can be wired by the names on its pins, no rule passes it, and a replacement takes the wires along', async () => {
    const t = await start(); const w = (id: string, pin: string, to: string, signal: string) => ({ id, op: { op: 'connection.add', from: { ref: 'U1', pin }, to: { ref: 'DS1', pin: to }, signal, net: to }, why: 'Bus' });
    const r = await t.hand([open('u', 'U1', 'ESP32 board'), { id: 'd', op: { op: 'part.add', ref: 'DS1', componentId: 'adafruit-938' }, why: 'Display' }, w('sda', '21', 'Data', 'i2c'), w('scl', '22', 'Clk', 'i2c')]); expect(r.failed).toEqual([]); t.take(r.proposalId); const c = runChecks(t.doc(), t.e.store.lookup); expect(c.findings.find((f) => f.rule === 'part.identity')?.refs).toEqual(['U1']); expect(c.coverage.find((x) => x.rule === 'part.identity')?.state).not.toBe('passed');
    const swap = replaceReport(t.doc(), 'U1', 'esp32-devkitc-v4', t.e.store.lookup, {}, AT); expect(swap.items.some((i) => i.op.op === 'part.replace')).toBe(true); const p = await t.call('proposal_preview', { replace: { ref: 'U1', componentId: 'esp32-devkitc-v4' } }); expect(p.error, p.text).toBe(false); expect(p.json.failed).toEqual([]);
  });
  it('takes its wires along once the exact part is named, and calls none of them documented', () => {
    const e = engine(); const wire = (ref: string, pin: string, to: string, tp: string, signal: Any, net: string): Op => ({ op: 'connection.add', from: { ref, pin }, to: { ref: to, pin: tp }, signal, net }); const o = (ref: string, name: string): Op => ({ op: 'part.open', ref, name, role: '', qty: 1 });
    const d = run(e, emptyDoc('x'), o('U1', 'ESP32 board'), o('DS1', 'Small display'), o('SW1', 'Push button'), wire('U1', 'GPIO21', 'DS1', 'SDA', 'i2c', 'SDA'), wire('U1', '22', 'DS1', 'SCL', 'i2c', 'SCL'), wire('U1', '32', 'SW1', '1', 'gpio', 'START'), wire('U1', '3V3', 'DS1', 'VCC', 'power', '3V3'), wire('U1', 'GND', 'DS1', 'GND', 'ground', 'GND'), wire('U1', 'P9', 'DS1', 'X', 'power', 'AUX')).doc;
    const as = (ref: string, id: string) => { const r = replaceReport(d, ref, id, e.store.lookup, {}, AT); const n = applyItems(d, r.items, e.store.lookup, 'ai', AT); expect(n.results.every((x) => x.ok)).toBe(true); return { r, doc: n.doc, pins: r.rows.filter((x) => x.area === 'wires' && x.was !== 'unknown').map((x) => [x.was, x.now]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)) }; };
    const u = as('U1', 'esp32-devkitc-v4'); expect(u.pins).toEqual([['22', 'IO22'], ['32', 'IO32'], ['3V3', '3V3'], ['GND', expect.stringMatching(/^GND/)], ['GPIO21', 'IO21'], /* Nobody knows what this pin gives or takes, so it is not guessed. */ ['P9', 'no pin']]); expect(u.r.rows.filter((x) => x.area === 'wires').some((x) => x.verdict === 'same')).toBe(false); expect(u.doc.connections).toHaveLength(5); expect(u.doc.connections.every((c) => c.status === 'provisional')).toBe(true); expect(u.doc.unknowns[0]).toMatchObject({ note: expect.stringMatching(/Settled/) });
    expect(as('U1', 'raspberry-pi-3-model-b').pins).toEqual(expect.arrayContaining([['GPIO21', 'GP2'], ['22', 'GP3']])); expect(as('DS1', 'adafruit-326').pins).toEqual(expect.arrayContaining([['SDA', 'Data'], ['SCL', 'Clk']])); expect(as('SW1', 'omron-b3f-1000').pins).toEqual([['1', '1']]);
    /* A display does not get a wire on just any pin. */ const odd = run(e, emptyDoc('x'), o('U1', 'Board'), o('DS1', 'Display'), wire('U1', '5', 'DS1', 'BUSY', 'gpio', 'BUSY')).doc; expect(replaceReport(odd, 'DS1', 'adafruit-326', e.store.lookup, {}, AT).rows.find((x) => x.area === 'wires')!.now).toBe('no pin');
  });
  it('lets no rule about wires pass, whatever it is joined to', () => {
    const e = engine(); const o = (ref: string, name: string): Op => ({ op: 'part.open', ref, name, role: '', qty: 1 }); const add = (ref: string, componentId: string): Op => ({ op: 'part.add', ref, componentId, role: '', qty: 1 }); const wire = (a: string, b: string, signal: Any, net: string): Op => { const [ar, ap] = a.split('.'); const [br, bp] = b.split('.'); return { op: 'connection.add', from: { ref: ar!, pin: ap! }, to: { ref: br!, pin: bp! }, signal, net }; };
    for (const ops of [[add('U1', 'esp32-devkitc-v4'), add('DS1', 'adafruit-326'), o('DS2', 'Small display'), wire('U1.IO21', 'DS1.Data', 'i2c', 'SDA'), wire('U1.IO21', 'DS2.SDA', 'i2c', 'SDA'), wire('U1.IO22', 'DS1.Clk', 'i2c', 'SCL'), wire('U1.IO22', 'DS2.SCL', 'i2c', 'SCL')], [o('U1', 'Board A'), o('U2', 'Board B'), wire('U1.TX', 'U2.TX', 'uart', 'SER')], [o('U1', 'Board'), add('DS1', 'adafruit-938'), wire('U1.21', 'DS1.VIN', 'power', 'V'), wire('U1.GND', 'DS1.GND', 'ground', 'GND')]]) {
      const r = applyItems(emptyDoc('x'), ops.map((op, i) => it1(op, `i${i}`)), e.store.lookup, 'ai', AT); expect(r.results.filter((x) => !x.ok)).toEqual([]); const passed = runChecks(r.doc, e.store.lookup).coverage.filter((c) => c.state === 'passed').map((c) => c.rule); expect(passed.filter((x) => x !== 'part.record')).toEqual([]);
    }
  });
  it('reads two spellings of one label as one pin, and guesses neither a supply pin nor one that should be left alone', () => {
    const e = engine(); const plan = (id: string, ...w: [string, Any][]) => { const d = run(e, emptyDoc('x'), { op: 'part.open', ref: 'U1', name: 'Board', role: '', qty: 1 }, { op: 'part.open', ref: 'X1', name: 'Rest', role: '', qty: 1 }, { op: 'part.open', ref: 'X2', name: 'More', role: '', qty: 1 }, ...w.map(([pin, signal], i): Op => ({ op: 'connection.add', from: { ref: 'U1', pin }, to: { ref: i < 2 ? 'X1' : 'X2', pin: `${signal === 'i2c' ? (i % 2 ? 'SCL' : 'SDA') : 'P'}${signal === 'i2c' ? '' : i}` }, signal, net: `N${signal === 'i2c' ? i % 2 : i}` }))).doc; return replaceReport(d, 'U1', id, e.store.lookup, {}, AT).items.flatMap((i) => (i.op.op === 'part.replace' ? d.connections.map((c) => (i.op as Any).keep.find((k: Any) => k.id === c.id)?.pin ?? null) : [])); };
    expect(plan('raspberry-pi-3-model-b', ['2', 'i2c'], ['3', 'i2c'], ['GPIO2', 'i2c'], ['GP3', 'i2c'])).toEqual(['GP2', 'GP3', 'GP2', 'GP3']); expect(plan('esp32-devkitc-v4', ['21', 'i2c'], ['22', 'i2c'], ['GPIO21', 'i2c'], ['IO22', 'i2c'])).toEqual(['IO21', 'IO22', 'IO21', 'IO22']);
    expect(plan('raspberry-pi-3-model-b', ['7', 'usb'], ['VX', 'power'])).toEqual([null, null].map((_, i) => (i ? null : 'GP7')));
    expect(plan('adafruit-757', ['LV', 'power'], ['lv', 'power'])).toEqual(['LV', 'LV']); expect(plan('ti-txb0104pwr', ['vcca', 'power'], ['V1', 'power'])).toEqual(['VCCA', null]);
    /* A pin that is called by its name is that pin or none. */ expect(plan('arduino-uno-r3', ['RESET', 'gpio'], ['5', 'gpio'])).toEqual(['RESET', '~D5']); expect(plan('raspberry-pi-pico', ['RUN', 'gpio'], ['RST', 'gpio'], ['EN', 'gpio'])).toEqual(['RUN', null, null]);
    /* Two different pins of a part stay two, however alike they are called. */ const own = (names: [string, string][]) => { const base = e.store.lookup('adafruit-326')!; const spec = { ...base, id: 'own', name: 'Own part', pins: names.map(([name, role]) => ({ name, role, fns: [] })) } as Any; const look = (id?: string) => (id === 'own' ? spec : e.store.lookup(id)); const kind = (r: string) => (r === 'ground' ? 'ground' : r === 'signal' ? 'gpio' : 'power'); const d = run(e, emptyDoc('x'), { op: 'part.open', ref: 'U1', name: 'Part', role: '', qty: 1 }, { op: 'part.open', ref: 'X1', name: 'Rest', role: '', qty: 1 }, ...names.map(([pin, role], i): Op => ({ op: 'connection.add', from: { ref: 'U1', pin }, to: { ref: 'X1', pin: `P${i}` }, signal: kind(role) as Any, net: `N${i}` }))).doc; const keep = (replaceReport(d, 'U1', 'own', look, {}, AT).items.find((i) => i.op.op === 'part.replace')!.op as Any).keep; return d.connections.map((c) => keep.find((k: Any) => k.id === c.id)?.pin ?? null); };
    for (const l of [[['~', 'power-in'], ['+', 'power-out'], ['-', 'ground']], [['IN', 'signal'], ['+IN', 'signal'], ['-IN', 'signal']], [['V', 'power-in'], ['+V', 'power-out']], [['R', 'signal'], ['G', 'signal'], ['B', 'signal'], ['GND', 'ground']], [['5', 'signal'], ['IO5', 'signal']], [['PWM', 'signal'], ['IN1/PWM', 'signal'], ['IN2/PWM', 'signal']]] as [string, string][][]) expect(own(l)).toEqual(l.map(([n]) => n));
    /* One wire that was written down twice is one wire. */ const twice = run(e, emptyDoc('x'), { op: 'part.open', ref: 'U1', name: 'Board', role: '', qty: 1 }, { op: 'part.add', ref: 'DS1', componentId: 'adafruit-326', role: '', qty: 1 }, ...['21', 'GPIO21'].map((pin): Op => ({ op: 'connection.add', from: { ref: 'U1', pin }, to: { ref: 'DS1', pin: 'Data' }, signal: 'i2c', net: 'SDA' }))).doc; const r2 = replaceReport(twice, 'U1', 'esp32-devkitc-v4', e.store.lookup, {}, AT); expect(applyItems(twice, r2.items, e.store.lookup, 'ai', AT).doc.connections.map((c) => c.from.pin)).toEqual(['IO21']);
    expect(plan('arduino-uno-r3', ['D9', 'pwm'], ['7', 'gpio'], ['8', 'pwm'], ['SDA', 'i2c'])).toEqual(['~D9', 'D7', expect.stringMatching(/^~D/), expect.any(String)]);
  });
  it('says when the library knows the name, and lists the models when several share it', async () => {
    const t = await start(); const see = async (name: string) => (await t.call('proposal_preview', { items: [open('u', 'U1', name)] })).json; expect((await see('Raspberry Pi Zero 2 W')).notes.join(' ')).toMatch(/in the library as raspberry-pi-zero-2-w.*use part\.add/); const n = (await see('Raspberry Pi 3')).notes.join(' '); for (const x of ['raspberry-pi-3-model-b)', 'raspberry-pi-3-model-b-plus)', 'raspberry-pi-3-model-a-plus)']) expect(n).toContain(x); expect(n).toMatch(/Only the owner can say which/); expect((await see('Some sensor from a drawer')).notes).toBeUndefined();
  });
  it('refuses a taken name, a missing supply, two lines, and what it does not know', async () => {
    const t = await start(); const e = t.e; const d = run(e, emptyDoc('x'), { op: 'part.open', ref: 'U1', name: 'Board', role: '', qty: 1 }).doc; expect(run(e, d, { op: 'part.open', ref: 'U1', name: 'Other', role: '', qty: 1 }).results[0]!.error).toMatch(/already used/); expect(run(e, d, { op: 'part.open', ref: 'U2', name: 'Other', role: '', qty: 1, railId: 'r9' }).results[0]!.error).toMatch(/no rail/);
    for (const bad of [{ name: 'A\nB' }, { name: ' ' }, { componentId: 'x' }, { typMa: 5 }, { pins: [] }]) expect(ProposalInput.safeParse({ title: 'x', items: [open('u', 'U1', 'Board', bad)] }).success, JSON.stringify(bad)).toBe(false);
    expect(contradictions(d, [it1({ op: 'part.open', ref: 'U2', name: 'Other', role: '', qty: 1 }), it1({ op: 'part.reject', ref: 'U2' }, 'b')])).toHaveLength(1);
  });
});

describe('what the build may cost', () => {
  it('is set, changed and taken away by the owner alone, and the list of materials speaks of it', async () => {
    const t = await start(); const say = () => bom(t.doc(), [], t.e.store.lookup).budget; expect(say().state).toBe('none'); const set = async (amount: number | null) => (await t.hand([{ id: 'b', op: { op: 'budget.set', amount }, why: 'From the brief' }])).proposalId as string;
    const a = await set(2000); expect(t.doc().budget).toEqual({ currency: 'INR' }); t.take(a); expect(t.doc().budget).toEqual({ currency: 'INR', amount: 2000 }); t.take((await t.hand([open('u', 'U1', 'ESP32 board')])).proposalId); expect(say()).toMatchObject({ amount: 2000, state: 'open' }); expect(say().says).toMatch(/Nobody can say yet whether it fits/);
    t.take(await set(null)); expect(t.doc().budget).toEqual({ currency: 'INR' }); t.e.store.undo(t.id, null); expect(t.doc().budget.amount).toBe(2000);
  });
  it('never turns entered prices into another currency', () => {
    const e = engine(); const d = emptyDoc('x'); expect(run(e, d, { op: 'budget.set', amount: 50, currency: 'EUR' }).doc.budget).toEqual({ currency: 'EUR', amount: 50 }); const priced = run(e, d, { op: 'part.open', ref: 'U1', name: 'Board', role: '', qty: 1 }).doc; priced.parts[0]!.unitCost = 500; const r = run(e, priced, { op: 'budget.set', amount: 50, currency: 'EUR' }); expect(r.results[0]!.error).toMatch(/entered in INR, and no exchange rate/); expect(r.doc.budget).toEqual({ currency: 'INR' }); expect(run(e, priced, { op: 'budget.set', amount: 50 }).results[0]!.ok).toBe(true);
    for (const amount of [0, -1, Infinity, '5']) expect(ProposalInput.safeParse({ title: 'x', items: [{ id: 'b', op: { op: 'budget.set', amount } }] }).success).toBe(false); expect(run(e, d, { op: 'budget.set', amount: null }).results[0]!.error).toMatch(/no budget to take away/);
    expect(contradictions(d, [it1({ op: 'budget.set', amount: 5 }), it1({ op: 'budget.set', amount: 6 }, 'b')])).toHaveLength(1);
  });
  it('a proposal for a budget that changed meanwhile no longer fits', async () => { const t = await start(); const hand = (amount: number) => t.hand([{ id: 'b', op: { op: 'budget.set', amount }, why: '' }], { title: `Budget ${amount}` }); const a = await hand(100); const b = await hand(200); t.take(a.proposalId); expect(() => t.take(b.proposalId)).toThrow(/changed/); expect(t.doc().budget.amount).toBe(100); });
});

describe('setting the firmware up by a proposal', () => {
  const setup = (framework: string) => ({ id: 'fw', op: { op: 'firmware.setup', framework }, why: 'The brief asks for a program' });
  it('comes with the board, the program from the wiring and the starting files, and writes nothing before it is accepted', async () => {
    const t = await start(); const r = await t.hand([setup('pio-arduino'), { id: 'u', op: { op: 'part.add', ref: 'U1', componentId: 'esp32-devkitc-v4' }, why: 'Board' }, { id: 's', op: { op: 'part.add', ref: 'SW1', componentId: 'omron-b3f-1000' }, why: 'Button' }], { with: ['firmware'], together: true }); expect(r.failed).toEqual([]);
    const pr = t.e.store.proposal(t.id, r.proposalId); const files = pr.items.flatMap((i) => (i.op.op === 'firmware.file' ? [i.op.path] : [])).sort(); expect(files).toEqual(['README.md', 'platformio.ini', 'src/logic.cpp', 'src/logic.h', 'src/main.cpp', 'src/pins.h', 'test/test_logic.cpp']); expect(t.doc().firmware).toBeNull(); expect(t.e.fwFiles(t.id)).toEqual([]);
    t.take(r.proposalId); expect(t.doc().firmware).toEqual({ framework: 'pio-arduino', board: 'esp32-devkitc-v4' }); expect(t.e.fwRead(t.id, 'platformio.ini').text).toContain('board = esp32dev');
  });
  it('starts without a program when the board is not known, and says so', async () => {
    const t = await start(); const r = await t.hand([open('u', 'U1', 'ESP32 board'), setup('portable-c')], { with: ['firmware'] }); expect(r.notes.join(' ')).toMatch(/only the starting files of Portable C\+\+/); t.take(r.proposalId); expect(t.doc().firmware).toEqual({ framework: 'portable-c', board: '' }); expect(t.e.fwRead(t.id, 'test/test_logic.cpp').text).toBeTruthy();
    const p = await t.call('proposal_preview', { items: [{ id: 'u', op: { op: 'part.set', ref: 'U1', componentId: 'esp32-devkitc-v4' } }, setup('pico-sdk')], with: ['firmware'] }); expect(p.error).toBe(true); expect(p.text).toMatch(/Pico SDK cannot build/);
  });
  it('another framework is a decision of the owner, replaces no file, and is refused when it is there already', async () => {
    const t = await start(); await t.e.fwCreate(t.id, 'portable-c'); const before = t.e.fwRead(t.id, 'src/logic.h').sha256; expect((await t.call('proposal_submit', { version: t.e.store.project(t.id).version, title: 'x', items: [setup('portable-c')] })).text).toMatch(/set up with Portable C\+\+ already/);
    t.e.fwWrite(t.id, 'src/logic.h', '// mine\n', before); const r = await t.hand([setup('micropython')], { with: ['firmware'] }); const l = t.e.store.proposal(t.id, r.proposalId).items.flatMap((i) => (i.op.op === 'firmware.file' ? [i.op.path] : [])); expect(l).not.toContain('src/logic.h'); expect(l).not.toContain('README.md'); t.take(r.proposalId); expect(t.doc().firmware!.framework).toBe('micropython'); expect(t.e.fwRead(t.id, 'src/logic.h').text).toBe('// mine\n');
    expect(opTitle({ op: 'firmware.setup', framework: 'arduino' }, undefined, t.doc())).toBe('Arduino sketch instead of MicroPython');
  });
  it('a board that was left out is not what the firmware is set up for', () => { const e = engine(); const d = run(e, emptyDoc('x'), { op: 'part.add', ref: 'U1', componentId: 'arduino-uno-r3', role: '', qty: 1 }, { op: 'part.reject', ref: 'U1' }, { op: 'part.add', ref: 'U2', componentId: 'esp32-devkitc-v4', role: '', qty: 1 }, { op: 'firmware.setup', framework: 'arduino' }).doc; expect(d.firmware!.board).toBe('esp32-devkitc-v4'); });
});

it('proposal_create does not know the new operations, because its form is frozen', () => { for (const op of [open('u', 'U1', 'Board').op, { op: 'budget.set', amount: 5 }, { op: 'firmware.setup', framework: 'arduino' }]) { expect(FirstProposalInput.safeParse({ title: 'x', items: [{ id: 'a', op }] }).success).toBe(false); expect(ProposalInput.safeParse({ title: 'x', items: [{ id: 'a', op }] }).success).toBe(true); } });

describe('what rests on something else', () => {
  const setup = (framework: string) => ({ id: 'fw', op: { op: 'firmware.setup', framework }, why: 'Asked for' }); const board = (ref: string, componentId: string) => ({ id: ref.toLowerCase(), op: { op: 'part.add', ref, componentId }, why: 'Named' });
  it('is out of date when the board of the firmware changed, wired or not, and the files go with it', async () => {
    const t = await start(); t.take((await t.hand([board('U1', 'esp32-devkitc-v4')])).proposalId); const r = await t.hand([setup('pio-arduino')], { with: ['firmware'] }); const items = t.e.store.proposal(t.id, r.proposalId).items; expect(items.length).toBeGreaterThan(3); expect(items.filter((i) => i.op.op === 'firmware.file').every((i) => i.needs?.includes('fw'))).toBe(true);
    expect(() => t.take(r.proposalId, items.filter((i) => i.op.op === 'firmware.file').map((i) => i.id))).toThrow(/together/); t.take((await t.hand([{ id: 's', op: { op: 'part.set', ref: 'U1', componentId: 'arduino-uno-r3' }, why: 'It is another one' }])).proposalId); expect(() => t.take(r.proposalId)).toThrow(/changed after this was worked out/); expect(t.doc().firmware).toBeNull();
  });
  it('comes with its board, keeps the board it was set up for, and keeps the order its program chose', async () => {
    const t = await start(); const r = await t.hand([setup('pio-arduino'), { id: 'b', op: { op: 'firmware.set', board: 'arduino-uno-r3' }, why: 'The second one' }, board('U1', 'esp32-devkitc-v4'), board('U2', 'arduino-uno-r3')]); expect(r.failed).toEqual([]); expect(() => t.take(r.proposalId, ['fw'])).toThrow(/together/); t.take(r.proposalId); expect(t.doc().firmware).toEqual({ framework: 'pio-arduino', board: 'arduino-uno-r3' }); t.take((await t.hand([setup('arduino')])).proposalId); expect(t.doc().firmware).toEqual({ framework: 'arduino', board: 'arduino-uno-r3' });
  });
  it('writes the project file and the program for one board, and takes neither without it', async () => {
    const t = await start(); const button = (ref: string) => ({ id: ref.toLowerCase(), op: { op: 'part.add', ref, componentId: 'omron-b3f-1000' }, why: 'Button' }); const wire = (id: string, ref: string, pin: string, to: string) => ({ id, op: { op: 'connection.add', from: { ref, pin }, to: { ref: to, pin: '1' }, signal: 'gpio', net: `BTN${to}` }, why: 'Button' });
    const r = await t.hand([board('U1', 'esp32-devkitc-v4'), board('U2', 'arduino-uno-r3'), button('SW1'), button('SW2'), wire('w1', 'U1', 'IO32', 'SW1'), wire('w2', 'U2', 'D7', 'SW2'), setup('pio-arduino'), { id: 'b', op: { op: 'firmware.set', board: 'arduino-uno-r3' }, why: 'This one' }], { with: ['firmware'] }); const l = t.e.store.proposal(t.id, r.proposalId).items; const file = (p: string) => (l.find((i) => i.op.op === 'firmware.file' && i.op.path === p)!.op as Any).text as string;
    expect(file('platformio.ini')).toContain('board = uno'); expect(file('src/pins.h')).toMatch(/PIN_BTNSW2 7\b/); expect(file('src/pins.h')).not.toContain('IO32'); for (const i of l.filter((x) => x.op.op === 'firmware.file')) expect(i.needs).toEqual(expect.arrayContaining(['fw', 'b', 'u2']));
  });
  it('leaves files out of another version when their board changes or goes', async () => {
    const t = await start(); const first = await t.hand([board('U1', 'esp32-devkitc-v4'), setup('pio-arduino')], { with: ['firmware'] }); const swap = await t.call('proposal_revise', { version: 1, id: first.proposalId, why: 'Another board', items: [board('U1', 'arduino-uno-r3')], with: ['firmware'] }); expect(swap.error, swap.text).toBe(false); expect(swap.text).toContain('worked out for another board or setup'); const l = t.e.store.proposal(t.id, swap.json.proposalId).items; expect((l.find((i) => i.op.op === 'firmware.file' && i.op.path === 'platformio.ini')!.op as Any).text).toContain('board = uno');
    const less = await t.call('proposal_revise', { version: 1, id: swap.json.proposalId, why: 'No board after all', drop: ['u1'] }); expect(less.error, less.text).toBe(false); expect(t.e.store.proposal(t.id, less.json.proposalId).items.map((i) => i.op.op)).toEqual(['firmware.setup']);
    const s = await start(); const all = await s.hand([board('U1', 'esp32-devkitc-v4'), setup('pio-arduino')], { with: ['firmware'], together: true }); const no = await s.call('proposal_revise', { version: 1, id: all.proposalId, why: 'Another board', items: [board('U1', 'arduino-uno-r3')] }); expect(no.error).toBe(true); expect(no.text).toContain('Name them in "drop"');
  });
  it('names the board of a firmware that was set up before anybody knew it', async () => {
    const t = await start(); t.take((await t.hand([open('u', 'U1', 'ESP32 board'), setup('pio-arduino')])).proposalId); expect(t.doc().firmware!.board).toBe(''); const r = await t.call('proposal_submit', { version: t.e.store.project(t.id).version, title: 'This one', replace: { ref: 'U1', componentId: 'esp32-devkitc-v4' } }); expect(r.error, r.text).toBe(false); t.take(r.json.proposalId); expect(t.doc().firmware!.board).toBe('esp32-devkitc-v4');
  });
  it('is a price in the currency it was given in, and a title that hides nothing', async () => {
    const u = await start(); const both = await u.hand([{ id: 'm', op: { op: 'budget.set', amount: 50, currency: 'EUR' }, why: 'Asked for' }, { id: 'h', op: { op: 'fab.do', do: { do: 'hardware.add', item: { id: 'm3', kind: 'fastener', name: 'M3 screw', qty: 4, unitCost: 5 } } }, why: 'For the lid' }]); expect(() => u.take(both.proposalId, ['h'])).toThrow(/together/); u.take(both.proposalId); expect(u.doc().budget).toEqual({ amount: 50, currency: 'EUR' });
    const t = await start(); const price = await t.hand([{ id: 'h', op: { op: 'fab.do', do: { do: 'hardware.add', item: { id: 'm3', kind: 'fastener', name: 'M3 screw', qty: 4, unitCost: 500 } } }, why: 'For the lid' }]); const c = { op: 'budget.set', amount: null, currency: 'EUR' } as const;
    expect(opTitle(c, (x) => x, t.doc())).toBe(`No limit, and prices in EUR instead of ${t.doc().budget.currency}`); t.take((await t.hand([{ id: 'm', op: c, why: 'Asked for' }])).proposalId); expect(() => t.take(price.proposalId)).toThrow(/currency changed after/);
  });
  it('is no name with invisible characters', () => { for (const x of ['ESP32\u202e board', 'ESP32\u200b board']) expect(ProposalInput.safeParse({ title: 'x', reason: '', items: [{ id: 'a', op: { op: 'part.open', ref: 'U1', name: x, role: '', qty: 1 }, why: '' }] }).success).toBe(false); });
});

describe('the Raspberry Pi 3', () => {
  const parts = () => engine().store.parts(); const pi = (id: string) => parts().find((p) => p.id === id)!; const ALL = ['raspberry-pi-3-model-b', 'raspberry-pi-3-model-b-plus', 'raspberry-pi-3-model-a-plus'];
  it('stays a question until the model is named, and each name leads to its own record', () => {
    expect(identify('Raspberry Pi 3', parts())).toMatchObject({ kind: 'which' }); for (const [n, id] of [['Raspberry Pi 3 Model B', ALL[0]], ['Raspberry Pi 3 Model B+', ALL[1]], ['Raspberry Pi 3 Model A+', ALL[2]]] as const) expect(identify(n, parts())).toMatchObject({ kind: 'exact', part: { id } });
  });
  it('holds what the documents of the maker say, and leaves open what they do not', () => {
    expect(ALL.map((id) => [pi(id).ratings.supplyMa!.typ, pi(id).ratings.recommendedSupplyMa!.typ, pi(id).ratings.usbTotalMa!.max ?? null, pi(id).ratings.tempC!.max ?? null, pi(id).dims!.l, pi(id).dims!.w])).toEqual([[400, 2500, 1200, null, 85, 56], [500, 2500, 1200, 50, 85, 56], [350, 2500, null, 50, 65, 56]]);
    for (const id of ALL) { const p = pi(id); expect(p.ratings.outputMaxMa!.basis).toBe('unknown'); expect(p.ratings.supplyV).not.toHaveProperty('max'); expect(p.dims).not.toHaveProperty('h'); expect(p.pins).toHaveLength(40); for (const r of [...Object.values(p.ratings), p.dims!, ...Object.values(p.traits!)]) if (r!.basis !== 'unknown') expect(r!.src, id).toMatch(/^https:\/\/(?:www|datasheets)\.raspberrypi\.com\//); }
    expect(pi(ALL[2]!).interfaces).not.toContain('ethernet'); expect(pi(ALL[2]!).traits).not.toHaveProperty('network');
  });
  it('has the pins of the table in the documentation', () => { const at = Object.fromEntries(pi(ALL[0]!).pins.map((p) => [p.pos, p.name])); expect([1, 2, 3, 5, 6, 8, 10, 19, 21, 23, 24, 27, 28, 32, 33, 40].map((n) => at[n])).toEqual(['3V3.1', '5V.1', 'GP2', 'GP3', 'GND.1', 'GP14', 'GP15', 'GP10', 'GP9', 'GP11', 'GP8', 'GP0', 'GP1', 'GP12', 'GP13', 'GP21']); });
  it('takes the place of an ESP32 with the bus on GP2 and GP3', () => {
    const e = engine(); const c = (pin: string, to: string): Op => ({ op: 'connection.add', from: { ref: 'U1', pin }, to: { ref: 'DS1', pin: to }, signal: 'i2c', net: to }); const d = run(e, emptyDoc('x'), { op: 'part.add', ref: 'U1', componentId: 'esp32-devkitc-v4', role: '', qty: 1 }, { op: 'part.add', ref: 'DS1', componentId: 'adafruit-938', role: '', qty: 1 }, c('IO21', 'Data'), c('IO22', 'Clk')).doc;
    for (const id of ALL) { const r = replaceReport(d, 'U1', id, e.store.lookup, {}, AT); const n = applyItems(d, r.items, e.store.lookup, 'ai', AT).doc; expect(n.connections.map((x) => x.from.pin), id).toEqual(['GP2', 'GP3']); }
  });
  it('a record that the owner made before stays the one that counts, and can still be corrected', () => { const dir = tmp(); const e = engine({ dir }); const mine = { ...pi(ALL[0]!), summary: 'Mine' }; expect(() => e.store.saveUserPart(mine)).toThrow(/built-in part/); e.store.db.run('INSERT INTO user_parts(id,doc,created) VALUES(?,?,?)', mine.id, JSON.stringify(mine), AT); expect(e.store.parts().filter((p) => p.id === mine.id).map((p) => p.summary)).toEqual(['Mine']); expect(e.store.saveUserPart({ ...mine, summary: 'Mine, corrected' }).summary).toBe('Mine, corrected'); });
});
