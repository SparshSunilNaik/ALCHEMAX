// The drawing itself: a wire that runs through a box looks as if it belonged to that part.
import { describe, expect, it } from 'vitest';
import { boxesOf, crossed, endOf, route, W, type Box } from '../src/core/diagram.ts';
import { EXAMPLE_IDS } from '../src/core/examples.ts';
import { arrangeParts } from '../src/core/invention.ts';
import type { ProjectDoc } from '../src/core/project.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { example } from '../starters/examples.ts';
import { climateDial, plantWatch } from '../starters/samples.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const ways = (d: ProjectDoc) => { const m = boxesOf(d); const all = [...m.values()]; return d.connections.map((c, i) => ({ c, all, ends: [endOf(m, c.from, c.to), endOf(m, c.to, c.from)] as const, ...route(endOf(m, c.from, c.to), endOf(m, c.to, c.from), all, i) })); };
const DOCS: [string, ProjectDoc][] = [...EXAMPLE_IDS.map((i) => [i, example(i, parts)] as [string, ProjectDoc]), ['climate', climateDial(parts)], ['plant', plantWatch(parts)], ['cyberdeck', cyberdeck(parts)]];

describe('the wires of the diagram', () => {
  it.each(DOCS)('%s: no wire runs through a part, as delivered and after tidying', (_n, d) => {
    for (const x of [d, (() => { const y = structuredClone(d); arrangeParts(y, parts); return y; })()]) for (const w of ways(x)) expect(crossed(w.line, w.all), `${w.c.from.ref} ${w.c.from.pin} to ${w.c.to.ref} ${w.c.to.pin}`).toBe(0);
  });
  it.each(DOCS)('%s: every wire starts and ends at its own pins and only turns at right angles', (_n, d) => {
    for (const w of ways(d)) { const tips = [w.line[0]!, w.line.at(-1)!].map((p) => p.join()).sort(); expect(tips).toEqual(w.ends.map((e) => `${e.x},${e.y}`).sort()); w.line.slice(1).forEach((q, i) => expect(q[0] === w.line[i]![0] || q[1] === w.line[i]![1]).toBe(true)); }
  });
  it('goes around a box in between, and straight when nothing is there', () => {
    const box = (x: number, y: number, h: number) => ({ x, y, h, left: [], right: [], p: {} }) as unknown as Box; const l = box(0, 0, 100); const r = box(800, 0, 100); const mid = box(400, 0, 100); const [a, b] = [{ x: W, y: 60, s: 1 as const }, { x: 800, y: 60, s: -1 as const }];
    expect(route(a, b, [l, r], 0).line).toHaveLength(4); const w = route(a, b, [l, mid, r], 0); expect(w.line).toHaveLength(6); expect(crossed(w.line, [l, mid, r])).toBe(0);
  });
  it('still draws a wire when boxes lie on top of each other', () => { const b = { x: 0, y: 0, h: 200 } as Box; const w = route({ x: 100, y: 50, s: 1 }, { x: 150, y: 90, s: -1 }, [b], 3); expect(w.line.length).toBeGreaterThan(3); });
  it('is quick for a large design', () => { const at = performance.now(); const l = Array.from({ length: 60 }, (_, i) => ({ x: (i % 6) * 320, y: Math.floor(i / 6) * 240, h: 200 }) as Box); for (let i = 0; i < 200; i++) route({ x: W, y: 100 + (i % 9) * 240, s: 1 }, { x: 1600, y: 60 + ((i * 7) % 9) * 240, s: -1 }, l, i); expect(performance.now() - at).toBeLessThan(500); });
});
