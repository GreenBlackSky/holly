import { DAY_MS, doneList, frequencyDays, pointsOf, type Task } from './tasks';
import { clampBudget, DEFAULT_BUDGET, startOfDay } from './today';

/* The load: how many steps a day the house needs, from how often each task
   repeats and how many steps it takes. Pure functions; nothing here is
   saved. */

/** What one task costs per day, on average: 2 steps every 2 days is 1 a day. */
export const taskLoad = (task: Task): number => pointsOf(task) / frequencyDays(task);

/** What these tasks cost per day, on average. */
export const loadOf = (tasks: Task[]): number =>
  tasks.reduce((sum, task) => sum + taskLoad(task), 0);

/** Planned on top of the average, or a missed day could never be caught up. */
const SPARE_SHARE = 0.1;

/** Steps to plan for a day: the average and a little spare, and at least
    the biggest task, which would otherwise never fit. */
export function suggestedSteps(tasks: Task[]): number {
  if (!tasks.length) {
    return DEFAULT_BUDGET;
  }
  const withSpare = Math.ceil(loadOf(tasks) * (1 + SPARE_SHARE));
  return clampBudget(Math.max(withSpare, ...tasks.map(pointsOf)), DEFAULT_BUDGET);
}

const SMALLEST_SHOWN = 0.05;

/** A load as text: "7.4", "<0.1" or "0". */
export function loadText(load: number): string {
  if (load === 0) {
    return '0';
  }
  return load < SMALLEST_SHOWN ? '<0.1' : load.toFixed(1);
}

const MINUTES_PER_STEP = { from: 5, to: 10 };
const MINUTES_ROUNDING = 5;

/** How long that many steps take: "35 to 75 minutes". */
export function minutesText(steps: number): string {
  const rounded = (minutes: number): number =>
    Math.max(1, Math.round(minutes / MINUTES_ROUNDING)) * MINUTES_ROUNDING;
  const from = rounded(steps * MINUTES_PER_STEP.from);
  const to = rounded(steps * MINUTES_PER_STEP.to);
  return from === to ? `${to} minutes` : `${from} to ${to} minutes`;
}

/* ---------------- where the load comes from ---------------- */

export interface LoadGroup {
  /** a room id or a category id */
  id: string;
  load: number;
  /** the group's tasks that take any steps, heaviest first */
  tasks: Task[];
}

/** The load split by room or by kind of work, heaviest first; groups that
    take no steps are left out. */
export function loadGroups(tasks: Task[], by: 'room' | 'cat'): LoadGroup[] {
  const groups = new Map<string, Task[]>();
  for (const task of tasks.filter((other) => taskLoad(other) > 0)) {
    groups.set(task[by], [...(groups.get(task[by]) ?? []), task]);
  }
  return [...groups]
    .map(([id, list]) => ({
      id,
      load: loadOf(list),
      tasks: list.sort((a, b) => taskLoad(b) - taskLoad(a)),
    }))
    .sort((a, b) => b.load - a.load);
}

/* ---------------- against what really gets done ---------------- */

const PACE_DAYS = 30;
const PACE_MIN_DAYS = 14;
/** The pace counts from when tasks making up this share of the load existed:
    the days before a list was replaced say nothing about the new one. */
const KNOWN_SHARE = 1 / 3;

/** When a task joined the list: created, or first done if that was earlier. */
const knownSince = (task: Task): number =>
  Math.min(task.created ?? Infinity, doneList(task)[0] ?? Infinity);

function listSince(tasks: Task[]): number {
  const needed = loadOf(tasks) * KNOWN_SHARE;
  let known = 0;
  for (const task of [...tasks].sort((a, b) => knownSince(a) - knownSince(b))) {
    known += taskLoad(task);
    if (known >= needed) {
      return knownSince(task);
    }
  }
  return Infinity;
}

/** Steps really done per day, over the last 30 whole days (fewer for a
    younger list); null while there are too few days to tell. */
export function pace(tasks: Task[], now: number): number | null {
  const end = startOfDay(now);
  const since = listSince(tasks);
  if (!Number.isFinite(since)) {
    return null;
  }
  const start = Math.max(startOfDay(since), startOfDay(end - PACE_DAYS * DAY_MS));
  /* rounded, so a daylight-saving hour doesn't count as part of a day */
  const days = Math.round((end - start) / DAY_MS);
  if (days < PACE_MIN_DAYS) {
    return null;
  }
  const steps = tasks.reduce(
    (sum, task) =>
      sum + pointsOf(task) * doneList(task).filter((time) => time >= start && time < end).length,
    0,
  );
  return steps / days;
}

/** The list asks for this many times the real pace: too much. */
const HEAVY_RATIO = 1.25;
/** The real pace is this many times what the list asks for: room for more. */
const LIGHT_RATIO = 1.5;
/** Differences smaller than this many steps a day are not worth a warning. */
const MIN_DIFFERENCE = 1;

export type LoadVerdict = 'heavy' | 'light' | 'fine';

/** Is the list too big or too small for what really gets done? */
export function judgeLoad(load: number, realPace: number | null): LoadVerdict {
  if (realPace === null || Math.abs(load - realPace) < MIN_DIFFERENCE) {
    return 'fine';
  }
  if (load >= realPace * HEAVY_RATIO) {
    return 'heavy';
  }
  return realPace >= load * LIGHT_RATIO ? 'light' : 'fine';
}
