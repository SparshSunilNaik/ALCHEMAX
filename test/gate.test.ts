import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WAYS, type Way } from '../src/core/gate.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import { exportBundle, importBundle } from '../src/server/bundle.ts';
import { UserError } from '../src/server/files.ts';
import { engine } from './kit.ts';

/** A made-up 12 V supply and a board that takes 3.0 to 3.6 V. The wire between them is what nobody may bring in unseen. */
const PSU = { id: 'gate-psu', family: 'power', name: 'Gate supply', manufacturer: 'Test', mpn: 'GP-12', summary: 'Made up', confidence: 'partial', pinsBasis: 'user', pins: [{ name: 'OUT', role: 'power-out' }, { name: 'GND', role: 'ground' }], ratings: { outputV: { typ: 12, basis: 'user' }, outputMaxMa: { max: 1000, basis: 'user' } } };
const MCU = { id: 'gate-mcu', family: 'sensor', name: 'Gate board', manufacturer: 'Test', mpn: 'GB-3', summary: 'Made up', confidence: 'partial', pinsBasis: 'user', pins: [{ name: 'VCC', role: 'power-in' }, { name: 'GND', role: 'ground' }], ratings: { supplyV: { min: 3, max: 3.6, basis: 'user' } } };
const wire = (id: string, a: string, b: string, signal: 'power' | 'ground') => ({ id, from: { ref: 'PS1', pin: a }, to: { ref: 'U1', pin: b }, signal, basis: 'user' as const });
const BAD = wire('w1', 'OUT', 'VCC', 'power'); const GND = wire('w2', 'GND', 'GND', 'ground');
function setup() {
  const e = engine(); const s = e.store; s.saveUserPart(PSU); s.saveUserPart(MCU);
  const doc = ProjectDoc.parse({ ...emptyDoc('Gate'), rails: [{ id: 'v12', name: '12 V', volts: 12, basis: 'user', partRef: 'PS1' }], parts: [{ ref: 'PS1', name: 'Gate supply', componentId: 'gate-psu', basis: 'user' }, { ref: 'U1', name: 'Gate board', componentId: 'gate-mcu', railId: 'v12', basis: 'user' }] });
  /* The part already sits on the wrong supply here, so what follows is about the wire alone. */ const p = s.createProject({ ...doc, parts: doc.parts.map(({ railId: _r, ...x }) => x) }, { origin: 'test' }); return { e, s, id: p.id };
}
const add = (d: ProjectDoc) => ({ ...d, connections: [...d.connections, GND, BAD] as ProjectDoc['connections'] });
const caught = (f: () => unknown): UserError => { try { f(); } catch (e) { return e as UserError; } throw new Error('It went through'); };

