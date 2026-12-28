// The six made-up inventions of the demonstration: each is a whole design that the rules accept, and each says in its name that it is made up.
import { describe, expect, it } from 'vitest';
import { runChecks } from '../src/core/checks.ts';
import { inventionPlan } from '../src/core/inventplan.ts';
import { mechFindings } from '../src/core/mech.ts';
import { applyItems } from '../src/core/proposal.ts';
import { ProjectDoc } from '../src/core/project.ts';
import { INVENTION_IDS, INVENTIONS, invention } from '../starters/inventions.ts';
import { engine } from './kit.ts';

describe('the six made-up inventions', () => {
  const e = engine(); const parts = e.store.parts(); const look = (id: string | undefined) => e.store.lookup(id);
  it('there are six, from A to F, and every name says that it is made up and is none of the owner\'s', () => { expect(INVENTION_IDS.map((i) => INVENTIONS[i].letter)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']); for (const i of INVENTION_IDS) { expect(INVENTIONS[i].name).toMatch(/\(fictional\)$/); expect(INVENTIONS[i].name).not.toMatch(/cyberdeck|prototype zero/i); expect(invention(i, parts).summary).toMatch(/Nobody built or measured it/); } });
  it.each(INVENTION_IDS)('%s is a whole design: it parses, every part but the wires is an exact part of the library, and every wire ends on a documented pin', (i) => {
    const d = invention(i, parts); expect(() => ProjectDoc.parse(d)).not.toThrow(); expect(d.name).toBe(INVENTIONS[i].name); expect(d.requirements.length).toBeGreaterThan(1); expect(d.unknowns.length).toBeGreaterThan(0);
    for (const p of d.parts) expect(look(p.componentId), `${p.ref} of ${i}`).toBeTruthy(); for (const c of d.connections) for (const x of [c.from, c.to]) expect(look(d.parts.find((p) => p.ref === x.ref)!.componentId)!.pins.some((p) => p.name === x.pin), `${x.ref} ${x.pin} of ${i}`).toBe(true);
  });
  it.each(INVENTION_IDS)('%s has no error and no warning of the electrical rules that a demonstration would pass over', (i) => { const f = runChecks(invention(i, parts), look).findings.filter((x) => x.severity === 'error' || x.severity === 'warning'); expect(f.map((x) => `${x.rule}: ${x.title}`)).toEqual([]); });
  it.each(INVENTION_IDS)('%s gets an arrangement in a housing that no mechanical check calls impossible, and what is unknown stays unknown', (i) => {
    const d = invention(i, parts); const plan = inventionPlan(d, look, [], { all: parts }); const items = plan.items.filter((x) => x.op.op === 'mech.do'); expect(items.length).toBeGreaterThan(1);
    const r = applyItems(d, items, look, 'calculated', '2026-12-29T00:00:00.000Z'); const f = mechFindings(r.doc); expect(f.filter((x) => x.level === 'error').map((x) => x.title)).toEqual([]); expect(r.doc.enclosure).toBeTruthy(); expect(r.doc.mechanical.bodies.length).toBe(d.parts.length);
    /* A board without a height on record is not given one. */ for (const b of r.doc.mechanical.bodies) { const s = look(d.parts.find((p) => p.ref === b.ref)?.componentId)?.dims; if (s && s.h === undefined) expect(f.some((x) => x.level === 'unknown' && x.on.includes(b.id)), `${b.name} of ${i}`).toBe(true); }
  });
});
