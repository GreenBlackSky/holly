import { expect, test } from '@playwright/test';
import type { Task } from '../src/lib/tasks';
import { canDeal, dealHand, HAND_SIZE, placedForYou } from '../src/lib/today';

/* Drafting the day: dealing a hand of cards (lib/today.ts). Plain
   functions: no page is opened. */

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 18, 9, 0).getTime();

/** A weekly task last done `daysAgo` days ago (never, when null). */
const task = (id: string, pts: number, daysAgo: number | null): Task => ({
  id,
  name: id,
  room: 'kitchen',
  cat: 'floors',
  every: 1,
  unit: 'w',
  pts,
  done: daysAgo === null ? [] : [NOW - daysAgo * DAY],
});

const TASKS = [
  task('very-late', 2, 30),
  task('late', 2, 10),
  task('due', 1, 7),
  task('nearly', 1, 5),
  task('big', 4, 9),
  task('fresh', 0, 1),
  task('new-a', 1, null),
  task('new-b', 2, null),
  task('free', 0, 8),
];

/** A predictable random: always the same sequence. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const deal = (taken: string[], avoid: string[] = [], budget = 6, seed = 1): string[] =>
  dealHand({
    all: TASKS,
    visible: TASKS,
    budget,
    taken,
    avoid,
    now: NOW,
    random: seeded(seed),
  });

test('a hand has at most three cards, the most overdue among them', () => {
  for (let seed = 1; seed < 30; seed++) {
    const hand = deal([], [], 6, seed);
    expect(hand.length).toBeLessThanOrEqual(HAND_SIZE);
    expect(hand.length).toBeGreaterThan(0);
    expect(hand[0]).toBe('very-late');
    expect(new Set(hand).size).toBe(hand.length);
  }
});

test('due work comes before never-done tasks, and free tasks are placed, not dealt', () => {
  for (let seed = 1; seed < 30; seed++) {
    const hand = deal([], [], 6, seed);
    expect(hand.filter((id) => id.startsWith('new-')).length).toBeLessThanOrEqual(1);
    expect(hand).not.toContain('free');
    expect(hand).not.toContain('fresh');
  }
  expect(placedForYou({ all: TASKS, visible: TASKS, keep: [], now: NOW })).toEqual(['free']);
});

test('cards fit the steps left; taken ones are not dealt again', () => {
  /* 6 − 2 − 2 = 2 steps left: nothing of 4 */
  const hand = deal(['very-late', 'late'], [], 6);
  expect(hand).not.toContain('very-late');
  expect(hand).not.toContain('late');
  expect(hand).not.toContain('big');
  const points = Object.fromEntries(TASKS.map((one) => [one.id, one.pts ?? 0]));
  for (const id of hand) {
    expect(points[id]).toBeLessThanOrEqual(2);
  }
});

test('cards just passed over wait a deal while enough others fit', () => {
  const first = deal([], [], 6, 3);
  const second = deal([], first, 6, 3);
  for (const id of second) {
    expect(first).not.toContain(id);
  }
  /* 1 step left and only 'due' and 'nearly' and 'new-a' fit: passed ones come back */
  const tight = deal(['very-late', 'late', 'due'], ['nearly', 'new-a'], 6);
  expect(tight.length).toBeGreaterThan(0);
});

/** A hand from a short list of tasks, nothing taken yet. */
const dealFrom = (tasks: Task[], avoid: string[], seed: number): string[] =>
  dealHand({
    all: tasks,
    visible: tasks,
    budget: 6,
    taken: [],
    avoid,
    now: NOW,
    random: seeded(seed),
  });

test('with only four new tasks, every hand has three cards, redrafted ones too', () => {
  const four = ['a', 'b', 'c', 'd'].map((id) => task(id, 1, null));
  for (let seed = 1; seed < 30; seed++) {
    const first = dealFrom(four, [], seed);
    expect(new Set(first).size).toBe(HAND_SIZE);
    const second = dealFrom(four, first, seed);
    expect(new Set(second).size).toBe(HAND_SIZE);
    /* the one not seen yet is in the new hand */
    expect(first).not.toContain(second[0]);
  }
});

test('one due task, one new and one done lately still make three cards', () => {
  const three = [task('recent', 1, 1), task('new', 1, null), task('late', 1, 10)];
  expect(dealFrom(three, [], 1)).toEqual(['late', 'new', 'recent']);
});

test('a full day deals nothing', () => {
  expect(deal(['very-late', 'big'])).toEqual([]);
  expect(
    canDeal({ all: TASKS, visible: TASKS, budget: 6, taken: ['very-late', 'big'], now: NOW }),
  ).toBe(false);
  expect(canDeal({ all: TASKS, visible: TASKS, budget: 6, taken: [], now: NOW })).toBe(true);
});
