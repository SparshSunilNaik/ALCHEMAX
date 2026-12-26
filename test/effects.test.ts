import { describe, expect, it } from 'vitest';
import { effects, headline } from '../src/core/effects.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { olderThan } from '../src/core/replace.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const setup = () => { const e = engine(); const s = e.store; const p = s.createProject(ProjectDoc.parse(cyberdeck(s.parts())), { origin: 'starter' }); return { e, s, p, doc: () => structuredClone(p.doc), look: s.lookup }; };

describe('What an edit does to the results', () => {
  it('says nothing about an edit that changes no result', () => { const { doc, look } = setup(); const b = doc(); b.summary = 'Other words'; const r = effects(doc(), b, look); expect(r.list).toEqual([]); expect(headline(r)).toBeNull(); expect(r.same).toContain('Cost of the parts list'); });
  it('names the rail that moved, by how much and because of which value', () => {
    const { doc, look } = setup(); const b = doc(); const d1 = b.parts.find((p) => p.ref === 'U1')!; d1.typMa = 3000; d1.peakMa = 9000; d1.currentBasis = 'user'; const r = effects(doc(), b, look); const x = r.list.find((e) => e.area === 'power')!;
    expect(x).toMatchObject({ title: 'Load on 5.1 V main', tone: 'worse', refs: ['U1'] }); expect(x.inputs).toHaveLength(1); expect(x.inputs[0]).toMatchObject({ basis: 'user', now: '3 A, peak 9 A' }); expect(headline(r)).toMatch(/^New error: 5\.1 V main is overloaded at peak\. \d+ more results? changed\.$/); expect(r.kept).toContainEqual({ title: 'Current of U1', value: '3000 mA' }); expect(r.same).toContain('Load on ESP32 3.3 V');
    expect(effects(b, doc(), look).list.find((e) => e.area === 'power')!.tone).toBe('better');
  });
  it('points at finished work that no longer matches, and leaves the tick to the owner', () => {
    const { doc, look } = setup(); const a = doc(); a.steps = [{ id: 'mount', title: 'Mount the board', detail: 'x', done: true, parts: ['U1'] }, { id: 'wire', title: 'Wire the display', detail: 'x', done: true, connections: ['w1'] }, { id: 'later', title: 'Later', detail: 'x', done: false, parts: ['U1'] }] as ProjectDoc['steps']; const b = structuredClone(a); b.parts.find((p) => p.ref === 'U1')!.componentId = 'raspberry-pi-zero-2-w'; b.connections = b.connections.filter((c) => c.id !== 'w1');
    const r = effects(a, b, look); expect(r.list.filter((e) => e.area === 'assembly').map((e) => e.title)).toEqual(['Mount the board', 'Wire the display']); expect(b.steps[0]!.done).toBe(true);
  });
  it('tells when a board no longer fits its enclosure and when the firmware lost its board', () => {
    const { doc, look } = setup(); const a = doc(); const b = doc(); b.enclosure!.inner.l = 40; if (a.firmware) b.parts = b.parts.filter((p) => p.componentId !== a.firmware!.board); const r = effects(a, b, look); expect(r.list.some((e) => e.id.startsWith('room:') && e.tone === 'worse')).toBe(true); expect(r.list.find((e) => e.id === 'outer')).toBeTruthy(); if (a.firmware) expect(r.list.some((e) => e.id === 'fw')).toBe(true);
  });
  it('knows whether a recorded check is still what the design gives', async () => {
    const { e, s, p } = setup(); await e.validate(p.id); await e.budget(p.id); const [bud, val] = [s.evidenceList(p.id).find((x) => x.kind === 'power-budget')!, s.evidenceList(p.id).find((x) => x.kind === 'validation')!]; const d = s.project(p.id).doc; expect([e.recheck(d, bud), e.recheck(d, val)]).toEqual(['same', 'same']); expect(olderThan(d, bud)).toBeNull();
    const n = structuredClone(d); n.parts.find((x) => x.ref === 'U1')!.typMa = 4000; n.parts.find((x) => x.ref === 'U1')!.peakMa = 9000; expect([e.recheck(n, bud), e.recheck(n, val)]).toEqual(['changed', 'changed']); n.summary = 'x'; expect(e.recheck({ ...d, summary: 'x' }, bud)).toBe('same'); expect(e.recheck(d, { kind: 'simulation', outputs: {} })).toBeNull();
  });
});
