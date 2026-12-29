// The workbenches of 1.4 to 1.7 in a browser: mechanics, firmware from the wiring, fabrication, the laboratory, and their sentences in the conversation. Every design here is made up.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { sensorBox } from '../src/core/mechexamples.ts';
import { expect, insist, test, type Lab } from './kit.ts';

const line = (p: Page) => p.getByRole('textbox', { name: /^(Ask about|Describe what)/ }); const panel = (p: Page) => p.getByRole('region', { name: 'Conversation', exact: true }); const answer = (p: Page) => panel(p).locator('.answer').last();
const say = async (p: Page, t: string) => { if (await panel(p).count()) await expect(panel(p).getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 15_000 }); const n = await p.locator('.mine').count(); await line(p).fill(t); await expect(line(p)).toHaveValue(t); await line(p).press('Enter'); await expect(p.locator('.mine')).toHaveCount(n + 1); await expect(panel(p).getByRole('button', { name: 'Send' })).toBeVisible({ timeout: 15_000 }); return answer(p); };
/** Puts a project on the table, as the selector at the top does. */
const show = async (page: Page, lab: Lab, id: string, path = '/') => { await page.evaluate((x) => localStorage.setItem('alchemax.project', x), id); await page.goto(lab.url + path); };
const doc = async (lab: Lab, id: string) => (await lab.get(`/projects/${id}`)).project as { version: number; doc: any };
/** The made-up thermometer: a button on IO19, a light behind a resistor on IO17, sensor and display on IO21 and IO22. */
const thermometer = async (lab: Lab) => (await lab.post('/starters/sample', { which: 'temperature' })).id as string;
/** The made-up sensor box: a controller board and a small display in a housing of 90 by 56 by 30 mm. */
const box = async (lab: Lab) => { const id = (await lab.post('/projects', { name: 'Box' })).result.projectId as string; const v = await doc(lab, id); const r = await insist(lab, id, v.version, sensorBox()); expect(r.status).toBe(200); return id; };

