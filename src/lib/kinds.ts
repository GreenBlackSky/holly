/* A small line symbol for each kind of work, drawn on the drafting cards
   (24 × 24, stroked). Kinds made by hand get a plain mark. */

const KIND_ICONS: Record<string, string> = {
  floors: 'M12 3v9M7 12h10l1.5 8h-13z',
  dusting: 'M19 4C11 5 6 10 5 20M5 20c5-1 9-4 11-9M9 15h5',
  glass: 'M5 4h14v16H5zM12 4v16M5 12h14',
  surfaces: 'M9 9h5v12H9zM10 9V6h3l3-2M16 7h3M16 10l2.5 1',
  fixtures: 'M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z',
  appliances: 'M6 3h12v18H6zM6 9h12M9 6h1',
  textiles: 'M8 3L4 6l2 4 2-1v12h8V9l2 1 2-4-4-3c-1 2-2.5 2.5-4 2.5S9 5 8 3z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14',
  cats: 'M5 20V7l3.5 3.5h7L19 7v13zM9.5 15h.01M14.5 15h.01',
};

const PLAIN_MARK = 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0';

/** The symbol for a kind of work, as SVG path data. */
export function kindIcon(categoryId: string): string {
  return KIND_ICONS[categoryId] ?? PLAIN_MARK;
}
