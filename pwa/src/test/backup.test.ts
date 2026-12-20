import { describe, expect, it } from 'vitest';
import { buildBackupJson, parseBackupJson } from '../data/backup';
import type { DoseLog, Medication } from '../domain/models';
import { defaultSettings } from '../domain/settings';

describe('backup json', () => {
  it('round-trips medications, logs and settings', () => {
    const med: Medication = {
      id: 'm1',
      name: 'Венлафаксин+Арипипразол',
      dose: '75 мг',
      note: 'после еды',
      durationSec: 45,
      repeatMin: 5,
      snoozeMin: 10,
      preAlerts: [30, 10],
      sound: 'chime',
      endsOn: '2026-12-31',
      times: [480, 1200],
      weekdays: [1, 3, 5],
      createdAt: 123456,
    };
    const log: DoseLog = {
      id: 'l1',
      medId: 'm1',
      medName: med.name,
      dose: med.dose,
      occurrenceKey: 'm1|2026-12-20|08:00',
      scheduledAt: 1000,
      status: 'taken',
      actedAt: 2000,
      snoozedTo: null,
    };
    const settings = { ...defaultSettings, preAlerts: [15, 5], themeMode: 'dark' as const };

    const raw = buildBackupJson([med], [log], settings);
    const parsed = parseBackupJson(raw);
    expect(parsed.medications).toEqual([med]);
    expect(parsed.logs).toEqual([log]);
    expect(parsed.settings).toEqual(settings);

    const json = JSON.parse(raw) as Record<string, unknown>;
    expect(json.app).toBe('TabletkaOn');
    expect(json.version).toBe(1);
    const rawMed = (json.medications as Record<string, unknown>[])[0];
    expect(rawMed.pre_alerts).toBe('[30,10]');
    expect(rawMed.weekdays).toBe('[1,3,5]');
    expect(rawMed.repeat_min).toBe(5);
  });

  it('rejects invalid input', () => {
    expect(() => parseBackupJson('not json')).toThrow('Invalid backup');
    expect(() => parseBackupJson('[]')).toThrow('Invalid backup');
    expect(parseBackupJson('{}')).toEqual({
      medications: [],
      logs: [],
      settings: defaultSettings,
    });
  });
});
