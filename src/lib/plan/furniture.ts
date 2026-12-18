import {
  boundingBox,
  distanceToWalls,
  isInside,
  isOnWall,
  rectangleFits,
  type Feature,
  type Point,
  type Room,
} from './geometry';

/* Room types and their furniture. A room's type suggests its name and a
   stock set of pieces; the pieces are fitted into the room's real shape when
   the plan is drawn — nothing is placed by hand, and only the type and the
   list of pieces are saved. Pure functions, like the rest of plan/. Sizes are
   in plan units (about half a metre). */

export type PieceId =
  | 'counter'
  | 'stove'
  | 'fridge'
  | 'table'
  | 'bathtub'
  | 'shower'
  | 'sink'
  | 'small-sink'
  | 'toilet'
  | 'bed'
  | 'nightstands'
  | 'wardrobe'
  | 'sofa'
  | 'armchair'
  | 'coffee-table'
  | 'shelves'
  | 'desk'
  | 'bookshelf'
  | 'coat-rack'
  | 'shoe-rack'
  | 'mat';

/** How a piece finds its place: its back against a wall, free in the
    middle of the room, on the floor inside a door, or on both sides of
    another piece (nightstands beside the bed). */
type Placement = 'wall' | 'centre' | 'door' | 'beside';

interface PieceSpec {
  name: string;
  /** along the wall it stands against */
  width: number;
  /** away from that wall */
  depth: number;
  place: Placement;
  /** prefers a corner of the room to the middle of a wall */
  corner?: boolean;
  /** too tall to stand in front of a window */
  tall?: boolean;
  /** stands as close as it can to this piece, when the room has it */
  near?: PieceId;
}

export const PIECES: Record<PieceId, PieceSpec> = {
  counter: { name: 'Counter with sink', width: 3, depth: 1.2, place: 'wall' },
  stove: { name: 'Stove and oven', width: 1.2, depth: 1.2, place: 'wall', near: 'counter' },
  fridge: { name: 'Fridge', width: 1.3, depth: 1.3, place: 'wall', corner: true, tall: true },
  table: { name: 'Table and chairs', width: 2.4, depth: 3, place: 'centre' },
  bathtub: { name: 'Bathtub', width: 3.4, depth: 1.5, place: 'wall', corner: true },
  shower: { name: 'Shower', width: 1.8, depth: 1.8, place: 'wall', corner: true },
  sink: { name: 'Sink with mirror', width: 1.4, depth: 1, place: 'wall' },
  'small-sink': { name: 'Small sink', width: 1, depth: 0.8, place: 'wall' },
  toilet: { name: 'Toilet', width: 0.9, depth: 1.4, place: 'wall' },
  bed: { name: 'Bed', width: 3.2, depth: 4, place: 'wall' },
  nightstands: { name: 'Nightstands', width: 0.9, depth: 0.9, place: 'beside', near: 'bed' },
  wardrobe: { name: 'Wardrobe', width: 3, depth: 1.2, place: 'wall', corner: true, tall: true },
  sofa: { name: 'Sofa', width: 4, depth: 1.8, place: 'wall' },
  armchair: { name: 'Armchair', width: 1.6, depth: 1.6, place: 'wall', near: 'sofa' },
  'coffee-table': { name: 'Coffee table', width: 2, depth: 1.1, place: 'centre', near: 'sofa' },
  shelves: { name: 'Shelves', width: 3, depth: 0.8, place: 'wall', tall: true },
  desk: { name: 'Desk and chair', width: 2.8, depth: 2.4, place: 'wall' },
  bookshelf: { name: 'Bookshelf', width: 2.4, depth: 0.7, place: 'wall', corner: true, tall: true },
  'coat-rack': { name: 'Coat rack', width: 1.6, depth: 0.6, place: 'wall' },
  'shoe-rack': { name: 'Shoe rack', width: 1.6, depth: 0.7, place: 'wall' },
  mat: { name: 'Mat', width: 1.8, depth: 1, place: 'door' },
};

