import { database, DbError, local, onDatabase, type DocRef } from './db';
import type { DefaultTask } from './default-tasks';
import { countLamps, keysEarned, type Lamps } from './house';
import { loadOf, loadText, suggestedSteps } from './load';
import { piecesOf, type PieceId } from './plan/furniture';
import type { Plan, Room } from './plan/geometry';
import { groupStatus, isNew, makeId, normalizeTask, pointsOf, type Task } from './tasks';
import { plural } from './text';
import {
  BUDGET_BEFORE,
  budgetOn,
  canDeal,
  clampBudget,
  dealHand,
  DEFAULT_BUDGET,
  dayKey,
  doneToday,
  pickToday,
  placedForYou,
  type DayBudget,
  type TodayPlan,
} from './today';
import { dialog } from './ui/dialog.svelte';
import { toast } from './ui/toast.svelte';

/* Everything the screens show, kept live from the database, and every action
   that changes it. Svelte re-draws whatever reads a $state value when it
   changes — like a spreadsheet recalculating, not like calling render(). */

export interface Category {
  id: string;
  name: string;
}

export interface RoomInfo {
  id: string;
  name: string;
  /** up to 4 letters, for the narrow column headers on Stats */
  short: string;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'floors', name: 'Floors' },
  { id: 'dusting', name: 'Dusting' },
  { id: 'glass', name: 'Glass surfaces' },
  { id: 'surfaces', name: 'Surfaces' },
  { id: 'fixtures', name: 'Bath and toilet' },
  { id: 'appliances', name: 'Appliances' },
  { id: 'textiles', name: 'Bedding and textiles' },
  { id: 'trash', name: 'Trash' },
  { id: 'cats', name: 'Cats' },
];

export const WHOLE_HOME: RoomInfo = { id: 'home', name: 'Whole home', short: 'All' };

export type Tab = 'today' | 'list' | 'cats' | 'rooms' | 'stats';

/** What covers the page, if anything (forms take over the page instead of floating). */
export type Overlay =
  | { kind: 'task'; id: string | null }
  | { kind: 'picker' }
  | { kind: 'editor' }
  /** the default tasks for a room, or for the whole home */
  | { kind: 'defaults'; room: string }
  | null;

/* ---------------- state ---------------- */

export const app = $state({
  tasks: [] as Task[],
  loaded: false,
  plan: null as Plan | null,
  planLoaded: false,
  today: null as TodayPlan | null,
  todayLoaded: false,
  /** past days' budgets by date, plus BUDGET_BEFORE (collection 'budgets') */
  budgets: {} as Record<string, number>,
  budgetsLoaded: false,
  categories: DEFAULT_CATEGORIES,
  /** the clock, ticking once a minute so "due in 3 h" stays right */
  now: Date.now(),
  /** flips to true when the web fonts arrive; room labels are re-measured then */
  fontsLoaded: false,
});

/** Where the data lives now: this device, the signed-in account, or still
    opening the account (see db/index.ts). */
export const storage = $state({ where: 'device' as 'device' | 'account' | 'waiting' });

/** Screen choices, remembered between visits on this device only. */
export const ui = $state({
  tab: 'today' as Tab,
  room: null as string | null,
  cat: null as string | null,
  hideNew: false,
  /** draw the furniture on The estate's plan */
  furniture: true,
  /** the day ('YYYY-MM-DD') whose draft was ended with "Enough for today" */
  draftEnded: null as string | null,
  overlay: null as Overlay,
});

/** The cards on the table while drafting the day. Not saved: reopening
    the app deals a fresh hand. */
export const table = $state({ cards: [] as string[] });

const UI_STORAGE_KEY = 'holly.ui';
/** the app's old name; its screen choices are carried over */
const OLD_UI_STORAGE_KEY = 'home-rounds.ui';

