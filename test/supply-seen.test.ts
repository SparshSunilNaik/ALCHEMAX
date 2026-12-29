// A question about how high a supply can get has to be there wherever somebody reads how the invention stands: readiness, "what is not verified", the step that switches the power on, the export and the preview of a proposal. It must not shrink to a count on the way.
import { describe, expect, it } from 'vitest';
import { example } from '../starters/examples.ts';
import { assemblyOrder, unverified } from '../src/core/fabassembly.ts';
import { contents } from '../src/core/package.ts';
import { previewItems } from '../src/core/proposal.ts';
import { stages, unverifiedReport } from '../src/core/unified.ts';
import { gather } from '../src/server/areas/package.ts';
import { unifiedFacts } from '../src/server/areas/unified.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { engine, tmp } from './kit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const OPEN = /how high its supply can get is not on record/;
/** The thermometer example, with its supply renamed from "USB 5 V" to "Supply": then nothing says how high it can get. */
function open() { const e = engine(); const d0 = example('temperature', e.store.parts()); const p = e.store.createProject({ ...d0, rails: d0.rails.map((r) => (/usb/i.test(r.name) ? { ...r, name: 'Supply' } : r)) }, { origin: 'test' }); return { e, id: p.id, doc: e.store.project(p.id).doc, lookup: e.store.lookup }; }
describe('an open question about a supply is seen everywhere', () => {
  it('the example itself has no such question, so the test shows what the rename does', () => { const e = engine(); const d = example('temperature', e.store.parts()); expect(unverified(d, e.store.lookup).join(' ')).not.toMatch(OPEN); });
  it('in the list of what is not verified, by name and not as a count', () => { const l = open(); const u = unverified(l.doc, l.lookup).join(' | '); expect(u).toMatch(/the supply voltage is open or doubtful for U1/); expect(u).toMatch(OPEN); });
  it('in the step that switches the power on', () => { const l = open(); const s = assemblyOrder(l.doc, l.lookup).items.find((i) => i.id === 'asm-power')!; expect((s.op as Any).step.warning).toMatch(/Nothing here says that this design is safe to power/); expect((s.op as Any).step.warning).toMatch(OPEN); });
  it('in the export, on the page of what is not established and in the first page', () => { const l = open(); const f = contents(gather(l.e, l.id)).files; const text = (name: string) => new TextDecoder().decode(f.find((x) => x.path.endsWith(name))!.data); expect(text('limitations.md')).toMatch(OPEN); expect(text('README.md')).toMatch(OPEN); });
  it('in the thirteen stages, first among what the checks leave open, and the stage is not done', async () => { const l = open(); const s = stages(l.doc, await unifiedFacts(l.e, l.id), l.lookup).stages.find((x) => x.id === 'checks')!; expect(s.state).not.toBe('done'); expect(s.missing.join(' ')).toMatch(/questions? that the rules cannot answer, because a value is missing: U1 5V: how high its supply can get is not on record/); });
  it('in the report across the workbenches', async () => { const l = open(); const r = unverifiedReport(l.doc, l.lookup, await unifiedFacts(l.e, l.id)); expect(r.groups.find((g) => g.bench === 'Electronics')!.lines.join(' ')).toMatch(OPEN); });
  it('in the answer to "which engineering assumptions remain unverified"', async () => { const l = open(); const minds = new Minds(l.e, new Ollama(1)); const talk = new Talk(l.e, minds, new Orchestrator(l.e, labRegistry(minds)), new Desk(l.e, tmp())); const t = talk.create(l.id).id; talk.send(t, 'Tell me which engineering assumptions remain unverified.', null); await talk.rest(); expect(JSON.stringify(talk.threads.messages(t).slice(1).flatMap((m) => m.blocks))).toMatch(OPEN); });
  it('in the preview of a proposal that brings it in', () => { const e = engine(); const d = example('temperature', e.store.parts()); const usb = d.rails.find((r) => /usb/i.test(r.name))!; const v = previewItems(d, [{ id: 'a', op: { op: 'rail.add', id: 'raw', name: 'Supply', volts: 5, source: 'external', conversion: 'none' }, why: '' }, { id: 'b', op: { op: 'part.set', ref: d.parts.find((p) => p.railId === usb.id)!.ref, railId: 'raw' }, why: '' }], e.store.lookup, 'user', '2026-12-29T00:00:00Z'); expect(v.findings.added.map((f) => f.title).join(' ')).toMatch(OPEN); });
});
