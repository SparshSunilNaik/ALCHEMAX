import AxeBuilder from '@axe-core/playwright';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, test } from './kit.ts';

test('the Intelligence page keeps what was tried apart from what was only read', async ({ page, lab }) => {
  await page.goto(`${lab.url}/intelligence`); const rules = page.locator('[data-provider=rules]'); await expect(rules).toContainText('Always there');
  await expect(page.locator('[data-provider=ollama]')).toContainText('Ollama is not running.');
  const cc = page.locator('[data-provider=claude-code]'); await expect(cc).toContainText('You start it, and it connects to ALCHEMAX'); await expect(cc).toContainText('Uses the allowance of your plan'); await expect(cc).not.toContainText('Has used a tool here');
  await cc.getByText('What it can do, and how that is known').click(); await expect(cc.getByRole('row', { name: /Tools/ })).toContainText('Its maker says so, not tried'); await cc.getByText('What was really tried').click(); await expect(cc).toContainText('Not shown');
  await rules.getByText('What it can do, and how that is known').click(); await expect(rules.getByRole('row', { name: /Offline/ })).toContainText('Built that way');
});
test('the tools and limits are written out for the owner', async ({ page, lab }) => {
  // The list above comes a moment later and moves the page, so a click waits for it.
  await page.goto(`${lab.url}/intelligence`); await expect(page.locator('[data-provider=opencode]')).toBeVisible(); await expect(page.getByRole('button', { name: 'Hand over a task' })).toBeVisible(); const box = page.getByRole('heading', { name: 'Tools and limits' }).locator('..'); await box.getByText('What each tool does').click(); await expect(box).toContainText('at most 16 steps, 4 minutes and 6 questions to a model'); await expect(box.getByRole('region', { name: 'Simulated' })).toContainText('Simulate a small circuit'); await expect(box.getByRole('row', { name: /Build firmware/ })).toContainText('No'); expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
});
test('the page says whether a program is connected to this copy, and how to start it here', async ({ page, lab }) => {
  const client = (name: string) => { const c = new Client({ name, version: '1' }); return c.connect(new StdioClientTransport({ command: process.execPath, args: ['src/mcp/server.ts'], env: { PATH: process.env.PATH ?? '', HOME: lab.dir, ALCHEMAX_DATA: lab.dir }, stderr: 'ignore' })).then(() => c); };
  const c = await client('claude-code'); await expect.poll(async () => (await lab.get('/providers')).providers.find((p: { id: string }) => p.id === 'claude-code').link?.open).toBe(1);
  await page.goto(`${lab.url}/intelligence`); const here = page.getByLabel('This copy of ALCHEMAX'); await expect(here).toContainText('90 tools'); await expect(here).toContainText(lab.dir);
  const cc = page.locator('[data-provider=claude-code]'); await expect(cc.locator('[data-link=open]')).toContainText('Connected now, 90 tools'); await expect(cc.locator('.copy code')).toHaveText(process.platform === 'win32' ? /^cd \/d ".*" && claude$/ : /^cd '.*' && claude$/); await expect(page.locator('[data-provider=codex] [data-link=never]')).toContainText('It has not connected to this copy');
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]); await c.close(); await expect.poll(async () => (await lab.get('/providers')).providers.find((p: { id: string }) => p.id === 'claude-code').link.open).toBe(0);
  await page.reload(); await expect(cc.locator('[data-link=closed]')).toContainText('Not connected now. Last connected');
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