function loadUi(): void {
  try {
    const stored = localStorage.getItem(UI_STORAGE_KEY) ?? localStorage.getItem(OLD_UI_STORAGE_KEY);
    const saved = JSON.parse(stored ?? '{}');
    if (saved.tab) {
      ui.tab = saved.tab;
    }
    ui.room = saved.room ?? null;
    ui.cat = saved.cat ?? null;
    ui.hideNew = Boolean(saved.hideNew);
    ui.furniture = saved.furniture !== false;
    ui.draftEnded = typeof saved.draftEnded === 'string' ? saved.draftEnded : null;
  } catch {
    /* nothing remembered: defaults */
  }
}

export function saveUi(): void {
  try {
    const { tab, room, cat, hideNew, furniture, draftEnded } = ui;
    localStorage.setItem(
      UI_STORAGE_KEY,
      JSON.stringify({ tab, room, cat, hideNew, furniture, draftEnded }),
    );
  } catch {
    /* private mode: just not remembered */
  }
}

/* ---------------- derived lookups ---------------- */

export function rooms(): RoomInfo[] {
  const planRooms = app.plan?.rooms ?? [];
  return planRooms
    .map((room) => ({
      id: room.id,
      name: room.name,
      short: (room.name || '').replace(/\s+room$/i, '').slice(0, 4),
    }))
    .concat([WHOLE_HOME]);
}

/** The furniture of a room on the plan (none for the whole home). */
export function roomPieces(id: string): PieceId[] {
  const room = app.plan?.rooms.find((other) => other.id === id);
  return room ? piecesOf(room) : [];
}

export function roomName(id: string): string {
  return rooms().find((room) => room.id === id)?.name ?? (id || '—');
}

export function categoryName(id: string): string {
  return app.categories.find((category) => category.id === id)?.name ?? (id || '—');
}

/** The tasks on show: all, or all but never-done ones when those are hidden. */
export function visibleTasks(): Task[] {
  return app.tasks.filter((task) => !(ui.hideNew && isNew(task)));
}

export function taskById(id: string): Task | undefined {
  return app.tasks.find((task) => task.id === id);
}

/** A task's number, as on a work order: the order tasks were created in. */
export function taskNumber(id: string): string {
  const NUMBER_DIGITS = 2;
  const order = [...app.tasks].sort(
    (a, b) => (a.created ?? Infinity) - (b.created ?? Infinity) || a.id.localeCompare(b.id),
  );
  return String(order.findIndex((task) => task.id === id) + 1).padStart(NUMBER_DIGITS, '0');
}

export function todayIds(): string[] {
  return app.today && Array.isArray(app.today.ids) ? app.today.ids : [];
}

/** Steps to plan today: the estimate from the list, unless changed by hand for today. */
export function todayBudget(): number {
  const today = app.today;
  const changed = today?.own && today.date === dayKey(app.now) ? Number(today.budget) : 0;
  return changed || suggestedSteps(app.tasks);
}

/** Keys earned: each past day against its own budget, today against today's. */
export function keys(): number {
  const today = dayKey(app.now);
  return keysEarned(app.tasks, (date) =>
    date === today ? todayBudget() : (budgetOn(app.budgets, date) ?? todayBudget()),
  );
}

/* ---------------- loading ---------------- */

function setCategories(items: unknown): void {
  const valid = Array.isArray(items)
    ? (items as Category[]).filter((category) => category && category.id && category.name)
    : [];
  app.categories = valid.length ? valid : DEFAULT_CATEGORIES;
}

const MINUTE_MS = 60_000;

/** Forget what was loaded, before reading another database. */
function clearLoaded(): void {
  app.tasks = [];
  app.loaded = false;
  app.plan = null;
  app.planLoaded = false;
  app.today = null;
  app.todayLoaded = false;
  app.budgets = {};
  app.budgetsLoaded = false;
  app.categories = DEFAULT_CATEGORIES;
}

/** Listen to the database, and start over whenever it changes (signing in
    or out swaps this device's data for the account's). Call once at start-up. */
