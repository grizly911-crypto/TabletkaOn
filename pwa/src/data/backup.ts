import { normalizeDoseLog, normalizeMedication, type DoseLog, type Medication } from '../domain/models';
import { normalizeSettings, type AppSettings } from '../domain/settings';

export interface BackupData {
  medications: Medication[];
  logs: DoseLog[];
  settings: AppSettings;
}

export function buildBackupJson(meds: Medication[], logs: DoseLog[], settings: AppSettings): string {
  return JSON.stringify(
    {
      app: 'TabletkaOn',
      version: 1,
      exportedAt: new Date().toISOString(),
      medications: meds.map((m) => ({
        id: m.id,
        name: m.name,
        dose: m.dose,
        note: m.note,
        duration_sec: m.durationSec,
        repeat_min: m.repeatMin,
        snooze_min: m.snoozeMin,
        pre_alerts: JSON.stringify(m.preAlerts),
        sound: m.sound,
        ends_on: m.endsOn,
        weekdays: JSON.stringify(m.weekdays),
        created_at: m.createdAt,
        times: m.times,
      })),
      logs: logs.map((l) => ({
        id: l.id,
        med_id: l.medId,
        med_name: l.medName,
        dose: l.dose,
        occurrence_key: l.occurrenceKey,
        scheduled_at: l.scheduledAt,
        status: l.status,
        acted_at: l.actedAt,
        snoozed_to: l.snoozedTo,
      })),
      settings,
    },
    null,
    2,
  );
}

export function parseBackupJson(raw: string): BackupData {
  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new Error('Invalid backup');
  }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
    throw new Error('Invalid backup');
  }
  const obj = decoded as Record<string, unknown>;

  const meds: Medication[] = [];
  if (Array.isArray(obj.medications)) {
    for (const item of obj.medications) {
      const med = normalizeMedication(item);
      if (med) meds.push(med);
    }
  }

  const logs: DoseLog[] = [];
  if (Array.isArray(obj.logs)) {
    for (const item of obj.logs) {
      const log = normalizeDoseLog(item);
      if (log) logs.push(log);
    }
  }

  return {
    medications: meds,
    logs,
    settings: normalizeSettings(obj.settings),
  };
}
