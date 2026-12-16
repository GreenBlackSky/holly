import type { DocData } from './types';

/* Moving this device's data into the signed-in account. Pure functions, no
   storage, so they are easy to test.

   The idea: whatever this device holds that the account hasn't seen yet is
   added to the account. A document only on the device is copied up; one in
   both places is combined by the app's `MergeDoc` (by default the
   account's copy wins). Each device remembers a fingerprint of every
   document it has handed over, so the next time only documents changed
   since then (e.g. logged while signed out) are merged again — and
   something deleted in the account doesn't come back from an old copy.

   This file is the same in sibling apps of the workspace. */

/** collection → document id → document */
export type Collections = Record<string, Record<string, DocData>>;

/** Combine the account's and this device's copy of the same document. */
export type MergeDoc = (collection: string, cloud: DocData, device: DocData) => DocData;

export const keepCloud: MergeDoc = (_collection, cloud) => cloud;

/** A short fingerprint of a value (FNV-1a over its JSON), to notice changes. */
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value) ?? '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36) + text.length.toString(36);
}

/** Every document's fingerprint, keyed 'collection/id'. */
export function fingerprints(collections: Collections): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, docs] of Object.entries(collections)) {
    for (const [id, value] of Object.entries(docs)) {
      result[`${name}/${id}`] = fingerprint(value);
    }
  }
  return result;
}

/** The documents that are new or changed since these fingerprints were taken. */
export function changedSince(collections: Collections, seen: Record<string, string>): Collections {
  const result: Collections = {};
  for (const [name, docs] of Object.entries(collections)) {
    for (const [id, value] of Object.entries(docs)) {
      if (seen[`${name}/${id}`] !== fingerprint(value)) {
        (result[name] ??= {})[id] = value;
      }
    }
  }
  return result;
}

export function countDocs(collections: Collections): number {
  return Object.values(collections).reduce((sum, docs) => sum + Object.keys(docs).length, 0);
}

/** What to write to the account so it holds the device's documents too:
    only the documents that change. */
export function mergeInto(
  cloud: Collections,
  device: Collections,
  mergeDoc: MergeDoc = keepCloud,
): Collections {
  const writes: Collections = {};
  for (const [name, docs] of Object.entries(device)) {
    for (const [id, value] of Object.entries(docs)) {
      const existing = cloud[name]?.[id];
      const merged = existing === undefined ? value : mergeDoc(name, existing, value);
      if (existing === undefined || JSON.stringify(merged) !== JSON.stringify(existing)) {
        (writes[name] ??= {})[id] = merged;
      }
    }
  }
  return writes;
}
