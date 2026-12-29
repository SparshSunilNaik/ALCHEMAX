// What the owner sees when a program builds one proposal on another, replaces one or takes one back.
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, test } from './kit.ts';

test('a proposal on top of another one waits for it, counts as a whole, and one that was replaced asks for nothing', async ({ lab, page }) => {
  const made = await lab.post('/projects', { name: 'Drafts' }); const projects = (await lab.get('/state')).projects as { id: string; slug: string; name: string }[]; const p = projects.find((x) => x.name === 'Drafts')!; expect(made).toBeTruthy();
  const c = new Client({ name: 'any-program', version: '1' }); await c.connect(new StdioClientTransport({ command: process.execPath, args: ['--no-warnings', join(import.meta.dirname, '..', 'src/mcp/server.ts')], env: { PATH: process.env.PATH ?? '', ALCHEMAX_DATA: lab.dir }, stderr: 'ignore' }));
  const call = async (name: string, args: object) => { const r = await c.callTool({ name, arguments: { project: p.id, ...args } }) as { isError?: boolean; content: { text: string }[] }; expect(r.isError, r.content[0]!.text).toBeFalsy(); return JSON.parse(r.content[0]!.text); };
  const need = (id: string, text: string) => ({ id, op: { op: 'requirement.add', text }, why: 'Asked for' }); const version = (await call('proposal_list', {})).design.version as number;
  const first = await call('proposal_submit', { version, title: 'First thoughts', items: [need('a', 'It shows the time')] }); const base = await call('proposal_revise', { version, id: first.proposalId, why: 'It has to show the tide', items: [need('a', 'It shows the tide')], title: 'The wishes' });
  await call('proposal_submit', { version, title: 'A box for it', on: [base.proposalId], together: true, items: [{ id: 'case', op: { op: 'mech.do', do: { do: 'case.start', l: 80, w: 60, h: 30 } }, why: 'A box' }, need('b', 'It fits into a pocket')] }); await c.close();
  await page.goto(`${lab.url}/projects/${p.slug}/proposals`); await page.getByRole('button', { name: 'A box for it' }).click();
  await expect(page.locator('[data-waits]')).toContainText('"The wishes", which you have not decided about'); await expect(page.locator('[data-whole]')).toContainText('all of it or none'); await expect(page.getByRole('button', { name: /^Accept/ })).toBeDisabled(); await expect(page.getByRole('button', { name: /^Reject/ })).toBeEnabled();
  await page.getByRole('button', { name: 'First thoughts' }).click(); await expect(page.locator('[data-withdrawn]')).toContainText('replaced it with another version'); await expect(page.locator('[data-withdrawn]')).toContainText('It has to show the tide'); await expect(page.getByRole('button', { name: /^Accept/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'The wishes' }).click(); await page.getByRole('button', { name: 'Accept all' }).click(); await expect(page.getByText('1 accepted.').first()).toBeVisible();
  await page.getByRole('button', { name: 'A box for it' }).click(); await expect(page.locator('[data-waits]')).toHaveCount(0); await page.getByRole('button', { name: 'Accept all' }).click(); await expect(page.getByText('2 accepted.').first()).toBeVisible();
});
