import { describe, expect, it } from 'vitest';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { clash, together, type OneOf } from '../src/core/change.ts';
import { readPlain } from '../src/core/plain.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { bundle, leadFor } from '../src/core/proposal.ts';
import { labRegistry } from '../src/server/labtools.ts';
import { Minds } from '../src/server/minds.ts';
import { Ollama } from '../src/server/ollama.ts';
import { Orchestrator } from '../src/server/orchestrator.ts';
import { Desk } from '../src/server/research/desk.ts';
import { Talk } from '../src/server/talk.ts';
import { engine } from './kit.ts';

const e0 = engine(); const parts = e0.store.parts(); const doc = cyberdeck(parts); const go = (l: OneOf[]) => together(doc, l, parts, e0.store.lookup);
const pi = parts.find((p) => /Raspberry Pi 4/.test(p.name) || (p.family === 'raspberry-pi' && !/Pi 5/.test(p.name)))!;

describe('several changes of one message', () => {
  it('become one proposal in which every item says which wish it is for', () => { const r = go([{ do: 'remove', refs: ['FAN1'] }, { do: 'remove', refs: ['ENC1'] }]); expect(new Set(r.items.map((i) => bundle(i.id)))).toEqual(new Set(['w1-', 'w2-'])); expect(new Set(r.items.map((i) => i.id)).size).toBe(r.items.length); expect(r.parts.every((p) => p.items > 0 && !p.problem)).toBe(true); });
  it('name the wish that cannot be done and keep the others', () => { const r = go([{ do: 'remove', refs: ['FAN1'] }, { do: 'remove', refs: ['XX9'] }]); expect(r.parts[0]!.items).toBeGreaterThan(0); expect(r.parts[1]).toMatchObject({ items: 0, problem: expect.any(String) }); });
  it('know when a part already leaves with another one', () => { const zero = parts.find((p) => /Zero 2 W/.test(p.name))!; const r = go([{ do: 'replace', ref: 'U1', componentId: zero.id }, { do: 'remove', refs: ['A1'] }]); expect(r.parts[1]).toMatchObject({ items: 0, within: 'A1 already leaves with the other change.' }); expect(r.parts[1]!.problem).toBeUndefined(); expect(r.items.filter((i) => i.op.op === 'part.reject' && i.op.ref === 'A1')).toHaveLength(1); const m = go([{ do: 'replace', ref: 'U1', componentId: zero.id }, { do: 'remove', refs: ['A1', 'ENC1'] }]); expect(m.parts[1]!.items).toBeGreaterThan(0); expect(m.items.filter((i) => i.op.op === 'part.reject' && i.op.ref === 'A1')).toHaveLength(1); });
  it.each(['Remove the fan and see what that does to the power', 'Remove the fan and tell me what it would do to the current', 'Remove the fan, then show me what this means for the power budget'])('ask for the effect in an indirect question: %s', (t) => { const r = readPlain(t, { doc, parts, owned: [], lookup: e0.store.lookup } as never, nothingSaid()); expect(r.intents.map((i) => i.kind)).toEqual(['remove', 'changes']); expect(r.intents[1]!.topic).toBe('power'); });
  it.each<[string, OneOf[]]>([
    ['removed and replaced', [{ do: 'remove', refs: ['U1'] }, { do: 'replace', ref: 'U1', componentId: pi.id }]], ['removed and connected', [{ do: 'connect', a: 'DS2', b: 'U2' }, { do: 'remove', refs: ['DS2'] }]],
    ['connected and taken apart', [{ do: 'connect', a: 'SW1', b: 'U2' }, { do: 'disconnect', a: 'U2', b: 'SW1' }]], ['removed and added', [{ do: 'remove', refs: ['ENC1'] }, { do: 'add', items: [{ componentId: doc.parts.find((p) => p.ref === 'ENC1')!.componentId!, qty: 1 }] }]],
  ])('never carry out a contradiction: %s', (_n, l) => { expect(clash(doc, l)).not.toBeNull(); expect(() => go(l)).toThrow(); });
  it('let the items of a replacement depend on the replacement, and nothing else', () => {
    const r = go([{ do: 'remove', refs: ['ENC1'] }, { do: 'replace', ref: 'U1', componentId: pi.id }]); const p = { source: 'rules', items: r.items }; const lead = r.items.find((i) => i.op.op === 'part.replace')!; expect(bundle(lead.id)).toBe('w2-'); expect(leadFor(p, lead.id)).toBeNull();
    for (const i of r.items) if (i.id !== lead.id) expect(leadFor(p, i.id)).toBe(bundle(i.id) === 'w2-' ? lead.id : null);
  });
  it('can be decided one wish at a time, and undone', async () => {
    const e = engine(); const p = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Sample' }, { origin: 'test' }); const t = await e.proposeTogether(p.id, [{ do: 'remove', refs: ['ENC1'] }, { do: 'replace', ref: 'U1', componentId: pi.id }]); expect(e.store.project(p.id).version).toBe(p.version); const pr = e.store.proposal(p.id, (t.result as { proposalId: string }).proposalId);
    const mine = (w: string) => pr.items.filter((i) => bundle(i.id) === w).map((i) => i.id); const lead = pr.items.find((i) => i.op.op === 'part.replace')!.id; const other = mine('w2-').find((i) => i !== lead); if (other) expect(() => e.store.decideProposal(p.id, pr.id, p.version, [other], [])).toThrow(/only make sense together/);
    const r = e.store.decideProposal(p.id, pr.id, p.version, mine('w1-'), mine('w2-')); expect(r.project.doc.parts.find((x) => x.ref === 'U1')!.componentId).toBe(doc.parts.find((x) => x.ref === 'U1')!.componentId); expect(r.project.doc.parts.filter((x) => x.status !== 'rejected').some((x) => x.ref === 'ENC1')).toBe(false); expect(r.revision).not.toBeNull();
    expect(() => e.store.decideProposal(p.id, pr.id, p.version, mine('w1-'), [])).toThrow();
  });
});
describe('a message with several wishes', () => {
  const lab = () => { const e = engine(); const reg = labRegistry(); const t = new Talk(e, new Minds(e, new Ollama(9)), new Orchestrator(e, reg), new Desk(e, e.dataDir)); const p = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Sample' }, { origin: 'test' }); e.store.setSetting('research.outside', 'off'); return { e, t, p, id: t.create(p.id).id }; };
  const say = async (l: ReturnType<typeof lab>, text: string) => { const n = l.t.view(l.id).messages.length; l.t.send(l.id, text, null); await expect.poll(() => l.t.view(l.id).busy, { timeout: 15_000, interval: 10 }).toBe(false); return JSON.stringify(l.t.view(l.id).messages.slice(n + 1).flatMap((m) => m.blocks)); };
  const open = (l: ReturnType<typeof lab>) => l.e.store.proposals(l.p.id).filter((p) => p.status === 'open');
  it('makes one proposal of several changes and looks at the power with all of them', async () => { const l = lab(); const a = await say(l, 'drop the fan, a second encoder would be nice too, and what does all that do to the power?'); expect(open(l)).toHaveLength(1); expect(open(l)[0]!.title).toMatch(/FAN1.*Rotary Encoder/); expect(a).toContain('What became of your request'); expect(a).toContain('Power now, and with'); expect(l.e.store.project(l.p.id).version).toBe(l.p.version); });
  it('prepares nothing for two wishes that exclude each other, also when one still needs an answer', async () => { const l = lab(); const a = await say(l, 'swap the pi for a pi 3 and take the pi out'); expect(a).toContain('exclude each other'); expect(open(l)).toEqual([]); const b = await say(l, 'remove the led and connect the led to the esp and remove the fan'); expect(b).toContain('exclude each other'); expect(open(l).map((p) => p.title).join()).toMatch(/^Leave out FAN1/); });
  it('plans the wires of a new part with the part, and asks last', async () => { const l = lab(); const a = await say(l, 'lose the fan, add a temperature sensor, wire the sensor to the esp'); expect(a).toContain('Its wires are planned together with it'); expect(a.indexOf('Which one should it be?')).toBeGreaterThan(a.indexOf('What became of your request')); expect(open(l)).toHaveLength(1); });
  it('never drops a piece without a word', async () => { const l = lab(); for (const [t, x] of [['remove the fan and the snorf', 'the snorf'], ['Remove the fan and also gribble the thing over there', 'gribble']] as const) { const a = await say(l, t); expect(a).toContain(x); expect(a).toContain('Not understood'); } });
  it('answers a wish about pixels from the records', async () => { const l = lab(); await say(l, 'the big screen is too big, find something smaller'); await say(l, 'Use the second one'); const a = await say(l, 'Actually, keep the original resolution'); expect(a).toContain('720x1280'); expect(a).toContain('does not keep the resolution'); });
});
describe('what a conversation has in mind', () => {
  const lab = () => { const e = engine(); const t = new Talk(e, new Minds(e, new Ollama(9)), new Orchestrator(e, labRegistry()), new Desk(e, e.dataDir)); const p = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Sample' }, { origin: 'test' }); const q = e.store.createProject({ ...cyberdeck(e.store.parts()), name: 'Other' }, { origin: 'test' }); e.store.setSetting('research.outside', 'off'); return { e, t, p, q, id: t.create(p.id).id }; };
  const say = async (l: ReturnType<typeof lab>, text: string, id = l.id) => { const n = l.t.view(id).messages.length; l.t.send(id, text, null); await expect.poll(() => l.t.view(id).busy, { timeout: 15_000, interval: 10 }).toBe(false); return JSON.stringify(l.t.view(id).messages.slice(n + 1).flatMap((m) => m.blocks)); };
  it('can be looked at and let go, and what was said stays', async () => { const l = lab(); await say(l, 'find something smaller than the big screen'); const m = l.t.mind(l.id); expect(m.parts[0]).toMatchObject({ ref: 'DS1' }); expect(m.shown!.for).toBe('DS1'); expect(m.shown!.names.length).toBeGreaterThan(1); const v = await l.t.letGo(l.id); expect(v.mind).toMatchObject({ parts: [], shown: null, asked: null, last: null }); expect(v.messages.length).toBeGreaterThan(1); await say(l, 'Use the second one'); expect(l.e.store.proposals(l.p.id)).toEqual([]); });
  it('does not use a list for a part that has been changed since', async () => { const l = lab(); await say(l, 'find something smaller than the big screen'); await say(l, 'Use the second one'); const pr = l.e.store.proposals(l.p.id)[0]!; l.e.store.decideProposal(l.p.id, pr.id, l.p.version, pr.items.map((i) => i.id), []); expect(l.t.mind(l.id).shown!.stale).toBe(true); const a = await say(l, 'Use the first one'); expect(a).toContain('has been changed since I showed that list'); expect(l.e.store.proposals(l.p.id)).toHaveLength(1); });
  it('never crosses over to another project', async () => { const l = lab(); await say(l, 'find something smaller than the big screen'); const other = l.t.create(l.q.id).id; expect(l.t.mind(other)).toMatchObject({ parts: [], shown: null, last: null }); await say(l, 'Use the second one', other); await say(l, 'the knob too', other); expect(l.e.store.proposals(l.q.id)).toEqual([]); });
  it('follows corrections and changes of mind', async () => { const l = lab(); await say(l, 'Remove the fan'); expect(await say(l, 'wait no, not the fan, I meant the small screen')).toContain('Taken as a correction'); const open = l.e.store.proposals(l.p.id); expect(open.some((p) => /DS2/.test(p.title))).toBe(true); const a = await say(l, 'hm, never mind'); expect(a).toContain('Nothing has been changed'); expect(l.e.store.project(l.p.id).version).toBe(l.p.version); });
});
