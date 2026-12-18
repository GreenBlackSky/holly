import type { PieceId, PlacedPiece } from './furniture';

/* Each piece of furniture drawn from above, in thin blueprint lines, as SVG
   markup. A piece is drawn in its own frame — `width` along its back,
   `depth` away from it, back at the top — then turned to face the room. */

type Shape = (width: number, depth: number) => string;

const rect = (x: number, y: number, width: number, height: number, round = 0): string =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${round}"/>`;
const circle = (x: number, y: number, radius: number): string =>
  `<circle cx="${x}" cy="${y}" r="${radius}"/>`;
const ellipse = (x: number, y: number, radiusX: number, radiusY: number): string =>
  `<ellipse cx="${x}" cy="${y}" rx="${radiusX}" ry="${radiusY}"/>`;
const line = (x1: number, y1: number, x2: number, y2: number): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

/** Shelves seen from above: a long box divided into bays. */
function shelvesShape(width: number, depth: number): string {
  const BAYS = 4;
  let markup = rect(0, 0, width, depth);
  for (let bay = 1; bay < BAYS; bay++) {
    markup += line((width * bay) / BAYS, 0, (width * bay) / BAYS, depth);
  }
  return markup;
}

function seatShape(width: number, depth: number, split: boolean): string {
  const BACK = 0.55;
  const ARM = 0.5;
  const ROUND = 0.12;
  let markup =
    rect(0, 0, width, BACK, ROUND) +
    rect(0, 0, ARM, depth, ROUND) +
    rect(width - ARM, 0, ARM, depth, ROUND) +
    rect(ARM, BACK, width - 2 * ARM, depth - BACK);
  if (split) {
    markup += line(width / 2, BACK, width / 2, depth);
  }
  return markup;
}

