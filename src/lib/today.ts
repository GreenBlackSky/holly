import {
  DAY_MS,
  doneList,
  frequencyDays,
  isNew,
  lastDone,
  pointsOf,
  SOON_THRESHOLD,
  urgency,
  type Task,
} from './tasks';

/* Today's list: a handful of tasks picked to fill a points budget, saved
   once a day (document 'today/current') so it does not reshuffle every time
   the app opens. */

/** As saved in 'today/current'. */
export interface TodayPlan {
  /** the local date it was picked for, 'YYYY-MM-DD' */
  date: string;
  /** points to plan for the day: when `own`, the number to use; otherwise
      the estimate (lib/load.ts) as it was when the list was last saved */
  budget: number;
  ids: string[];
  /** was the budget changed by hand, for this day only? Missing in lists
      saved while the budget was still a lasting setting. */
  own?: boolean;
}

/** As saved in 'budgets/{date}': what a past day's budget was, for its key.
    'budgets/before' holds the old lasting setting, for the days before. */
export interface DayBudget {
  budget: number;
}

export const BUDGET_BEFORE = 'before';

/** The budget of a past day: its own, or the last one recorded before it,
    or the old setting; null when nothing is known. */
export function budgetOn(budgets: Record<string, number>, date: string): number | null {
  const known = Object.keys(budgets)
    .filter((key) => key !== BUDGET_BEFORE && key <= date)
    .sort();
  return budgets[known[known.length - 1] ?? BUDGET_BEFORE] ?? null;
}

export const DEFAULT_BUDGET = 6;
export const MIN_BUDGET = 1;
export const MAX_BUDGET = 40;

/** Only tasks at least this far through their interval are considered,
    unless nothing is (then all are). */
