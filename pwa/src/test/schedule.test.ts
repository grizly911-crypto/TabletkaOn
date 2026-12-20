import { describe, expect, it } from 'vitest';
import { dateKey, normalizeMedication, occurrenceKeyFor, type DoseLog, type Medication } from '../domain/models';
import {
  effectiveDueAt,
  isMedActiveOn,
  isResolved,
  latestLogFor,
  nextOccurrenceFor,
  occurrencesBetween,
} from '../domain/schedule';

function makeMed(overrides: Partial<Medication> = {}): Medication {
  return {
    id: 'm1',
    name: 'Test',
    dose: '',
    note: '',
    durationSec: 30,
    repeatMin: 5,
    snoozeMin: 10,
    preAlerts: [30, 10, 5],
    sound: 'bell',
    endsOn: null,
    times: [8 * 60],
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    createdAt: 0,
    ...overrides,
  };
}

function local(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(y, m - 1, d, h, min, 0, 0);
}

describe('occurrencesBetween', () => {
  it('expands multiple times per day, sorted, with unique keys and local 08:00', () => {
    const med = makeMed({ times: [20 * 60, 8 * 60] });
    const list = occurrencesBetween([med], local(2026, 12, 19), local(2026, 12, 20, 23, 59));
    expect(list).toHaveLength(4);
    expect(list.map((o) => `${dateKey(o.at)} ${o.at.getHours()}:${o.at.getMinutes()}`)).toEqual([
      '2026-12-19 8:0',
      '2026-12-19 20:0',
      '2026-12-20 8:0',
      '2026-12-20 20:0',
    ]);
    expect(new Set(list.map((o) => o.key)).size).toBe(4);
    expect(list[0].key).toBe(occurrenceKeyFor(med.id, list[0].at, 8 * 60));
    expect(list[0].key).toBe('m1|2026-12-19|08:00');
  });

  it('honors endsOn inclusively', () => {
    const med = makeMed({ endsOn: '2026-12-20' });
    const list = occurrencesBetween([med], local(2026, 12, 19), local(2026, 12, 21, 23, 59));
    expect(list.map((o) => dateKey(o.at))).toEqual(['2026-12-19', '2026-12-20']);
    expect(isMedActiveOn(med, local(2026, 12, 20, 12))).toBe(true);
    expect(isMedActiveOn(med, local(2026, 12, 21, 12))).toBe(false);
  });

  it('fires only on selected weekday', () => {
    const med = makeMed({ weekdays: [4], times: [9 * 60] });
    const list = occurrencesBetween([med], local(2026, 12, 14), local(2026, 12, 20, 23, 59));
    expect(list).toHaveLength(1);
    expect(dateKey(list[0].at)).toBe('2026-12-17');
    expect(list[0].at.getDay()).toBe(4);
  });
});

describe('nextOccurrenceFor', () => {
  it('finds next weekly Thursday 09:00 from Saturday morning', () => {
    const med = makeMed({ weekdays: [4], times: [9 * 60] });
    const next = nextOccurrenceFor(med, local(2026, 12, 19, 10, 34), []);
    expect(next).not.toBeNull();
    expect(dateKey(next!.at)).toBe('2026-12-24');
    expect(next!.at.getHours()).toBe(9);
    expect(next!.at.getMinutes()).toBe(0);
  });

  it('skips occurrences before createdAt and resolved ones', () => {
    const now = local(2026, 12, 20, 7, 0);
    const med = makeMed({ createdAt: local(2026, 12, 20, 8, 30).getTime() });
    expect(nextOccurrenceFor(med, now, [])!.at.getTime()).toBe(local(2026, 12, 21, 8, 0).getTime());

    const med2 = makeMed();
    const occKey = occurrenceKeyFor(med2.id, local(2026, 12, 20, 8, 0), 8 * 60);
    const logs: DoseLog[] = [
      {
        id: 'l1',
        medId: med2.id,
        medName: med2.name,
        dose: '',
        occurrenceKey: occKey,
        scheduledAt: local(2026, 12, 20, 8, 0).getTime(),
        status: 'taken',
        actedAt: local(2026, 12, 20, 8, 1).getTime(),
        snoozedTo: null,
      },
    ];
    expect(nextOccurrenceFor(med2, now, logs)!.at.getTime()).toBe(local(2026, 12, 21, 8, 0).getTime());
  });
});

describe('resolution and snooze', () => {
  const med = makeMed();
  const occ = occurrencesBetween([med], local(2026, 12, 20), local(2026, 12, 20, 23, 59))[0];

  function log(overrides: Partial<DoseLog>): DoseLog {
    return {
      id: 'l',
      medId: med.id,
      medName: med.name,
      dose: '',
      occurrenceKey: occ.key,
      scheduledAt: occ.at.getTime(),
      status: 'snoozed',
      actedAt: occ.at.getTime() + 1000,
      snoozedTo: null,
      ...overrides,
    };
  }

  it('uses latest log by actedAt', () => {
    const logs = [log({ id: 'a', status: 'snoozed', actedAt: 100 }), log({ id: 'b', status: 'taken', actedAt: 200 })];
    expect(latestLogFor(occ.key, logs)!.id).toBe('b');
    expect(isResolved(occ, logs)).toBe(true);
    expect(effectiveDueAt(occ, logs)).toBeNull();
  });

  it('shifts due time when snoozed and returns to scheduled for stale snooze', () => {
    const snoozed = [log({ status: 'snoozed', snoozedTo: occ.at.getTime() + 10 * 60 * 1000 })];
    expect(isResolved(occ, snoozed)).toBe(false);
    expect(effectiveDueAt(occ, snoozed)).toBe(occ.at.getTime() + 10 * 60 * 1000);
    expect(effectiveDueAt(occ, [log({ status: 'snoozed', snoozedTo: null })])).toBe(occ.at.getTime());
  });
});

describe('normalizeMedication', () => {
  it('accepts APK backup snake_case and JSON-encoded lists', () => {
    const med = normalizeMedication({
      id: 'x',
      name: 'Венлафаксин+Арипипразол',
      dose: '75 мг',
      times: [480],
      pre_alerts: '[30,10]',
      weekdays: '[1,3,5]',
      sound: 'chime',
    });
    expect(med).not.toBeNull();
    expect(med!.preAlerts).toEqual([30, 10]);
    expect(med!.weekdays).toEqual([1, 3, 5]);
    expect(med!.times).toEqual([480]);
    expect(med!.sound).toBe('chime');
    expect(med!.endsOn).toBeNull();
  });
});
