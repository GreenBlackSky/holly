import { expect, test } from '@playwright/test';
import {
  changedSince,
  countDocs,
  fingerprints,
  mergeInto,
  type Collections,
} from '../src/lib/db/merge';
import { mergeDoc } from '../src/lib/merge-docs';

/* Moving this device's data into the account on sign-in (db/merge.ts and
   Holly's merge-docs.ts). Plain functions: no page is opened. */

const task = (name: string, done: number[]) => ({
  name,
  room: 'kitchen',
  cat: 'floors',
  every: 1,
  unit: 'w',
  pts: 2,
  done,
  created: 1,
});

test('merge: an empty account gets everything from the device', () => {
  const device: Collections = {
    tasks: { t1: task('Mop', [100]) },
    plan: { main: { rooms: [], features: [], updated: 5 } },
    today: { current: { date: '2026-12-16', budget: 6, ids: ['t1'] } },
    meta: { categories: { items: [{ id: 'floors', name: 'Floors' }] } },
  };
  expect(mergeInto({}, device, mergeDoc)).toEqual(device);
});

test('merge: a task in both places keeps every time it was done', () => {
  const cloud: Collections = { tasks: { t1: task('Mop the floor', [300, 100]) } };
  const device: Collections = { tasks: { t1: task('Mop', [100, 200]) } };
  const merged = mergeInto(cloud, device, mergeDoc).tasks.t1 as { name: string; done: number[] };
  expect(merged.done).toEqual([100, 200, 300]);
  /* everything else is the account's */
  expect(merged.name).toBe('Mop the floor');
});

test('merge: the floor plan saved last wins', () => {
  const older = { rooms: [], features: [], updated: 10 };
  const newer = { rooms: [{ id: 'r', name: 'Hall', pts: [] }], features: [], updated: 20 };
  expect(mergeInto({ plan: { main: older } }, { plan: { main: newer } }, mergeDoc)).toEqual({
    plan: { main: newer },
  });
  expect(countDocs(mergeInto({ plan: { main: newer } }, { plan: { main: older } }, mergeDoc))).toBe(
    0,
  );
});

test('merge: today’s list drafted for the later day wins; same day, the account’s', () => {
  const yesterday = { date: '2026-12-15', budget: 6, ids: ['a'] };
  const todayCloud = { date: '2026-12-16', budget: 6, ids: ['b'] };
  const todayDevice = { date: '2026-12-16', budget: 8, ids: ['c'] };
  expect(
    mergeInto({ today: { current: yesterday } }, { today: { current: todayDevice } }, mergeDoc),
  ).toEqual({ today: { current: todayDevice } });
  expect(
    countDocs(
      mergeInto({ today: { current: todayCloud } }, { today: { current: todayDevice } }, mergeDoc),
    ),
  ).toBe(0);
});

test('merge: kinds of work from both places are kept', () => {
  const cloud: Collections = {
    meta: { categories: { items: [{ id: 'floors', name: 'Floors' }] } },
  };
  const device: Collections = {
    meta: {
      categories: {
        items: [
          { id: 'floors', name: 'Old name' },
          { id: 'plants', name: 'Plants' },
        ],
      },
    },
  };
  expect(mergeInto(cloud, device, mergeDoc).meta.categories).toEqual({
    items: [
      { id: 'floors', name: 'Floors' },
      { id: 'plants', name: 'Plants' },
    ],
  });
});

test('merge: only documents changed since the last hand-over are merged again', () => {
  const device: Collections = { tasks: { t1: task('Mop', [100]), t2: task('Dust', []) } };
  const seen = fingerprints(device);
  expect(countDocs(changedSince(device, seen))).toBe(0);

  device.tasks.t2 = task('Dust', [500]);
  device.tasks.t3 = task('Windows', []);
  expect(Object.keys(changedSince(device, seen).tasks).sort()).toEqual(['t2', 't3']);
});
