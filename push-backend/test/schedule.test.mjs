import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  dateKeyAt,
  findDueOccurrences,
  isoWeekdayFromDateKey,
  pruneSent,
  zonedTimeToUtc,
} from '../src/schedule.js';

test('zonedTimeToUtc converts local times in fixed-offset zones', () => {
  assert.equal(new Date(zonedTimeToUtc('2026-12-20', 8 * 60, 'Europe/Moscow')).toISOString(), '2026-12-20T05:00:00.000Z');
  assert.equal(new Date(zonedTimeToUtc('2026-12-20', 8 * 60, 'UTC')).toISOString(), '2026-12-20T08:00:00.000Z');
  assert.equal(new Date(zonedTimeToUtc('2026-12-20', 8 * 60, 'Asia/Yekaterinburg')).toISOString(), '2026-12-20T03:00:00.000Z');
});

test('zonedTimeToUtc handles DST zones', () => {
  assert.equal(
    new Date(zonedTimeToUtc('2026-07-01', 9 * 60, 'America/New_York')).toISOString(),
    '2026-07-01T13:00:00.000Z',
  );
  assert.equal(
    new Date(zonedTimeToUtc('2026-01-15', 9 * 60, 'America/New_York')).toISOString(),
    '2026-01-15T14:00:00.000Z',
  );
});

test('date helpers handle month boundaries and ISO weekdays', () => {
  assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(isoWeekdayFromDateKey('2026-12-20'), 7);
  assert.equal(isoWeekdayFromDateKey('2026-12-21'), 1);
  assert.equal(dateKeyAt(Date.parse('2026-12-20T22:30:00Z'), 'Europe/Moscow'), '2026-12-21');
});

function baseRecord(overrides = {}) {
  return {
    schedule: {
      timezone: 'Europe/Moscow',
      lang: 'ru',
      meds: [
        {
          id: 'm1',
          times: [480, 1200],
          weekdays: [7],
          endsOn: '2026-12-31',
          createdAt: 0,
        },
      ],
    },
    sent: {},
    ...overrides,
  };
}

test('finds due occurrence at exact local minute and dedupes sent', () => {
  const now = Date.parse('2026-12-20T05:00:25Z'); // 08:00:25 MSK, Sunday
  const record = baseRecord();
  const due = findDueOccurrences(record, now, 150_000);
  assert.equal(due.length, 1);
  assert.deepEqual(due[0], {
    medId: 'm1',
    occurrenceKey: 'm1|2026-12-20|08:00',
    date: '2026-12-20',
    timeMin: 480,
    dueAt: Date.parse('2026-12-20T05:00:00Z'),
  });

  const sentRecord = baseRecord({ sent: { 'm1|2026-12-20|08:00': due[0].dueAt } });
  assert.equal(findDueOccurrences(sentRecord, now, 150_000).length, 0);
});

test('catches late timer tick inside retry window and ignores stale ones', () => {
  const dueAt = Date.parse('2026-12-20T05:00:00Z');
  assert.equal(findDueOccurrences(baseRecord(), dueAt + 90_000, 150_000).length, 1);
  assert.equal(findDueOccurrences(baseRecord(), dueAt + 151_000, 150_000).length, 0);
  assert.equal(findDueOccurrences(baseRecord(), dueAt - 500, 150_000).length, 0);
});

test('respects weekdays, endsOn and createdAt', () => {
  const saturday = Date.parse('2026-12-19T05:00:10Z'); // Saturday 08:00 MSK
  assert.equal(findDueOccurrences(baseRecord(), saturday, 150_000).length, 0);

  const nextYear = Date.parse('2027-01-03T05:00:10Z'); // Sunday, after endsOn
  assert.equal(findDueOccurrences(baseRecord(), nextYear, 150_000).length, 0);

  const createdLater = baseRecord();
  createdLater.schedule.meds[0].createdAt = Date.parse('2026-12-20T05:00:05Z');
  assert.equal(findDueOccurrences(createdLater, Date.parse('2026-12-20T05:00:10Z'), 150_000).length, 0);
});

test('empty weekdays means every day', () => {
  const rec = baseRecord();
  rec.schedule.meds[0].weekdays = [];
  rec.schedule.meds[0].endsOn = null;
  const monday = Date.parse('2026-12-21T05:00:10Z');
  assert.equal(findDueOccurrences(rec, monday, 150_000).length, 1);
});

test('pruneSent drops old entries and keeps newest limited set', () => {
  const now = Date.parse('2026-12-20T05:00:00Z');
  const pruned = pruneSent(
    {
      old: now - 4 * 24 * 60 * 60 * 1000,
      fresh: now - 60_000,
      newer: now - 10_000,
    },
    now,
  );
  assert.deepEqual(Object.keys(pruned).sort(), ['fresh', 'newer']);
});
