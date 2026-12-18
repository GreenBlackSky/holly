import { guessRoomType, piecesOf, roomType, type PieceId } from './plan/furniture';
import { isOnWall, type Plan } from './plan/geometry';
import type { FrequencyUnit, Task } from './tasks';

/* The default tasks suggested for each room and for the whole home. A
   room's list follows what is in it: its kind, its furniture, its windows
   and doors. Pure: nothing is added until the user picks from the list
   (components/SuggestSheet.svelte). */

export interface DefaultTask {
  name: string;
  /** a default category id */
  cat: string;
  every: number;
  unit: FrequencyUnit;
  pts: number;
  /** what the task is about, saved with it */
  target: string;
  /** not for every home: listed, but not ticked from the start */
  optional?: boolean;
}

type Row = [name: string, cat: string, every: number, unit: FrequencyUnit, pts: number];

const tasksFrom = (rows: Row[], target: string): DefaultTask[] =>
  rows.map(([name, cat, every, unit, pts]) => ({ name, cat, every, unit, pts, target }));

/** Floors by kind of room: the busier the room, the more often. */
const FLOOR_ROWS: Record<string, Row[]> = {
  kitchen: [
    ['Sweep the floor', 'floors', 3, 'd', 1],
    ['Mop the floor', 'floors', 1, 'w', 2],
  ],
  bathroom: [['Mop the floor', 'floors', 1, 'w', 1]],
  toilet: [['Mop the floor', 'floors', 1, 'w', 1]],
  hall: [
    ['Vacuum the floor', 'floors', 1, 'w', 1],
    ['Mop the floor', 'floors', 2, 'w', 1],
  ],
  other: [['Vacuum the floor', 'floors', 1, 'w', 1]],
};
/** Rooms not listed above (bedroom, living room, study). */
const USUAL_FLOOR_ROWS: Row[] = [
  ['Vacuum the floor', 'floors', 1, 'w', 1],
  ['Mop the floor', 'floors', 1, 'm', 2],
];

/** What a kind of room needs besides its floor and furniture. */
const ROOM_ROWS: Record<string, Row[]> = {
  kitchen: [
    ['Take out the trash', 'trash', 2, 'd', 0],
    ['Wipe the cupboard fronts', 'surfaces', 1, 'm', 1],
  ],
  bathroom: [['Change the towels', 'textiles', 1, 'w', 0]],
  toilet: [['Change the hand towel', 'textiles', 1, 'w', 0]],
  bedroom: [['Dust the surfaces', 'dusting', 2, 'w', 1]],
  living: [['Dust the surfaces', 'dusting', 1, 'w', 1]],
  study: [['Empty the paper bin', 'trash', 1, 'w', 0]],
  other: [['Dust the surfaces', 'dusting', 2, 'w', 1]],
};

const PIECE_ROWS: Partial<Record<PieceId, Row[]>> = {
  counter: [
    ['Wipe the counter', 'surfaces', 1, 'd', 0],
    ['Scrub the kitchen sink', 'surfaces', 1, 'w', 1],
  ],
  stove: [
    ['Clean the stovetop', 'appliances', 1, 'w', 1],
    ['Clean the oven', 'appliances', 3, 'm', 4],
  ],
  fridge: [
    ['Clear out the fridge', 'appliances', 2, 'w', 1],
    ['Wash the fridge shelves', 'appliances', 3, 'm', 2],
  ],
  table: [['Wipe the table and chairs', 'surfaces', 1, 'w', 1]],
  bathtub: [['Scrub the bathtub', 'fixtures', 1, 'w', 2]],
  shower: [['Scrub the shower', 'fixtures', 1, 'w', 2]],
  sink: [
    ['Clean the sink', 'fixtures', 1, 'w', 1],
    ['Wipe the mirror', 'glass', 1, 'w', 1],
  ],
  'small-sink': [['Clean the small sink', 'fixtures', 1, 'w', 1]],
  toilet: [['Clean the toilet', 'fixtures', 1, 'w', 1]],
  bed: [
    ['Change the bedding', 'textiles', 2, 'w', 2],
    ['Vacuum the mattress', 'textiles', 3, 'm', 2],
  ],
  nightstands: [['Dust the nightstands', 'dusting', 2, 'w', 1]],
  wardrobe: [['Sort through the wardrobe', 'textiles', 2, 'y', 4]],
  sofa: [['Vacuum the sofa', 'textiles', 1, 'm', 2]],
  armchair: [['Vacuum the armchair', 'textiles', 1, 'm', 1]],
  'coffee-table': [['Wipe the coffee table', 'surfaces', 1, 'w', 1]],
  shelves: [['Dust the shelves', 'dusting', 2, 'w', 1]],
  desk: [['Clear and wipe the desk', 'surfaces', 1, 'w', 1]],
  bookshelf: [['Dust the bookshelf', 'dusting', 1, 'm', 2]],
  'shoe-rack': [['Tidy the shoe rack', 'surfaces', 1, 'm', 1]],
  mat: [['Shake out the mat', 'textiles', 1, 'w', 1]],
};

