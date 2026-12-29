import { TaskState } from './api/plannerModel';

// A date travels as yyyy-mm-dd and is a day, not a moment: it is shown in UTC, so it never shifts a day.
const DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

const YEAR_LENGTH = 4;
const CENTURY_LENGTH = 2;

export const STATE_LABELS = {
  [TaskState.Todo]: 'To do',
  [TaskState.Blocked]: 'Waiting',
  [TaskState.InProgress]: 'In progress',
  [TaskState.OnHold]: 'On hold',
  [TaskState.Done]: 'Done',
};

export function formatDay(dayText) {
  if (!dayText) {
    return '';
  }
  return DAY.format(utcDateOf(dayText));
}

/**
 * Shortens a day for the pill in a circle: it leaves the year out in this year and cuts it to two digits in another.
 */
export function formatShortDay(dayText, todayText) {
  if (!dayText) {
    return '';
  }
  const day = SHORT_DAY.format(utcDateOf(dayText));
  const isThisYear = Boolean(todayText) && yearOf(dayText) === yearOf(todayText);
  if (isThisYear) {
    return day;
  }
  return `${day} ’${dayText.slice(CENTURY_LENGTH, YEAR_LENGTH)}`;
}

export function plural(count, one, many = `${one}s`) {
  const word = count === 1 ? one : many;
  return `${count} ${word}`;
}

/** Says in a few words how a task did against its deadline: "on the day", "2 days early", "3 days late". */
export function lateness(lateByDays, { isDone }) {
  const isUnknown = lateByDays === null || lateByDays === undefined;
  if (isUnknown) {
    return null;
  }
  if (lateByDays === 0) {
    return 'on the day';
  }
  if (lateByDays < 0) {
    return `${plural(-lateByDays, 'day')} early`;
  }
  if (isDone) {
    return `${plural(lateByDays, 'day')} late`;
  }
  return `${plural(lateByDays, 'day')} late so far`;
}

function utcDateOf(dayText) {
  const [year, month, day] = dayText.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function yearOf(dayText) {
  return dayText.slice(0, YEAR_LENGTH);
}
