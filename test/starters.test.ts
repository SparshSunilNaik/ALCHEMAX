import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/core/planner.ts';
import { doubtful, readPlain } from '../src/core/plain.ts';
import { emptyDoc } from '../src/core/project.ts';
import { nothingSaid } from '../src/core/refer.ts';
import { starters } from '../src/core/starters.ts';
import { cyberdeck } from '../starters/cyberdeck.ts';
import { engine } from './kit.ts';

const parts = engine().store.parts(); const deck = cyberdeck(parts);
const ok = (t: string, doc: typeof deck | null, said = {}) => { const r = readPlain(t, { doc, parts }, { ...nothingSaid(), ...said }); return { sure: r.sure && !doubtful(r, { doc, parts }, { ...nothingSaid(), ...said }) && !r.left.length, kinds: r.intents.map((i) => i.kind) }; };
describe('sentences to begin with', () => {
  it('fit the open project and are understood without a model', () => { const g = starters(deck, null); expect(g.map((x) => x.title)).toEqual(['Understand it', 'Change it', 'Look into the circuit', 'Before you build']); for (const t of g.flatMap((x) => x.items)) { const r = ok(t, deck); expect(r.sure, `${t}: ${r.kinds.join()}`).toBe(true); expect(r.kinds, t).not.toContain('question'); } });
  it('name only what is there', () => { const d = structuredClone(deck); d.parts = d.parts.filter((p) => !/cooler|encoder|nvme|ssd/i.test(p.name)); const t = JSON.stringify(starters(d, null)); for (const w of ['fan', 'encoder', 'storage']) expect(t).not.toContain(w); });
  it('speak of a waiting change first', () => { const g = starters(deck, 'p1'); expect(g[0]!.title).toBe('Waiting for you'); });
  it('help with an empty project', () => { const g = starters(emptyDoc('Empty'), null); expect(g).toHaveLength(1); for (const t of g[0]!.items) expect(ok(t, null).kinds, t).not.toContain('question'); });
  it('are understood on the pages without a project too', () => { for (const e of EXAMPLES) for (const t of e.items) { const r = ok(t, e.title === 'Start' ? null : deck); expect(r.kinds, t).not.toContain('question'); } });
});
