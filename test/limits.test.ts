import { describe, expect, it } from 'vitest';
import { softValues, sourceBlocks } from '../src/core/explain.ts';
import { judge, judgePart, limitsAsked, limitsIn } from '../src/core/limits.ts';
import type { ProjectDoc } from '../src/core/project.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { CatalogPart } from '../src/core/catalog.ts';
import { design, engine } from './kit.ts';

const parts = engine().store.parts(); const look = (id: string | undefined) => parts.find((p) => p.id === id); const deck = () => structuredClone(cyberdeck(parts)); const one = (t: string, d: ProjectDoc = deck(), own = new Set<string>()) => judge(limitsAsked(t), d, look, own)[0]!;

describe('limits in the words of the owner', () => {
  it('are read with their numbers', () => {
    expect(limitsIn([{ text: 'It must cost less than 1,500 rupees' }])).toMatchObject([{ kind: 'cost', max: 1500, money: 'INR', hard: true }]);
    expect(limitsIn([{ text: 'Ideally it stays under €80' }])).toMatchObject([{ kind: 'cost', max: 80, money: 'EUR', hard: false }]);
    expect(limitsIn([{ text: 'It has to fit into 15 x 5 x 10 cm' }])).toMatchObject([{ kind: 'size', sides: [150, 100, 50] }]);
    expect(limitsIn([{ text: 'No soldering and no batteries, please' }]).map((l) => l.kind).sort()).toEqual(['battery', 'solder']);
    expect(limitsIn([{ text: 'Only use parts I already have' }])).toMatchObject([{ kind: 'owned' }]); expect(limitsIn([{ text: 'It should be repairable' }])).toMatchObject([{ kind: 'yours', hard: false }]);
  });
  it('are not found where there are none', () => { for (const t of ['Shows the time', 'The display is 128 x 64 pixels', 'Runs from 5 V', 'It has 4 buttons']) expect(limitsIn([{ text: t }]), t).toEqual([]); });
});
describe('a verdict about a limit', () => {
  it('never promises a price that nobody knows', () => {
    expect(one('is it under 5000 rupees?')).toMatchObject({ is: 'unknown' }); const d = deck(); d.parts[0]!.unitCost = 9000; expect(one('is it under 5000 rupees?', d)).toMatchObject({ is: 'failed' }); expect(one('is it under 50000 rupees?', d)).toMatchObject({ is: 'unknown' });
    for (const p of d.parts) p.unitCost = 10; /* Nobody said where these prices come from. */ expect(one('is it under 50000 rupees?', d)).toMatchObject({ is: 'unknown' }); for (const p of d.parts) p.costBasis = 'user'; expect(one('is it under 50000 rupees?', d)).toMatchObject({ is: 'met' }); expect(one('is it under 50000 euros?', d)).toMatchObject({ is: 'unknown' });
  });
  it('counts unknown currents against a promise, and known ones against the limit', () => { expect(one('will this run under 10 W?')).toMatchObject({ is: 'failed' }); expect(one('will this run under 500 W?')).toMatchObject({ is: 'unknown' }); });
  it('looks at the outside of the enclosure', () => { expect(one('does it fit into 15 x 10 x 5 cm?')).toMatchObject({ is: 'failed' }); expect(one('does it fit into 30 x 20 x 10 cm?')).toMatchObject({ is: 'met' }); /* The keyboard is longer than that and lies outside the enclosure. That is no "met". */ const kb = one('does it fit into 25 x 20 x 10 cm?'); expect(kb.is).toBe('unknown'); expect(kb.why).toContain('KB1'); const d = deck(); d.enclosure = null; expect(one('does it fit into 60 x 60 x 60 cm?', d)).toMatchObject({ is: 'unknown' }); expect(one('is it smaller than 10 cm?', d)).toMatchObject({ is: 'failed' }); });
  it('leaves what no record shows to the owner', () => { expect(judge(limitsIn([{ text: 'It must be repairable' }]), deck(), look, new Set())).toMatchObject([{ is: 'yours' }]); expect(one('will I have to solder anything?').is).not.toBe('met'); });
  it('judges an alternative by its own record', () => { const l = limitsIn([{ text: 'It must be smaller than 100 mm' }, { text: 'Only parts I own' }, { text: 'Under €20' }]); const big = look('raspberry-pi-touch-display-2') ?? parts.find((p) => p.family === 'display' && (p.dims?.l ?? 0) > 100)!; expect(judgePart(l, big, false).map((j) => [j.limit.kind, j.is])).toEqual([['size', 'failed'], ['owned', 'failed'], ['cost', 'unknown']]); expect(judgePart(l, { ...big, dims: undefined }, true).map((j) => j.is)).toEqual(['unknown', 'met', 'unknown']); });
});
describe('where a value comes from', () => {
  it('names the document, and says when there is none', () => {
    const d = deck(); const u1 = d.parts.find((p) => p.ref === 'U1')!; const b = sourceBlocks(look(u1.componentId), u1, 'where do the power numbers come from'); const f = b.find((x) => x.t === 'facts')!; expect(f).toMatchObject({ ref: 'U1' }); if (f.t === 'facts') { expect(f.rows[0]).toMatchObject({ k: 'Current in this design', basis: 'assumption' }); expect(f.rows.every((r) => !!r.how)).toBe(true); expect(f.rows.some((r) => r.k === 'Size')).toBe(false); }
    expect(sourceBlocks(undefined, { ...u1, componentId: undefined }, '')).toMatchObject([{ t: 'say', text: expect.stringContaining('No exact part is chosen') }]);
  });
  it('quotes the wording with page and day when it is on record', () => { const s = { ...look('bme280-adafruit') ?? parts.find((p) => p.family === 'sensor')!, ratings: { supplyV: { min: 1.7, max: 3.6, basis: 'verified' as const, src: 'https://example.com/a.pdf', from: { quote: 'VDD 1.71 V to 3.6 V', where: 'page 8', title: 'XQ datasheet', origin: 'maker' as const, method: 'table' as const, retrieved: '2026-12-20T10:00:00Z', reviewed: '2026-12-21T10:00:00Z' } } } }; const t = JSON.stringify(sourceBlocks(s, undefined, '')); for (const w of ['XQ datasheet', 'page 8', 'VDD 1.71 V to 3.6 V', '2026-12-20', '2026-12-21', 'The maker says it']) expect(t).toContain(w); });
  it('lists what no document backs', () => { const b = softValues(deck(), look); expect(b[0]).toMatchObject({ t: 'say', text: expect.stringMatching(/\d+ values? in this design/) }); expect(JSON.stringify(b)).toContain('Assumed'); });
});
describe('how people say a limit', () => {
  const one = (t: string) => limitsIn([{ text: t, hard: true }]).map((l) => l.max ?? l.sides?.join('x'));
  it.each([["I can't spend more than 60 euros", 60], ['I cant spend more than 60 euros', 60], ["and I don't want to pay over 60 euros", 60], ['it should not cost more than 60 euros', 60], ['it can\u2019t cost more than 60 euros', 60], ['I only have 60 euros', 60], ['must not be longer than 25 cm', '250'], ["it shouldn't get wider than 25 cm", '250']])('%s', (t, n) => { expect(one(t)).toEqual([n]); });
  it.each(["I don't care if it costs more than 60 euros", 'it must cost more than 60 euros', "it can't be smaller than 25 cm", 'it must be longer than 25 cm', 'I have 60 euros in my pocket and more than one idea'])('is no upper limit: %s', (t) => { expect(one(t)).toEqual([]); });
});