const NEAR_DUE = 0.35;
/** How much more likely an overdue task is to be picked than a fresh one. */
const OVERDUE_WEIGHT_POWER = 2.5;
const MIN_WEIGHT_URGENCY = 0.05;
/** A task that falls due before midnight is treated as at least this overdue. */
const DUE_TONIGHT_URGENCY = 1.2;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** The local date of a time, as 'YYYY-MM-DD'. */
export function dayKey(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function doneToday(task: Task, now: number): boolean {
  const midnight = startOfDay(now);
  return doneList(task).some((time) => time >= midnight);
}

/** A task that will fall due before midnight belongs to today, even if it was done this morning. */
function dueTonight(task: Task, now: number): boolean {
  const last = lastDone(task);
  return last !== null && last + frequencyDays(task) * DAY_MS <= startOfDay(now) + DAY_MS;
}

/** Pick one item at random, more likely the heavier its weight. */
function weightedPick<T>(list: T[], weight: (item: T) => number, random = Math.random): T {
  const weights = list.map(weight);
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (!(total > 0)) {
    return list[Math.floor(random() * list.length)];
  }
  let remaining = random() * total;
  let index = 0;
  while (index < weights.length - 1) {
    remaining -= weights[index];
    if (remaining <= 0) {
      break;
    }
    index++;
  }
  return list[index];
}

export interface PickOptions {
  /** every task (done-today ones always count toward today) */
  all: Task[];
  /** the tasks the user can see (never-done ones may be hidden) */
  visible: Task[];
  budget: number;
  /** ids to keep in the list no matter what */
  keep: string[];
  now: number;
}

/** What goes on the day's list without being chosen: anything already done
    today (it counts against the budget), and free tasks (0 points) that are
    due, or fall due again before midnight. */
export function placedForYou({ all, visible, keep, now }: Omit<PickOptions, 'budget'>): string[] {
  const chosen = new Set(keep);
  all.filter((task) => doneToday(task, now)).forEach((task) => chosen.add(task.id));
  visible
    .filter(
      (task) =>
        !chosen.has(task.id) &&
        !doneToday(task, now) &&
        pointsOf(task) === 0 &&
        (dueTonight(task, now) || urgency(task, now) >= SOON_THRESHOLD || isNew(task)),
    )
    .forEach((task) => chosen.add(task.id));
  return [...chosen];
}

interface Candidate {
  task: Task;
  urgency: number;
}

/** How overdue a task is for picking: due tonight counts as due. */
function candidateOf(task: Task, now: number): Candidate {
  const due = urgency(task, now);
  return { task, urgency: dueTonight(task, now) ? Math.max(due, DUE_TONIGHT_URGENCY) : due };
}

/** Tasks with history that could join the day: only those well on their way
    to being due, unless none are. */
function dueCandidates(pool: Task[], chosen: Set<string>, now: number): Candidate[] {
  const candidates = pool
    .filter((task) => pointsOf(task) > 0 && !isNew(task) && !chosen.has(task.id))
    .map((task) => candidateOf(task, now));
  const near = candidates.filter((entry) => entry.urgency >= NEAR_DUE);
  return near.length ? near : candidates;
}

const candidateWeight = (entry: Candidate): number =>
  Math.pow(Math.max(entry.urgency, MIN_WEIGHT_URGENCY), OVERDUE_WEIGHT_POWER);

/** Never-done tasks start most frequent first. */
const freshWeight = (task: Task): number => 1 / Math.max(1, frequencyDays(task));

const pointsSum = (ids: Iterable<string>, byId: Map<string, Task>): number =>
  [...ids]
    .map((id) => byId.get(id))
    .filter((task): task is Task => Boolean(task))
    .reduce((sum, task) => sum + pointsOf(task), 0);

/** Choose today's tasks. The order of random calls matters only for
    reproducing a pick; the rules are what the comments say. */
export function pickToday({ all, visible, budget, keep, now }: PickOptions): string[] {
  const chosen = new Set(placedForYou({ all, visible, keep, now }));
  const byId = new Map(all.map((task) => [task.id, task]));
  const pool = visible.filter((task) => !chosen.has(task.id) && !doneToday(task, now));
  let used = pointsSum(chosen, byId);
  const near = dueCandidates(pool, chosen, now);
  while (used < budget) {
    const fitting = near.filter(
      (entry) => !chosen.has(entry.task.id) && pointsOf(entry.task) <= budget - used,
    );
    if (!fitting.length) {
      break;
    }
    const picked = weightedPick(fitting, candidateWeight);
    chosen.add(picked.task.id);
    used += pointsOf(picked.task);
  }

  /* only once the due work is placed, start at most one never-done task, the most frequent first */
  if (used < budget) {
    const fresh = pool.filter(
      (task) =>
        pointsOf(task) > 0 &&
        isNew(task) &&
        !chosen.has(task.id) &&
        pointsOf(task) <= budget - used,
    );
    if (fresh.length) {
      const task = weightedPick(fresh, freshWeight);
      chosen.add(task.id);
    }
  }
  return [...chosen];
}

/** Cards in a hand. */
export const HAND_SIZE = 3;

export interface DealOptions {
  all: Task[];
  visible: Task[];
  budget: number;
  /** the day's list so far */
  taken: string[];
  /** cards just passed over: dealt again only to fill up the hand */
  avoid: string[];
  now: number;
  random?: () => number;
}

/** Tasks in the order they come up for dealing: due work first (the most
    overdue, then by weight), then never-done tasks, the frequent ones
    likelier, then tasks done too recently to need it yet. */
function dealingOrder(pool: Task[], now: number, random: () => number): string[] {
  const order: string[] = [];
  const drawAll = <T>(list: T[], weight: (item: T) => number, idOf: (item: T) => string): void => {
    let rest = list;
    while (rest.length) {
      const picked = weightedPick(rest, weight, random);
      order.push(idOf(picked));
      rest = rest.filter((item) => item !== picked);
    }
  };
  const history = pool
    .filter((task) => !isNew(task))
    .map((task) => candidateOf(task, now))
    .sort((a, b) => b.urgency - a.urgency);
  const near = history.filter((entry) => entry.urgency >= NEAR_DUE);
  order.push(...near.slice(0, 1).map((entry) => entry.task.id));
  drawAll(near.slice(1), candidateWeight, (entry) => entry.task.id);
  drawAll(pool.filter(isNew), freshWeight, (task) => task.id);
  drawAll(
    history.filter((entry) => entry.urgency < NEAR_DUE),
    candidateWeight,
    (entry) => entry.task.id,
  );
  return order;
}

/** Deal a hand for drafting the day: three cards whenever three tasks fit
    the steps still free, fewer only when fewer fit. Cards just passed over
    come back only to fill up the hand. */
export function dealHand({
  all,
  visible,
  budget,
  taken,
  avoid,
  now,
  random = Math.random,
}: DealOptions): string[] {
  const free = budget - pointsSum(taken, new Map(all.map((task) => [task.id, task])));
  const pool = visible.filter(
    (task) =>
      !taken.includes(task.id) &&
      !doneToday(task, now) &&
      pointsOf(task) > 0 &&
      pointsOf(task) <= free,
  );
  const unseen = pool.filter((task) => !avoid.includes(task.id));
  const passed = pool.filter((task) => avoid.includes(task.id));
  return [...dealingOrder(unseen, now, random), ...dealingOrder(passed, now, random)].slice(
    0,
    HAND_SIZE,
  );
}
/** Is there any card left that could be dealt (the day is not full)? */
export function canDeal(options: Omit<DealOptions, 'avoid' | 'random'>): boolean {
  return dealHand({ ...options, avoid: [], random: () => 0 }).length > 0;
}

export function clampBudget(value: number, fallback: number): number {
  return Math.max(MIN_BUDGET, Math.min(MAX_BUDGET, Math.round(value) || fallback));
}
