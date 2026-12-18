import type { GroupStatusName } from '../tasks';
import { arrangeRoom, isPieceId, type Target } from './furniture';
import { drawFurniture } from './furniture-draw';
import {
  boundingBox,
  isInside,
  isOnWall,
  polygonPath,
  type Feature,
  type Plan,
  type Room,
} from './geometry';

/* The picture on a card while drafting the day: the task's room as an
   architect's drawing — its real shape, windows and doors (with their
   swing), its furniture, and what the task is about in gold — in a square,
   with dimension ticks along the top and the right. A task for the whole
   home shows the whole plan. Pure: returns SVG markup and its viewBox. */

/** Space around the room, in plan units, for the dimension lines. */
const MARGIN = 1.5;
const DIMENSION_OFFSET = 0.75;
const TICK = 0.3;
/** How far inside a wall to test which side the room is on. */
const PROBE = 0.1;
/** The gold hatching of a floor: line spacing and width, in plan units. */
const HATCH_SPACING = 0.45;
const HATCH_WIDTH = 0.12;

export interface CardTile {
  viewBox: string;
  svg: string;
}

export interface CardTileOptions {
  plan: Plan | null;
  /** the task's room; anything not on the plan (the whole home) shows the whole plan */
  roomId: string;
  /** the room's lamp */
  status: GroupStatusName;
  target: Target;
  /** unique in the page, for the floor's hatching pattern */
  patternId: string;
}

/** A square viewBox around a box, with a margin. */
function squareAround(box: { x0: number; y0: number; x1: number; y1: number }): string {
  const side = Math.max(box.x1 - box.x0, box.y1 - box.y0) + 2 * MARGIN;
  const x = (box.x0 + box.x1) / 2 - side / 2;
  const y = (box.y0 + box.y1) / 2 - side / 2;
  return [x, y, side, side].join(' ');
}

function windowMarkup(feature: Feature, gold: boolean): string {
  return `<line class="card-win${gold ? ' target' : ''}" x1="${feature.x1}" y1="${feature.y1}" x2="${feature.x2}" y2="${feature.y2}"/>`;
}

/** A door: a gap in the wall, the leaf standing open into the room, and its swing. */
function doorMarkup(feature: Feature, points: Room['pts'], gold: boolean): string {
  const horizontal = feature.y1 === feature.y2;
  const low = horizontal ? Math.min(feature.x1, feature.x2) : Math.min(feature.y1, feature.y2);
  const high = horizontal ? Math.max(feature.x1, feature.x2) : Math.max(feature.y1, feature.y2);
  const length = high - low;
  const middle = (low + high) / 2;
  const className = `card-door${gold ? ' target' : ''}`;
  let hinge: [number, number];
  let open: [number, number];
  let closed: [number, number];
  let sweep: number;
  if (horizontal) {
    const y = feature.y1;
    const into = isInside(points, middle, y + PROBE) ? 1 : -1;
    hinge = [low, y];
    open = [low, y + into * length];
    closed = [high, y];
    sweep = into > 0 ? 0 : 1;
  } else {
    const x = feature.x1;
    const into = isInside(points, x + PROBE, middle) ? 1 : -1;
    hinge = [x, low];
    open = [x + into * length, low];
    closed = [x, high];
    sweep = into > 0 ? 1 : 0;
  }
  return (
    `<line class="card-gap" x1="${feature.x1}" y1="${feature.y1}" x2="${feature.x2}" y2="${feature.y2}"/>` +
    `<line class="${className}" x1="${hinge[0]}" y1="${hinge[1]}" x2="${open[0]}" y2="${open[1]}"/>` +
    `<path class="${className} swing" d="M${open[0]} ${open[1]}A${length} ${length} 0 0 ${sweep} ${closed[0]} ${closed[1]}"/>`
  );
}

function dimensions(box: { x0: number; y0: number; x1: number; y1: number }): string {
  const top = box.y0 - DIMENSION_OFFSET;
  const right = box.x1 + DIMENSION_OFFSET;
  return (
    `<g class="card-dim">` +
    `<line x1="${box.x0}" y1="${top}" x2="${box.x1}" y2="${top}"/>` +
    `<line x1="${box.x0}" y1="${top - TICK}" x2="${box.x0}" y2="${top + TICK}"/>` +
    `<line x1="${box.x1}" y1="${top - TICK}" x2="${box.x1}" y2="${top + TICK}"/>` +
    `<line x1="${right}" y1="${box.y0}" x2="${right}" y2="${box.y1}"/>` +
    `<line x1="${right - TICK}" y1="${box.y0}" x2="${right + TICK}" y2="${box.y0}"/>` +
    `<line x1="${right - TICK}" y1="${box.y1}" x2="${right + TICK}" y2="${box.y1}"/>` +
    `</g>`
  );
}

function wholePlan(plan: Plan | null): CardTile {
  const rooms = plan?.rooms ?? [];
  if (!rooms.length) {
    return { viewBox: '0 0 10 10', svg: '' };
  }
  const box = boundingBox(rooms);
  const svg = rooms
    .map((room) => `<path class="card-wall faint" d="${polygonPath(room.pts)}"/>`)
    .join('');
  return { viewBox: squareAround(box), svg: svg + dimensions(box) };
}

export function cardTile({ plan, roomId, status, target, patternId }: CardTileOptions): CardTile {
  const room = plan?.rooms.find((other) => other.id === roomId);
  if (!plan || !room) {
    return wholePlan(plan);
  }
  const box = boundingBox([room]);
  const path = polygonPath(room.pts);
  const features = plan.features.filter((feature) => isOnWall(feature, room.pts));
  const pieces = arrangeRoom(room, features);
  let svg = `<path class="card-floor s-${status}" d="${path}"/>`;
  if (target === 'floor') {
    svg +=
      `<defs><pattern id="${patternId}" width="${HATCH_SPACING}" height="${HATCH_SPACING}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
      `<line class="hatch" x1="0" y1="0" x2="0" y2="${HATCH_SPACING}" stroke-width="${HATCH_WIDTH}"/></pattern></defs>` +
      `<path class="card-hatch" d="${path}" fill="url(#${patternId})"/>`;
  }
  svg += `<g class="furniture">${drawFurniture(pieces, isPieceId(target) ? target : undefined)}</g>`;
  svg += `<path class="card-wall" d="${path}"/>`;
  for (const feature of features) {
    svg +=
      feature.type === 'window'
        ? windowMarkup(feature, target === 'windows')
        : doorMarkup(feature, room.pts, target === 'doors');
  }
  return { viewBox: squareAround(box), svg: svg + dimensions(box) };
}