const SHAPES: Record<PieceId, Shape> = {
  counter: (w, d) => rect(0, 0, w, d) + rect(0.35, 0.2, 1.1, d - 0.45, 0.15),
  stove: (w, d) => {
    const radius = Math.min(w, d) * 0.15;
    return (
      rect(0, 0, w, d) +
      circle(w * 0.3, d * 0.3, radius) +
      circle(w * 0.7, d * 0.3, radius) +
      circle(w * 0.3, d * 0.7, radius) +
      circle(w * 0.7, d * 0.7, radius)
    );
  },
  fridge: (w, d) => rect(0, 0, w, d) + line(0.1, d - 0.2, w - 0.1, d - 0.2),
  table: (w, d) => {
    const CHAIR = 0.55;
    const chairWidth = w * 0.22;
    return (
      rect(w * 0.2, 0, chairWidth, CHAIR, 0.1) +
      rect(w * 0.58, 0, chairWidth, CHAIR, 0.1) +
      rect(w * 0.2, d - CHAIR, chairWidth, CHAIR, 0.1) +
      rect(w * 0.58, d - CHAIR, chairWidth, CHAIR, 0.1) +
      rect(0.1, CHAIR + 0.05, w - 0.2, d - 2 * CHAIR - 0.1, 0.1)
    );
  },
  bathtub: (w, d) =>
    rect(0, 0, w, d, 0.15) + rect(0.2, 0.2, w - 0.4, d - 0.4, 0.45) + circle(w - 0.55, d / 2, 0.1),
  shower: (w, d) =>
    rect(0, 0, w, d) + line(0, 0, w, d) + line(w, 0, 0, d) + circle(w / 2, d / 2, 0.15),
  sink: (w, d) =>
    line(0.15, 0.08, w - 0.15, 0.08) +
    rect(0.1, 0.2, w - 0.2, d - 0.2, 0.2) +
    ellipse(w / 2, d * 0.6, w * 0.28, d * 0.22),
  'small-sink': (w, d) =>
    rect(0.05, 0, w - 0.1, d, 0.2) + ellipse(w / 2, d * 0.55, w * 0.3, d * 0.25),
  toilet: (w, d) => {
    const TANK = 0.4;
    return (
      rect(0.1, 0, w - 0.2, TANK, 0.08) +
      ellipse(w / 2, TANK + (d - TANK) / 2, w * 0.42, (d - TANK) / 2)
    );
  },
  bed: (w, d) =>
    rect(0, 0, w, d, 0.1) +
    rect(0.25, 0.25, w / 2 - 0.4, 0.6, 0.15) +
    rect(w / 2 + 0.15, 0.25, w / 2 - 0.4, 0.6, 0.15) +
    line(0, d * 0.32, w, d * 0.32),
  nightstands: (w, d) => rect(0.05, 0.05, w - 0.1, d - 0.1, 0.1) + circle(w / 2, d / 2, 0.18),
  wardrobe: (w, d) =>
    rect(0, 0, w, d) +
    line(w / 2, 0, w / 2, d) +
    circle(w / 2 - 0.2, d - 0.2, 0.06) +
    circle(w / 2 + 0.2, d - 0.2, 0.06),
  sofa: (w, d) => seatShape(w, d, true),
  armchair: (w, d) => seatShape(w, d, false),
  'coffee-table': (w, d) => rect(0, 0, w, d, 0.15) + rect(0.2, 0.2, w - 0.4, d - 0.4, 0.1),
  shelves: shelvesShape,
  desk: (w) => rect(0, 0, w, 1.3) + rect(w / 2 - 0.5, 1.5, 1, 0.85, 0.2),
  bookshelf: shelvesShape,
  'coat-rack': (w) => {
    const HOOKS = 4;
    let markup = line(0.1, 0.25, w - 0.1, 0.25);
    for (let hook = 0; hook < HOOKS; hook++) {
      markup += circle(0.3 + ((w - 0.6) * hook) / (HOOKS - 1), 0.25, 0.12);
    }
    return markup;
  },
  'shoe-rack': (w, d) => {
    const PAIRS = 3;
    let markup = rect(0, 0, w, d);
    for (let pair = 0; pair < PAIRS; pair++) {
      const x = (w * (pair + 0.5)) / PAIRS;
      markup += ellipse(x - 0.1, d / 2, 0.08, d * 0.3) + ellipse(x + 0.1, d / 2, 0.08, d * 0.3);
    }
    return markup;
  },
  mat: (w, d) =>
    rect(0, 0, w, d, 0.12) +
    `<rect class="weave" x="0.15" y="0.15" width="${w - 0.3}" height="${d - 0.3}" rx="0.08"/>`,
};

/** Turn the piece's own frame (back at the top) to face the room. */
function placement(piece: PlacedPiece): string {
  switch (piece.facing) {
    case 'up':
      return `translate(${piece.x1} ${piece.y1}) rotate(180)`;
    case 'right':
      return `translate(${piece.x0} ${piece.y0 + piece.width}) rotate(-90)`;
    case 'left':
      return `translate(${piece.x1} ${piece.y0}) rotate(90)`;
    default:
      return `translate(${piece.x0} ${piece.y0})`;
  }
}

/** The pieces' size along the box when they stand free (the table may be turned). */
function frameOf(piece: PlacedPiece): { width: number; depth: number } {
  const across = piece.facing === 'down' || piece.facing === 'up';
  return across
    ? { width: piece.x1 - piece.x0, depth: piece.y1 - piece.y0 }
    : { width: piece.y1 - piece.y0, depth: piece.x1 - piece.x0 };
}

/** The pieces as SVG; `highlight` is drawn in gold (what a task is about). */
export function drawFurniture(pieces: PlacedPiece[], highlight?: PieceId): string {
  return pieces
    .map((piece) => {
      const { width, depth } = frameOf(piece);
      const turned = { ...piece, width, depth };
      const className = piece.id === highlight ? 'piece target' : 'piece';
      return `<g class="${className}" data-piece="${piece.id}" transform="${placement(turned)}">${SHAPES[piece.id](width, depth)}</g>`;
    })
    .join('');
}