export function startState(): void {
  loadUi();
  let stops: Array<() => void> = [];
  onDatabase((db) => {
    for (const stop of stops) {
      stop();
    }
    stops = [];
    clearLoaded();
    if (!db) {
      storage.where = 'waiting';
      return;
    }
    storage.where = db === local ? 'device' : 'account';
    stops = [
      db.collection<Partial<Task>>('tasks').onSnapshot((snap) => {
        app.tasks = snap.docs
          .map((doc) => normalizeTask(doc.id, doc.data()))
          .filter((task): task is Task => task !== null);
        app.loaded = true;
        /* a task just ticked off should read "just now", not wait for the next minute */
        app.now = Date.now();
      }),
      db.doc<TodayPlan>('today/current').onSnapshot((snap) => {
        if (snap.exists) {
          app.today = snap.data() ?? null;
        }
        app.todayLoaded = true;
      }),
      db.collection<DayBudget>('budgets').onSnapshot((snap) => {
        app.budgets = Object.fromEntries(
          snap.docs.map((doc) => [doc.id, Number(doc.data().budget) || DEFAULT_BUDGET]),
        );
        app.budgetsLoaded = true;
      }),
      db.doc<{ items: Category[] }>('meta/categories').onSnapshot((snap) => {
        setCategories(snap.exists ? snap.data()?.items : null);
      }),
      db.doc<Plan>('plan/main').onSnapshot((snap) => {
        app.plan = snap.exists ? (snap.data() ?? null) : { rooms: [], features: [] };
        app.planLoaded = true;
      }),
    ];
  });
  setInterval(() => {
    app.now = Date.now();
  }, MINUTE_MS);
}

/* ---------------- saving ---------------- */

function saveErrorMessage(e: unknown): string {
  return e instanceof DbError && e.code === 'quota_exceeded'
    ? 'Storage is full. Delete old tasks to add more.'
    : 'Couldn’t save. Try again.';
}

/** Write one task; shows a message and returns false if it failed. */
export async function writeTask(
  id: string,
  change: (ref: DocRef<Task>) => Promise<void>,
): Promise<boolean> {
  try {
    await change((await database()).doc<Task>('tasks/' + id));
    return true;
  } catch (e) {
    toast(saveErrorMessage(e));
    return false;
  }
}

/** Note a budget for the keys, unless there is one already. */
async function recordBudget(key: string, budget: number): Promise<void> {
  if (app.budgets[key] !== undefined) {
    return;
  }
  app.budgets[key] = budget;
  try {
    await (await database()).doc<DayBudget>('budgets/' + key).set({ budget });
  } catch (e) {
    console.error(e);
  }
}

/** Save the day's list. The first list of a new day also records what the
    last one's budget was. */
async function saveToday(plan: TodayPlan): Promise<void> {
  const last = app.today;
  if (last && last.own !== undefined && last.date < plan.date) {
    void recordBudget(last.date, last.own ? last.budget : suggestedSteps(app.tasks));
  }
  app.today = plan;
  try {
    await (await database()).doc<TodayPlan>('today/current').set(plan);
  } catch {
    toast('Couldn’t save today’s plan');
  }
}

/** Save these tasks as today's list, keeping a budget changed by hand today. */
function saveTodayIds(ids: string[]): void {
  const date = dayKey(Date.now());
  const own = app.today?.date === date && Boolean(app.today.own);
  const budget = own ? app.today!.budget : suggestedSteps(app.tasks);
  void saveToday({ date, budget, ids, own });
}

/** A list saved while the budget was still a lasting setting: keep that
    number for the keys of the days so far, and go by the estimate from now on. */
function leaveOldBudget(today: TodayPlan): void {
  void recordBudget(BUDGET_BEFORE, Number(today.budget) || DEFAULT_BUDGET);
  void saveToday({ ...today, budget: suggestedSteps(app.tasks), own: false });
}

/** On a new day, start a fresh list to draft: only what is placed without a
    card (done today already, free tasks that are due). Safe to call any time. */
