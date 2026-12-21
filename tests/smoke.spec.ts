import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  answer,
  expectNoErrors,
  OLD_STORAGE_KEY,
  openFresh,
  openWith,
  saved,
  STORAGE_KEY,
  tap,
} from './helpers';

/* Every tab draws, empty and with real data; nothing throws anywhere. */

const TABS = ['today', 'list', 'cats', 'rooms', 'stats'];
const SAMPLE = './sample-backup.json';

test('every tab draws on a fresh install', async ({ page }) => {
  const errors = await openFresh(page);
  for (const tab of TABS) {
    await tap(page, `#tab-${tab}`);
    await expect(page.locator('main h1')).toBeVisible();
  }
  await expectNoErrors(errors);
});

test('every tab draws with real data', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  for (const tab of TABS) {
    await tap(page, `#tab-${tab}`);
    await expect(page.locator('main h1')).toBeVisible();
  }
  await tap(page, '#tab-rooms');
  await expect(page.locator('svg.plan g.room').first()).toBeVisible();
  await tap(page, '#tab-today');
  await expect(page.locator('main [data-card]').first()).toBeVisible();
  await expectNoErrors(errors);
});

test('add a task, tick it off, undo', async ({ page }) => {
  const errors = await openFresh(page);
  await tap(page, '#tab-list');
  await tap(page, '[data-new]');
  await page.locator('#f-name').fill('Water the plants');
  await page.locator('#f-every').fill('3');
  await page.locator('#f-unit').selectOption('d');
  await expect(page.locator('#f-hint')).toHaveText('Shown as: every 3 days');
  await tap(page, '[data-pts="1"]');
  await tap(page, '#f-save');
  await expect(page.locator('main .t-name', { hasText: 'Water the plants' })).toBeVisible();

  await tap(page, 'main [data-done]');
  await expect(page.locator('.toast')).toContainText('Water the plants');
  let tasks = (await saved(page)).tasks as Record<string, { done: number[] }>;
  expect(Object.values(tasks)[0].done).toHaveLength(1);

  await tap(page, '#undo-btn');
  tasks = (await saved(page)).tasks as Record<string, { done: number[] }>;
  expect(Object.values(tasks)[0].done).toHaveLength(0);
  await expectNoErrors(errors);
});

test('the steps needed: on the ledger, the list, the kinds and the estate', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-list');
  await expect(page.locator('[data-load-note]')).toContainText('steps a day');
  await tap(page, '#tab-cats');
  await expect(page.locator('.tile [data-load]').first()).toHaveText(/^[<\d.]+ steps a day$/);
  await tap(page, '#tab-rooms');
  await expect(page.locator('.section-title .sub')).toContainText('steps a day');

  await tap(page, '#tab-stats');
  const needed = page.locator('[data-needed]');
  await expect(needed.locator('.kv')).toHaveText(/^\d+\.\d$/);
  await tap(page, '[data-needed] [data-group]');
  await expect(needed.locator('.nl').first()).toBeVisible();
  await tap(page, '[data-needed] [data-by="cat"]');
  await expect(needed.locator('.nl')).toHaveCount(0);
  await expect(needed.locator('[data-group]').first()).toBeVisible();
  await expectNoErrors(errors);
});

test('steps changed by hand count for that day only; its number is kept for its key', async ({
  page,
}) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-today');
  const button = page.locator('[data-budget]');
  const estimate = await button.textContent();
  await tap(page, '[data-budget]');
  await page.locator('#dlg-in').fill('3');
  await answer(page, 'Save');
  await expect(button).toHaveText('3 steps');
  /* adding a task keeps the changed number */
  await tap(page, '[data-draft-for-me]');
  await expect(button).toHaveText('3 steps');

  /* the next day: as if the saved list were an earlier day's */
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.collections.today.current.date = '2026-01-02';
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  await page.reload();
  await expect(button).toHaveText(estimate!);
  expect((await saved(page)).budgets['2026-01-02']).toEqual({ budget: 3 });
  await expectNoErrors(errors);
});

test('a budget from before the estimate is kept for the keys of those days', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.collections.today = { current: { date: '2026-01-02', budget: 7, ids: [] } };
    delete data.collections.budgets;
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  await page.reload();
  await page.waitForSelector('nav.tabs');
  await expect.poll(async () => (await saved(page)).budgets).toEqual({ before: { budget: 7 } });
  const today = (await saved(page)).today as { current: { own: boolean } };
  expect(today.current.own).toBe(false);
  await expectNoErrors(errors);
});

test('the budget can change, and Draft for me fills it', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-today');
  await tap(page, '[data-budget]');
  await page.locator('#dlg-in').fill('3');
  await answer(page, 'Save');
  await expect(page.locator('[data-budget]')).toHaveText('3 steps');
  await expect(page.locator('.prog-text')).toContainText('of 3 steps drafted');
  await tap(page, '[data-draft-for-me]');
  await expect(page.locator('[data-card]')).toHaveCount(0);
  await expect(page.locator('.prog-text')).toContainText('of 3 steps done');
  await expectNoErrors(errors);
});

