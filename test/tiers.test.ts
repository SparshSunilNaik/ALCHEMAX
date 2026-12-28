import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AREAS, filesOf, SLOW, TIERS } from '../scripts/tiers.ts';
import { ROOT } from '../src/server/engine.ts';

const there = readdirSync(join(ROOT, 'test')).filter((f) => f.endsWith('.test.ts')).map((f) => f.replace('.test.ts', '')).sort(); const listed = Object.values(AREAS).flat() as string[];
describe('the choices of tests', () => {
  it('know every file, each in one place', () => { expect([...listed].sort()).toEqual(there); expect(new Set(listed).size).toBe(listed.length); expect(there).toEqual(expect.arrayContaining([...SLOW])); });
  it('leave no area out of both the engineering and the security choice without a reason', () => { const both = new Set<string>([...TIERS.engineering.units, ...TIERS.security.units]); expect(Object.keys(AREAS).filter((a) => !both.has(a))).toEqual(['language', 'views']); });
  it('run everything from "standard" on, and nothing twice', () => { for (const t of [TIERS.standard, TIERS.full, TIERS.release]) { expect(t.units).toBe('all'); expect(filesOf(t).sort()).toEqual(there); } for (const t of Object.values(TIERS)) { expect(new Set(t.steps).size).toBe(t.steps.length); expect(t.steps.includes('browsers' as never)).toBe(t.browsers.length > 0); } });
  it('say what they did not look at', () => { expect(TIERS.quick.not).toContain('nothing about a release'); for (const t of Object.values(TIERS)) expect(t.not.length).toBeGreaterThan(20); });
  it('can all be started by name', () => { const s = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts; for (const k of Object.keys(TIERS)) expect(s[`test:${k}`]).toBe(`node scripts/test.ts ${k}`); });
});
