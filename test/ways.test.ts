import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CatalogFile } from '../src/core/catalog.ts';
import { draftIdea } from '../src/core/idea.ts';
import { wantsComputer } from '../src/core/invention.ts';
import { waysBlocks, waysOf } from '../src/core/ways.ts';
import type { Block } from '../src/core/talk.ts';

const parts = ['boards', 'modules', 'power-passives'].flatMap((f) => CatalogFile.parse(JSON.parse(readFileSync(new URL(`../catalog/${f}.json`, import.meta.url), 'utf8')))); const lookup = (id: string | undefined) => parts.find((p) => p.id === id); const DESK = "I want a small desktop device that shows the time, weather and my computer's status. I have an ESP32."; const DECK = 'I own a Raspberry Pi 3 and an ESP32. Design a small desktop Cyberdeck using as many of my existing components as possible.'; const PI3 = { board: 'name:Raspberry Pi 3 Model B' };
const table = (b: Block[]) => b.find((x) => x.t === 'table')!; const row = (b: Block[], n: string) => table(b).rows.find((r) => r.name === n)?.cells.map((c) => c.v);

describe('ways to build one idea', () => {
  it('are complete drafts, made by the same rules', () => { const w = waysOf(DESK, parts, []); expect(w.map((x) => x.title)).toEqual(['Espressif ESP32-DevKitC V4', 'Raspberry Pi Zero 2 W', 'Raspberry Pi Zero 2 W and Espressif ESP32-DevKitC V4']); expect(w[0]!.now).toBe(true); expect(w[1]!.doc).toEqual(draftIdea(DESK, parts, [], { board: w[1]!.board!, also: [] }).doc); expect(new Set(w.map((x) => JSON.stringify(x.doc.parts))).size).toBe(3); });
  it('a computer that is shown is not a computer inside the device', () => { expect(wantsComputer("a display that shows my computer's status")).toBe(false); expect(wantsComputer('a small computer for the workshop')).toBe(true); });
  it('says what a small board cannot do, and does not praise it for being small', () => { const b = waysBlocks(waysOf(DECK, parts, [], PI3), lookup); expect(row(b, 'What it cannot do')![1]).toBe('Runs no desktop, browser or large screen'); const says = (b[0] as { text: string }).text; expect(says).toContain('Espressif ESP32-DevKitC V4 cannot do all you asked for'); expect(says).toContain('Smallest main board: Raspberry Pi Zero 2 W'); });
  it('keeps what is not known unknown, and never names a price or a winner', () => { const b = waysBlocks(waysOf(DECK.replace('Pi 3', 'Pi 4'), parts, [], { board: 'name:Raspberry Pi 4 Model B' }), lookup); expect(row(b, 'Size of the main board')![0]).toBe('unknown'); expect(row(b, 'Current on the 5 V input')![0]).toMatch(/^Typical unknown, peak unknown.*comes on top/); expect(table(b).note).toContain('price, unknown'); expect(JSON.stringify(b)).toMatch(/do not call one of them the best/); expect(JSON.stringify(b)).not.toMatch(/recommended way|optimal|€|\$/i); });
  it('counts what the owner has, not what was chosen', () => { const b = waysBlocks(waysOf(DESK, parts, []), lookup); expect(row(b, 'Parts you named or have')).toEqual(['1 of 2', '0 of 2', '1 of 3']); });
  it('leaves an idea without a known board alone', () => { const w = waysOf('Something nice', parts, []); expect(w.length).toBeGreaterThan(0); expect(() => waysBlocks(w, lookup)).not.toThrow(); });
});