export const PIECE_IDS = Object.keys(PIECES) as PieceId[];

export interface RoomType {
  id: string;
  name: string;
  /** the pieces suggested for a room of this type */
  furniture: PieceId[];
}

export const OTHER_TYPE: RoomType = { id: 'other', name: 'Other', furniture: [] };

export const ROOM_TYPES: RoomType[] = [
  { id: 'kitchen', name: 'Kitchen', furniture: ['counter', 'stove', 'fridge', 'table'] },
  { id: 'bathroom', name: 'Bathroom', furniture: ['bathtub', 'sink', 'toilet'] },
  { id: 'toilet', name: 'Toilet', furniture: ['toilet', 'small-sink'] },
  { id: 'bedroom', name: 'Bedroom', furniture: ['bed', 'nightstands', 'wardrobe'] },
  {
    id: 'living',
    name: 'Living room',
    furniture: ['sofa', 'armchair', 'coffee-table', 'shelves'],
  },
  { id: 'study', name: 'Study', furniture: ['desk', 'bookshelf'] },
  { id: 'hall', name: 'Hall', furniture: ['coat-rack', 'shoe-rack', 'mat'] },
  OTHER_TYPE,
];

export function roomType(id: string | undefined): RoomType {
  return ROOM_TYPES.find((type) => type.id === id) ?? OTHER_TYPE;
}

/** Words in a room's name that tell its type; the first match wins. */
const TYPE_WORDS: Array<[RegExp, string]> = [
  [/\bkitchen(ette)?\b/, 'kitchen'],
  [/\btoilet\b|\bwc\b|\bloo\b|\bpowder room\b/, 'toilet'],
  [/\bbath(room)?\b|\bshower room\b/, 'bathroom'],
  [/\bbed(room)?\b|\bnursery\b/, 'bedroom'],
  [/\bliving\b|\blounge\b|\bsitting room\b|\bfamily room\b/, 'living'],
  [/\bstudy\b|\boffice\b|\blibrary\b/, 'study'],
  [/\bhall(way)?\b|\bcorridor\b|\bentr(y|ance)\b|\bfoyer\b|\blanding\b/, 'hall'],
];

/** The type a room's name suggests, for a room that has none yet. */
export function guessRoomType(name: string): RoomType {
  const lower = name.toLowerCase();
  const match = TYPE_WORDS.find(([pattern]) => pattern.test(lower));
  return roomType(match?.[1]);
}

/** Is this name one a type would suggest (so choosing another type may replace it)? */
export const isTypeName = (name: string): boolean =>
  ROOM_TYPES.some((type) => type.name.toLowerCase() === name.trim().toLowerCase());

export const isPieceId = (value: unknown): value is PieceId =>
  typeof value === 'string' && value in PIECES;

/** The room's pieces as saved, ignoring anything this version doesn't know. */
export function piecesOf(room: Pick<Room, 'furniture'>): PieceId[] {
  return Array.isArray(room.furniture) ? room.furniture.filter(isPieceId) : [];
}

/* ---------------- fitting the pieces into a room ---------------- */

/** Which way a piece faces: 'down' has its back against a wall above it. */
export type Facing = 'down' | 'up' | 'left' | 'right';

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PlacedPiece extends Box {
  id: PieceId;
  facing: Facing;
  /** the piece's own size: along its back, and away from it */
  width: number;
  depth: number;
}

/** Positions are tried every half unit. */
const STEP = 0.5;
/** Room to walk around a piece standing free in the middle. */
const WALKWAY = 0.6;
/** How far inside a wall to test which side the room is on. */
const PROBE = 0.1;
const EPSILON = 1e-6;
/** Longer walls win ties, by this much per unit of length. */
const LONG_WALL_PREFERENCE = 0.01;
const CACHE_LIMIT = 300;