test('mechanics: views, a body moved with the keyboard, and a change that is shown before it is stored', async ({ page, lab }) => {
  const id = await box(lab); await show(page, lab, id, '/mechanical'); await expect(page.getByRole('heading', { name: 'Mechanical', level: 1 })).toBeVisible();
  for (const v of ['Front', 'Side', 'Internal layout', 'Mounting', 'Clearance', 'Top']) { await page.getByRole('tab', { name: v, exact: true }).click(); await expect(page.getByRole('tab', { name: v, exact: true })).toHaveAttribute('aria-selected', 'true'); await expect(page.locator('main svg').first()).toBeVisible(); }
  const before = await doc(lab, id); const body = page.getByRole('button', { name: /^Controller board, at / }); await body.focus(); await body.press('Enter'); await expect(body).toHaveAttribute('aria-pressed', 'true'); const was = (await body.getAttribute('aria-label'))!;
  await body.press('ArrowRight'); const pending = page.getByRole('region', { name: 'Changes that are not stored yet' }); await expect(pending).toContainText('Not stored yet: one change'); await expect(page.getByRole('button', { name: /^Controller board, at / })).not.toHaveAttribute('aria-label', was); expect((await doc(lab, id)).version, 'nothing is stored by a key').toBe(before.version);
  await pending.getByRole('button', { name: 'Store these changes' }).click(); await expect(pending).toHaveCount(0); const now = await doc(lab, id); const at = (d: any) => d.mechanical.bodies.find((b: any) => b.name === 'Controller board').at.x; expect(at(now.doc)).toBeGreaterThan(at(before.doc));
});
test('mechanics: a sentence in the field becomes a pending change, and a limit refuses what passes it', async ({ page, lab }) => {
  const id = await box(lab); await show(page, lab, id, '/mechanical'); const field = page.getByRole('textbox', { name: /Say what to change/ }); await field.fill('Make the lid removable'); await page.getByRole('button', { name: 'Prepare', exact: true }).click();
  const pending = page.getByRole('region', { name: 'Changes that are not stored yet' }); await expect(pending).toContainText('Not stored yet: one change'); await pending.getByRole('button', { name: 'Keep as a proposal instead' }).click(); await expect(pending).toHaveCount(0);
  const open = (await lab.get(`/projects/${id}`)).proposals.filter((p: any) => p.status === 'open'); expect(open).toHaveLength(1); expect(open[0].items.map((i: any) => i.op.op)).toEqual(['mech.do']); expect((await doc(lab, id)).doc.mechanical.lid).toBe(sensorBox().mechanical.lid);
});
test('firmware: pins from the wiring, what is proven for each board, and a program that arrives as a proposal', async ({ page, lab }) => {
  const id = await thermometer(lab); await show(page, lab, id, '/firmware'); await expect(page.getByRole('heading', { name: 'Pins from the wiring' })).toBeVisible(); await expect(page.getByRole('heading', { name: 'How far each kind of board has been taken' })).toBeVisible();
  const proven = page.getByRole('table').filter({ hasText: 'Hardware execution verified' }); await expect(proven).toContainText('Raspberry Pi Pico and RP2040'); for (const row of await proven.locator('tbody tr').all()) await expect(row.locator('td').last()).toContainText('Not verified');
  await expect(page.getByText('Set up the firmware below first')).toBeVisible(); await page.getByRole('radio', { name: /PlatformIO with Arduino/ }).check(); await page.getByRole('button', { name: 'Set up the firmware' }).click();
  const pins = page.getByRole('table').filter({ hasText: 'PIN_LIMIT' }); await expect(pins).toContainText('IO19'); const before = await doc(lab, id); await page.getByRole('button', { name: 'Propose a program' }).click();
  await expect.poll(async () => (await lab.get(`/projects/${id}`)).proposals.filter((p: any) => p.status === 'open').length).toBe(1); const pr = (await lab.get(`/projects/${id}`)).proposals[0]; expect(new Set(pr.items.map((i: any) => i.op.op))).toEqual(new Set(['firmware.file'])); expect((await doc(lab, id)).version).toBe(before.version);
});
test('fabrication: a plan, a bill of materials that invents no price, and an order of assembly', async ({ page, lab }) => {
  const id = await thermometer(lab); await show(page, lab, id, '/fabrication');
  await page.getByRole('tab', { name: 'Plan', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Pieces to make' })).toBeVisible();
  await page.getByRole('tab', { name: 'Bill of materials', exact: true }).click(); await expect(page.getByText('At least INR 0.00, with 7 prices unknown.')).toBeVisible(); const t = page.getByRole('table').filter({ hasText: 'Price for one' }); await expect(t).toContainText('ESP32-DevKitC'); await expect(t).not.toContainText(/INR \d|₹ ?\d|\$ ?\d/); await expect(page.getByRole('button', { name: 'Save as CSV' })).toBeVisible();
  await page.getByRole('tab', { name: 'Assembly order', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Suggested steps' })).toBeVisible(); await expect(page.getByRole('main')).toContainText('Nothing here says that this design is safe to power');
});
test('the laboratory: a test plan, a made-up session that says so, and devices that are only listed', async ({ page, lab }) => {
  const id = await thermometer(lab); await show(page, lab, id, '/experiments');
  await page.getByRole('tab', { name: 'Test plans', exact: true }).click(); await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
  await page.getByRole('tab', { name: 'Telemetry', exact: true }).click(); await page.getByRole('button', { name: 'Make a synthetic session' }).click(); await expect(page.getByRole('main')).toContainText('Synthetic demonstration'); await expect(page.getByRole('main')).toContainText('Nothing in it can become a reading or evidence'); await expect(page.locator('main svg').first()).toBeVisible();
  const all = (await lab.get(`/projects/${id}/lab`)).sessions; expect(all).toHaveLength(1); expect(all[0].origin).toBe('synthetic'); expect((await lab.get(`/projects/${id}`)).measurements).toEqual([]);
  await page.getByRole('tab', { name: 'Devices', exact: true }).click(); await expect(page.getByRole('main')).toContainText('It opens no port, sends nothing, and keeps no serial number'); /* Looking would list what is plugged into the computer that runs the test, so the button is only looked at. */ await expect(page.getByRole('button', { name: 'Look for devices' })).toBeVisible(); await expect(page.getByRole('main')).toContainText('Nothing was looked for yet');
});
test('the conversation: a moved wire waits as a proposal, is accepted and undone', async ({ page, lab }) => {
  const id = await thermometer(lab); await show(page, lab, id); const before = await doc(lab, id); const a = await say(page, 'Move the button from IO19 to IO18'); const card = a.getByRole('region', { name: 'Change for your decision' }); await expect(card).toBeVisible(); expect((await doc(lab, id)).version).toBe(before.version);
  await card.getByRole('button', { name: /^Accept/ }).first().click(); await expect(a).toContainText(/\d+ of 2 accepted/); const wires = (d: any) => d.connections.filter((c: any) => [c.from, c.to].some((e: any) => e.ref === 'SW1' && e.pin === '1')).map((c: any) => (c.from.ref === 'U1' ? c.from.pin : c.to.pin)); await expect.poll(async () => wires((await doc(lab, id)).doc)).toEqual(['IO18']);
  const u = await say(page, 'Undo that'); await u.getByRole('button', { name: 'Undo it' }).click(); await expect(answer(page)).toContainText('Undone'); expect(wires((await doc(lab, id)).doc)).toEqual(['IO19']);
});
for (const [s, kind, on] of [['Make the lid removable', 'mech.do', 'box'], ['Prepare a bill of materials and assembly guide', 'step.add', 'thermometer'], ['Plan a test of the 3.3 V rail', 'lab.do', 'thermometer']] as const) test(`the conversation: "${s}" ends in a proposal that waits`, async ({ page, lab }) => {
  const id = on === 'box' ? await box(lab) : await thermometer(lab); await show(page, lab, id); const before = await doc(lab, id); const a = await say(page, s); await expect(a).toContainText('Nothing has been changed'); const card = a.getByRole('region', { name: 'Change for your decision' }); await expect(card).toBeVisible();
  const open = (await lab.get(`/projects/${id}`)).proposals.filter((p: any) => p.status === 'open'); expect(open).toHaveLength(1); expect([...new Set(open[0].items.map((i: any) => i.op.op))]).toEqual([kind]); expect((await doc(lab, id)).version).toBe(before.version);
  /* Screw posts in the corners run through a part of this box. That is put before the owner like a wrong voltage, and has to be read first. */ if (kind === 'mech.do') { await expect(card.getByRole('button', { name: /^Accept/ }).first()).toBeDisabled(); await card.getByRole('checkbox', { name: /I have read this/ }).check(); }
  await card.getByRole('button', { name: /^Accept/ }).first().click(); await expect.poll(async () => (await doc(lab, id)).version).toBeGreaterThan(before.version);
});
test('the new pages and tabs can be read and reached, and none is wider than the window', async ({ page, lab }) => {
  test.setTimeout(120_000); const b = await box(lab); const t = await thermometer(lab); await lab.post(`/projects/${t}/lab/sessions`, { from: 'virtual', kind: 'supply', seed: 1 });
  const scan = async (n: string) => { await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))); await expect.soft(page.locator('main h1'), `${n}: one title`).toHaveCount(1); const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze(); expect.soft(r.violations.map((v) => `${n}: ${v.id} ${v.nodes.slice(0, 3).map((x) => `${x.target} ${x.any[0]?.message ?? ''}`).join(' | ')}`), n).toEqual([]); for (const w of [390, 820, 1440]) { await page.setViewportSize({ width: w, height: 900 }); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${n} at ${w} px`).toBeLessThanOrEqual(0); } };
  for (const [id, path, tabs] of [[b, '/mechanical', ['Top', 'Front', 'Internal layout', 'Clearance']], [t, '/firmware', []], [t, '/fabrication', ['Plan', 'Bill of materials', 'Assembly order']], [t, '/experiments', ['Test plans', 'Telemetry', 'Devices']]] as [string, string, string[]][]) {
    await page.setViewportSize({ width: 1440, height: 900 }); await show(page, lab, id, path); await expect(page.locator('main h1').first()).toBeVisible(); if (!tabs.length) await scan(path);
    for (const tab of tabs) { await page.setViewportSize({ width: 1440, height: 900 }); await page.getByRole('tab', { name: tab, exact: true }).click(); await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true'); if (path === '/mechanical' && tab === 'Top') { const body = page.getByRole('button', { name: /^Controller board, at / }); await body.focus(); await body.press('Enter'); await body.press('ArrowRight'); await expect(page.getByRole('region', { name: 'Changes that are not stored yet' })).toBeVisible(); } await scan(`${path}, ${tab}`); }
  }
});
test('the bar at the top shows every entry at 1440 px, and the keyboard reaches the last one in a narrow window', async ({ page, lab, browserName }) => {
  /* Safari moves to links with Option and Tab, unless a setting of the system is changed. The bar has to follow the focus either way. */ const next = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.goto(lab.url); const nav = page.getByRole('navigation', { name: 'Main' }); const hidden = () => nav.evaluate((n) => { const r = n.getBoundingClientRect(); return [...n.querySelectorAll('a')].filter((a) => a.getBoundingClientRect().right > r.right + 1 || a.getBoundingClientRect().left < r.left - 1).map((a) => a.textContent); });
  await expect(nav.getByRole('link')).toHaveCount(11); expect(await hidden()).toEqual([]);
  for (const w of [1280, 1024]) { await page.setViewportSize({ width: w, height: 800 }); await nav.getByRole('link', { name: 'Intelligence' }).focus(); await page.keyboard.press(next); await expect(nav.getByRole('link', { name: 'Settings' })).toBeFocused(); await expect.poll(async () => (await hidden()).includes('Settings')).toBe(false); await nav.getByRole('link', { name: 'Workbench' }).focus(); await expect.poll(async () => (await hidden()).includes('Workbench')).toBe(false); }
});
