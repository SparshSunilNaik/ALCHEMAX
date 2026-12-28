import type { Page } from '@playwright/test';
import { expect, test } from './kit.ts';

const open = async (p: Page, tool: string, name: string) => { await p.locator(`.shelf [data-tool=${tool}]`).click(); const r = p.getByRole('region', { name, exact: true }); await expect(r).toBeVisible(); return r; };
const pick = (p: Page, id: string) => p.locator(`[data-call=${id}]`).click();
test('instruments that calculate show real figures and what they leave out', async ({ page }) => {
  let r = await open(page, 'power', 'Power'); await expect(r).toContainText('Calculated.'); await expect(r).toContainText('peak at least 4.483 A, limit 5 A'); await expect(r).toContainText('Cannot be judged yet.'); await expect(r).toContainText('No current is known for KB1, FAN1');
  r = await open(page, 'volts', 'Voltages'); await expect(r.locator('tr', { hasText: '3V3_AUX' })).toContainText('3.3 V'); await expect(r).toContainText('No voltage has been recorded');
  r = await open(page, 'size', 'Dimensions'); await expect(r.locator('tr', { hasText: 'DS1' })).toContainText('189.5'); await expect(r.locator('tr', { hasText: 'U1 Raspberry' })).toContainText('unknown'); await expect(r).toContainText('216 × 146 × 51 mm');
});
test('instruments follow the part picked on the table', async ({ page }) => {
  await pick(page, 'U2'); await page.getByRole('complementary', { name: 'Inspector' }).getByRole('button', { name: 'Pins' }).click(); let r = page.getByRole('region', { name: 'Pinout', exact: true }); await expect(r.locator('tr', { hasText: 'IO25' }).first()).toBeVisible(); await expect(r.locator('tr', { hasText: '1 on J2' }).first()).toContainText('DS2 VIN');
  await r.getByLabel('Part').selectOption('DS2'); await expect(page.locator('.tpart[data-part=DS2]')).toHaveAttribute('aria-pressed', 'true');
  r = await open(page, 'datasheet', 'Datasheet'); await expect(r.getByRole('link', { name: 'Source' }).first()).toHaveAttribute('href', /^https:/);
  r = await open(page, 'parts', 'Catalogue'); await r.getByLabel('Search the catalogue').fill('pico 2'); await r.getByRole('button', { name: /Pico 2/ }).first().click(); await expect(r.locator('th')).toHaveCount(3);
});
test('no signal is drawn before one is recorded, and then it says it is simulated', async ({ page, lab }) => {
  let r = await open(page, 'scope', 'Scope'); await expect(r).toContainText('No signal has been recorded'); await expect(r.locator('svg')).toHaveCount(0); await expect((await open(page, 'waves', 'Simulations')).locator('svg')).toHaveCount(0);
  const id = (await lab.get('/state')).projects[0].id; expect((await lab.post('/simulate', { projectId: id, model: 'rc', engine: 'analytical', params: {} })).status).toBe('succeeded');
  r = await open(page, 'scope', 'Scope'); await expect(r.getByRole('img', { name: /simulated voltage over time/ })).toBeVisible(); await expect(r).toContainText('Not a capture from a real circuit'); const before = await r.locator('svg path[stroke]').first().getAttribute('d'); await r.getByLabel('Volts per square').selectOption({ label: '5 V' }); expect(await r.locator('svg path[stroke]').first().getAttribute('d')).not.toBe(before);
  const at = r.locator('dl dd').first(); const was = await at.textContent(); await r.getByLabel('Cursor').focus(); await page.keyboard.press('ArrowRight'); await expect(at).not.toHaveText(was!); r = await open(page, 'waves', 'Simulations'); await expect(r).toContainText('What it leaves out');
});
test('rules, compiler, serial and notebook keep their promises', async ({ page }) => {
  let r = await open(page, 'rules', 'Rules'); await expect(r).toContainText('38 rules'); await expect(r).toContainText('Never recorded as evidence'); await r.getByRole('button', { name: 'Run and record' }).click(); await expect(r).toContainText('Last recorded just now', { timeout: 15_000 });
  r = await open(page, 'compiler', 'Compiler'); await expect(r).toContainText('no firmware yet'); r = await open(page, 'serial', 'Serial'); await expect(r).toContainText('No port has been opened');
  r = await open(page, 'notes', 'Notes'); await r.getByLabel('Title').fill('Knob feels loose'); await r.getByRole('button', { name: 'Write it down' }).click(); await expect(r.locator('ul.list')).toContainText('Knob feels loose');
});
test('the panel resizes, closes and is remembered', async ({ page }) => { await open(page, 'power', 'Power'); const g = page.getByRole('separator', { name: 'Instrument panel height' }); await g.focus(); await page.keyboard.press('ArrowUp'); await expect(g).toHaveAttribute('aria-valuenow', '274'); await page.waitForTimeout(400); await page.reload(); await expect(page.getByRole('region', { name: 'Power', exact: true })).toBeVisible(); await page.locator('.shelf [data-tool=power]').click(); await expect(g).toHaveCount(0); });
test('nobody stands on the controls or the caption', async ({ page, lab }) => { const id = (await lab.get('/state')).projects[0].id; await lab.post(`/projects/${id}/validate`); await expect(page.locator('.who[data-engineer=volt]')).toHaveAttribute('data-spot', /tool:rules/, { timeout: 12_000 }); await expect(page.locator('.who[data-mood=success]')).toHaveCount(1, { timeout: 12_000 }); const hit = await page.evaluate(() => { const v = document.querySelector('.who[data-engineer=volt] canvas')!.getBoundingClientRect(); return ['.lens', '.honest'].filter((q) => { const r = document.querySelector(q)!.getBoundingClientRect(); return v.left < r.right && v.right > r.left && v.top < r.bottom - 6 && v.bottom > r.top + 6; }); }); expect(hit).toEqual([]); });
test('an edit is followed through to every result, and an older result is marked', async ({ page, lab }) => {
  const id = (await lab.get('/state')).projects[0].id; await lab.post(`/projects/${id}/budget`); await lab.post(`/projects/${id}/revisions`, { label: 'Before the limit' }); await page.goto(`${lab.url}/projects/cyberdeck-prototype-zero/parts`);
  await page.locator('summary', { hasText: '5.1 V main, 5.1 V' }).click(); await page.getByLabel('Source limit').first().fill('4000'); await page.getByLabel('Source limit').first().press('Enter'); await expect(page.getByRole('status').filter({ hasText: 'main' })).toContainText('New error: 5.1 V main is overloaded at peak');
  const v = await lab.get(`/projects/${id}`); expect(v.evidence[0]).toMatchObject({ kind: 'power-budget', older: null, now: 'changed' }); await page.goto(`${lab.url}/projects/cyberdeck-prototype-zero`); await expect(page.getByText('Out of date').first()).toBeVisible();
  await page.goto(lab.url); const r = await open(page, 'compare', 'Compare'); const again = r.getByRole('region', { name: 'Worked out again' }); await expect(again).toContainText('Limit of 5.1 V main'); await expect(again).toContainText('5 A to 4 A'); await expect(again).toContainText('Same result as before'); await expect(r).toContainText(/\d+ findings are in both/);
});
