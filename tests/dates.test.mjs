import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, formatDay, getDateRange, toDateString } from '../src/data/dates.js';

const range = (period, ...now) => {
  const { startDate, endDate } = getDateRange(period, new Date(...now));
  return [startDate, endDate];
};

test('dates use the local day, even just after midnight', () => {
  assert.equal(toDateString(new Date(2026, 11, 30, 0, 5)), '2026-12-30');
  assert.deepEqual(range('today', 2026, 11, 30, 0, 5), ['2026-12-30', '2026-12-30']);
  assert.deepEqual(range('today', 2026, 11, 30, 23, 59), ['2026-12-30', '2026-12-30']);
});

test('month and year start on their first day', () => {
  assert.deepEqual(range('month', 2026, 11, 30), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(range('year', 2026, 11, 30), ['2026-01-01', '2026-12-31']);
});

test('month ends are right for short months and leap years', () => {
  assert.deepEqual(range('month', 2026, 0, 31), ['2026-01-01', '2026-01-31']);
  assert.deepEqual(range('lastMonth', 2026, 2, 31), ['2026-02-01', '2026-02-28']);
  assert.deepEqual(range('month', 2028, 1, 10), ['2028-02-01', '2028-02-29']);
  assert.deepEqual(range('lastMonth', 2026, 0, 15), ['2025-12-01', '2025-12-31']);
  assert.deepEqual(range('lastYear', 2026, 5, 1), ['2025-01-01', '2025-12-31']);
});

test('weeks run Monday to Sunday, across months', () => {
  assert.deepEqual(range('week', 2026, 11, 30), ['2026-12-28', '2027-01-03']);
  assert.deepEqual(range('week', 2027, 0, 3), ['2026-12-28', '2027-01-03']);
  assert.deepEqual(range('week', 2026, 11, 28), ['2026-12-28', '2027-01-03']);
});

test('days are named from the local date, and a missing date is handled', () => {
  assert.equal(dayOf('2026-12-30'), '2026-12-30');
  assert.equal(dayOf(new Date(2026, 11, 30, 0, 5).toISOString()), '2026-12-30');
  assert.equal(formatDay('2026-12-05'), '5 Dec 2026');
  assert.equal(formatDay(dayOf(undefined)), 'No date');
});