const overlaps = (a: Box, b: Box): boolean =>
  a.x0 < b.x1 - EPSILON && b.x0 < a.x1 - EPSILON && a.y0 < b.y1 - EPSILON && b.y0 < a.y1 - EPSILON;

const centreOf = (box: Box): Point => [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];

const distanceBetween = (a: Box, b: Box): number => {
  const [ax, ay] = centreOf(a);
  const [bx, by] = centreOf(b);
  return Math.hypot(ax - bx, ay - by);
};

const fits = (points: Point[], box: Box): boolean =>
  rectangleFits(points, box.x0, box.y0, box.x1, box.y1);

interface Opening {
  feature: Feature;
  horizontal: boolean;
  /** the room lies on the positive side (below, or to the right) */
  inwardPositive: boolean;
  low: number;
  high: number;
}

function openingsOf(points: Point[], features: Feature[]): Opening[] {
  return features
    .filter((feature) => isOnWall(feature, points))
    .map((feature) => {
      const horizontal = feature.y1 === feature.y2;
      const middleX = (feature.x1 + feature.x2) / 2;
      const middleY = (feature.y1 + feature.y2) / 2;
      const inwardPositive = horizontal
        ? isInside(points, middleX, middleY + PROBE)
        : isInside(points, middleX + PROBE, middleY);
      const low = horizontal ? Math.min(feature.x1, feature.x2) : Math.min(feature.y1, feature.y2);
      const high = horizontal ? Math.max(feature.x1, feature.x2) : Math.max(feature.y1, feature.y2);
      return { feature, horizontal, inwardPositive, low, high };
    });
}

/** The floor just inside a door, as deep as the door is wide (where it swings). */
function doorSwing(opening: Opening, depth = opening.high - opening.low): Box {
  const { feature, horizontal, inwardPositive, low, high } = opening;
  if (horizontal) {
    const y = feature.y1;
    return inwardPositive
      ? { x0: low, x1: high, y0: y, y1: y + depth }
      : { x0: low, x1: high, y0: y - depth, y1: y };
  }
  const x = feature.x1;
  return inwardPositive
    ? { x0: x, x1: x + depth, y0: low, y1: high }
    : { x0: x - depth, x1: x, y0: low, y1: high };
}

interface Candidate {
  box: Box;
  facing: Facing;
  score: number;
}

/** Every spot along the walls where a piece could stand with its back to the wall. */
function wallSpots(
  points: Point[],
  spec: PieceSpec,
): Array<{ box: Box; facing: Facing; along: number[] }> {
  const spots: Array<{ box: Box; facing: Facing; along: number[] }> = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const horizontal = a[1] === b[1];
    const low = horizontal ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]);
    const high = horizontal ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]);
    const middle = (low + high) / 2;
    const inwardPositive = horizontal
      ? isInside(points, middle, a[1] + PROBE)
      : isInside(points, a[0] + PROBE, middle);
    for (let start = low; start <= high - spec.width + EPSILON; start += STEP) {
      const end = start + spec.width;
      let box: Box;
      let facing: Facing;
      if (horizontal) {
        const y = a[1];
        facing = inwardPositive ? 'down' : 'up';
        box = inwardPositive
          ? { x0: start, x1: end, y0: y, y1: y + spec.depth }
          : { x0: start, x1: end, y0: y - spec.depth, y1: y };
      } else {
        const x = a[0];
        facing = inwardPositive ? 'right' : 'left';
        box = inwardPositive
          ? { x0: x, x1: x + spec.depth, y0: start, y1: end }
          : { x0: x - spec.depth, x1: x, y0: start, y1: end };
      }
      /* [start, end] of the piece along the wall, and the wall's own [low, high] */
      spots.push({ box, facing, along: [start, end, low, high] });
    }
  }
  return spots;
}