export function ensureToday(): void {
  if (!app.loaded || !app.tasks.length || !app.todayLoaded || !app.budgetsLoaded) {
    return;
  }
  if (app.today && app.today.own === undefined) {
    const oldDay = app.today.date !== dayKey(app.now);
    leaveOldBudget(app.today);
    if (oldDay) {
      /* that day is covered by the old setting: nothing to record for it */
      app.today = null;
    }
  }
  const key = dayKey(app.now);
  if (app.today && app.today.date === key) {
    return;
  }
  table.cards = [];
  void saveToday({
    date: key,
    budget: suggestedSteps(app.tasks),
    ids: placedForYou({ all: app.tasks, visible: visibleTasks(), keep: [], now: Date.now() }),
    own: false,
  });
}

/* ---------------- drafting the day ---------------- */

function dealOptions(): {
  all: Task[];
  visible: Task[];
  budget: number;
  taken: string[];
  now: number;
} {
  return {
    all: app.tasks,
    visible: visibleTasks(),
    budget: todayBudget(),
    taken: todayIds(),
    now: app.now,
  };
}

/** Steps on the day's list. */
export function plannedSteps(): number {
  return pointsSum(
    todayIds()
      .map(taskById)
      .filter((task): task is Task => Boolean(task)),
  );
}

/** Is the day being drafted: today's list is in, the draft wasn't ended,
    and some card could still be dealt? */
export function isDrafting(): boolean {
  const key = dayKey(app.now);
  return app.loaded && app.today?.date === key && ui.draftEnded !== key && canDeal(dealOptions());
}

/** A card on the table fits while its steps fit in what is left of the budget. */
export function cardFits(id: string): boolean {
  const task = taskById(id);
  return Boolean(task) && pointsOf(task!) <= todayBudget() - plannedSteps();
}

/** The cards still on the table: gone are any taken, deleted or done meanwhile. */
export function tableCards(): string[] {
  const taken = todayIds();
  return table.cards.filter((id) => {
    const task = taskById(id);
    return task && !taken.includes(id) && !doneToday(task, app.now);
  });
}

/** Deal when the table is empty or nothing on it fits. Safe to call any time. */
export function ensureHand(): void {
  if (!isDrafting()) {
    return;
  }
  const cards = tableCards();
  if (cards.some(cardFits)) {
    if (cards.length !== table.cards.length) {
      table.cards = cards;
    }
    return;
  }
  table.cards = dealHand({ ...dealOptions(), avoid: cards });
}

export function takeCard(id: string): void {
  if (!cardFits(id)) {
    return;
  }
  table.cards = table.cards.filter((other) => other !== id);
  addToToday(id);
}

/** Three new cards in place of those on the table. */
export function redraft(): void {
  table.cards = dealHand({ ...dealOptions(), avoid: tableCards() });
}

/** "Enough for today": stop drafting with steps left over. */
export function endDraft(): void {
  ui.draftEnded = dayKey(app.now);
  table.cards = [];
  saveUi();
}

/** After "Enough for today", could drafting go on (steps left, cards to deal)? */
export function canResumeDraft(): boolean {
  const key = dayKey(app.now);
  return app.today?.date === key && ui.draftEnded === key && canDeal(dealOptions());
}

/** Pick up drafting again after "Enough for today". */
export function resumeDraft(): void {
  ui.draftEnded = null;
  saveUi();
  ensureHand();
}

/** "Draft for me": fill the rest of the budget the old way, at once. */
export function draftForMe(): void {
  saveTodayIds(
    pickToday({
      all: app.tasks,
      visible: visibleTasks(),
      budget: todayBudget(),
      keep: todayIds(),
      now: Date.now(),
    }),
  );
  table.cards = [];
}

export function addToToday(id: string): void {
  if (!todayIds().includes(id)) {
    saveTodayIds(todayIds().concat([id]));
  }
}

export function removeFromToday(id: string): void {
  saveTodayIds(todayIds().filter((other) => other !== id));
}

