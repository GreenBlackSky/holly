import type {
  DocumentReference,
  DocumentSnapshot,
  Firestore,
  QueryConstraint,
  Query as FirestoreQuery,
  QuerySnapshot as FirestoreQuerySnapshot,
  WriteBatch,
} from 'firebase/firestore';
import { DbError } from './local';
import type {
  Backup,
  CollectionRef,
  Database,
  DocData,
  DocRef,
  DocSnapshot,
  Query,
  QuerySnapshot,
  Unsubscribe,
} from './types';

/* The database of a signed-in user: Cloud Firestore, with the same small API
   as the local one (types.ts), so the screens don't notice the difference.

   Where things are: each user has their own subtree, one per app, with the
   same collection and document names as the local database:
     users/{uid}/apps/{appId}/{collection}/{docId}
   so doc('days/2026-12-06') here is users/{uid}/apps/tina/days/2026-12-06.
   The project's security rules let a user read and write only their own
   users/{uid}/â€¦ â€” see firestore.rules.

   Offline: Firestore keeps a copy of everything read and written on the
   device (in the browser's IndexedDB), so reads work without a connection
   and writes are saved on the device at once and sent when it is back.
   That is also why writes here don't wait for the server: Firestore's own
   promise only settles once the server has the write, which offline is
   never, and the app saves one change at a time. A write the server later
   refuses is reported through `onWriteError`.

   Firebase is loaded only when this is first opened (after sign-in), so it
   costs nothing for anyone signed out.

   This file is the same in sibling apps of the workspace. */

type FirestoreModule = typeof import('firebase/firestore');

export interface FirebaseOptions {
  appId: string;
  /** the signed-in user's id */
  uid: string;
  /** The web-app config from the Firebase console (public by design). */
  config: Record<string, string>;
  /** Every collection the app uses: Firestore can't list them, and backups need them. */
  collections: string[];
  /** A write the server refused, e.g. by the security rules. */
  onWriteError?: (error: Error) => void;
}

/** Firestore allows up to 500 changes in one batch. */
const BATCH_SIZE = 450;

let loading: Promise<{ firestore: Firestore; mod: FirestoreModule }> | null = null;

function load(
  config: Record<string, string>,
): Promise<{ firestore: Firestore; mod: FirestoreModule }> {
  loading ??= (async () => {
    const [{ getApps, initializeApp }, mod] = await Promise.all([
      import('firebase/app'),
      import('firebase/firestore'),
    ]);
    /* the app object sign-in (auth.ts) already made, if any */
    const app = getApps()[0] ?? initializeApp(config);
    let firestore: Firestore;
    try {
      firestore = mod.initializeFirestore(app, {
        localCache: mod.persistentLocalCache({ tabManager: mod.persistentMultipleTabManager() }),
        ignoreUndefinedProperties: true,
      });
    } catch {
      firestore = mod.getFirestore(app); // already set up (e.g. after a hot reload)
    }
    return { firestore, mod };
  })();
  loading.catch(() => {
    loading = null; // e.g. offline before the app was ever saved: try again next time
  });
  return loading;
}

/* Firestore can't store an array directly inside another array (e.g. a
   list of points, [[x, y], â€¦]). On the way in, each such inner array is
   wrapped in a small object, { [NESTED_ARRAY]: [x, y] }; on the way out it
   is unwrapped again, so the app and its backups only ever see plain
   arrays. */
const NESTED_ARRAY = 'nestedArray';

export function toFirestore(value: unknown, insideArray = false): unknown {
  if (Array.isArray(value)) {
    const items = value.map((item) => toFirestore(item, true));
    return insideArray ? { [NESTED_ARRAY]: items } : items;
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toFirestore(item)]));
  }
  return value;
}

export function fromFirestore(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => {
      const isWrapped =
        item !== null &&
        typeof item === 'object' &&
        !Array.isArray(item) &&
        Object.keys(item).length === 1 &&
        Array.isArray((item as Record<string, unknown>)[NESTED_ARRAY]);
      return fromFirestore(isWrapped ? (item as Record<string, unknown>)[NESTED_ARRAY] : item);
    });
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fromFirestore(item)]),
    );
  }
  return value;
}

/* What is saved goes through JSON, as in the local database: plain values
   only, and Svelte's reactive objects (proxies) become plain objects. */
const clone = <T>(value: T): T => toFirestore(JSON.parse(JSON.stringify(value))) as T;

/** A document as Firestore gives it, as the app saved it. */
const restore = <T>(data: DocData | undefined): T | undefined =>
  data === undefined ? undefined : (fromFirestore(data) as T);

const segments = (path: string): string[] => path.split('/').filter(Boolean);

export class FirebaseDatabase implements Database {
  readonly name = 'Your account';
  /** users/{uid}/apps/{appId} */
  private readonly root: string;

  private constructor(
    private readonly firestore: Firestore,
    private readonly mod: FirestoreModule,
    readonly options: FirebaseOptions,
  ) {
    this.root = `users/${options.uid}/apps/${options.appId}`;
  }

  /** Load Firebase (the first time) and open this user's data. */
  static async open(options: FirebaseOptions): Promise<FirebaseDatabase> {
    const { firestore, mod } = await load(options.config);
    return new FirebaseDatabase(firestore, mod, options);
  }

  doc<T = DocData>(path: string): DocRef<T> {
    const parts = segments(path);
    if (parts.length < 2 || parts.length % 2 !== 0) {
      throw new DbError('invalid_path', `Not a document path: ${path}`);
    }
    return this.docRef<T>(this.mod.doc(this.firestore, this.root, ...parts), parts.join('/'));
  }

