import type { Page } from '@playwright/test';
import { expect, test, type Lab } from './kit.ts';

const part = (p: Page, id: string) => p.locator(`.tpart[data-part=${id}]`); const label = (p: Page, id: string) => p.locator(`[data-call=${id}]`); const side = (p: Page) => p.getByRole('complementary', { name: 'Inspector' }); const view = (p: Page, n: string) => p.getByRole('tab', { name: n, exact: true });
const sample = async (page: Page, lab: Lab, which: 'climate' | 'plant') => { const r = await lab.post('/starters/sample', { which }); await page.evaluate((id) => localStorage.setItem('alchemax.project', id), r.id); await page.reload(); return r as { id: string; slug: string }; };

test('the Cyberdeck lies on the table with all its parts', async ({ page }) => { await expect(page.locator('.tpart[data-part]')).toHaveCount(13); await expect(page.locator('[data-call]')).toHaveCount(14); await expect(page.getByText('Conceptual illustration.')).toBeVisible(); await expect(page.locator('.stage')).not.toContainText(/facility|laborator/i); });
test('picking a part shows its real data, by mouse on the drawing and by keyboard on the label', async ({ page }) => {
  await part(page, 'U1').click(); await expect(side(page)).toContainText('Raspberry Pi 5 (8GB)'); await expect(side(page)).toContainText('800 mA typical, 2400 mA peak'); await expect(part(page, 'U1')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape'); await expect(side(page)).toContainText('This project'); await label(page, 'FAN1').focus(); await page.keyboard.press('Enter'); await expect(side(page)).toContainText('Raspberry Pi Active Cooler'); await expect(side(page)).toContainText('What would settle it');
});
test('an open question explains which evidence is missing', async ({ page }) => { await side(page).getByRole('button', { name: /Temperature inside a closed enclosure/ }).click(); await expect(side(page)).toContainText('What evidence is missing'); await expect(side(page)).toContainText('temperature reading'); });
test('separation moves the parts and they stay pickable', async ({ page }) => {
  const gap = async () => { const [a, b] = [await part(page, 'A1').boundingBox(), await part(page, 'U1').boundingBox()]; return (b!.y - a!.y) / a!.width; }; const open = await gap(); const s = page.getByLabel('Separation'); await s.focus(); await page.keyboard.press('Home'); await expect.poll(gap).toBeLessThan(open - 0.4); await part(page, 'U2').click(); await expect(side(page)).toContainText('ESP32-DevKitC');
});
test('perspectives share one selection and one project', async ({ page }) => {
  await label(page, 'U2').click(); await view(page, 'Architecture').click(); await expect(page.getByRole('group', { name: 'System map' }).getByRole('button', { name: /ESP32 front panel/ })).toHaveAttribute('aria-pressed', 'true');
  await view(page, 'Electrical').click(); await expect(page.locator('#wiring').getByRole('button', { name: /^U2,/ })).toHaveAttribute('aria-pressed', 'true'); await page.locator('#wiring .wire').first().focus(); await page.keyboard.press('Enter'); await expect(side(page)).toContainText('connection');
  await view(page, 'Diagnostics').click(); await expect(label(page, 'FAN1')).toContainText('open question'); await view(page, 'Fabrication').click(); await part(page, 'enclosure').click(); await expect(side(page)).toContainText('210 × 140 × 45 mm'); await expect(page.locator('.stage')).toContainText('216 mm'); await view(page, 'Fabrication').press('ArrowRight'); await expect(page.locator('.bench')).toHaveAttribute('data-view', 'diagnostics');
});
test('the layout is remembered for each project and can be reset', async ({ page, lab }) => {
  await view(page, 'Assembly').click(); const grip = page.getByRole('separator', { name: 'Inspector width' }); await grip.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await expect(grip).toHaveAttribute('aria-valuenow', '360'); await page.waitForTimeout(400);
  await sample(page, lab, 'climate'); await expect(page.locator('.bench')).toHaveAttribute('data-view', 'exploded'); await expect(grip).toHaveAttribute('aria-valuenow', '312');
  await page.getByLabel('Current project').selectOption({ label: 'CYBERDECK — Prototype Zero' }); await expect(page.locator('.bench')).toHaveAttribute('data-view', 'assembly'); await expect(grip).toHaveAttribute('aria-valuenow', '360'); await page.getByRole('button', { name: 'Layout' }).click(); await page.getByRole('button', { name: 'Reset the layout' }).click(); await expect(grip).toHaveAttribute('aria-valuenow', '312');
});
test('another project brings its own drawing, facts and unknowns', async ({ page, lab }) => {
  await label(page, 'U1').click(); await sample(page, lab, 'plant'); await expect(page.locator('.tpart[data-part]')).toHaveCount(6); await expect(part(page, 'M1')).toHaveAttribute('data-shape', 'motor'); await expect(page.locator('.who-am')).toContainText('fictional sample'); await expect(label(page, 'X1')).toContainText('size unknown'); await label(page, 'X1').click(); await expect(side(page)).toContainText('The exact part is not documented here');
  await view(page, 'Architecture').click(); await expect(page.getByRole('group', { name: 'System map' })).toContainText('Flap servo'); await view(page, 'Fabrication').click(); await expect(page.locator('.stage')).toContainText('no enclosure yet');
});
test('a damaged stored layout does no harm', async ({ page }) => { for (const x of ['{', '[]', '"x"', '{"__proto__":{"t":5}}', '7']) { await page.evaluate((v) => localStorage.setItem('alchemax.table', v), x); await page.reload(); await expect(page.locator('.tpart[data-part]')).toHaveCount(13); } });
test('the full table leaves only the invention, and Escape comes back', async ({ page }) => { await page.getByRole('button', { name: 'Full table' }).click(); await expect(page.locator('.bar')).toBeHidden(); await page.getByRole('button', { name: 'Leave full table' }).click(); await expect(page.locator('.bar')).toBeVisible(); });
