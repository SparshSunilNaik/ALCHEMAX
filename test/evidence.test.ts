import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogPart } from '../src/core/catalog.ts';
import { byHand, elsewhere, quoteIn, standing, stateOf, STATES, STEPS, worth, type State } from '../src/core/evidence.ts';
import type { Fact } from '../src/core/extract.ts';
import { Dossier, editDossier, toPart, type DossierEdit } from '../src/core/research.ts';

const AT = '2026-12-28T10:00:00.000Z'; const sha = (c: string) => c.repeat(64);
const doc = (id: string, origin: string, url: string | null, c: string) => ({ id, title: `Document ${id}`, ...(url ? { url } : {}), kind: 'page', origin, sha256: sha(c), bytes: 10, pages: null, retrieved: AT, scope: 'single' });
const fact = (id: string, docId: string, origin: string, x: object = {}) => ({ id, key: 'supplyV', min: 3, max: 3.6, unit: 'V', original: 'Supply voltage | 3.0 | 3.6 | V', conditions: '', where: 'Page 4', docId, origin, method: 'table', status: 'unreviewed', retrieved: AT, ...x });
const make = (facts: object[], docs = [doc('d1', 'maker', 'https://acme.example/x', 'a'), doc('d2', 'seller', 'https://shop.example/x', 'b'), doc('d3', 'seller', 'https://other.example/x', 'c')]) => Dossier.parse({ query: 'QX1', identity: { name: 'QX1', manufacturer: 'Acme', mpn: 'QX1-A', variant: 'QFN', boardRevision: '1', family: 'sensor', confirmed: true }, documents: docs, facts });
const f = (d: Dossier, id: string) => d.facts.find((x) => x.id === id) as Fact; const at = (d: Dossier, id: string) => stateOf(d, f(d, id));

