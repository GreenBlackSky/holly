import { DAY_MS, doneList, pointsOf, type GroupStatusName, type Task } from './tasks';
import { dayKey, startOfDay } from './today';

/* The house's own touches: which day it is in the house, the lamps lit in
   its rooms, the keys earned, and when the sealed letter comes. Pure
   functions of the tasks and the time; nothing here is saved. */

/** Day 1 is the day of the first task or the first thing done. */
export function dayNumber(tasks: Task[], now: number): number {
  let first = Infinity;
  for (const task of tasks) {
    const done = doneList(task);
    if (done.length) {
      first = Math.min(first, done[0]);
    }
    if (typeof task.created === 'number') {
      first = Math.min(first, task.created);
    }
  }
  if (!Number.isFinite(first) || first > now) {
    return 1;
  }
  /* rounded, so a daylight-saving hour cannot make a day go missing */
  return Math.round((startOfDay(now) - startOfDay(first)) / DAY_MS) + 1;
}

export interface Lamps {
  /** rooms whose tasks are all on track or only due soon */
  lit: number;
  /** rooms on the plan that have tasks at all */
  total: number;
}

/** A room's lamp is lit while none of its tasks is overdue and some have been done. */
export function countLamps(statuses: GroupStatusName[]): Lamps {
  const withTasks = statuses.filter((status) => status !== 'none');
  return {
    lit: withTasks.filter((status) => status === 'ok' || status === 'soon').length,
    total: withTasks.length,
  };
}

/** A key for every day on which the steps done reached that day's budget
    (`budgetOf` a date, 'YYYY-MM-DD'). */
export function keysEarned(tasks: Task[], budgetOf: (date: string) => number): number {
  const perDay = new Map<number, number>();
  for (const task of tasks) {
    for (const time of doneList(task)) {
      const day = startOfDay(time);
      perDay.set(day, (perDay.get(day) ?? 0) + pointsOf(task));
    }
  }
  return [...perDay].filter(([day, steps]) => steps >= budgetOf(dayKey(day))).length;
}

/** The fewest rooms for the sealed letter to mean something. */
const LETTER_MIN_ROOMS = 2;

/** The sealed letter comes on the rare day when every lamp is lit and the list is done. */
export function letterArrives(lamps: Lamps, dayIsDone: boolean): boolean {
  return dayIsDone && lamps.total >= LETTER_MIN_ROOMS && lamps.lit === lamps.total;
}