test('drafting the day: take any cards, redraft, stop, draft more', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-today');
  const cards = page.locator('main [data-card]');
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeLessThanOrEqual(3);

  /* take one: it joins the list, and the others stay on the table */
  const before = await cards.evaluateAll((all) => all.map((card) => card.dataset.card));
  const first = before[0]!;
  await tap(page, `[data-card="${first}"]`);
  await expect(page.locator(`main .task [data-open="${first}"]`)).toBeVisible();
  const today = (await saved(page)).today as { current: { ids: string[] } };
  expect(today.current.ids).toContain(first);
  const after = await cards.evaluateAll((all) => all.map((card) => card.dataset.card));
  expect(after).not.toContain(first);
  if (before.length > 1 && after.length) {
    expect(after).toContain(before[1]);
  }

  /* Redraft: new cards, not the ones just passed over (enough tasks fit) */
  await tap(page, '[data-redraft]');
  const redrafted = await cards.evaluateAll((all) => all.map((card) => card.dataset.card));
  expect(redrafted.length).toBeGreaterThan(0);
  for (const id of redrafted) {
    expect(after).not.toContain(id);
  }

  /* Enough for today, then Draft more */
  await tap(page, '[data-enough]');
  await expect(cards).toHaveCount(0);
  await tap(page, '[data-draft-more]');
  await expect(cards.first()).toBeVisible();
  await expectNoErrors(errors);
});

test('a task goes on today from the list, the kinds and the estate, and off again', async ({
  page,
}) => {
  const errors = await openWith(page, SAMPLE);
  const ids = async () => ((await saved(page)).today as { current: { ids: string[] } }).current.ids;
  await tap(page, '#tab-today');
  await expect(page.locator('main [data-totoday]')).toHaveCount(0);

  for (const tab of ['list', 'cats', 'rooms']) {
    await tap(page, `#tab-${tab}`);
    if (tab === 'cats') {
      /* the kind open at first has only free tasks, all on today already */
      await tap(page, '.tile:has-text("Floors")');
    }
    const id = (await page.locator('main [data-totoday]').first().getAttribute('data-totoday'))!;
    expect(await ids()).not.toContain(id);
    await tap(page, `[data-totoday="${id}"]`);
    expect(await ids()).toContain(id);
    const row = page.locator('main .task', { has: page.locator(`[data-open="${id}"]`) });
    await expect(row).toContainText('on today');
    await expect(row.locator('[data-totoday]')).toHaveCount(0);

    await tap(page, '#tab-today');
    await expect(page.locator(`main .task [data-open="${id}"]`)).toBeVisible();

    await tap(page, `#tab-${tab}`);
    await tap(page, `[data-untoday="${id}"]`);
    expect(await ids()).not.toContain(id);
    await expect(row.locator('[data-totoday]')).toBeVisible();
  }
  await expectNoErrors(errors);
});

test('categories: add, rename, delete', async ({ page }) => {
  const errors = await openFresh(page);
  await tap(page, '#tab-cats');
  await tap(page, '[data-newcat]');
  await page.locator('#dlg-in').fill('Garden');
  await answer(page, 'Add category');
  await expect(page.locator('.section-title h2')).toHaveText('Garden');
  await tap(page, '.cat-tools .btn:not(.danger)');
  await page.locator('#dlg-in').fill('Balcony');
  await answer(page, 'Save');
  await expect(page.locator('.tile.sel .tn')).toHaveText('Balcony');
  await tap(page, '.cat-tools .btn.danger');
  await answer(page, 'Delete');
  await expect(page.locator('.tile .tn', { hasText: 'Balcony' })).toHaveCount(0);
  await expectNoErrors(errors);
});

test('plan editor: add a room, a window, save', async ({ page }) => {
  const errors = await openFresh(page);
  await tap(page, '#tab-rooms');
  await tap(page, '[data-edit-plan]');
  await tap(page, '#ed-add');
  /* choosing the kind of room suggests its name and furniture */
  await tap(page, '[data-type="kitchen"]');
  await expect(page.locator('#r-name')).toHaveValue('Kitchen');
  await expect(page.locator('.piece-pick input:checked')).toHaveCount(4);
  await tap(page, '[data-piece="fridge"]');
  await tap(page, '#r-save');
  await expect(page.locator('#ed-svg .eroom')).toHaveCount(1);
  await expect(page.locator('#ed-svg .piece').first()).toBeAttached();

  /* place a window: tap the button, then tap the room's top wall */
  await tap(page, '#ed-win');
  const wall = page.locator('#ed-svg [data-h="e:0"].he');
  const box = (await wall.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + 20, box.y + box.height / 2);
  await expect(page.locator('#ed-svg .win')).toHaveCount(1);

  await tap(page, '#ed-save');
  await expect(page.locator('svg.plan g.room')).toHaveCount(1);
  const plan = (await saved(page)).plan as {
    main: { rooms: Array<{ type?: string; furniture?: string[] }>; features: unknown[] };
  };
  expect(plan.main.rooms).toHaveLength(1);
  expect(plan.main.rooms[0].type).toBe('kitchen');
  expect(plan.main.rooms[0].furniture).toEqual(['counter', 'stove', 'table']);
  expect(plan.main.features).toHaveLength(1);

  /* The estate draws the furniture, and can hide it */
  await expect(page.locator('svg.plan .piece').first()).toBeAttached();
  await tap(page, '[data-furniture]');
  await expect(page.locator('svg.plan .piece')).toHaveCount(0);
  await expect(page.locator('[data-furniture]')).toHaveText('Show furniture');
  await expectNoErrors(errors);
});

