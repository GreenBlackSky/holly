import { expect, test } from '@playwright/test';
import { defaultTasks, missingDefaults } from '../src/lib/default-tasks';
import { PIECE_IDS, ROOM_TYPES } from '../src/lib/plan/furniture';
import type { Plan, Room } from '../src/lib/plan/geometry';
import { POINT_VALUES, type Task } from '../src/lib/tasks';
import { expectNoErrors, openWith, saved, tap } from './helpers';

/* The default tasks suggested for a room and for the whole home. */

const room = (details: Partial<Room>): Room => ({
  id: 'r',
  name: 'Room',
  pts: [
    [0, 0],
    [8, 0],
    [8, 8],
    [0, 8],
  ],
  ...details,
});
const planWith = (only: Room, features: Plan['features'] = []): Plan => ({
  rooms: [only],
  features,
});
const names = (plan: Plan, id = 'r'): string[] => defaultTasks(plan, id).map((task) => task.name);

test('every kind of room has tasks, each named once, with valid steps', () => {
  for (const type of ROOM_TYPES) {
    const plan = planWith(room({ type: type.id, furniture: [...PIECE_IDS] }));
    for (const id of ['r', 'home']) {
      const list = defaultTasks(plan, id);
      expect(list.length).toBeGreaterThan(0);
      expect(new Set(list.map((task) => task.name)).size).toBe(list.length);
      for (const task of list) {
        expect(POINT_VALUES).toContain(task.pts);
      }
    }
  }
});

test('a room’s tasks follow its furniture, windows and doors', () => {
  const bare = names(planWith(room({ type: 'bathroom', furniture: ['shower'] })));
  expect(bare).toContain('Scrub the shower');
  expect(bare).not.toContain('Scrub the bathtub');
  expect(bare).not.toContain('Wash the windows');
  const open = names(
    planWith(room({ type: 'bathroom', furniture: ['shower'] }), [
      { id: 'w', type: 'window', x1: 2, y1: 0, x2: 4, y2: 0 },
      { id: 'd', type: 'door', x1: 0, y1: 2, x2: 0, y2: 4 },
    ]),
  );
  expect(open).toContain('Wash the windows');
  expect(open).toContain('Wipe the door and handles');
});

test('a room with no kind yet goes by its name', () => {
  expect(names(planWith(room({ name: 'Bathroom' })))).toContain('Scrub the bathtub');
});

test('tasks a room already has are not suggested again', () => {
  const plan = planWith(room({ type: 'toilet', furniture: ['toilet'] }));
  const own = { id: 'x', name: 'clean the TOILET ', room: 'r' } as Task;
  const missing = missingDefaults(plan, 'r', [own]).map((task) => task.name);
  expect(missing).not.toContain('Clean the toilet');
  expect(missing).toContain('Mop the floor');
  expect(missingDefaults(plan, 'r', [{ ...own, room: 'other' }])).toHaveLength(missing.length + 1);
});

test('default tasks: untick one, add the rest, undo', async ({ page }) => {
  const errors = await openWith(page, './sample-backup.json');
  await tap(page, '#tab-rooms');
  await tap(page, '.plan-foot [data-room="home"]');
  const before = Object.keys((await saved(page)).tasks).length;
  await tap(page, '[data-defaults]');
  /* the pet tasks are listed, but not ticked */
  await expect(page.locator('[data-default="Scoop the litter box"]')).not.toBeChecked();
  await tap(page, '[data-default="Wash the curtains"]');
  const count = await page.locator('[data-default]:checked').count();
  await tap(page, '#defaults-add');
  await expect(page.locator('#defaults-add')).toHaveCount(0);
  const tasks = Object.values((await saved(page)).tasks) as Task[];
  expect(tasks).toHaveLength(before + count);
  expect(tasks.find((task) => task.name === 'Dust the lamps')?.room).toBe('home');
  expect(tasks.some((task) => task.name === 'Wash the curtains')).toBe(false);
  await page.getByRole('button', { name: 'Undo' }).tap();
  await expect.poll(async () => Object.keys((await saved(page)).tasks).length).toBe(before);
  await expectNoErrors(errors);
});
