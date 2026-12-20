import { describe, expect, it } from 'vitest';
import { buildPushSchedule, deviceTimeZone, urlBase64ToUint8Array } from '../data/push';
import type { Medication } from '../domain/models';

describe('push helpers', () => {
  it('builds a minimal schedule without med names or doses', () => {
    const med: Medication = {
      id: 'm1',
      name: 'Secret medication',
      dose: '75 мг',
      note: 'note',
      durationSec: 45,
      repeatMin: 5,
      snoozeMin: 10,
      preAlerts: [30, 10],
      sound: 'chime',
      endsOn: '2026-12-31',
      times: [1200, 480],
      weekdays: [1, 3, 5],
      createdAt: 123456,
    };
    const schedule = buildPushSchedule([med], 'ru', 'Europe/Moscow');
    expect(schedule).toEqual({
      timezone: 'Europe/Moscow',
      lang: 'ru',
      meds: [{ id: 'm1', times: [1200, 480], weekdays: [1, 3, 5], endsOn: '2026-12-31', createdAt: 123456 }],
    });
    const raw = JSON.stringify(schedule);
    expect(raw).not.toContain('Secret medication');
    expect(raw).not.toContain('75');
    expect(raw).not.toContain('preAlerts');
  });

  it('accepts a missing timezone fallback and copies arrays', () => {
    const med: Medication = {
      id: 'm2',
      name: 'A',
      dose: '',
      note: '',
      durationSec: 30,
      repeatMin: 5,
      snoozeMin: 10,
      preAlerts: [],
      sound: 'bell',
      endsOn: null,
      times: [600],
      weekdays: [],
      createdAt: 0,
    };
    const schedule = buildPushSchedule([med], 'en', 'UTC');
    schedule.meds[0].times.push(700);
    expect(med.times).toEqual([600]);
    expect(deviceTimeZone().length).toBeGreaterThan(0);
  });

  it('decodes VAPID public keys from base64url to uncompressed P-256 point', () => {
    const bytes = urlBase64ToUint8Array('BOr7xQ6b2j-Yx1n8aPq0oQ');
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(16);
    expect(Array.from(bytes.slice(0, 3))).toEqual([4, 234, 251]);
    const padded = urlBase64ToUint8Array('AQID');
    expect(Array.from(padded)).toEqual([1, 2, 3]);
  });
});
