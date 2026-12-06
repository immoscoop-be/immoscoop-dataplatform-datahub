import { type DateStep, isoWeekday } from '@datahub/contracts/eda';

/**
 * The step a date takes (DEC-ED-91, DEC-ED-94), as Date range finds it and Volume over time counts per (DEC-ED-120): one
 * rule for both, so that a date counted per week in Volume over time is a week in Date range too.
 */

/** A date takes a step of a week or a month when at least this share of its days falls on it (DEC-ED-94 (2), (3)). */
export const STEP_SHARE = 0.99;

/** What the rule reads of a date: its days with a value, those per weekday, Monday first, and those on the 1st of a month. */
export interface StepCounts {
  values: number;
  weekdayValues: number[];
  firstOfMonth: number;
}

/**
 * The step a date takes (DEC-ED-91, DEC-ED-94): a month when at least 99% of its days are the 1st of a month; else a
 * week when at least 99% fall on one weekday; else a day. The 99% counts days, not rows, so that a busy day off the step
 * weighs as one day (DEC-ED-106 (2)). Whether it has a time is apart from its step.
 */
export function stepOf(counts: StepCounts): DateStep {
  if (counts.values === 0) return 'day';
  if (counts.firstOfMonth / counts.values >= STEP_SHARE) return 'month';
  if (Math.max(...counts.weekdayValues) / counts.values >= STEP_SHARE) return 'week';
  return 'day';
}

/** What the rule reads of a list of days, `YYYY-MM-DD`, each a day with a value. */
export function stepCountsOf(days: readonly string[]): StepCounts {
  const weekdayValues = [0, 0, 0, 0, 0, 0, 0];
  let firstOfMonth = 0;
  for (const day of days) {
    weekdayValues[isoWeekday(day) - 1] = (weekdayValues[isoWeekday(day) - 1] ?? 0) + 1;
    if (day.endsWith('-01')) firstOfMonth += 1;
  }
  return { values: days.length, weekdayValues, firstOfMonth };
}

/** The ISO weekday most of the days fall on, 1 for a Monday, the earliest in the week on a tie; null without days. */
export function mostWeekday(counts: Pick<StepCounts, 'values' | 'weekdayValues'>): number | null {
  if (counts.values === 0) return null;
  const most = Math.max(...counts.weekdayValues);
  return counts.weekdayValues.indexOf(most) + 1;
}
