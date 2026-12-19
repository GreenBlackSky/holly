import { expect, test } from '@playwright/test';
import { letterArrives } from '../src/lib/house';

test('the sealed letter comes only when every lamp is lit and the day is done', () => {
  expect(letterArrives({ lit: 3, total: 3 }, true)).toBe(true);
  expect(letterArrives({ lit: 3, total: 3 }, false)).toBe(false);
  expect(letterArrives({ lit: 2, total: 3 }, true)).toBe(false);
  expect(letterArrives({ lit: 1, total: 1 }, true)).toBe(false);
});
