const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const formatterCache = new Map();

function formatterFor(timeZone) {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.length === 0 || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(0);
    return true;
  } catch {
    return false;
  }
}

export function pad2(v) {
  return String(v).padStart(2, '0');
}

export function hhmm(minutes) {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

export function dateKeyFromParts(year, month, day) {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function getZonedParts(utcMs, timeZone) {
  const parts = formatterFor(timeZone).formatToParts(new Date(utcMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function dateKeyAt(utcMs, timeZone) {
  const p = getZonedParts(utcMs, timeZone);
  return dateKeyFromParts(p.year, p.month, p.day);
}

export function localMinutesAt(utcMs, timeZone) {
  const p = getZonedParts(utcMs, timeZone);
  return p.hour * 60 + p.minute;
}

export function addDaysToDateKey(dateKey, delta) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dateKeyFromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function isoWeekdayFromDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

export function tzOffsetMs(utcMs, timeZone) {
  const p = getZonedParts(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(utcMs / 1000) * 1000;
  return asUtc - truncated;
}

export function zonedTimeToUtc(dateKey, minutes, timeZone) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
  let offset = tzOffsetMs(guess, timeZone);
  let result = guess - offset;
  const second = tzOffsetMs(result, timeZone);
  if (second !== offset) {
    offset = second;
    result = guess - offset;
  }
  return result;
}

export function occurrenceKeyFor(medId, dateKey, timeMin) {
  return `${medId}|${dateKey}|${hhmm(timeMin)}`;
}

export function pruneSent(sent, nowMs) {
  const cutoff = nowMs - 3 * 24 * 60 * 60 * 1000;
  const entries = Object.entries(sent || {})
    .filter(([, dueAt]) => typeof dueAt === 'number' && dueAt >= cutoff)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 200);
  return Object.fromEntries(entries);
}

export function findDueOccurrences(record, nowMs, windowMs) {
  const schedule = record.schedule;
  const tz = schedule.timezone;
  const today = dateKeyAt(nowMs, tz);
  const dateCandidates = new Set([
    today,
    addDaysToDateKey(today, -1),
    addDaysToDateKey(today, 1),
    dateKeyAt(nowMs - windowMs, tz),
  ]);
  const sent = record.sent || {};
  const due = [];
  const from = nowMs - windowMs;

  for (const med of schedule.meds) {
    const weekdays = med.weekdays.length > 0 ? med.weekdays : ALL_WEEKDAYS;
    for (const dateKey of dateCandidates) {
      if (!weekdays.includes(isoWeekdayFromDateKey(dateKey))) continue;
      if (med.endsOn && dateKey > med.endsOn) continue;
      for (const timeMin of med.times) {
        const dueAt = zonedTimeToUtc(dateKey, timeMin, tz);
        if (dueAt > nowMs || dueAt < from) continue;
        if (med.createdAt > 0 && dueAt < med.createdAt) continue;
        const occurrenceKey = occurrenceKeyFor(med.id, dateKey, timeMin);
        if (Object.prototype.hasOwnProperty.call(sent, occurrenceKey)) continue;
        due.push({ medId: med.id, occurrenceKey, date: dateKey, timeMin, dueAt });
      }
    }
  }
  due.sort((a, b) => a.dueAt - b.dueAt);
  return due;
}
