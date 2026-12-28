// "Did you mean …?": only sentences from a closed list are offered, only by a model on this computer, and never when something goes wrong.
import { describe, expect, it } from 'vitest';
import { KNOWN, Nearby } from '../src/server/nearby.ts';
import type { Ollama } from '../src/server/ollama.ts';

/** A stand-in for the embedding model: every word is one direction, so sentences with the same words are near. */
const vec = (t: string) => { const v = new Array<number>(64).fill(0); for (const w of t.toLowerCase().replace(/^search_\w+: /, '').split(/[^a-z0-9]+/).filter((x) => x.length > 2)) { let h = 0; for (const c of w) h = (h * 31 + c.charCodeAt(0)) % 64; v[h]! += 1; } return v; };
const fake = (o: { remote?: boolean; name?: string; answer?: (l: string[]) => unknown; calls?: string[][] } = {}) => ({ models: async () => ({ running: true, models: [{ name: o.name ?? 'nomic-embed-text:latest', remote: !!o.remote }] }), embed: async (_m: string, l: string[]) => { o.calls?.push(l); return o.answer ? o.answer(l) : { embeddings: l.map(vec) }; } }) as unknown as Ollama;
describe('known sentences near to one that nobody understood', () => {
  it('offers sentences from the closed list, the nearest first, and at most three', async () => { const l = await new Nearby(fake()).suggest('removable lid enclosure create please'); expect(l[0]).toBe('Create an enclosure with a removable lid'); expect(l.length).toBeLessThanOrEqual(3); for (const s of l) expect(KNOWN).toContain(s); });
  it('offers nothing for something far from everything', async () => { expect(await new Nearby(fake()).suggest('zzz qqq xxx yyy')).toEqual([]); });
  it.each([['a model that Ollama runs somewhere else', { remote: true }], ['no such model', { name: 'other' }], ['an answer with the wrong count', { answer: () => ({ embeddings: [[1, 2, 3, 4, 5, 6, 7, 8]] }) }], ['an answer that is no numbers', { answer: (l: string[]) => ({ embeddings: l.map(() => ['x']) }) }], ['an error', { answer: () => { throw new Error('gone'); } }]])('%s: nothing is offered', async (_n, o) => { expect(await new Nearby(fake(o)).suggest('Create an enclosure with a lid that comes off')).toEqual([]); });
  it('after a failure the model is left alone for a while', async () => { const calls: string[][] = []; const n = new Nearby(fake({ calls, answer: () => { throw new Error('gone'); } })); await n.suggest('make the lid removable now'); await n.suggest('make the lid removable now'); expect(calls).toHaveLength(1); });
  it('the list holds no sentence that would do something that cannot be undone by rejecting a proposal', () => { for (const s of KNOWN) expect(s).not.toMatch(/\b(?:accept|approve|delete the project|flash|order|buy now|apply)\b/i); });
});
