// A part that is assigned to the supply of a battery, without a wire. Found by the review after 1.3.0-dev.2: a guessed or missing full voltage let the check pass, and the empty battery was not looked at.
import { describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';

const SRC = 'https://example.com/datasheet.pdf'; const G = { name: 'GND', role: 'ground' };
const part = (id: string, family: string, name: string, pins: object[], ratings: object) => CatalogPart.parse({ id, family, name, manufacturer: 'Test', mpn: id, summary: 'A part made up for tests', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, pins, ratings });
function found(out: object | null, load: { min: number; max: number }) {
  const lib = [part('bat', 'power', 'LiPo cell', [{ name: 'V+', role: 'power-out' }, G], out ? { outputV: out } : {}), part('ld', 'sensor', 'Load', [{ name: 'VCC', role: 'power-in' }, G], { supplyV: { ...load, basis: 'verified', src: SRC } })];
  const d = ProjectDoc.parse({ ...emptyDoc('x'), rails: [{ id: 'vb', name: 'Battery', volts: 3.7, source: 'external', partRef: 'B1', basis: 'user' }], parts: [{ ref: 'B1', name: 'LiPo cell', componentId: 'bat', basis: 'user' }, { ref: 'U1', name: 'Load', componentId: 'ld', railId: 'vb', basis: 'user' }] });
  return runChecks(d, (id) => lib.find((p) => p.id === id)).findings.filter((f) => f.rule === 'supply.range' && f.refs.includes('U1')).map((f) => f.severity).sort();
}
const V = (o: object) => ({ ...o, basis: 'verified', src: SRC });
describe('a part on the supply of a battery, without a wire', () => {
  it.each([
    ['a full voltage that is only a guess', { min: 3, typ: 3.7, max: 3.9, basis: 'assumption' }],
    ['a full voltage that an AI suggested', { min: 3, typ: 3.7, max: 3.9, basis: 'ai' }],
    ['no full voltage on record', V({ typ: 3.7 })],
    ['a voltage of unknown origin', { typ: 3.7, max: 3.9, basis: 'unknown' }],
    ['nothing on record at all', null],
  ])('%s does not let the check pass', (_n, out) => { expect(found(out, { min: 2.5, max: 4.0 })).toContain('unknown'); });
  it('a documented full voltage above the limit of the part is an error', () => { expect(found(V({ min: 3, typ: 3.7, max: 4.2 }), { min: 2.5, max: 4.0 })).toEqual(['error']); });
  it('the empty battery is held against the lowest voltage of the part', () => { expect(found(V({ min: 3, typ: 3.7, max: 4.2 }), { min: 3.3, max: 5 })).toEqual(['warning']); });
  it('a documented battery inside the range of the part passes', () => { expect(found(V({ min: 3, typ: 3.7, max: 4.2 }), { min: 2.5, max: 5 })).toEqual([]); });
});