describe('A limit is met only by what somebody stands behind', () => {
  const one = (basis: string) => CatalogPart.parse({ id: 'lim-x', family: 'sensor', name: 'Lim X', manufacturer: 'Test', mpn: 'LX1', summary: '', confidence: 'partial', pinsBasis: 'user', pins: [{ name: 'V', role: 'power-in' }, { name: 'G', role: 'ground' }], ratings: { supplyV: { min: 3, max: 5.5, basis: 'user' }, supplyMa: { max: 20, basis } }, dims: { l: 20, w: 10, h: 3, basis } });
  const L = limitsIn([{ text: 'It must draw at most 500 mA' }, { text: 'It must fit in 50 x 40 x 20 mm' }]);
  it('a guess on the record can break a limit and never keep one', () => { for (const b of ['ai', 'assumption']) { expect(judgePart(L, one(b), false).map((j) => j.is), b).toEqual(['unknown', 'unknown']); expect(judgePart(limitsIn([{ text: 'It must draw at most 5 mA' }]), one(b), false).map((j) => j.is)).toEqual(['failed']); } expect(judgePart(L, one('user'), false).map((j) => j.is)).toEqual(['met', 'met']); });
  it('a part on no supply, or one that is not chosen, leaves the sum open and is named', () => { const look = (id: string | undefined) => (id === 'lim-x' ? one('user') : undefined); const rail = { id: 'r', name: '5V', volts: 5, maxMa: 1000, basis: 'user', source: 'external', conversion: 'none' }; const p = (ref: string, x: object) => ({ ref, name: ref, role: '', qty: 1, basis: 'user', status: 'accepted', currentBasis: 'unknown', costBasis: 'unknown', x: 0, y: 0, componentId: 'lim-x', ...x }); const ask = (...parts: object[]) => judge(L.slice(0, 1), { ...design({ parts: [] }), parts, rails: [rail] } as never, look as never, new Set())[0]!; expect(ask(p('U1', { railId: 'r' })).is).toBe('met'); for (const x of [p('U2', {}), p('U2', { componentId: null })]) { const j = ask(p('U1', { railId: 'r' }), x); expect(j.is).toBe('unknown'); expect(j.why).toContain('U2'); } });
});