  collection<T = DocData>(path: string): CollectionRef<T> {
    const collectionPath = segments(path).join('/');
    const ref = this.mod.collection(this.firestore, this.root, collectionPath);
    return {
      ...this.query<T>(ref, []),
      path: collectionPath,
      doc: (id: string) => this.docRef<T>(this.mod.doc(ref, id), `${collectionPath}/${id}`),
      add: async (data: T) => {
        const docRef = this.mod.doc(ref);
        this.send(this.mod.setDoc(docRef, clone(data) as DocData));
        return this.docRef<T>(docRef, `${collectionPath}/${docRef.id}`);
      },
    };
  }

  /** Everything in the account, as a backup file. Online this asks the
      server; offline it is what this device last saw. */
  async exportAll(): Promise<Backup> {
    const collections: Backup['collections'] = {};
    for (const name of this.options.collections) {
      const snap = await this.mod.getDocs(this.mod.collection(this.firestore, this.root, name));
      if (!snap.empty) {
        collections[name] = Object.fromEntries(
          snap.docs.map((doc) => [doc.id, restore<DocData>(doc.data())!]),
        );
      }
    }
    return {
      format: 'local-db-backup',
      version: 1,
      app: this.options.appId,
      exportedAt: new Date().toISOString(),
      collections,
    };
  }

  /** Replace everything in the account with a backup's contents. */
  async importAll(backup: Backup): Promise<void> {
    const current = (await this.exportAll()).collections;
    const writes: Record<string, Record<string, DocData | null>> = {};
    for (const [name, docs] of Object.entries(current)) {
      for (const id of Object.keys(docs)) {
        (writes[name] ??= {})[id] = null;
      }
    }
    for (const [name, docs] of Object.entries(backup.collections)) {
      for (const [id, value] of Object.entries(docs)) {
        (writes[name] ??= {})[id] = value;
      }
    }
    this.writeAll(writes);
  }

  /** These collections as the server has them now; null when it can't be
      reached (offline), so nothing is decided from a stale copy. */
  async readServer(names: string[]): Promise<Record<string, Record<string, DocData>> | null> {
    try {
      const result: Record<string, Record<string, DocData>> = {};
      for (const name of names) {
        const snap = await this.mod.getDocsFromServer(
          this.mod.collection(this.firestore, this.root, name),
        );
        result[name] = Object.fromEntries(
          snap.docs.map((doc) => [doc.id, restore<DocData>(doc.data())!]),
        );
      }
      return result;
    } catch (e) {
      console.warn('Firestore: could not read the server (offline?)', e);
      return null;
    }
  }

  /** Write many documents at once (null deletes one), in batches. */
  writeAll(writes: Record<string, Record<string, DocData | null>>): void {
    let batch: WriteBatch | null = null;
    let count = 0;
    for (const [name, docs] of Object.entries(writes)) {
      for (const [id, value] of Object.entries(docs)) {
        batch ??= this.mod.writeBatch(this.firestore);
        const ref = this.mod.doc(this.firestore, this.root, name, id);
        if (value === null) {
          batch.delete(ref);
        } else {
          batch.set(ref, clone(value));
        }
        count++;
        if (count === BATCH_SIZE) {
          this.send(batch.commit());
          batch = null;
          count = 0;
        }
      }
    }
    if (batch) {
      this.send(batch.commit());
    }
  }

  /* ---------------- documents ---------------- */

  private docRef<T>(ref: DocumentReference, path: string): DocRef<T> {
    const { mod } = this;
    const wrap = (snap: DocumentSnapshot): DocSnapshot<T> => ({
      id: snap.id,
      exists: snap.exists(),
      data: () => restore<T>(snap.data()),
    });
    return {
      id: ref.id,
      path,
      /* online: the server's copy; offline: this device's */
      get: async () => wrap(await mod.getDoc(ref)),
      set: async (data: T) => {
        this.send(mod.setDoc(ref, clone(data) as DocData));
      },
      update: async (fields: Partial<T>) => {
        this.send(mod.updateDoc(ref, clone(fields) as DocData));
      },
      delete: async () => {
        this.send(mod.deleteDoc(ref));
      },
      onSnapshot: (next, error) =>
        mod.onSnapshot(
          ref,
          (snap) => next(wrap(snap)),
          (e) => this.listenError(e, error),
        ),
    };
  }

  /* ---------------- collections ---------------- */

  private query<T>(ref: FirestoreQuery, constraints: QueryConstraint[]): Query<T> {
    const { mod } = this;
    const build = (): FirestoreQuery => mod.query(ref, ...constraints);
    const wrap = (snap: FirestoreQuerySnapshot): QuerySnapshot<T> => ({
      docs: snap.docs.map((doc) => ({ id: doc.id, data: () => restore<T>(doc.data())! })),
    });
    return {
      get: async () => wrap(await mod.getDocs(build())),
      onSnapshot: (next, error): Unsubscribe =>
        mod.onSnapshot(
          build(),
          (snap) => next(wrap(snap)),
          (e) => this.listenError(e, error),
        ),
      orderBy: (field, direction = 'asc') =>
        this.query<T>(ref, [...constraints, mod.orderBy(field, direction)]),
      limit: (count) => this.query<T>(ref, [...constraints, mod.limit(count)]),
    };
  }

  /* ---------------- errors ---------------- */

  /** Start a write without waiting for the server (see the top). */
  private send(write: Promise<void>): void {
    write.catch((e: Error) => {
      console.error(e);
      this.options.onWriteError?.(e);
    });
  }

  private listenError(e: Error, handler?: (e: Error) => void): void {
    if (handler) {
      handler(e);
    } else {
      console.warn(e);
    }
  }
}
