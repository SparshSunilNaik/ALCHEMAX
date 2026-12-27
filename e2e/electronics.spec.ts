import { SHEET } from '../test/pdf.ts';
import { DECK, expect, test } from './kit.ts';

test('a confirmed incompatibility has to be read before it can come into the design', async ({ page, lab }) => {
  const deck = (await lab.get('/state')).projects[0]; const id = deck.id; const v = (await lab.get(`/projects/${id}`)).project.version;
  await lab.post(`/projects/${id}/replace`, { ref: 'DS1', componentId: 'adafruit-326' }); const pr = (await lab.get(`/projects/${id}`)).proposals[0]; expect(pr, 'a proposal is there').toBeTruthy();
  // Neither a click nor a program that skips the page gets around it.
  const all = pr.items.map((i: { id: string }) => i.id); const r = await lab.post(`/projects/${id}/proposals/${pr.id}/decide`, { version: v, accept: all, reject: [] }); expect(r.error).toMatch(/confirmed incompatibility/); expect((await lab.get(`/projects/${id}`)).project.version).toBe(v);
  await page.goto(`${lab.url}${DECK}/proposals`); const box = page.getByRole('checkbox', { name: /I have read this/ }); await expect(box).toBeVisible(); const go = page.getByRole('button', { name: 'Accept all' }); await expect(go).toBeDisabled(); await expect(page.getByText('Read the confirmed incompatibility above first.')).toBeVisible();
  await box.check(); await expect(go).toBeEnabled(); await go.click(); await expect.poll(async () => (await lab.get(`/projects/${id}`)).project.version).toBeGreaterThan(v);
});
test('an answer says whether an electrical check stands behind it', async ({ page, lab }) => {
  await page.goto(`${lab.url}/`); const ask = async (t: string) => { await page.locator('#ask').fill(t); await page.keyboard.press('Enter'); }; await ask('12 V for the Pi, which pin?'); const log = page.getByRole('log'); await expect(log).toContainText('No electrical check stands behind this answer'); await expect(log).toContainText('12 V compared with the records'); await expect(log).toContainText('Confirmed incompatibility');
});
test('pins go from the table of a datasheet into the library, after a person went through them', async ({ page, lab }) => {
  await page.goto(`${lab.url}/components`); await page.getByLabel('Datasheet file').setInputFiles({ name: 'qx77.pdf', mimeType: 'application/pdf', buffer: SHEET() }); await page.waitForURL(/review/); await page.getByRole('combobox', { name: /^Package/ }).selectOption({ label: 'SOIC, 7 pins, page 1' });
  const use = page.getByRole('button', { name: /^Use these/ }); await expect(use).toBeDisabled(); await page.getByRole('checkbox', { name: /I compared these lines/ }).check(); await expect(use).toBeDisabled(); await expect(page.getByText('1 pin has no kind yet')).toBeVisible(); await page.getByRole('checkbox', { name: 'Use pin 6, XQ' }).uncheck(); await use.click(); await expect(page.getByText('6 pins from the table on page 1')).toBeVisible();
  const lines = page.getByRole('region', { name: 'Electrical tables' }); await expect(lines).toContainText('Two lines disagree'); await lines.getByText('Absolute maximum').click(); await expect(lines).toContainText('These are never values to work with'); await lines.getByRole('button', { name: 'I compared them, approve these 2 lines' }).click(); await expect(lines).toContainText('2 of 5 approved');
  const id = page.url().split('/').pop()!; await expect.poll(async () => (await lab.get(`/research/${id}`)).doc.pins?.list.length).toBe(6); expect((await lab.get(`/research/${id}`)).doc.facts.filter((f: { status: string }) => f.status === 'approved')).toHaveLength(0);
});
