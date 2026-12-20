import type { StringKey } from '../i18n/strings';

export type TFunc = (key: StringKey) => string;

function two(v: number): string {
  return v.toString().padStart(2, '0');
}

export function formatTime(d: Date): string {
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function formatDate(d: Date): string {
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function formatInShort(t: TFunc, diffMs: number): string {
  if (diffMs < 60_000) return t('lessThanMinute');
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes} ${t('minutesShort')}`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const restHours = hours % 24;
    if (restHours === 0) return `${days} ${t('daysShort')}`;
    return `${days} ${t('daysShort')} ${restHours} ${t('hoursShort')}`;
  }
  const rest = minutes % 60;
  if (rest === 0) return `${hours} ${t('hoursShort')}`;
  return `${hours} ${t('hoursShort')} ${rest} ${t('minutesShort')}`;
}

export function formatIn(t: TFunc, diffMs: number): string {
  if (diffMs < 60_000) return `${t('inPrefix')} ${t('lessThanMinute')}`;
  return `${t('inPrefix')} ${formatInShort(t, diffMs)}`;
}

export function weekdayShortLabel(t: TFunc, day: number): string {
  switch (day) {
    case 1:
      return t('weekdayMon');
    case 2:
      return t('weekdayTue');
    case 3:
      return t('weekdayWed');
    case 4:
      return t('weekdayThu');
    case 5:
      return t('weekdayFri');
    case 6:
      return t('weekdaySat');
    default:
      return t('weekdaySun');
  }
}

export function weekdayFullLabel(t: TFunc, day: number): string {
  switch (day) {
    case 1:
      return t('weekdayFullMon');
    case 2:
      return t('weekdayFullTue');
    case 3:
      return t('weekdayFullWed');
    case 4:
      return t('weekdayFullThu');
    case 5:
      return t('weekdayFullFri');
    case 6:
      return t('weekdayFullSat');
    default:
      return t('weekdayFullSun');
  }
}

export function monthLabel(t: TFunc, month: number): string {
  switch (month) {
    case 1:
      return t('monthJan');
    case 2:
      return t('monthFeb');
    case 3:
      return t('monthMar');
    case 4:
      return t('monthApr');
    case 5:
      return t('monthMay');
    case 6:
      return t('monthJun');
    case 7:
      return t('monthJul');
    case 8:
      return t('monthAug');
    case 9:
      return t('monthSep');
    case 10:
      return t('monthOct');
    case 11:
      return t('monthNov');
    default:
      return t('monthDec');
  }
}

export function formatDayMonth(t: TFunc, lang: string, d: Date): string {
  const m = monthLabel(t, d.getMonth() + 1);
  return lang === 'ru' ? `${d.getDate()} ${m}` : `${m} ${d.getDate()}`;
}

export function parseDateKey(key: string | null | undefined): Date | null {
  if (!key) return null;
  const parts = key.split('-');
  if (parts.length !== 3) return null;
  const y = Number.parseInt(parts[0], 10);
  const m = Number.parseInt(parts[1], 10);
  const d = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return new Date(y, m - 1, d);
}

export function soundTitle(value: string, t: TFunc): string {
  if (value === 'bell') return t('soundBell');
  if (value === 'chime') return t('soundChime');
  return value.split(/[\\/]/).pop() || value;
}
