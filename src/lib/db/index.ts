import { firebaseConfig } from '../firebase-config';
import { mergeDoc } from '../merge-docs';
import { toast } from '../ui/toast.svelte';
import { onAccount } from './auth';
import type { FirebaseDatabase } from './firebase';
import { LocalDatabase } from './local';
import { changedSince, countDocs, fingerprints, mergeInto } from './merge';

/* Which database the app uses right now:

   - signed out: this browser's storage (LocalDatabase), as always;
   - signed in: the account's data in Firestore (FirebaseDatabase), which
     keeps its own offline copy on the device.

   The screens never pick: state.svelte.ts follows onDatabase() and reads
   and writes whatever it is given. Signing out goes back to this device's
   own data, as it was before signing in.

   On signing in, whatever this device holds that the account hasn't seen
   yet is added to the account (see db/merge.ts) — the first time that is
   everything; later only what was changed here while signed out. The
   device's own copy is left as it was.

   The app remembers that someone was signed in, so the next start waits
   for their account instead of briefly showing this device's data. */

export const APP_ID = 'holly';

/** The app was called Home Rounds before; its backups still restore. */
export const OLD_APP_ID = 'home-rounds';

const STORAGE_KEY = 'holly.db.v1';
/** The uid of the account last signed in here (removed on signing out). */
const SIGNED_IN_KEY = 'holly.db.signed-in';
/** Per uid: fingerprints of this device's documents already handed over. */
const MERGED_KEY = 'holly.db.merged';
/** Every collection the app saves (Firestore can't list them). */
const COLLECTIONS = ['tasks', 'plan', 'today', 'meta', 'budgets'];

/* Data saved under the old name's key is copied to the new one on first
   start (the old copy is left as it was). */
const OLD_STORAGE_KEY = 'home-rounds.db.v1';
try {
  if (localStorage.getItem(STORAGE_KEY) === null) {
    const old = localStorage.getItem(OLD_STORAGE_KEY);
    if (old !== null) {
      localStorage.setItem(STORAGE_KEY, old);
    }
  }
} catch {
  /* storage blocked: nothing to carry over */
}

/** This device's own data. */
export const local = new LocalDatabase(APP_ID, STORAGE_KEY);

export type AppDatabase = LocalDatabase | FirebaseDatabase;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    /* storage blocked: the app just won't remember */
  }
}

/** null while waiting for the account of the person signed in last time */
let current: AppDatabase | null = readStorage(SIGNED_IN_KEY) ? null : local;
const listeners = new Set<(db: AppDatabase | null) => void>();
const waiting: Array<(db: AppDatabase) => void> = [];

/** Calls `listener` with the database now and whenever it changes (null:
    still opening the account); returns a function that stops it. */
export function onDatabase(listener: (db: AppDatabase | null) => void): () => void {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}

/** The database to read and write now (waits while the account opens). */
export function database(): Promise<AppDatabase> {
  if (current) {
    return Promise.resolve(current);
  }
  return new Promise((resolve) => waiting.push(resolve));
}

function choose(next: AppDatabase): void {
  if (next === current) {
    return;
  }
  current = next;
  for (const listener of [...listeners]) {
    listener(next);
  }
  for (const resolve of waiting.splice(0)) {
    resolve(next);
  }
}

/** Follow sign-in and sign-out from now on. */
export function startSync(): void {
  let ticket = 0;
  onAccount((account) => {
    if (account.status === 'loading') {
      return;
    }
    const mine = ++ticket;
    if (account.status === 'signed-in') {
      writeStorage(SIGNED_IN_KEY, account.uid);
      void openAccount(account.uid, () => mine === ticket);
      return;
    }
    if (account.status === 'signed-out') {
      writeStorage(SIGNED_IN_KEY, null);
    }
    choose(local); // signed out, or Firebase couldn't load at all
  });
}

async function openAccount(uid: string, stillWanted: () => boolean): Promise<void> {
  try {
    const { FirebaseDatabase } = await import('./firebase');
    const db = await FirebaseDatabase.open({
      appId: APP_ID,
      uid,
      config: firebaseConfig,
      collections: COLLECTIONS,
      onWriteError: () => toast('Couldn’t sync a change. Try again.'),
    });
    if (!stillWanted()) {
      return;
    }
    choose(db);
    await moveDeviceData(db, uid);
  } catch (e) {
    console.error(e);
    if (stillWanted()) {
      choose(local);
      toast('Couldn’t open your account’s data — showing this device’s.');
    }
  }
}

/** Add what this device holds that the account hasn't seen yet. */
async function moveDeviceData(db: FirebaseDatabase, uid: string): Promise<void> {
  let merged: Record<string, Record<string, string>> = {};
  try {
    merged = JSON.parse(readStorage(MERGED_KEY) ?? '{}') ?? {};
  } catch {
    /* start over */
  }
  const firstTime = merged[uid] === undefined;
  const device = local.exportAll().collections;
  const changed = changedSince(device, merged[uid] ?? {});
  if (countDocs(changed) > 0) {
    const cloud = await db.readServer(Object.keys(changed));
    if (!cloud) {
      return; // offline: never decide from a stale copy; try again next start
    }
    const writes = mergeInto(cloud, changed, mergeDoc);
    console.info(`Sync: ${countDocs(writes)} of this device's documents added to the account`);
    db.writeAll(writes);
  } else {
    console.info('Sync: nothing new on this device for the account');
  }
  merged[uid] = fingerprints(device);
  writeStorage(MERGED_KEY, JSON.stringify(merged));
  if (firstTime && countDocs(changed) > 0) {
    toast('This device’s house is now in your account.');
  }
}

export type { Database, DocData, DocRef, CollectionRef, DocSnapshot, Backup } from './types';
export { DbError } from './local';
