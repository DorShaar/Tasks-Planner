import { describe, expect, test, vi } from 'vitest';
import { STATE_LABELS, formatDay, formatShortDay, lateness, plural } from './format';

describe('format', () => {
  test('formatDay_aDay_showsDayMonthAndYearWithoutShifting', () => {
    expect(formatDay('2027-03-01')).toBe('Mar 1, 2027');
    expect(formatDay('2026-12-31')).toBe('Dec 31, 2026');
  });

  test('formatDay_westOfUtc_showsTheSameDay', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      vi.resetModules();
      const formatThere = await import('./format');

      expect(formatThere.formatDay('2027-03-01')).toBe('Mar 1, 2027');
      expect(formatThere.formatShortDay('2027-03-01', '2027-01-01')).toBe('Mar 1');
    } finally {
      if (zone === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = zone;
      }
    }
  });

  test('formatDay_noDay_isEmpty', () => {
    expect(formatDay(null)).toBe('');
    expect(formatDay('')).toBe('');
    expect(formatDay(undefined)).toBe('');
  });

  test('formatShortDay_thisYear_leavesTheYearOut', () => {
    expect(formatShortDay('2026-12-20', '2026-12-12')).toBe('Dec 20');
  });

  test('formatShortDay_anotherYear_cutsTheYearToTwoDigits', () => {
    expect(formatShortDay('2027-01-15', '2026-12-12')).toBe('Jan 15 ’27');
  });

  test('formatShortDay_noToday_cutsTheYearToTwoDigits', () => {
    expect(formatShortDay('2027-01-15', null)).toBe('Jan 15 ’27');
  });

  test('formatShortDay_noDay_isEmpty', () => {
    expect(formatShortDay(null, '2026-12-12')).toBe('');
  });

  test('plural_oneOrMany_saysTheCountAndTheRightWord', () => {
    expect(plural(1, 'goal')).toBe('1 goal');
    expect(plural(0, 'goal')).toBe('0 goals');
    expect(plural(3, 'task')).toBe('3 tasks');
    expect(plural(2, 'child', 'children')).toBe('2 children');
  });

  test('lateness_eachCase_saysItInAFewWords', () => {
    expect(lateness(null, { isDone: true })).toBeNull();
    expect(lateness(undefined, { isDone: false })).toBeNull();
    expect(lateness(0, { isDone: true })).toBe('on the day');
    expect(lateness(-1, { isDone: true })).toBe('1 day early');
    expect(lateness(-8, { isDone: false })).toBe('8 days early');
    expect(lateness(2, { isDone: true })).toBe('2 days late');
    expect(lateness(1, { isDone: false })).toBe('1 day late so far');
  });

  test('stateLabels_everyState_hasItsLabel', () => {
    expect(STATE_LABELS).toEqual({
      todo: 'To do',
      blocked: 'Waiting',
      in_progress: 'In progress',
      on_hold: 'On hold',
      done: 'Done',
    });
  });
});