/** Does a tall piece stand in front of a window on the wall at its back? */
function blocksWindow(box: Box, facing: Facing, windows: Opening[]): boolean {
  return windows.some((window) => {
    const horizontalBack = facing === 'down' || facing === 'up';
    if (window.horizontal !== horizontalBack) {
      return false;
    }
    const backLine = {
      down: box.y0,
      up: box.y1,
      right: box.x0,
      left: box.x1,
    }[facing];
    const windowLine = window.horizontal ? window.feature.y1 : window.feature.x1;
    if (Math.abs(backLine - windowLine) > EPSILON) {
      return false;
    }
    const [start, end] = horizontalBack ? [box.x0, box.x1] : [box.y0, box.y1];
    return start < window.high - EPSILON && window.low < end - EPSILON;
  });
}

function bestWallSpot(
  points: Point[],
  spec: PieceSpec,
  isFree: (box: Box) => boolean,
  windows: Opening[],
  anchor: Box | undefined,
): Candidate | null {
  let best: Candidate | null = null;
  for (const spot of wallSpots(points, spec)) {
    if (!isFree(spot.box) || !fits(points, spot.box)) {
      continue;
    }
    if (spec.tall && blocksWindow(spot.box, spot.facing, windows)) {
      continue;
    }
    const [start, end, low, high] = spot.along;
    let score: number;
    if (anchor) {
      score = distanceBetween(spot.box, anchor);
    } else if (spec.corner) {
      score = Math.min(start - low, high - end);
    } else {
      score = Math.abs((start + end) / 2 - (low + high) / 2);
    }
    score -= (high - low) * LONG_WALL_PREFERENCE;
    if (!best || score < best.score - EPSILON) {
      best = { box: spot.box, facing: spot.facing, score };
    }
  }
  return best;
}

function bestCentreSpot(
  points: Point[],
  spec: PieceSpec,
  isFree: (box: Box) => boolean,
  anchor: Box | undefined,
): Candidate | null {
  const bounds = boundingBox([{ pts: points }]);
  let best: Candidate | null = null;
  const shapes: Array<[number, number, Facing]> = [
    [spec.width, spec.depth, 'down'],
    [spec.depth, spec.width, 'right'],
  ];
  for (const [boxWidth, boxHeight, facing] of shapes) {
    for (let x = bounds.x0; x <= bounds.x1 - boxWidth + EPSILON; x += STEP) {
      for (let y = bounds.y0; y <= bounds.y1 - boxHeight + EPSILON; y += STEP) {
        const box = { x0: x, y0: y, x1: x + boxWidth, y1: y + boxHeight };
        const roomy = {
          x0: x - WALKWAY,
          y0: y - WALKWAY,
          x1: x + boxWidth + WALKWAY,
          y1: y + boxHeight + WALKWAY,
        };
        if (!isFree(roomy) || !fits(points, box)) {
          continue;
        }
        const [cx, cy] = centreOf(box);
        const score = anchor ? distanceBetween(box, anchor) : -distanceToWalls(points, cx, cy);
        if (!best || score < best.score - EPSILON) {
          best = { box, facing, score };
        }
      }
    }
  }
  return best;
}

/** A mat on the floor just inside the first door. */
function doorSpot(points: Point[], spec: PieceSpec, doors: Opening[]): Candidate | null {
  for (const door of doors) {
    const swing = doorSwing(door, spec.depth);
    const width = Math.min(spec.width, door.high - door.low);
    const middle = (door.low + door.high) / 2;
    const box = door.horizontal
      ? { ...swing, x0: middle - width / 2, x1: middle + width / 2 }
      : { ...swing, y0: middle - width / 2, y1: middle + width / 2 };
    if (fits(points, box)) {
      return { box, facing: door.horizontal ? 'down' : 'right', score: 0 };
    }
  }
  return null;
}

