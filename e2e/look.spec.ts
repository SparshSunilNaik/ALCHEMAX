import AxeBuilder from '@axe-core/playwright';
import { expect, PAGES, test } from './kit.ts';

test.setTimeout(90_000);
// Each page is opened twice: once as on a desk, where names, contrast, title and focus are looked at, and once as on a phone, which then grows to a tablet and to a large screen. Every finding names its page, and one does not hide the next.
const GROUPS = 6;
for (let g = 0; g < GROUPS; g++) test(`every page can be read, reached and seen whole, part ${g + 1}`, async ({ page, lab }) => {
  for (const [n, u] of PAGES.filter((_, i) => i % GROUPS === g)) {
    await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(lab.url + u); await expect.soft(page.locator('main h1'), `${n}: one title`).toHaveCount(1); await page.waitForTimeout(350);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze(); expect.soft(r.violations.map((v) => `${n}: ${v.id} ${v.nodes.slice(0, 3).map((x) => `${x.target} ${x.any[0]?.message ?? ''}`).join(' | ')}`), n).toEqual([]);
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); expect.soft(await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return `${s.outlineStyle} ${s.outlineWidth} ${s.boxShadow}`; }), `${n}: focus`).not.toMatch(/^none 0px none$/);
    await page.setViewportSize({ width: 390, height: 844 }); await page.goto(lab.url + u); await expect(page.locator('main h1').first()).toBeAttached();
    for (const [w, h] of [[390, 844], [820, 1180], [1920, 1080]] as const) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${n} at ${w} px`).toBeLessThanOrEqual(0); }
  }
});
test('open drawers and dialogs are accessible too', async ({ page, lab }) => { const scan = async (n: string) => { /* Colours are only meaningful once a panel has finished fading in. */ await page.waitForTimeout(60); await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))); const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze(); expect.soft(r.violations.map((v) => `${n}: ${v.id} ${v.nodes.slice(0, 2).map((x) => `${x.target} ${x.any[0]?.message ?? ''}`).join(' ')}`)).toEqual([]); }; await page.locator('.who[data-engineer=scout]').click({ force: true }); await scan('engineer'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Activity', exact: true }).click(); await scan('activity'); await page.getByRole('button', { name: 'Guide' }).click(); await scan('guide'); await page.keyboard.press('Escape'); await page.keyboard.press('ControlOrMeta+k'); await scan('palette'); await page.goto(`${lab.url}/projects`); await page.getByRole('button', { name: 'Empty project' }).click(); await scan('dialog'); });
