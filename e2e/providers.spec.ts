import { expect, test } from './kit.ts';

test('the Intelligence page keeps what was tried apart from what was only read', async ({ page, lab }) => {
  await page.goto(`${lab.url}/intelligence`); const rules = page.locator('[data-provider=rules]'); await expect(rules).toContainText('Always there');
  await expect(page.locator('[data-provider=ollama]')).toContainText('Ollama is not running.');
  const cc = page.locator('[data-provider=claude-code]'); await expect(cc).toContainText('You start it, and it connects to ALCHEMAX'); await expect(cc).toContainText('Uses the allowance of your plan'); await expect(cc).not.toContainText('Has used a tool here');
  await cc.getByText('What it can do, and how that is known').click(); await expect(cc.getByRole('row', { name: /Tools/ })).toContainText('Its maker says so, not tried'); await cc.getByText('What was really tried').click(); await expect(cc).toContainText('Not shown');
  await rules.getByText('What it can do, and how that is known').click(); await expect(rules.getByRole('row', { name: /Offline/ })).toContainText('Built that way');
});