describe('how far a value has come', () => {
  it('names every state from the review alone', () => {
    const d = make([fact('a', 'd1', 'maker'), fact('b', 'd1', 'maker', { key: 'supplyMa', min: undefined, max: undefined, text: '5 or 10 mA', unit: 'mA', original: '5 or 10 mA' }), fact('c', 'd1', 'maker', { key: 'logicV', original: '' }), fact('e', 'd1', 'maker', { key: 'tempC', status: 'approved' }), fact('g', 'd1', 'maker', { key: 'outputMaxMa', status: 'rejected' })]);
    expect(['a', 'b', 'c', 'e', 'g'].map((x) => at(d, x))).toEqual(['linked', 'candidate', 'parsed', 'reviewed', 'invalid']); expect(standing(d, 'forwardV')).toBe('unknown'); expect(standing(d, 'supplyV')).toBe('linked');
  });
  it('a second source counts only when it is another hand, and never as a review', () => {
    expect(at(make([fact('a', 'd1', 'maker'), fact('b', 'd2', 'seller')]), 'a')).toBe('checked'); /* Two shops copy from each other. */ expect(at(make([fact('a', 'd2', 'seller'), fact('b', 'd3', 'seller')]), 'a')).toBe('linked');
    /* What the owner typed is no second source, and neither is the same file under another address. */ expect(at(make([fact('a', 'd1', 'maker'), fact('b', 'd2', 'you', { method: 'by-hand', status: 'approved' })]), 'a')).toBe('linked'); expect(at(make([fact('a', 'd1', 'maker'), fact('b', 'd2', 'seller')], [doc('d1', 'maker', 'https://acme.example/x', 'a'), doc('d2', 'seller', 'https://shop.example/x', 'a')]), 'a')).toBe('linked');
    expect(toPart(make([fact('a', 'd1', 'maker'), fact('b', 'd2', 'seller')]), 'qx1', 'rs', AT, () => undefined).ratings.supplyV).toBeUndefined();
  });
  it('a contradiction comes before a review, and both statements stay', () => { const d = make([fact('a', 'd1', 'maker', { status: 'approved' }), fact('b', 'd2', 'seller', { max: 5.5 })]); expect([at(d, 'a'), at(d, 'b'), standing(d, 'supplyV')]).toEqual(['conflicting', 'conflicting', 'conflicting']); });
  it('every change of a state is a step from the table, and only the owner gets anything reviewed', () => {
    let seed = 7; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n; const known = new Set(STEPS.map((s) => `${s.from}>${s.to}`)); let steps = 0;
    for (let run = 0; run < 300; run++) {
      let d = make([fact('a', 'd1', 'maker'), fact('b', 'd2', 'seller', rnd(2) ? {} : { max: 5.5 }), fact('c', 'd1', 'maker', { key: 'supplyMa', min: undefined, max: undefined, text: 'see note 3', unit: 'mA', original: 'see note 3' }), fact('e', 'd3', 'seller', { key: 'tempC', min: -40, max: 85, unit: '°C' })]);
      for (let i = 0; i < 6; i++) {
        const id = ['a', 'b', 'c', 'e'][rnd(4)]!; const e: DossierEdit = [{ decide: { [id]: 'approved' as const } }, { decide: { [id]: 'rejected' as const } }, { decide: { [id]: 'unreviewed' as const } }, { edit: { id, min: 1, max: 2 } }, { identity: { ...d.identity, variant: `V${rnd(3)}` } }, { origin: { docId: 'd1', origin: 'third-party' as const } }][rnd(6)]!;
        let n: Dossier; try { n = editDossier(d, e, () => undefined, AT); } catch { continue; } for (const x of d.facts) { const [from, to] = [at(d, x.id), at(n, x.id)]; if (from !== to) { steps++; expect(known.has(`${from}>${to}`), `${from} > ${to} by ${JSON.stringify(e)}`).toBe(true); } } d = n;
      }
    }
    expect(steps).toBeGreaterThan(200); expect(STEPS.filter((s) => s.to === 'reviewed').every((s) => s.by === 'owner')).toBe(true); expect(STEPS.some((s) => s.by === 'program')).toBe(false); expect(new Set(STEPS.flatMap((s) => [s.from, s.to]))).toEqual(new Set((Object.keys(STATES) as State[]).filter((s) => s !== 'source')));
  });
});
describe('what a value is worth', () => {
  it('"verified" is the maker, at an address, unchanged', () => {
    const web = { origin: 'maker', url: 'https://acme.example/x' }; expect(worth({ origin: 'maker' }, web)).toBe('verified'); expect(worth({ origin: 'maker' }, { origin: 'maker' })).toBe('user'); expect(worth({ origin: 'maker' }, { ...web, origin: 'seller' })).not.toBe('verified'); expect(worth({ origin: 'seller' }, { origin: 'seller', url: web.url })).toBe('reported');
    for (const x of [{ status: 'corrected' }, { own: true }, { method: 'by-hand' }]) expect(worth({ origin: 'maker', ...x }, web)).toBe('user');
  });
  it('is decided in two files and nowhere else', () => { const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(join(d, x.name)) : [join(d, x.name)])); const src = files(join(import.meta.dirname, '..', 'src')).filter((x) => /\.tsx?$/.test(x)); expect(src.filter((x) => /[?:=] 'verified'(?: as const)?(?: :|,| \})/.test(readFileSync(x, 'utf8').replace(/\/\*.*?\*\//g, ''))).map((x) => x.split('/').at(-1)).sort()).toEqual(['evidence.ts', 'research.ts']); });
});
describe('nobody gives a value more trust than it has', () => {
  const src = 'https://acme.example/x'; const base = { id: 'my-part', family: 'sensor', name: 'My part', manufacturer: 'Acme', mpn: 'X1', summary: '', confidence: 'official-docs', lastVerified: '2026-12-01', ratings: { supplyV: { min: 3, max: 3.6, basis: 'verified', src } }, pins: [{ name: 'VCC', role: 'power-in' }], pinsBasis: 'verified', pinsSrc: src, dims: { l: 1, w: 1, basis: 'calculated' }, traits: { processor: { text: 'X', basis: 'verified', src, from: { quote: 'X', where: 'p. 1', title: 'T', origin: 'maker', method: 'table', retrieved: AT } } } };
  it('a form can only say what the owner says', () => { const p = byHand(CatalogPart.parse(base), undefined); expect([p.ratings.supplyV!.basis, p.pinsBasis, p.dims!.basis, p.traits!.processor!.basis, p.traits!.processor!.from, p.confidence, p.lastVerified]).toEqual(['user', 'user', 'user', 'user', undefined, 'unverified', undefined]); expect(byHand(CatalogPart.parse({ ...base, ratings: { supplyV: { max: 3, basis: 'reported' } } }), undefined).ratings.supplyV!.basis).toBe('reported'); });
  it('what was verified before stays so only as long as it is the same', () => { const old = CatalogPart.parse(base); expect(byHand(old, old)).toEqual(old); const n = byHand(CatalogPart.parse({ ...base, ratings: { supplyV: { min: 3, max: 5.5, basis: 'verified', src } } }), old); expect(n.ratings.supplyV!.basis).toBe('user'); expect(n.pinsBasis).toBe('verified'); expect(n.confidence).toBe('unverified'); });
  it('words count as a quote only when they stand in the document', () => { const b = [{ text: 'Supply  voltage | 3.0 | 3.6 | V', where: 'Page 4' }, { text: 'Temperature −40 °C', where: 'Page 5' }]; expect(quoteIn(b, 'supply voltage | 3.0')).toBe('Page 4'); expect(quoteIn(b, 'Temperature -40 °C')).toBe('Page 5'); expect(quoteIn(b, 'Supply voltage | 5.0')).toBeNull(); expect(quoteIn(b, ' ')).toBeNull(); });
});
describe('another version is another part', () => {
  it('takes approvals back, and keeps the word of the owner', () => {
    let d = make([fact('a', 'd1', 'maker', { status: 'approved' }), fact('e', 'd1', 'maker', { key: 'tempC', min: -40, max: 85, unit: '°C' })]); d = editDossier(d, { edit: { id: 'e', min: -20, max: 60 } }, () => undefined, AT); d = { ...d, pins: { list: [], basis: 'verified', note: '', from: { quote: 'x', where: 'y', title: 'z', origin: 'maker', method: 'table', retrieved: AT } } } as Dossier;
    const n = editDossier(d, { identity: { ...d.identity, variant: 'SOIC', confirmed: true } }, () => undefined, AT); expect([f(n, 'a').status, f(n, 'e').status, n.pins]).toEqual(['unreviewed', 'corrected', null]); expect(n.log.at(-1)!.says).toMatch(/version changed, so 1 approved statement waits/);
    /* Spelling is no other part. A version that nobody knew before is one: what was approved, was approved without it. */ expect(editDossier(d, { identity: { ...d.identity, variant: 'qfn ' } }, () => undefined, AT).facts[0]!.status).toBe('approved'); expect(elsewhere({ ...d.identity, variant: '' }, { ...d.identity, variant: 'SOIC' })).toBe('version'); expect(elsewhere(d.identity, { ...d.identity, boardRevision: '2' })).toBe('board revision');
  });
});
