import { expect, test } from '@playwright/test';
import {
  arrangeRoom,
  guessRoomType,
  guessTarget,
  roomType,
  type PlacedPiece,
} from '../src/lib/plan/furniture';
import { isInside, type Feature, type Point } from '../src/lib/plan/geometry';

/* Room types, fitting furniture into rooms, and guessing what a task is
   about (plan/furniture.ts). Plain functions: no page is opened. */

const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const overlap = (a: PlacedPiece, b: PlacedPiece): boolean =>
  a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;

function expectTidy(points: Point[], placed: PlacedPiece[]): void {
  for (const piece of placed) {
    for (const [x, y] of [
      [piece.x0 + 0.01, piece.y0 + 0.01],
      [piece.x1 - 0.01, piece.y1 - 0.01],
    ]) {
      expect(isInside(points, x, y), `${piece.id} inside the room`).toBe(true);
    }
  }
  const solid = placed.filter((piece) => piece.id !== 'mat');
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      expect(overlap(solid[i], solid[j]), `${solid[i].id} and ${solid[j].id}`).toBe(false);
    }
  }
}

test('each type suggests its furniture; a toilet room has a toilet and a small sink', () => {
  expect(roomType('toilet').furniture).toEqual(['toilet', 'small-sink']);
  expect(roomType('kitchen').name).toBe('Kitchen');
  expect(roomType(undefined).id).toBe('other');
  expect(roomType('something new').furniture).toEqual([]);
});

test('a room name suggests its type', () => {
  expect(guessRoomType('Master bedroom').id).toBe('bedroom');
  expect(guessRoomType('WC').id).toBe('toilet');
  expect(guessRoomType('Bathroom').id).toBe('bathroom');
  expect(guessRoomType('Entrance hall').id).toBe('hall');
  expect(guessRoomType('Pantry').id).toBe('other');
});

test('a kitchen gets all its pieces, inside, apart, and clear of the door', () => {
  const pts = rectangle(0, 0, 8, 6);
  const door: Feature = { id: 'd', type: 'door', x1: 8, y1: 2, x2: 8, y2: 5 };
  const placed = arrangeRoom({ pts, furniture: ['counter', 'stove', 'fridge', 'table'] }, [door]);
  expect(placed.map((piece) => piece.id).sort()).toEqual(['counter', 'fridge', 'stove', 'table']);
  expectTidy(pts, placed);
  /* the door swings into x 5..8, y 2..5 */
  const swing = { x0: 5, y0: 2, x1: 8, y1: 5 } as PlacedPiece;
  for (const piece of placed) {
    expect(overlap(piece, swing), `${piece.id} clear of the door`).toBe(false);
  }
  const counter = placed.find((piece) => piece.id === 'counter')!;
  const stove = placed.find((piece) => piece.id === 'stove')!;
  const gap = Math.max(
    stove.x0 - counter.x1,
    counter.x0 - stove.x1,
    stove.y0 - counter.y1,
    counter.y0 - stove.y1,
  );
  expect(gap, 'the stove stands by the counter').toBeLessThan(0.6);
});

test('a small bathroom fits a bathtub, a sink and a toilet', () => {
  const pts = rectangle(0, 6, 5, 10);
  const door: Feature = { id: 'd', type: 'door', x1: 5, y1: 7, x2: 5, y2: 9 };
  const placed = arrangeRoom({ pts, furniture: ['bathtub', 'sink', 'toilet'] }, [door]);
  expect(placed).toHaveLength(3);
  expectTidy(pts, placed);
});

test('nightstands stand beside the bed; an L-shaped room still fits a bed', () => {
  const pts: Point[] = [
    [0, 0],
    [10, 0],
    [10, 4],
    [5, 4],
    [5, 9],
    [0, 9],
  ];
  const placed = arrangeRoom({ pts, furniture: ['bed', 'nightstands', 'wardrobe'] }, []);
  const ids = placed.map((piece) => piece.id);
  expect(ids).toContain('bed');
  expect(ids.filter((id) => id === 'nightstands').length).toBeGreaterThan(0);
  expectTidy(pts, placed);
});

test('what does not fit is left out, and tall pieces keep off the windows', () => {
  expect(arrangeRoom({ pts: rectangle(0, 0, 2, 2), furniture: ['bed'] }, [])).toEqual([]);
  /* windows along the whole top wall and the whole left wall */
  const windows: Feature[] = [
    { id: 'w1', type: 'window', x1: 0, y1: 0, x2: 4, y2: 0 },
    { id: 'w2', type: 'window', x1: 0, y1: 0, x2: 0, y2: 6 },
  ];
  const [wardrobe] = arrangeRoom({ pts: rectangle(0, 0, 4, 6), furniture: ['wardrobe'] }, windows);
  expect(wardrobe.facing === 'up' || wardrobe.facing === 'left').toBe(true);
});

test('unknown pieces in saved data are ignored', () => {
  const placed = arrangeRoom({ pts: rectangle(0, 0, 6, 6), furniture: ['piano', 'toilet'] }, []);
  expect(placed.map((piece) => piece.id)).toEqual(['toilet']);
});

test("a task's target is guessed from its name, among what the room has", () => {
  const bathroom = roomType('bathroom').furniture;
  expect(guessTarget('Scrub the tub', bathroom)).toBe('bathtub');
  expect(guessTarget('Clean the bathroom sink', bathroom)).toBe('sink');
  expect(guessTarget('Wipe the mirror', roomType('toilet').furniture)).toBe('small-sink');
  expect(guessTarget('Change the sheets', roomType('bedroom').furniture)).toBe('bed');
  expect(guessTarget('Change the sheets', [])).toBe('none');
  expect(guessTarget('Mop the floor', [])).toBe('floor');
  expect(guessTarget('Wash the windows', [])).toBe('windows');
  expect(guessTarget('Dust the coffee table', roomType('living').furniture)).toBe('coffee-table');
  expect(guessTarget('Water the plants', bathroom)).toBe('none');
});
