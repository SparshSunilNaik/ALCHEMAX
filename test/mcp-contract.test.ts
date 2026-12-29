// The tools that AI clients already use keep their name, their permission and their input. New tools may come, none of these may change.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { MCP_TOOLS } from '../src/mcp/tools.ts';

const read = (v: string) => JSON.parse(readFileSync(new URL(`./fixtures/mcp-${v}.json`, import.meta.url), 'utf8')) as { name: string; grant: string; open: boolean; input: unknown }[];
it.each([['1.2.0-rc.2', 48], ['1.2.0-rc.3', 54], /* The 59 tools as they stood before the workbenches got tools of their own. */ ['1.8.0-dev.1', 59], /* All 84 as they stood before proposals could rest on each other. */ ['1.9.0-dev.1', 84], /* With the six that work on what waits. */ ['1.9.0-dev.3', 90]] as const)('all tools of %s are there, in the same form', (v, n) => {
  const before = read(v); expect(before).toHaveLength(n);
  for (const b of before) { const t = MCP_TOOLS.find((x) => x.name === b.name); expect(t, b.name).toBeDefined(); expect({ name: t!.name, grant: t!.grant, open: t!.open, input: JSON.parse(JSON.stringify(z.toJSONSchema(t!.input))) }, b.name).toEqual(b); }
});
it('no name is used twice', () => { expect(new Set(MCP_TOOLS.map((t) => t.name)).size).toBe(MCP_TOOLS.length); });
