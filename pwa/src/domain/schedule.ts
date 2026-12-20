import { ALL_WEEKDAYS, dateKey, hhmm, occurrenceKeyFor, type DoseLog, type Medication, type Occurrence } from './models';

export function isMedActiveOn(m: Medication, day: Date): boolean {
  const weekday = day.getDay() === 0 ? 7 : day.getDay();
  if (m.weekdays.length > 0 && !m.weekdays.includes(weekday)) return false;
  const ends = m.endsOn;
  if (!ends || ends.length === 0) return true;
  return dateKey(day) <= ends;
}

export function occurrencesBetween(meds: Medication[], from: Date, to: Date): Occurrence[] {
  const result: Occurrence[] = [];
  let day = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  const endDay = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 12);
  while (day.getTime() <= endDay.getTime()) {
    for (const m of meds) {
      if (!isMedActiveOn(m, day)) continue;
      for (const t of m.times) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(t / 60), t % 60, 0, 0);
        if (at.getTime() < from.getTime() || at.getTime() > to.getTime()) continue;
        result.push({ med: m, at, timeMin: t, key: occurrenceKeyFor(m.id, at, t) });
      }
    }
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 12);
  }
  result.sort((a, b) => a.at.getTime() - b.at.getTime());
  return result;
}

export function nextOccurrenceFor(med: Medication, now: Date, logs: DoseLog[]): Occurrence | null {
  const end = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  for (const occ of occurrencesBetween([med], now, end)) {
    if (med.createdAt > 0 && occ.at.getTime() < med.createdAt) continue;
    if (isResolved(occ, logs)) continue;
    return occ;
  }
  return null;
}

export function latestLogFor(occurrenceKey: string, logs: DoseLog[]): DoseLog | null {
  let best: DoseLog | null = null;
  for (const log of logs) {
    if (log.occurrenceKey !== occurrenceKey) continue;
    if (best === null || log.actedAt >= best.actedAt) best = log;
  }
  return best;
}

export function isResolved(occ: Occurrence, logs: DoseLog[]): boolean {
  const last = latestLogFor(occ.key, logs);
  if (last === null) return false;
  return last.status === 'taken' || last.status === 'skipped';
}

export function effectiveDueAt(occ: Occurrence, logs: DoseLog[]): number | null {
  const last = latestLogFor(occ.key, logs);
  if (last === null) return occ.at.getTime();
  if (last.status === 'taken' || last.status === 'skipped') return null;
  if (last.status === 'snoozed' && last.snoozedTo !== null) return last.snoozedTo;
  return occ.at.getTime();
}

export function activeDays(med: Medication): number[] {
  return med.weekdays.length === 0 ? [...ALL_WEEKDAYS] : med.weekdays;
}

export { hhmm };
