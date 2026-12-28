import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { checkOnce, everyFinding, runChecks } from '../src/core/checks.ts';
import { diffFindings } from '../src/core/diff.ts';
import { electrical, sound } from '../src/core/electrical.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { previewItems, type ProposalItem } from '../src/core/proposal.ts';
import { judge, stops } from '../src/core/verdict.ts';
import { design, lookup, PARTS } from './kit.ts';

// Designs that are far larger than anybody draws. The reviews of 1.3 found each of them: the program stood still, or the list was cut where something was decided. They take the longest, so they have a file of their own and run beside the others.
const SRC = 'https://example.com/made-up.pdf'; const V = (o: object) => ({ ...o, basis: 'verified', src: SRC }); const pin = (name: string, role: string, x: object = {}) => ({ name, role, ...x }); const had = PARTS.length;
const add = (id: string, family: string, x: object) => { PARTS.push(CatalogPart.parse({ id, family, name: id, manufacturer: 'T', mpn: id, summary: 's', confidence: 'partial', pinsBasis: 'verified', pinsSrc: SRC, ...x })); };
const two = (id: string, name: string, ratings: object = {}, family = 'passive', pins = ['1', '2']) => add(id, family, { name, ratings, pins: pins.map((p) => pin(p, 'passive')) });
const item = (op: object, id = 'a') => ({ id, op }) as ProposalItem; const NOW = '2026-01-01T00:00:00Z';
beforeAll(() => {
  add('v5', 'power', { ratings: { outputMaxMa: V({ max: 1000 }) }, pins: [pin('OUT', 'power-out', { volts: 5 }), pin('GND', 'ground')] }); two('fuse', 'Fuse 1 A'); two('button', 'Button', {}, 'button'); two('r10', 'Resistor 10 ohm', { resistanceOhm: V({ typ: 10 }) });
  add('dev33', 'sensor', { ratings: { supplyV: V({ min: 3, max: 3.6 }), logicV: V({ typ: 3.3 }), ioMaxV: V({ max: 3.6 }), supplyMa: V({ typ: 5, max: 10 }) }, pins: [pin('VCC', 'power-in'), pin('GND', 'ground')] });
});
afterAll(() => { PARTS.splice(had); });

describe('a small file cannot keep the program busy', () => {
  const S = (ref: string, role: string, k: number, x: object) => ({ ref, name: ref, basis: 'user', pins: Array.from({ length: k }, (_, i) => ({ name: `P${i}`, role, fns: [], ...(role === 'power-out' ? { volts: 5 + Number(ref.slice(1)) / 10 + i / 100 } : {}), ...x })) });
  it('hundreds of supplies against hundreds of inputs', () => {
    const parts = [{ ref: 'F1', name: 'F1', basis: 'user', componentId: 'fuse' }, ...Array.from({ length: 99 }, (_, i) => S(`J${i + 1}`, 'power-out', 5, {})), ...Array.from({ length: 99 }, (_, i) => S(`S${i + 1}`, 'signal', 5, { dir: 'in', maxV: 3 }))]; let n = 0;
    const connections = parts.slice(1).flatMap((p) => Array.from({ length: 5 }, (_, i) => ({ id: `c${n++}`, from: { ref: 'F1', pin: p.ref[0] === 'J' ? '1' : '2' }, to: { ref: p.ref, pin: `P${i}` }, signal: 'other', basis: 'user' }))); const d = ProjectDoc.parse({ ...emptyDoc('x'), parts, connections });
    const t0 = performance.now(); const r = runChecks(d, lookup); const m = electrical(d, lookup); const text = JSON.stringify(m).length; expect(performance.now() - t0).toBeLessThan(8000); expect(r.findings.length).toBeLessThan(800); expect(text).toBeLessThan(20_000_000); expect(sound(m)).toEqual([]);
    expect(r.findings.some((f) => /more problems of this kind|more of the same kind/.test(f.title))).toBe(true); /* What is only counted still speaks against its wires. */ expect([...judge(d, lookup, r).values()].every((v) => v.kind === 'incompatible')).toBe(true);
  });
});

