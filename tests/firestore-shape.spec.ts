import { expect, test } from '@playwright/test';
import { fromFirestore, toFirestore } from '../src/lib/db/firebase';

/* Firestore can't hold an array inside an array; db/firebase.ts wraps such
   arrays on the way in and unwraps them on the way out. Plain functions: no
   page is opened. */

const plan = {
  rooms: [
    {
      id: 'r1',
      name: 'Kitchen',
      pts: [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ],
    },
    { id: 'r2', name: 'Hall', pts: [] },
  ],
  features: [{ id: 'f1', type: 'door', x1: 4, y1: 1, x2: 4, y2: 2 }],
  updated: 1,
};

test('a list of points has no array directly inside an array once converted', () => {
  const hasNestedArray = (value: unknown): boolean =>
    Array.isArray(value)
      ? value.some((item) => Array.isArray(item) || hasNestedArray(item))
      : value !== null && typeof value === 'object' && Object.values(value).some(hasNestedArray);
  expect(hasNestedArray(plan)).toBe(true);
  expect(hasNestedArray(toFirestore(plan))).toBe(false);
});

test('converting there and back gives the same document', () => {
  expect(fromFirestore(toFirestore(plan))).toEqual(plan);
  const deep = { grid: [[[1, 2]], [[3], []]], list: [1, 2], text: 'a', none: null };
  expect(fromFirestore(toFirestore(deep))).toEqual(deep);
});

test('documents without nested arrays are left as they are', () => {
  const task = { name: 'Sweep', done: [1, 2, 3], every: 1, unit: 'w' };
  expect(toFirestore(task)).toEqual(task);
  expect(fromFirestore(task)).toEqual(task);
});
