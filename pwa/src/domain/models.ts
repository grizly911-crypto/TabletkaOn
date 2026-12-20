export const ALL_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
export const DEFAULT_PRE_ALERTS: readonly number[] = [30, 10, 5];

export interface Medication {
  id: string;
  name: string;
  dose: string;
  note: string;
  durationSec: number;
  repeatMin: number;
  snoozeMin: number;
  preAlerts: number[];
  sound: string;
  endsOn: string | null;
  times: number[];
  weekdays: number[];
  createdAt: number;
}

export interface DoseLog {
  id: string;
  medId: string;
  medName: string;
  dose: string;
  occurrenceKey: string;
  scheduledAt: number;
  status: string; // taken | skipped | snoozed
  actedAt: number;
  snoozedTo: number | null;
}

export interface Occurrence {
  med: Medication;
  at: Date;
  timeMin: number;
  key: string;
}

function pad2(v: number): string {
  return v.toString().padStart(2, '0');
}

export function dateKey(d: Date): string {
  return `${d.getFullYear().toString().padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function hhmm(minutes: number): string {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

export function occurrenceKeyFor(medId: string, at: Date, timeMin: number): string {
  return `${medId}|${dateKey(at)}|${hhmm(timeMin)}`;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function parseList(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.length > 0) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function decodeWeekdays(raw: unknown): number[] {
  const list = parseList(raw);
  if (list) {
    const days = [...new Set(list.filter(isFiniteNumber).map((v) => Math.trunc(v)).filter((d) => d >= 1 && d <= 7))].sort(
      (a, b) => a - b,
    );
    if (days.length > 0) return days;
  }
  return [...ALL_WEEKDAYS];
}

export function decodePreAlerts(raw: unknown): number[] {
  const list = parseList(raw);
  if (list) {
    return list
      .filter(isFiniteNumber)
      .map((v) => Math.trunc(v))
      .sort((a, b) => b - a);
  }
  return [...DEFAULT_PRE_ALERTS];
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asInt(v: unknown, fallback: number): number {
  return isFiniteNumber(v) ? Math.trunc(v) : fallback;
}

export function normalizeMedication(raw: unknown): Medication | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const id = asString(m.id);
  const name = asString(m.name);
  if (!id || !name) return null;
  const list = parseList(m.times) ?? [];
  const times = [
    ...new Set(
      list
        .filter(isFiniteNumber)
        .map((v) => Math.trunc(v))
        .filter((v) => v >= 0 && v < 24 * 60),
    ),
  ].sort((a, b) => a - b);
  const endsRaw = m.endsOn ?? m.ends_on;
  const endsOn = typeof endsRaw === 'string' && endsRaw.length > 0 ? endsRaw : null;
  const createdAtRaw = m.createdAt ?? m.created_at;
  return {
    id,
    name,
    dose: asString(m.dose),
    note: asString(m.note),
    durationSec: asInt(m.durationSec ?? m.duration_sec, 30),
    repeatMin: asInt(m.repeatMin ?? m.repeat_min, 5),
    snoozeMin: asInt(m.snoozeMin ?? m.snooze_min, 10),
    preAlerts: decodePreAlerts(m.preAlerts ?? m.pre_alerts),
    sound: asString(m.sound, 'bell') || 'bell',
    endsOn,
    times,
    weekdays: decodeWeekdays(m.weekdays),
    createdAt: asInt(createdAtRaw, 0),
  };
}

export function normalizeDoseLog(raw: unknown): DoseLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const id = asString(m.id);
  if (!id) return null;
  const snoozedRaw = m.snoozedTo ?? m.snoozed_to;
  const snoozedTo = isFiniteNumber(snoozedRaw) ? Math.trunc(snoozedRaw) : null;
  return {
    id,
    medId: asString(m.medId ?? m.med_id),
    medName: asString(m.medName ?? m.med_name),
    dose: asString(m.dose),
    occurrenceKey: asString(m.occurrenceKey ?? m.occurrence_key),
    scheduledAt: asInt(m.scheduledAt ?? m.scheduled_at, 0),
    status: asString(m.status),
    actedAt: asInt(m.actedAt ?? m.acted_at, 0),
    snoozedTo,
  };
}