test('a room without a kind gets one suggested from its name', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-rooms');
  await expect(page.locator('[data-furniture]')).toHaveCount(0);
  await tap(page, '[data-edit-plan]');
  await tap(page, '#ed-svg [data-h="r:bath"]');
  await tap(page, '#ed-room');
  await expect(page.locator('[data-type="bathroom"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#r-name')).toHaveValue('Bathroom');
  await tap(page, '#r-save');
  await tap(page, '#ed-save');
  await expect(page.locator('svg.plan g.room[data-room="bath"] .piece')).toHaveCount(3);

  /* a task in that room guesses what it is about */
  await tap(page, '[data-new]');
  await page.locator('#f-room').selectOption('bath');
  await page.locator('#f-name').fill('Scrub the tub');
  await expect(page.locator('#f-target option').first()).toHaveText('Guess: Bathtub');
  await expectNoErrors(errors);
});

test('a backup saves and restores', async ({ page }) => {
  const errors = await openWith(page, SAMPLE);
  await tap(page, '#tab-stats');
  const download = page.waitForEvent('download');
  await tap(page, '[data-export]');
  const file = await (await download).path();

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await tap(page, '#tab-stats');
  await page.locator('input[type=file]').setInputFiles(file);
  await answer(page, 'Replace');
  await tap(page, '#tab-list');
  await expect(page.locator('main .task')).toHaveCount(84);
  await expectNoErrors(errors);
});

/* The app was called Home Rounds: its data and its backups come along. */

test('data saved under the old name is carried over', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const backup = readFileSync(new URL(SAMPLE, import.meta.url), 'utf8').replace(
    '"app": "holly"',
    '"app": "home-rounds"',
  );
  await page.goto('/');
  await page.evaluate(
    ([key, value]) => {
      localStorage.clear();
      localStorage.setItem(key, value);
    },
    [OLD_STORAGE_KEY, backup],
  );
  await page.reload();
  await tap(page, '#tab-list');
  await expect(page.locator('main .task')).toHaveCount(84);
  expect(await page.evaluate((key) => localStorage.getItem(key) !== null, STORAGE_KEY)).toBe(true);
  await expectNoErrors(errors);
});

test('a backup made under the old name restores', async ({ page }) => {
  const errors = await openFresh(page);
  const backup = readFileSync(new URL(SAMPLE, import.meta.url), 'utf8').replace(
    '"app": "holly"',
    '"app": "home-rounds"',
  );
  await tap(page, '#tab-stats');
  await page.locator('input[type=file]').setInputFiles({
    name: 'home-rounds-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backup),
  });
  await answer(page, 'Replace');
  await tap(page, '#tab-list');
  await expect(page.locator('main .task')).toHaveCount(84);
  await expectNoErrors(errors);
});

test('the house: the day counter, lamps on the estate', async ({ page }) => {
  const errors = await openFresh(page);
  await tap(page, '#tab-today');
  await expect(page.locator('.kicker')).toHaveText('DAY 1');

  await openWith(page, SAMPLE);
  await tap(page, '#tab-rooms');
  await expect(page.locator('main .head .sub')).toContainText(/Lamps lit in \d+ of \d+ rooms/);
  await tap(page, '#tab-stats');
  await expect(page.locator('[data-lamps] .kv')).toBeVisible();
  await expect(page.locator('[data-keys] .kv')).toHaveText(/^\d+$/);
  await expectNoErrors(errors);
});

test('signed out, Draft the day offers Sign in and The ledger has the Account card', async ({
  page,
}) => {
  const errors = await openFresh(page);
  await tap(page, '#tab-today');
  await expect(page.locator('.sign-in[data-act="account"]')).toBeVisible();
  await tap(page, '#tab-stats');
  await expect(page.locator('[data-account="signed-out"]')).toBeVisible();
  await expect(page.locator('[data-storage="device"]')).toBeVisible();
  await expectNoErrors(errors);
});
