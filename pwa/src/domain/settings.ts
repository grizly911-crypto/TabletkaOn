import { decodePreAlerts, DEFAULT_PRE_ALERTS } from './models';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  themeMode: ThemeMode;
  durationSec: number;
  repeatMin: number;
  snoozeMin: number;
  preAlerts: number[];
  sound: string;
}

export const defaultSettings: AppSettings = {
  themeMode: 'system',
  durationSec: 30,
  repeatMin: 5,
  snoozeMin: 10,
  preAlerts: [...DEFAULT_PRE_ALERTS],
  sound: 'bell',
};

export function copySettings(s: AppSettings, patch: Partial<AppSettings>): AppSettings {
  return { ...s, ...patch };
}

export function normalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...defaultSettings, preAlerts: [...DEFAULT_PRE_ALERTS] };
  const j = raw as Record<string, unknown>;
  const mode = j.themeMode;
  const themeMode: ThemeMode = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
  const num = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback;
  return {
    themeMode,
    durationSec: num(j.durationSec, 30),
    repeatMin: num(j.repeatMin, 5),
    snoozeMin: num(j.snoozeMin, 10),
    preAlerts: decodePreAlerts(j.preAlerts),
    sound: typeof j.sound === 'string' && j.sound ? j.sound : 'bell',
  };
}