/** Spots right and left of the anchor, along the same wall. */
function besideSpots(anchor: PlacedPiece, spec: PieceSpec): Box[] {
  const { width, depth } = spec;
  switch (anchor.facing) {
    case 'down':
      return [
        { x0: anchor.x0 - width, x1: anchor.x0, y0: anchor.y0, y1: anchor.y0 + depth },
        { x0: anchor.x1, x1: anchor.x1 + width, y0: anchor.y0, y1: anchor.y0 + depth },
      ];
    case 'up':
      return [
        { x0: anchor.x0 - width, x1: anchor.x0, y0: anchor.y1 - depth, y1: anchor.y1 },
        { x0: anchor.x1, x1: anchor.x1 + width, y0: anchor.y1 - depth, y1: anchor.y1 },
      ];
    case 'right':
      return [
        { x0: anchor.x0, x1: anchor.x0 + depth, y0: anchor.y0 - width, y1: anchor.y0 },
        { x0: anchor.x0, x1: anchor.x0 + depth, y0: anchor.y1, y1: anchor.y1 + width },
      ];
    default:
      return [
        { x0: anchor.x1 - depth, x1: anchor.x1, y0: anchor.y0 - width, y1: anchor.y0 },
        { x0: anchor.x1 - depth, x1: anchor.x1, y0: anchor.y1, y1: anchor.y1 + width },
      ];
  }
}

const PLACEMENT_ORDER: Record<Placement, number> = { wall: 0, centre: 2, beside: 3, door: 4 };

/** Big pieces against the walls first, then the ones that go near another,
    then free-standing ones, then nightstands and mats. */
function placingOrder(pieces: PieceId[]): PieceId[] {
  const rank = (id: PieceId): number => {
    const spec = PIECES[id];
    return PLACEMENT_ORDER[spec.place] + (spec.place === 'wall' && spec.near ? 1 : 0);
  };
  return [...new Set(pieces)].sort(
    (a, b) =>
      rank(a) - rank(b) || PIECES[b].width * PIECES[b].depth - PIECES[a].width * PIECES[a].depth,
  );
}

function place(points: Point[], pieces: PieceId[], features: Feature[]): PlacedPiece[] {
  const openings = openingsOf(points, features);
  const doors = openings.filter((opening) => opening.feature.type === 'door');
  const windows = openings.filter((opening) => opening.feature.type === 'window');
  const keepClear = doors.map((door) => doorSwing(door));
  const placed: PlacedPiece[] = [];
  const isFree = (box: Box): boolean =>
    !keepClear.some((clear) => overlaps(clear, box)) &&
    !placed.some((piece) => piece.id !== 'mat' && overlaps(piece, box));
  const add = (id: PieceId, box: Box, facing: Facing): void => {
    const spec = PIECES[id];
    placed.push({ ...box, id, facing, width: spec.width, depth: spec.depth });
  };
  for (const id of placingOrder(pieces)) {
    const spec = PIECES[id];
    const anchor = spec.near ? placed.find((piece) => piece.id === spec.near) : undefined;
    if (spec.place === 'beside') {
      if (anchor) {
        for (const box of besideSpots(anchor, spec)) {
          if (isFree(box) && fits(points, box)) {
            add(id, box, anchor.facing);
          }
        }
      }
      continue;
    }
    let spot: Candidate | null = null;
    if (spec.place === 'wall') {
      spot = bestWallSpot(points, spec, isFree, windows, anchor);
    } else if (spec.place === 'door') {
      spot = doorSpot(points, spec, doors);
    }
    if (spec.place === 'centre' || (spec.place === 'door' && !spot)) {
      spot = bestCentreSpot(points, spec, isFree, anchor);
    }
    if (spot) {
      add(id, spot.box, spot.facing);
    }
  }
  return placed;
}

const arrangeCache = new Map<string, PlacedPiece[]>();

/** Where each of the room's pieces stands. Pieces that don't fit are left out. */
export function arrangeRoom(
  room: Pick<Room, 'pts' | 'furniture'>,
  features: Feature[],
): PlacedPiece[] {
  const pieces = piecesOf(room);
  if (!pieces.length) {
    return [];
  }
  const ownFeatures = features.filter((feature) => isOnWall(feature, room.pts));
  const key = JSON.stringify([room.pts, pieces, ownFeatures]);
  const cached = arrangeCache.get(key);
  if (cached) {
    return cached;
  }
  const result = place(room.pts, pieces, ownFeatures);
  if (arrangeCache.size > CACHE_LIMIT) {
    arrangeCache.clear();
  }
  arrangeCache.set(key, result);
  return result;
}