/** Change the steps for today only; the estimate's own number goes back to it. */
export async function askBudget(): Promise<void> {
  const suggested = suggestedSteps(app.tasks);
  const result = await dialog({
    title: 'Steps for today',
    text: `Your list needs about ${loadText(loadOf(app.tasks))} steps a day, so ${suggested} are planned. A different number counts for today only. 1 step is about 5 to 10 minutes.`,
    input: String(todayBudget()),
    actions: [
      { label: 'Cancel', value: false },
      { label: 'Save', value: true, kind: 'primary' },
    ],
  });
  if (!result.value) {
    return;
  }
  const budget = clampBudget(parseInt(result.text, 10), todayBudget());
  void saveToday({
    date: dayKey(Date.now()),
    budget,
    ids: todayIds(),
    own: budget !== suggested,
  });
}

/* tasks being saved right now, so a double tap does not log twice; nothing
   on screen reads it, so it does not need to be reactive */
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const pending = new Set<string>();

export function isPending(id: string): boolean {
  return pending.has(id);
}

export async function markDone(id: string): Promise<void> {
  const task = taskById(id);
  if (pending.has(id) || !task) {
    return;
  }
  pending.add(id);
  const time = Date.now();
  const next = [...(task.done ?? []), time];
  const ok = await writeTask(id, (ref) => ref.update({ done: next }));
  pending.delete(id);
  if (!ok) {
    return;
  }
  if (app.today && app.today.date === dayKey(Date.now()) && !todayIds().includes(id)) {
    void saveToday({ ...app.today, ids: todayIds().concat([id]) });
  }
  toast(`${task.name} · ${roomName(task.room)} done`, async () => {
    const current = taskById(id);
    if (current) {
      await writeTask(id, (ref) =>
        ref.update({ done: (current.done ?? []).filter((other) => other !== time) }),
      );
    }
  });
}

/* ---------------- default tasks ---------------- */

/** Add the picked default tasks to a room (or the whole home), with an Undo. */
export async function addDefaultTasks(roomId: string, picked: DefaultTask[]): Promise<void> {
  /* a millisecond apart, so they are numbered in the order shown */
  const firstCreated = Date.now() - picked.length;
  const added: string[] = [];
  for (const [index, { name, cat, every, unit, pts, target }] of picked.entries()) {
    const id = makeId(name, 40, 5, 'task');
    const known = app.categories.some((category) => category.id === cat);
    const task: Task = {
      id,
      name,
      room: roomId,
      /* a kind of work the user has deleted falls back to their first */
      cat: known ? cat : app.categories[0].id,
      every,
      unit,
      pts,
      target,
      done: [],
      created: firstCreated + index,
    };
    if (!(await writeTask(id, (ref) => ref.set(task)))) {
      return;
    }
    added.push(id);
  }
  toast(`${plural(added.length, 'task')} added to ${roomName(roomId)}`, async () => {
    for (const id of added) {
      await writeTask(id, (ref) => ref.delete());
    }
  });
}

/* ---------------- categories ---------------- */

async function saveCategories(list: Category[]): Promise<boolean> {
  try {
    await (await database()).doc('meta/categories').set({ items: list });
    setCategories(list);
    return true;
  } catch {
    toast('Couldn’t save categories. Try again.');
    return false;
  }
}

/** Ask for a name and add a category; resolves to its id (an existing one
    if the name is taken), or null if cancelled. */
export async function newCategory(): Promise<string | null> {
  const result = await dialog({
    title: 'New category',
    input: '',
    actions: [
      { label: 'Cancel', value: false },
      { label: 'Add category', value: true, kind: 'primary' },
    ],
  });
  if (!result.value || !result.text) {
    return null;
  }
  const existing = app.categories.find(
    (category) => category.name.toLowerCase() === result.text.toLowerCase(),
  );
  if (existing) {
    return existing.id;
  }
  const id = makeId(result.text, 24, 4, 'cat');
  const saved = await saveCategories(app.categories.concat([{ id, name: result.text }]));
  return saved ? id : null;
}

