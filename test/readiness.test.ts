import { describe, expect, it } from 'vitest';
import { railBudgets } from '../src/core/budget.ts';
import { runChecks } from '../src/core/checks.ts';
import { emptyDoc, ProjectDoc } from '../src/core/project.ts';
import { readiness, type Facts } from '../src/core/readiness.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { design, engine, lookup } from './kit.ts';

const of = (doc: ProjectDoc, look: Facts['lookup'], more: Partial<Facts> = {}) => readiness({ doc, findings: runChecks(doc, look).findings, rails: railBudgets(doc, look), evidence: [], waiting: 0, needs: [], owns: false, lookup: look, ...more });
const state = (r: ReturnType<typeof readiness>, id: string) => r.areas.find((a) => a.id === id)?.state;
describe('What to do next', () => {
  it('begins at the beginning', () => { const r = of(emptyDoc('New'), lookup); expect(r.next.slice(0, 2).map((x) => x.id)).toEqual(['needs', 'parts']); expect(r.areas.filter((a) => a.state === 'done').map((a) => a.id)).toEqual(['questions']); expect(r.blockers).toEqual([]); });
  it('puts a broken rule before everything else, and names it as a blocker', () => { const d = design({ parts: ['U1=mcu3@r3', 'U2=mcu5@r3'], wires: ['U1.GND-U2.GND:ground'] }); const r = of(d, lookup, { waiting: 2 }); expect(r.next[0]!.title).toMatch(/^Fix: /); expect(r.next[0]!.at).toMatchObject({ tool: 'rules' }); expect(state(r, 'wires')).toBe('blocked'); expect(r.blockers.join()).toMatch(/broken design rule/); expect(r.next.map((x) => x.id)).toContain('proposals'); });
  it('reads the deck from its records', () => {
    const e = engine(); const look = e.store.lookup; const d = ProjectDoc.parse(cyberdeck(e.store.parts())); const r = of(d, look); expect(state(r, 'power')).toBe('open'); expect(r.areas.find((a) => a.id === 'power')!.says).toBe('No current is known for KB1, FAN1.'); expect(r.next.find((x) => x.id === 'current')!.at).toEqual({ tool: 'power', part: 'KB1' }); expect(r.next.map((x) => x.weight)).toEqual([...r.next.map((x) => x.weight)].sort((a, b) => b - a)); expect(r.areas.some((a) => a.id === 'shelf')).toBe(false); expect(JSON.stringify(r)).not.toMatch(/%/);
    d.steps[0]!.done = true; expect(of(d, look).next[0]!.title).toMatch(/^Go on building: /); d.checks[0]!.status = 'fail'; expect(of(d, look).next[0]!.title).toMatch(/^A check failed: /);
  });
  it('sends an open board to its documents, and asks for a new check when the result changed', () => { const e = engine(); const look = e.store.lookup; const d = ProjectDoc.parse(cyberdeck(e.store.parts())); d.parts[0] = { ...d.parts[0]!, name: 'Raspberry Pi 3 Model B' }; delete d.parts[0]!.componentId; const r = of(d, look, { evidence: [{ kind: 'validation', outcome: 'info', older: null, now: 'changed' }] }); expect(r.next.find((x) => x.id === 'exact:U1')!.title).toBe('Read the documents of Raspberry Pi 3 Model B'); expect(r.next.find((x) => x.id === 'validate')!.title).toBe('Check the design again'); expect(state(r, 'parts')).toBe('blocked'); });
});
