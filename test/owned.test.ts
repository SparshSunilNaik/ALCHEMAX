import { describe, expect, it } from 'vitest';
import { blankOwned, csvRows, free, identify, needs, readList, standIns, toCsv } from '../src/core/owned.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { exportBundle } from '../src/server/bundle.ts';
import { engine } from './kit.ts';

const setup = () => { const e = engine(); const s = e.store; const p = s.createProject(ProjectDoc.parse(cyberdeck(s.parts())), { origin: 'starter' }); const rows = () => needs(s.project(p.id).doc, p.id, s.owned(), s.lookup); const row = (ref: string) => rows().find((r) => r.ref === ref)!; return { e, s, p, rows, row }; };
const pi5 = 'raspberry-pi-5-8gb';

describe('What the owner has', () => {
  it('never takes a part of a design for a part on the shelf', () => { const { rows, s } = setup(); expect(s.owned()).toEqual([]); expect(new Set(rows().map((r) => r.state))).toEqual(new Set(['missing'])); });
  it('asks which Raspberry Pi 3 it is instead of guessing', () => {
    const { s, p, row } = setup(); const m = identify('Raspberry Pi 3', s.parts()); expect(m).toMatchObject({ kind: 'which', family: { id: 'raspberry-pi-3' } }); expect(identify('Raspberry Pi 5 (8GB)', s.parts())).toMatchObject({ kind: 'exact', part: { id: pi5 } }); expect(identify('some odd thing', s.parts())).toEqual({ kind: 'none' });
    const x = s.addOwned({ ...blankOwned('Raspberry Pi 3'), family: 'raspberry-pi-3' }); const st = standIns(s.project(p.id).doc, s.owned(), s.parts(), s.lookup); expect(st).toEqual([{ ref: 'U1', name: expect.any(String), itemId: x.id, owned: 'Raspberry Pi 3', exact: false, report: null, options: ['Raspberry Pi 3 Model B', 'Raspberry Pi 3 Model B+', 'Raspberry Pi 3 Model A+'] }]);
    expect(row('U1').state).toBe('missing'); expect(() => s.allocate(x.id, p.id, 'U1', 1)).toThrow(/Settle which exact part/); expect(() => s.updateOwned(x.id, x.version, (d) => ({ ...d, componentId: pi5 }))).toThrow(/either known or not/);
  });
  it('links the entry once the documents of exactly this model are in the library', () => {
    const { s } = setup(); const b = s.addOwned(blankOwned('Raspberry Pi 3 Model B')); const plus = s.addOwned(blankOwned('Raspberry Pi 3 Model B+')); const open = s.addOwned({ ...blankOwned('Raspberry Pi 3'), family: 'raspberry-pi-3' }); const like = s.lookup('raspberry-pi-zero-2-w')!; s.saveUserPart({ ...like, id: 'pi-3b', name: 'Raspberry Pi 3 Model B', mpn: 'Raspberry Pi 3 Model B' });
    expect(s.ownedItem(b.id).doc.componentId).toBe('pi-3b'); expect(s.ownedItem(plus.id).doc.componentId).toBeUndefined(); expect(s.ownedItem(open.id).doc.componentId).toBeUndefined(); expect(s.ownedLog(b.id)[0]).toMatchObject({ action: 'edited', note: 'Linked to Raspberry Pi 3 Model B in the library' });
  });
  it('sets pieces aside, keeps count, and frees them again', () => {
    const { s, p, row } = setup(); const x = s.addOwned({ ...blankOwned('Raspberry Pi 5'), componentId: pi5, place: 'Drawer 2' }); expect(row('U1')).toMatchObject({ state: 'have', why: expect.stringContaining('Drawer 2') }); expect(row('U1').why).toContain('Nobody has tested it');
    const before = JSON.stringify(s.project(p.id)); const y = s.allocate(x.id, p.id, 'U1', 1); expect(free(y.doc)).toBe(0); expect(row('U1').state).toBe('reserved'); expect(JSON.stringify(s.project(p.id))).toBe(before);
    expect(() => s.allocate(x.id, p.id, 'U1', 2)).toThrow('Only 1 is free.'); expect(() => s.allocate(x.id, p.id, 'U2', 1)).toThrow(/Replace it in the design first/); expect(() => s.allocate(x.id, p.id, 'U99', 1)).toThrow(/no part U99/); expect(() => s.updateOwned(x.id, null, (d) => ({ ...d, quantity: 0 }))).toThrow(/set aside for projects/); expect(() => s.removeOwned(x.id, y.version)).toThrow(/Free it first/);
    s.updateOwned(x.id, null, (d) => ({ ...d, condition: 'broken' })); expect(row('U1')).toMatchObject({ state: 'missing', why: expect.stringContaining('broken') }); const z = s.allocate(x.id, p.id, 'U1', 0); s.removeOwned(x.id, z.version); expect(s.owned()).toEqual([]); expect(s.ownedLog(x.id).map((l) => l.action)).toEqual(['removed', 'released', 'edited', 'allocated', 'added']);
  });
  it('tells when the design moved on, counts pieces only once, and frees them when a project goes', () => {
    const { s, p, rows, row } = setup(); const x = s.addOwned({ ...blankOwned('Raspberry Pi 5'), componentId: pi5 }); s.allocate(x.id, p.id, 'U1', 1); s.updateDoc(p.id, null, (d) => ({ ...d, parts: d.parts.map((q) => (q.ref === 'U1' ? { ...q, componentId: 'raspberry-pi-zero-2-w' } : q)) })); expect(row('U1').state).toBe('other');
    const sw = s.project(p.id).doc.parts.find((q) => q.ref === 'SW1')!; s.addOwned({ ...blankOwned('Key'), componentId: sw.componentId! }); expect(rows().filter((r) => ['SW1', 'SW2'].includes(r.ref)).map((r) => r.state)).toEqual(['have', 'missing']);
    s.setArchived(p.id, true); s.deleteProject(p.id); expect(s.ownedItem(x.id).doc.uses).toEqual([]);
  });
  it('offers an owned part in place of another one, best first, and shows what it would break', () => { const { s, p } = setup(); s.addOwned({ ...blankOwned('Zero'), componentId: 'raspberry-pi-zero-2-w' }); const r = standIns(s.project(p.id).doc, s.owned(), s.parts(), s.lookup); expect(r).toMatchObject([{ ref: 'U1', exact: true, report: { id: 'raspberry-pi-zero-2-w' } }]); expect(r[0]!.report!.bad.length).toBeGreaterThan(0); });
  it('is not part of an exported project', () => { const { s, p } = setup(); s.addOwned({ ...blankOwned('Secret stash'), componentId: pi5, note: 'under the bed' }); expect(JSON.stringify(exportBundle(s, p.id, '1'))).not.toContain('under the bed'); });
});
describe('Lists from a file', () => {
  it('reads a spreadsheet, links exact names only, and reports what it could not read', () => {
    const { s } = setup(); const r = readList('Name;Qty;Condition;Place;Price;Currency;Date\r\n"Raspberry Pi 5 (8GB)";1;new;"Box; blue";80;eur;2025-02-01\r\nRaspberry Pi 3;1;;;;;\r\nMystery;x\r\n;3\r\nSome wire;12;;;;;last week\r\n', s.parts());
    expect(r.items.map((i) => [i.doc.name, i.doc.quantity, i.doc.componentId ?? i.doc.family ?? null])).toEqual([['Raspberry Pi 5 (8GB)', 1, pi5], ['Raspberry Pi 3', 1, 'raspberry-pi-3'], ['Some wire', 12, null]]); expect(r.items[0]!.doc).toMatchObject({ condition: 'new', place: 'Box; blue', bought: { price: 80, currency: 'EUR', on: '2025-02-01' } }); expect(r.problems).toHaveLength(3);
  });
  it('writes and reads its own files without loss, and disarms formulas', () => {
    const { s } = setup(); s.addOwned({ ...blankOwned('=HYPERLINK("x")'), quantity: 3, condition: 'works', atHand: false, place: 'a "b", c', note: 'line one\nline two' }); const csv = toCsv(s.owned(), s.lookup); expect(csv).toContain(`"'=HYPERLINK(""x"")"`); const r = readList(csv, s.parts()); expect(r.problems).toEqual([]); expect(r.items[0]!.doc).toEqual({ ...s.owned()[0]!.doc });
    const j = readList(JSON.stringify({ items: s.owned().map((o) => ({ ...o.doc, uses: [{ projectId: 'x', ref: 'U1', quantity: 1, since: '' }] })) }), s.parts()); expect(j.items[0]!.doc.uses).toEqual([]);
  });
  it('says what is wrong with other files', () => { for (const t of ['', '{', '{"a":1}', 'foo,bar\n1,2']) expect(readList(t, []).problems.length, t).toBeGreaterThan(0); expect(csvRows('a,"b\nc",d\n\n1,2')).toEqual([['a', 'b\nc', 'd'], ['1', '2']]); expect(readList(`name\n${'x\n'.repeat(3000)}`, []).items.length).toBeLessThanOrEqual(1000); });
});
