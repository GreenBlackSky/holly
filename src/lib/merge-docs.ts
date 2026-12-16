import type { DocData } from './db/types';

/* How Holly combines the same document from this device and from the
   account, when this device's data moves into the account (db/merge.ts).

   - A task kept in both places keeps the account's copy, with every time it
     was done from both (nothing ticked off is lost), in order.
   - The floor plan: whichever copy was saved last (its `updated` time).
   - Today's list: the one drafted for the later day; for the same day, the
     account's.
   - Kinds of work: the account's, plus any only this device has.
   Anything else keeps the account's copy. */

interface WithDone {
  done?: unknown;
}

interface WithUpdated {
  updated?: unknown;
}

interface WithDate {
  date?: unknown;
}

interface WithItems {
  items?: unknown;
}

const asNumbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : [];

function mergeTask(cloud: DocData, device: DocData): DocData {
  const times = new Set([
    ...asNumbers((cloud as WithDone).done),
    ...asNumbers((device as WithDone).done),
  ]);
  return { ...cloud, done: [...times].sort((a, b) => a - b) };
}

function mergePlan(cloud: DocData, device: DocData): DocData {
  const cloudTime = Number((cloud as WithUpdated).updated) || 0;
  const deviceTime = Number((device as WithUpdated).updated) || 0;
  return deviceTime > cloudTime ? device : cloud;
}

function mergeToday(cloud: DocData, device: DocData): DocData {
  const cloudDate = String((cloud as WithDate).date ?? '');
  const deviceDate = String((device as WithDate).date ?? '');
  return deviceDate > cloudDate ? device : cloud;
}

function mergeCategories(cloud: DocData, device: DocData): DocData {
  const items = (value: DocData): Array<{ id?: unknown }> => {
    const list = (value as WithItems).items;
    return Array.isArray(list) ? (list as Array<{ id?: unknown }>) : [];
  };
  if (!Array.isArray((cloud as WithItems).items)) {
    return cloud; // not a list of kinds
  }
  const merged = [...items(cloud)];
  const ids = new Set(merged.map((item) => item.id));
  for (const item of items(device)) {
    if (!ids.has(item.id)) {
      merged.push(item);
      ids.add(item.id);
    }
  }
  return { ...cloud, items: merged };
}

export function mergeDoc(collection: string, cloud: DocData, device: DocData): DocData {
  if (collection === 'tasks') {
    return mergeTask(cloud, device);
  }
  if (collection === 'plan') {
    return mergePlan(cloud, device);
  }
  if (collection === 'today') {
    return mergeToday(cloud, device);
  }
  if (collection === 'meta') {
    return mergeCategories(cloud, device);
  }
  return cloud;
}
