import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, test } from './kit.ts';

test.use({ web: true }); const root = join(import.meta.dirname, '..');
test('a program hands in two quotes, and the owner finds out which one is true', async ({ page, lab }) => {
  test.slow(); await page.goto(`${lab.url}/intelligence`); await page.getByRole('button', { name: 'Hand over a task' }).click(); const form = page.getByRole('dialog'); await form.getByLabel('What should it do?').fill('What current does the Klimax 42 need?'); await form.getByRole('radio', { name: /^Codex/ }).check(); await form.getByRole('checkbox', { name: /Look up parts/ }).check(); await form.getByRole('button', { name: 'Show what it will read' }).click(); await form.getByRole('button', { name: 'Prepare the task' }).click();
  const task = page.getByRole('region', { name: 'Task for Codex' }); const line = (await task.locator('.copy code').innerText()).trim(); const folder = /'(.+)\/start\.sh'/.exec(line)?.[1] ?? line.replace(/^sh /, '').replace(/\/start\.sh$/, '');
  const c = new Client({ name: 'codex-mcp-client', version: '1' }); await c.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'src/mcp/server.ts')], env: { PATH: process.env.PATH ?? '', ALCHEMAX_DATA: lab.dir, ALCHEMAX_TASK_FILE: join(folder, 'code') }, stderr: 'ignore' })); const call = async (name: string, a: object = {}) => ((await c.callTool({ name, arguments: a as Record<string, unknown> })) as { content: { text: string }[] }).content[0]!.text;
  const { project } = JSON.parse(await call('task_context')) as { project: string }; const one = { project, name: 'Klimax 42', url: 'https://www.sunon.com/products/acme-klimax-42-sensor', title: 'Klimax 42 sensor', property: 'supplyMa', retrieved: '2026-12-20' };
  expect(await call('evidence_submit', { ...one, quote: 'Operating current 3mA' })).toContain('Not checked'); await call('evidence_submit', { ...one, quote: 'Operating current 900mA' }); await call('task_finish', { summary: 'It needs 3 mA' }); await c.close();
  const finds = task.getByRole('region', { name: 'Quotes from documents' }); await expect(finds.getByRole('listitem')).toHaveCount(2, { timeout: 8000 }); const good = finds.getByRole('listitem').filter({ hasText: 'current 3mA' }); const bad = finds.getByRole('listitem').filter({ hasText: '900mA' }); await expect(good).toContainText('Not checked'); await expect(good.getByRole('button', { name: 'Review this document' })).toHaveCount(0);
  await bad.getByRole('button', { name: 'Open the source and check' }).click(); await expect(bad).toContainText('The words are not there', { timeout: 15_000 }); await good.getByRole('button', { name: 'Open the source and check' }).click(); await expect(good).toContainText('The words are there', { timeout: 15_000 }); await expect(good).toContainText('Rules read "3 mA" out of them'); await expect(finds).toContainText('A quote is no specification'); expect((await new AxeBuilder({ page }).include('.task').analyze()).violations).toEqual([]);
  if (process.env.SHOT) await task.screenshot({ path: process.env.SHOT });
  await good.getByRole('button', { name: 'Review this document' }).click(); await expect(page).toHaveURL(/\/components\/review\//); await expect(page.getByRole('heading', { name: 'Klimax 42' }).first()).toBeVisible();
  await page.goto(`${lab.url}/components/reviews`); await bad.or(page.getByRole('listitem').filter({ hasText: '900mA' })).first().getByRole('button', { name: 'Delete' }).click(); await expect(page.getByRole('listitem').filter({ hasText: '900mA' })).toHaveCount(0);
});
