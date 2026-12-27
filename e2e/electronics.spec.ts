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
