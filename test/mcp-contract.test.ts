// The tools that AI clients already use keep their name, their permission and their input. New tools may come, none of these may change.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { MCP_TOOLS } from '../src/mcp/tools.ts';

const before = JSON.parse(readFileSync(new URL('./fixtures/mcp-1.2.0-rc.2.json', import.meta.url), 'utf8')) as { name: string; grant: string; open: boolean; input: unknown }[];
it('all 48 tools of 1.2.0-rc.2 are there, in the same form', () => {
  expect(before).toHaveLength(48);
  for (const b of before) { const t = MCP_TOOLS.find((x) => x.name === b.name); expect(t, b.name).toBeDefined(); expect({ name: t!.name, grant: t!.grant, open: t!.open, input: JSON.parse(JSON.stringify(z.toJSONSchema(t!.input))) }, b.name).toEqual(b); }
});
it('no name is used twice', () => { expect(new Set(MCP_TOOLS.map((t) => t.name)).size).toBe(MCP_TOOLS.length); });