const WINDOW_ROWS: Row[] = [['Wash the windows', 'glass', 3, 'm', 2]];
const DOOR_ROWS: Row[] = [['Wipe the door and handles', 'surfaces', 1, 'm', 1]];

const HOME_ROWS: Row[] = [
  ['Do the laundry', 'textiles', 1, 'w', 1],
  ['Take out the recycling', 'trash', 1, 'w', 0],
  ['Wipe the light switches', 'surfaces', 1, 'm', 1],
  ['Dust the lamps', 'dusting', 2, 'm', 2],
  ['Wipe the baseboards', 'dusting', 3, 'm', 4],
  ['Wash the curtains', 'textiles', 2, 'y', 4],
  ['Dust the radiators', 'dusting', 2, 'y', 2],
];
const PET_ROWS: Row[] = [
  ['Scoop the litter box', 'cats', 1, 'd', 0],
  ['Change the litter', 'cats', 2, 'w', 1],
  ['Wash the food bowls', 'cats', 2, 'd', 0],
];

/** The whole home's tasks: what belongs to no single room. */
function homeDefaults(): DefaultTask[] {
  const pets = tasksFrom(PET_ROWS, 'none').map((task) => ({ ...task, optional: true }));
  return [...tasksFrom(HOME_ROWS, 'none'), ...pets];
}

/** The default tasks for a room on the plan, or for the whole home when the
    id is not a room's. A room with no kind yet is taken for what its name
    says, with that kind's usual furniture. */
export function defaultTasks(plan: Plan | null, roomId: string): DefaultTask[] {
  const room = plan?.rooms.find((other) => other.id === roomId);
  if (!plan || !room) {
    return homeDefaults();
  }
  const type = room.type ? roomType(room.type) : guessRoomType(room.name);
  const saved = piecesOf(room);
  const pieces = room.type || saved.length ? saved : type.furniture;
  const features = plan.features.filter((feature) => isOnWall(feature, room.pts));
  const has = (kind: string): boolean => features.some((feature) => feature.type === kind);
  return [
    ...tasksFrom(FLOOR_ROWS[type.id] ?? USUAL_FLOOR_ROWS, 'floor'),
    ...pieces.flatMap((piece) => tasksFrom(PIECE_ROWS[piece] ?? [], piece)),
    ...tasksFrom(ROOM_ROWS[type.id] ?? [], 'none'),
    ...(has('window') ? tasksFrom(WINDOW_ROWS, 'windows') : []),
    ...(has('door') ? tasksFrom(DOOR_ROWS, 'doors') : []),
  ];
}

const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The defaults a room doesn't have yet (by name). */
export function missingDefaults(plan: Plan | null, roomId: string, tasks: Task[]): DefaultTask[] {
  const here = tasks.filter((task) => task.room === roomId);
  return defaultTasks(plan, roomId).filter(
    (suggestion) => !here.some((task) => sameName(task.name, suggestion.name)),
  );
}