/* ---------------- what a task is about ---------------- */

/** A task's target: a piece of furniture, part of the room, or nothing. */
export type Target = PieceId | 'floor' | 'windows' | 'doors' | 'none';

export const ROOM_PARTS: Array<{ id: Target; name: string }> = [
  { id: 'floor', name: 'Floor' },
  { id: 'windows', name: 'Windows' },
  { id: 'doors', name: 'Doors' },
];

/** Words in a task's name that point at a target, most particular first. */
const TARGET_WORDS: Array<[RegExp, Target[]]> = [
  [/\bcoffee table\b/, ['coffee-table']],
  [/\bnight ?stands?\b|\bbedside\b/, ['nightstands']],
  [/\bbook ?(shel(f|ves)|case)\b|\bbooks\b/, ['bookshelf', 'shelves']],
  [/\bshoes?\b/, ['shoe-rack']],
  [/\bcoats?\b|\bjackets?\b|\bhooks?\b/, ['coat-rack']],
  [/\b(bath)?tub\b|\bbath\b/, ['bathtub']],
  [/\bshower\b/, ['shower', 'bathtub']],
  [/\btoilet\b|\bwc\b|\bloo\b/, ['toilet']],
  [/\bsinks?\b|\bbasin\b|\bmirror\b|\btaps?\b/, ['sink', 'small-sink', 'counter']],
  [/\bcounter(top)?s?\b|\bworktops?\b/, ['counter']],
  [/\bstove\b|\boven\b|\bhob\b|\bcooker\b/, ['stove']],
  [/\bfridge\b|\bfreezer\b|\brefrigerator\b/, ['fridge']],
  [/\bbed\b|\bsheets\b|\blinen\b|\bmattress\b|\bpillows?\b|\bduvet\b/, ['bed']],
  [/\bwardrobe\b|\bcloset\b|\bclothes\b/, ['wardrobe']],
  [/\bsofa\b|\bcouch\b|\bcushions?\b/, ['sofa']],
  [/\barmchair\b/, ['armchair']],
  [/\bdesk\b/, ['desk']],
  [/\bshel(f|ves)\b/, ['shelves', 'bookshelf']],
  [/\btable\b/, ['table', 'coffee-table', 'desk']],
  [/\b(door)?mats?\b|\brugs?\b/, ['mat']],
  [/\bwindows?\b|\bpanes?\b|\bsills?\b/, ['windows']],
  [/\bdoors?\b|\bhandles?\b/, ['doors']],
  [/\bfloors?\b|\bmop\b|\bvacuum\b|\bhoover\b|\bsweep\b/, ['floor']],
];

const ALWAYS_THERE: Target[] = ['floor', 'windows', 'doors'];

/** Guess what a task is about from its name, among what its room has. */
export function guessTarget(taskName: string, roomPieces: PieceId[]): Target {
  const name = taskName.toLowerCase();
  for (const [pattern, targets] of TARGET_WORDS) {
    if (!pattern.test(name)) {
      continue;
    }
    const found = targets.find(
      (target) => ALWAYS_THERE.includes(target) || roomPieces.includes(target as PieceId),
    );
    if (found) {
      return found;
    }
  }
  return 'none';
}

export function targetName(target: Target): string {
  if (target === 'none') {
    return 'Nothing in particular';
  }
  return ROOM_PARTS.find((part) => part.id === target)?.name ?? PIECES[target as PieceId].name;
}

export const isTarget = (value: unknown): value is Target =>
  isPieceId(value) || value === 'none' || ROOM_PARTS.some((part) => part.id === value);
