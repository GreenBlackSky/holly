import { expect, test } from '@playwright/test';
import { keysEarned } from '../src/lib/house';
import {
  judgeLoad,
  loadGroups,
  loadOf,
  loadText,
  minutesText,
  pace,
  suggestedSteps,
} from '../src/lib/load';
import type { Task } from '../src/lib/tasks';
import { budgetOn } from '../src/lib/today';

/* The steps a day the house needs (lib/load.ts), and each day's budget for
   the keys. Plain functions: no page is opened. */

const DAY = 86_400_000;
const NOW = new Date(2026, 5, 18, 9, 0).getTime();

const task = (id: string, fields: Partial<Task>): Task => ({
  id,
  name: id,
  room: 'kitchen',
  cat: 'floors',
  every: 1,
  unit: 'd',
  pts: 1,
  done: [],
  created: NOW - 100 * DAY,
  ...fields,
});

/** Done once a day for the last `days` days. */
const daily = (days: number): number[] =>
  Array.from({ length: days }, (_, i) => NOW - (days - i) * DAY);

test('the load is the steps of each task over the days between', () => {
  const tasks = [
    task('counters', {}),
    task('sweep', { pts: 2, every: 2 }),
    task('tub', { pts: 4, unit: 'w', room: 'bath', cat: 'fixtures' }),
    task('free', { pts: 0 }),
  ];
  expect(loadOf(tasks)).toBeCloseTo(2 + 4 / 7);
  expect(loadOf([task('yearly', { pts: 4, every: 2, unit: 'y' })])).toBeCloseTo(8 / 365.25);

  const byRoom = loadGroups(tasks, 'room');
  expect(byRoom.map((group) => group.id)).toEqual(['kitchen', 'bath']);
  expect(byRoom[0].tasks.map((other) => other.id)).not.toContain('free');
  expect(loadGroups(tasks, 'cat').map((group) => group.id)).toEqual(['floors', 'fixtures']);
});

test('the suggestion leaves some spare and fits the biggest task', () => {
  expect(suggestedSteps([])).toBe(6);
  expect(suggestedSteps(Array.from({ length: 10 }, (_, i) => task(`t${i}`, {})))).toBe(11);
  expect(suggestedSteps([task('big', { pts: 4, unit: 'm' })])).toBe(4);
  expect(suggestedSteps([task('free', { pts: 0 })])).toBe(6);
});

test('loads and minutes as text', () => {
  expect([0, 0.01, 0.13, 7.42].map(loadText)).toEqual(['0', '<0.1', '0.1', '7.4']);
  expect(minutesText(7.4)).toBe('35 to 75 minutes');
  expect(minutesText(0.1)).toBe('5 minutes');
});

test('the pace is what was done a day over the last 30 days', () => {
  expect(pace([task('a', { pts: 2, done: daily(60) })], NOW)).toBeCloseTo(2);
  /* a young list: too early to tell, then over its own days only */
  expect(pace([task('a', { created: NOW - 5 * DAY, done: daily(5) })], NOW)).toBeNull();
  expect(pace([task('a', { created: NOW - 20 * DAY, done: daily(20) })], NOW)).toBeCloseTo(1);
});

test('after the list is replaced, the pace starts over', () => {
  const kept = task('kept', { unit: 'w', done: daily(1) });
  const fresh = (days: number): Task[] =>
    [1, 2, 3].map((i) => task(`new${i}`, { created: NOW - days * DAY, done: daily(days) }));
  expect(pace([kept, ...fresh(3)], NOW)).toBeNull();
  expect(pace([kept, ...fresh(20)], NOW)).toBeGreaterThan(2.9);
});

test('a list is too big or too small only against the real pace', () => {
  expect(judgeLoad(9, null)).toBe('fine');
  expect(judgeLoad(9, 5)).toBe('heavy');
  expect(judgeLoad(9, 8)).toBe('fine');
  expect(judgeLoad(3, 6)).toBe('light');
  expect(judgeLoad(5, 6)).toBe('fine');
  /* tiny numbers: not worth a warning */
  expect(judgeLoad(0.5, 0.1)).toBe('fine');
});

test('each day’s key is checked against that day’s own budget', () => {
  const budgets = { before: 2, '2026-06-10': 4, '2026-06-12': 1 };
  expect(budgetOn(budgets, '2026-06-01')).toBe(2);
  expect(budgetOn(budgets, '2026-06-10')).toBe(4);
  expect(budgetOn(budgets, '2026-06-11')).toBe(4);
  expect(budgetOn({}, '2026-06-11')).toBeNull();

  const at = (day: number): number => new Date(2026, 5, day, 12).getTime();
  const tasks = [task('a', { pts: 2, done: [at(1), at(10), at(12)] })];
  expect(keysEarned(tasks, (date) => budgetOn(budgets, date) ?? 0)).toBe(2);
});