export async function renameCategory(id: string): Promise<void> {
  const category = app.categories.find((other) => other.id === id);
  if (!category) {
    return;
  }
  const result = await dialog({
    title: 'Rename category',
    input: category.name,
    actions: [
      { label: 'Cancel', value: false },
      { label: 'Save', value: true, kind: 'primary' },
    ],
  });
  if (!result.value || !result.text || result.text === category.name) {
    return;
  }
  const renamed = app.categories.map((other) =>
    other.id === id ? { ...other, name: result.text } : other,
  );
  if (await saveCategories(renamed)) {
    toast('Renamed');
  }
}

export async function deleteCategory(id: string): Promise<void> {
  const category = app.categories.find((other) => other.id === id);
  if (!category) {
    return;
  }
  if (app.categories.length <= 1) {
    toast('Keep at least one category');
    return;
  }
  const inCategory = app.tasks.filter((task) => task.cat === id);
  let target: string | null = null;
  if (inCategory.length) {
    const others = app.categories.filter((other) => other.id !== id);
    const several = inCategory.length > 1;
    const result = await dialog({
      title: `Delete ${category.name}?`,
      text: `It has ${inCategory.length} task${several ? 's' : ''}. Move ${several ? 'them' : 'it'} to:`,
      select: { options: others, value: others[0].id },
      actions: [
        { label: 'Cancel', value: false },
        { label: 'Move and delete', value: true, kind: 'danger' },
      ],
    });
    if (!result.value) {
      return;
    }
    target = result.selected;
  } else {
    const result = await dialog({
      title: `Delete ${category.name}?`,
      actions: [
        { label: 'Cancel', value: false },
        { label: 'Delete', value: true, kind: 'danger' },
      ],
    });
    if (!result.value) {
      return;
    }
  }
  for (const task of inCategory) {
    if (!(await writeTask(task.id, (ref) => ref.update({ cat: target as string })))) {
      return;
    }
  }
  if (await saveCategories(app.categories.filter((other) => other.id !== id))) {
    ui.cat = target;
    saveUi();
    toast('Category deleted');
  }
}

/* ---------------- the floor plan ---------------- */

export interface RoomDeletion {
  id: string;
  /** what happens to the room's tasks */
  action: 'home' | 'delete';
}

/** A room as saved: the optional type and furniture only when there are any. */
function savedRoom(room: Room): Room {
  const saved: Room = { id: room.id, name: room.name, pts: room.pts };
  if (room.type) {
    saved.type = room.type;
  }
  const pieces = piecesOf(room);
  if (pieces.length) {
    saved.furniture = pieces;
  }
  return saved;
}

export async function savePlan(plan: Plan, deletions: RoomDeletion[]): Promise<boolean> {
  const saved: Plan = {
    rooms: plan.rooms.map(savedRoom),
    features: plan.features,
    updated: Date.now(),
  };
  try {
    const db = await database();
    await db.doc<Plan>('plan/main').set(saved);
    for (const deletion of deletions) {
      for (const task of app.tasks.filter((other) => other.room === deletion.id)) {
        const ref = db.doc<Task>('tasks/' + task.id);
        if (deletion.action === 'delete') {
          await ref.delete();
        } else {
          await ref.update({ room: WHOLE_HOME.id });
        }
      }
    }
    app.plan = saved;
    return true;
  } catch (e) {
    console.error(e);
    toast('Couldn’t save the plan. Try again.');
    return false;
  }
}

/** How the lamps stand in the rooms of the plan (the whole home is not a room). */
export function lamps(): Lamps {
  const planRooms = app.plan?.rooms ?? [];
  const tasks = visibleTasks();
  return countLamps(
    planRooms.map(
      (room) =>
        groupStatus(
          tasks.filter((task) => task.room === room.id),
          app.now,
        ).status,
    ),
  );
}

/** Sum of effort points. */
export function pointsSum(list: Task[]): number {
  return list.reduce((sum, task) => sum + pointsOf(task), 0);
}