describe('a long list of findings', () => {
  /* X1 takes 3.3 V. The second design puts it on the rail with 12 V, among hundreds of other mistakes. */
  const make = (rail: string) => { const p: string[] = []; const w: string[] = []; for (let i = 1; i <= 26; i++) { p.push(`A${i}=mcu5`, `B${i}=mcu3`); w.push(`A1.D1-B${i}.IO3:gpio`); if (i > 1) w.push(`A1.D1-A${i}.D1:gpio`); } for (let i = 1; i <= 125; i++) p.push(`C${i}=dev33@r12`); return design({ parts: [...p, `X1=mcu3@${rail}`, 'X2=mcu3@r3'], wires: [...w, 'X1.GND-X2.GND:ground', 'X1.IO1-X2.IO1:gpio'], rails: [{ id: 'r3', name: '3.3 V bench supply', volts: 3.3, maxMa: 5000 }, { id: 'r12', name: '12 V', volts: 12, maxMa: 5000 }] }); };
  it('is shortened where it is shown, and whole where something is decided', () => {
    const [good, bad] = [make('r3'), make('r12')]; const r = runChecks(bad, lookup); expect(everyFinding(r).length).toBeGreaterThan(600); expect(r.findings.length).toBeLessThanOrEqual(620); expect(r.findings.some((f) => /more of the same kind/.test(f.title))).toBe(true);
    expect(stops(good, bad, lookup).some((x) => x.refs.includes('X1'))).toBe(true); expect(diffFindings(everyFinding(runChecks(good, lookup)), everyFinding(r)).added.some((f) => f.severity === 'error' && f.refs.includes('X1'))).toBe(true);
    const wire = bad.connections.find((c) => c.from.ref === 'X1' && c.signal === 'gpio')!; const v = judge(bad, lookup, r).get(wire.id)!; expect(v.kind).toBe('incompatible'); expect(v.findings.every((f) => r.findings.includes(f))).toBe(true); expect(sound(electrical(bad, lookup))).toEqual([]);
  });
});

describe('more wires on one part than anybody draws', () => {
  it.each(['button', 'r10'])('a thousand on one %s', (id) => { const d = ProjectDoc.parse({ ...emptyDoc('x'), parts: [{ ref: 'S1', name: 'S1', basis: 'user', componentId: id }], connections: Array.from({ length: 1000 }, (_, i) => ({ id: `c${i}`, from: { ref: 'S1', pin: `a${i}` }, to: { ref: 'S1', pin: `b${i}` }, signal: 'other', basis: 'user' })) }); /* Another program can keep the computer busy for a moment. The best of three tries counts, and the limit stays. */ let m: ReturnType<typeof electrical> | undefined; let best = Infinity; for (let n = 0; n < 3 && best >= 8000; n++) { const t0 = performance.now(); m = electrical(d, lookup); best = performance.now() - t0; } if (!m) throw new Error('nothing was calculated'); expect(best).toBeLessThan(8000); expect(sound(m)).toEqual([]); expect([...judge(d, lookup).values()].some((v) => v.kind === 'clear')).toBe(false); });
});

describe('a long chain with many outputs', () => {
  it('is checked and previewed in time', () => {
    { add('drv', 'esp32-board', { ratings: { logicV: V({ typ: 5 }), ioMaxV: V({ max: 3.3 }) }, pins: Array.from({ length: 40 }, (_, i) => pin(`P${i}`, 'signal', { dir: 'io', fns: ['gpio'] })) }); two('w100x', 'Resistor 100 ohm', { resistanceOhm: V({ typ: 100 }) }); }
    const N = 110; const wires: string[] = []; for (let i = 0; i < N; i++) { const node = `R${i + 1}.1`; if (i) wires.push(`R${i}.2-${node}:gpio`); for (let k = 0; k < 4; k++) { const n = i * 4 + k; wires.push(`${node}-U${(n % 60) + 1}.P${Math.floor(n / 60)}:gpio`); } }
    const d = design({ parts: [...Array.from({ length: N }, (_, i) => `R${i + 1}=w100x`), ...Array.from({ length: 60 }, (_, i) => `U${i + 1}=drv`)], wires }); const t = performance.now(); const p = checkOnce(() => previewItems(d, [item({ op: 'connection.remove', id: d.connections[1]!.id })], lookup, 'user', NOW)); expect(p.results[0]!.ok).toBe(true); expect(performance.now() - t).toBeLessThan(20_000);
    const r = runChecks(d, lookup); const said = new Set(everyFinding(r).filter((x) => x.severity === 'error').flatMap((x) => x.connections)); expect(d.connections.filter((c) => !said.has(c.id)).length, 'every wire is still named').toBe(0);
  }, 60_000);
  it('one check for the same design, and a fresh one afterwards', () => { const d = design({ parts: ['P1=v5'] }); checkOnce(() => { expect(runChecks(d, lookup)).toBe(runChecks(structuredClone(d), lookup)); d.parts[0]!.role = 'other'; }); expect(runChecks(d, lookup)).not.toBe(runChecks(d, lookup)); });
});