describe('every way into a design runs the same checks', () => {
  it('by hand: it is refused until it was read, and then it is written down that it was', () => {
    const { s, id } = setup(); const v = s.project(id).version; const no = caught(() => s.updateDoc(id, null, add)); expect(no.message).toMatch(/confirmed incompatibility/); const keys = (no.data!.stops as { key: string }[]).map((x) => x.key); expect(keys.length).toBeGreaterThan(0); expect(s.project(id).version).toBe(v);
    expect(caught(() => s.updateDoc(id, null, add, 'owner', { seen: ['something else'] })).status).toBe(409); s.updateDoc(id, null, add, 'owner', { seen: keys }); expect(s.project(id).doc.connections).toHaveLength(2); expect(s.events({ projectId: id, type: 'design.clash' })[0]!.payload).toMatchObject({ way: 'edit' });
    /* What stands there already is not asked about again. */ s.updateDoc(id, null, (d) => ({ ...d, summary: 'Another text' })); s.updateDoc(id, null, (d) => ({ ...d, parts: d.parts.map((p) => ({ ...p, x: p.x + 5 })) })); expect(s.events({ projectId: id, type: 'design.clash' })).toHaveLength(1);
  });
  it('a fact that was found out is stored without a question, and what follows from it is said', () => {
    const { s, id } = setup(); s.updateDoc(id, null, (d) => ({ ...d, rails: d.rails.map((r) => ({ ...r, volts: 3.3, maxMa: 500 })), parts: d.parts.map((p) => (p.ref === 'U1' ? { ...p, railId: 'v12', typMa: 100, peakMa: 200, currentBasis: 'user' as const } : p)) })); s.updateDoc(id, null, (d) => ({ ...d, rails: d.rails.map((r) => ({ ...r, maxMa: 50 })) })); expect(s.project(id).doc.rails[0]!.maxMa).toBe(50); expect(s.events({ projectId: id, type: 'design.clash' })[0]!.payload).toMatchObject({ way: 'edit', titles: [expect.stringMatching(/overloaded/)] });
    /* The voltage is a decision. */ expect(caught(() => s.updateDoc(id, null, (d) => ({ ...d, rails: d.rails.map((r) => ({ ...r, volts: 12 })) }))).status).toBe(409);
  });
  it.each(['mcp', 'model', 'system'] as const)('%s: it is refused, and no list of read problems helps', (actor) => {
    const { s, id } = setup(); const keys = (caught(() => s.updateDoc(id, null, add)).data!.stops as { key: string }[]).map((x) => x.key); expect(caught(() => s.updateDoc(id, null, add, actor, { seen: keys, way: 'restore' })).message).toMatch(actor === 'system' ? /Nothing was changed/ : /Hand it in as a proposal/); expect(s.project(id).doc.connections).toHaveLength(0);
  });
  it('through the tool of a program: refused, while a wire that fits goes in as a suggestion', async () => {
    const { e, s, id } = setup(); s.setSetting('mcp.write', 'on'); const t = MCP_TOOLS.find((x) => x.name === 'wiring_connect')!; const call = async (from: string, to: string, signal: string) => (t.run as (...a: unknown[]) => unknown)(e, { project: id, from: { ref: 'PS1', pin: from }, to: { ref: 'U1', pin: to }, signal }, {});
    await call('GND', 'GND', 'ground'); expect(s.project(id).doc.connections[0]).toMatchObject({ basis: 'ai', status: 'provisional' }); await expect(call('OUT', 'VCC', 'power')).rejects.toThrow(/Hand it in as a proposal/); expect(s.project(id).doc.connections).toHaveLength(1);
  });
  it('by going back: undo and an old revision bring it in, and say so', () => {
    const { s, id } = setup(); const keys = (caught(() => s.updateDoc(id, null, add)).data!.stops as { key: string }[]).map((x) => x.key); s.updateDoc(id, null, add, 'owner', { seen: keys }); const rev = s.createRevision(id, 'With the wire'); s.updateDoc(id, null, (d) => ({ ...d, connections: [] }));
    s.undo(id, null); expect(s.project(id).doc.connections).toHaveLength(2); expect(s.events({ projectId: id, type: 'design.clash' })[0]!.payload).toMatchObject({ way: 'undo' }); s.updateDoc(id, null, (d) => ({ ...d, connections: [] })); s.restoreRevision(id, rev); expect(s.events({ projectId: id, type: 'design.clash' })[0]!.payload).toMatchObject({ way: 'restore' });
  });
  it('from a file: it comes in untrusted, unreviewed and with the problem named', () => {
    const { s, id } = setup(); const keys = (caught(() => s.updateDoc(id, null, add)).data!.stops as { key: string }[]).map((x) => x.key); s.updateDoc(id, null, add, 'owner', { seen: keys }); const p = importBundle(s, JSON.parse(JSON.stringify(exportBundle(s, id, 'test')))); expect(p.trusted).toBe(false); expect(p.doc.connections.every((c) => c.status === 'provisional' && c.basis === 'reported')).toBe(true); expect(s.events({ projectId: p.id, type: 'design.clash' })).toHaveLength(1);
  });
  it('a check cannot come in ticked with evidence that does not carry it, on any way', () => {
    const { s, id } = setup(); const lie = { id: 'k1', text: 'Measure it', method: 'measurement' as const, status: 'pass' as const, evidenceId: 'ev_nothing' };
    /* A saved design never passes a check. */ s.updateDoc(id, null, (d) => ({ ...d, checks: [lie] })); expect(s.project(id).doc.checks[0]).toEqual({ id: 'k1', text: 'Measure it', method: 'measurement', status: 'pending' }); expect(caught(() => s.tickCheck(id, 'k1', s.shown(s.project(id)).k1!, 'ev_nothing')).message).toMatch(/does not exist/); expect(s.createProject({ ...emptyDoc('Copy'), checks: [lie] }, { origin: 'test' }).doc.checks[0]).toEqual({ id: 'k1', text: 'Measure it', method: 'measurement', status: 'pending' });
    s.db.run('INSERT INTO revisions(id,project_id,number,label,note,stage,doc,created) VALUES(?,?,?,?,?,?,?,?)', 'rev_x', id, 90, 'x', '', 'idea', JSON.stringify({ ...s.project(id).doc, checks: [lie] }), new Date().toISOString()); s.restoreRevision(id, 90); expect(s.project(id).doc.checks[0]!.status).toBe('pending');
  });
});
describe('nothing goes past the door', () => {
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(d, f.name)) : /\.ts$/.test(f.name) ? [join(d, f.name)] : [])); const src = files(join(import.meta.dirname, '..', 'src')).map((f) => [f.split('/src/')[1]!, readFileSync(f, 'utf8')] as const); const places = (re: RegExp) => src.flatMap(([f, t]) => [...t.matchAll(re)].map(() => f));
  it('one place changes a stored design, and one place makes a new one', () => { expect(places(/UPDATE projects SET[^'"`]*\bdoc\s*=/g)).toEqual(['server/store.ts']); expect(places(/INSERT INTO projects\(/g)).toEqual(['server/store.ts']); expect(places(/INSERT INTO revisions\(/g)).toEqual(['server/store.ts', 'server/store.ts']); });
  it('only the store calls the door, and always with the evidence check', () => { expect(places(/\bpass\(before, next, way/g)).toEqual(['server/store.ts']); expect(src.filter(([, t]) => /from '[./]*(?:core\/)?gate\.ts'/.test(t)).map(([f]) => f)).toEqual(['server/store.ts']); });
  it('no program and no part of ALCHEMAX itself can bring in what the owner has not read', () => { const by = (k: string) => (Object.keys(WAYS) as Way[]).filter((w) => WAYS[w].clash === k); expect(by('refuse')).toEqual(['program', 'model', 'system']); expect(by('read')).toEqual(['edit', 'proposal']); expect((Object.keys(WAYS) as Way[]).filter((w) => WAYS[w].suggest)).toEqual(['program', 'model']); });
});
