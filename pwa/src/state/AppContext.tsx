import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  notificationPermission,
  playTone,
  requestNotificationPermission,
  showLocalNotification,
  unlockAudio,
  vibrate,
  type NotifPermissionState,
} from '../data/alerts';
import type { BackupData } from '../data/backup';
import {
  PUSH_API_BASE,
  disablePushSubscription,
  enablePushSubscription,
  getExistingSubscription,
  isIOSDevice,
  isStandaloneMode,
  pushSupported,
  sendTestPush,
  syncPushSubscription,
} from '../data/push';
import { loadPersisted, requestPersistentStorage, savePersisted, type PersistedState } from '../data/store';
import { effectiveDueAt, latestLogFor, occurrencesBetween } from '../domain/schedule';
import { newId, type DoseLog, type Medication, type Occurrence } from '../domain/models';
import { copySettings, defaultSettings, type AppSettings, type ThemeMode } from '../domain/settings';
import { detectLang, strings, type Lang, type StringKey } from '../i18n/strings';
import { formatTime } from '../ui/format';

export interface ToastItem {
  id: number;
  text: string;
}

export type AlarmAction = 'taken' | 'skipped' | 'snoozed';

export type PushUiStatus =
  | 'unsupported'
  | 'unconfigured'
  | 'need-install'
  | 'off'
  | 'denied'
  | 'subscribed'
  | 'error';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppContextValue {
  ready: boolean;
  meds: Medication[];
  logs: DoseLog[];
  settings: AppSettings;
  now: number;
  lang: Lang;
  t: (key: StringKey) => string;
  resolvedTheme: 'light' | 'dark';
  toasts: ToastItem[];
  toast: (text: string) => void;
  saveMedication: (med: Medication) => Promise<void>;
  deleteMedication: (id: string) => Promise<void>;
  markOccurrence: (occ: Occurrence, status: string, snoozedTo?: number) => Promise<void>;
  setTheme: (mode: ThemeMode) => Promise<void>;
  saveDefaults: (settings: AppSettings) => Promise<void>;
  importData: (backup: BackupData) => Promise<void>;
  alarm: Occurrence | null;
  alarmAction: (status: AlarmAction) => Promise<void>;
  notifPerm: NotifPermissionState;
  requestNotifications: () => Promise<void>;
  sendTest: () => Promise<void>;
  pushStatus: PushUiStatus;
  pushBusy: boolean;
  pushError: string | null;
  enablePush: () => Promise<void>;
  disablePush: () => Promise<void>;
  testPush: () => Promise<void>;
  canInstall: boolean;
  isIos: boolean;
  isStandalone: boolean;
  installApp: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function initialData(): PersistedState {
  return { meds: [], logs: [], settings: { ...defaultSettings, preAlerts: [...defaultSettings.preAlerts] } };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const lang = useMemo(() => detectLang(), []);
  const t = useCallback((key: StringKey) => strings[lang][key], [lang]);

  const [data, setData] = useState<PersistedState>(initialData);
  const dataRef = useRef<PersistedState>(data);
  const [ready, setReady] = useState(false);

  const [now, setNow] = useState(() => Date.now());
  const [systemDark, setSystemDark] = useState(() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const [notifPerm, setNotifPerm] = useState<NotifPermissionState>(() => notificationPermission());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);

  const [alarmQueue, setAlarmQueue] = useState<Occurrence[]>([]);
  const alarmQueueRef = useRef<Occurrence[]>([]);
  const firedPreRef = useRef<Set<string>>(new Set());
  const firedDueRef = useRef<Map<string, number>>(new Map());

  const pushApi = PUSH_API_BASE;
  const pushIsSupported = useMemo(() => pushSupported(), []);
  const isIos = useMemo(() => isIOSDevice(), []);
  const isStandalone = useMemo(() => isStandaloneMode(), []);
  const initialPushStatus: PushUiStatus = !pushApi
    ? 'unconfigured'
    : isIos && !isStandalone
      ? 'need-install'
      : !pushIsSupported
        ? 'unsupported'
        : 'off';
  const [pushStatus, setPushStatus] = useState<PushUiStatus>(initialPushStatus);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const pushSubRef = useRef<PushSubscription | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const installEventRef = useRef<BeforeInstallPromptEvent | null>(null);

  const commit = useCallback((next: PersistedState) => {
    dataRef.current = next;
    setData(next);
    void savePersisted(next).catch(() => {});
  }, []);

  const toast = useCallback((text: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, 3200);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadPersisted();
      if (cancelled) return;
      if (loaded) {
        dataRef.current = loaded;
        setData(loaded);
      }
      requestPersistentStorage();
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !pushApi || !pushIsSupported) return;
    let cancelled = false;
    void (async () => {
      const sub = await getExistingSubscription();
      if (cancelled) return;
      if (sub) {
        pushSubRef.current = sub;
        setPushStatus('subscribed');
        void syncPushSubscription(pushApi, sub, dataRef.current.meds, lang).catch(() => {});
      } else if (isIos && !isStandalone) {
        setPushStatus('need-install');
      } else {
        setPushStatus(notificationPermission() === 'denied' ? 'denied' : 'off');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, pushApi, pushIsSupported, isIos, isStandalone, lang]);

  useEffect(() => {
    if (!ready || !pushApi || pushStatus !== 'subscribed') return;
    const sub = pushSubRef.current;
    if (!sub) return;
    const id = window.setTimeout(() => {
      void syncPushSubscription(pushApi, sub, dataRef.current.meds, lang).catch(() => {});
    }, 700);
    return () => window.clearTimeout(id);
  }, [ready, pushApi, pushStatus, data.meds, lang]);

  useEffect(() => {
    if (!ready || !pushApi || pushStatus !== 'subscribed') return;
    const sync = () => {
      const sub = pushSubRef.current;
      if (!sub) return;
      void syncPushSubscription(pushApi, sub, dataRef.current.meds, lang).catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ready, pushApi, pushStatus, lang]);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      installEventRef.current = e as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      installEventRef.current = null;
      setCanInstall(false);
      toast(strings[lang].pwaInstalled);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [lang, toast]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const themeMode = data.settings.themeMode;
  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'dark' || (themeMode === 'system' && systemDark) ? 'dark' : 'light';

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.lang = lang;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', resolvedTheme === 'dark' ? '#080E0A' : '#F2F6F3');
  }, [resolvedTheme, lang]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
      setNotifPerm(notificationPermission());
    };
    const onFocus = () => {
      tick();
      setNotifPerm(notificationPermission());
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const saveMedication = useCallback(
    async (med: Medication) => {
      const cur = dataRef.current;
      const meds = [...cur.meds];
      const idx = meds.findIndex((x) => x.id === med.id);
      if (idx >= 0) {
        meds[idx] = med;
      } else {
        meds.push(med);
      }
      meds.sort((a, b) => a.createdAt - b.createdAt);
      commit({ ...cur, meds });
    },
    [commit],
  );

  const deleteMedication = useCallback(
    async (id: string) => {
      const cur = dataRef.current;
      commit({ ...cur, meds: cur.meds.filter((m) => m.id !== id) });
    },
    [commit],
  );

  const markOccurrence = useCallback(
    async (occ: Occurrence, status: string, snoozedTo?: number) => {
      const cur = dataRef.current;
      const log: DoseLog = {
        id: newId(),
        medId: occ.med.id,
        medName: occ.med.name,
        dose: occ.med.dose,
        occurrenceKey: occ.key,
        scheduledAt: occ.at.getTime(),
        status,
        actedAt: Date.now(),
        snoozedTo: snoozedTo ?? null,
      };
      commit({ ...cur, logs: [log, ...cur.logs] });
    },
    [commit],
  );

  const setTheme = useCallback(
    async (mode: ThemeMode) => {
      const cur = dataRef.current;
      commit({ ...cur, settings: copySettings(cur.settings, { themeMode: mode }) });
    },
    [commit],
  );

  const saveDefaults = useCallback(
    async (settings: AppSettings) => {
      const cur = dataRef.current;
      commit({ ...cur, settings });
    },
    [commit],
  );

  const importData = useCallback(
    async (backup: BackupData) => {
      firedPreRef.current.clear();
      firedDueRef.current.clear();
      alarmQueueRef.current = [];
      setAlarmQueue([]);
      commit({ meds: backup.medications, logs: backup.logs, settings: backup.settings });
    },
    [commit],
  );

  const requestNotifications = useCallback(async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
  }, []);

  const enablePush = useCallback(async () => {
    if (!pushApi || !pushIsSupported) return;
    setPushBusy(true);
    setPushError(null);
    try {
      const res = await enablePushSubscription(pushApi, dataRef.current.meds, lang);
      setNotifPerm(notificationPermission());
      if (res.status === 'denied') {
        setPushStatus('denied');
        toast(strings[lang].pwaPushDenied);
        return;
      }
      pushSubRef.current = res.subscription;
      setPushStatus('subscribed');
      toast(strings[lang].pwaPushEnabled);
    } catch (err) {
      setPushStatus('error');
      setPushError(err instanceof Error ? err.message : String(err));
      toast(strings[lang].pwaPushError);
    } finally {
      setPushBusy(false);
    }
  }, [pushApi, pushIsSupported, lang, toast]);

  const disablePush = useCallback(async () => {
    if (!pushApi) return;
    setPushBusy(true);
    setPushError(null);
    try {
      const sub = pushSubRef.current ?? (await getExistingSubscription());
      if (sub) await disablePushSubscription(pushApi, sub);
      pushSubRef.current = null;
      setPushStatus('off');
      toast(strings[lang].pwaPushDisabled);
    } catch (err) {
      setPushStatus('error');
      setPushError(err instanceof Error ? err.message : String(err));
      toast(strings[lang].pwaPushError);
    } finally {
      setPushBusy(false);
    }
  }, [pushApi, lang, toast]);

  const testPush = useCallback(async () => {
    if (!pushApi) return;
    const sub = pushSubRef.current ?? (await getExistingSubscription());
    if (!sub) {
      setPushStatus('off');
      return;
    }
    pushSubRef.current = sub;
    setPushBusy(true);
    try {
      await sendTestPush(pushApi, sub, lang);
      toast(strings[lang].pwaPushTestSent);
    } catch {
      toast(strings[lang].pwaPushTestError);
    } finally {
      setPushBusy(false);
    }
  }, [pushApi, lang, toast]);

  const installApp = useCallback(async () => {
    const ev = installEventRef.current;
    if (!ev) return;
    installEventRef.current = null;
    setCanInstall(false);
    try {
      await ev.prompt();
      await ev.userChoice;
    } catch {
      // prompt unavailable or already shown
    }
  }, []);

  const sendTest = useCallback(async () => {
    unlockAudio();
    playTone(dataRef.current.settings.sound);
    const title = strings[lang].pwaTestTitle;
    const body = strings[lang].pwaTestBody;
    if (notificationPermission() === 'granted') {
      await showLocalNotification(title, body, 'tabletkaon-test');
    } else {
      toast(`${title}: ${body}`);
    }
  }, [lang, toast]);

  const alarmAction = useCallback(
    async (status: AlarmAction) => {
      const alarm = alarmQueueRef.current[0];
      if (!alarm) return;
      const snoozedTo = status === 'snoozed' ? Date.now() + alarm.med.snoozeMin * 60_000 : undefined;
      await markOccurrence(alarm, status, snoozedTo);
      const next = alarmQueueRef.current.slice(1);
      alarmQueueRef.current = next;
      setAlarmQueue(next);
    },
    [markOccurrence],
  );

  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const current = dataRef.current;
      const nowMs = Date.now();
      const tr = strings[lang];

      const upcoming = occurrencesBetween(current.meds, new Date(nowMs), new Date(nowMs + 2 * 60 * 60 * 1000));
      for (const occ of upcoming) {
        const diff = occ.at.getTime() - nowMs;
        if (diff <= 0) continue;
        if (occ.med.createdAt > 0 && occ.at.getTime() < occ.med.createdAt) continue;
        const latest = latestLogFor(occ.key, current.logs);
        if (latest && (latest.status === 'taken' || latest.status === 'skipped' || latest.status === 'snoozed')) {
          continue;
        }
        const crossed = occ.med.preAlerts
          .filter((m) => m > 0 && diff <= m * 60_000)
          .sort((a, b) => a - b);
        if (crossed.length === 0) continue;
        const minutes = crossed[0];
        const id = `${occ.key}|${minutes}`;
        const already = firedPreRef.current.has(id);
        for (const m of crossed) firedPreRef.current.add(`${occ.key}|${m}`);
        if (!already) {
          const label = [occ.med.name, occ.med.dose].filter(Boolean).join(' · ');
          const body = `${tr.notifPreIn} ${minutes} ${tr.notifPreOut}: ${label}`;
          toast(body);
          playTone(occ.med.sound, 0.4);
          void showLocalNotification(tr.appName, body, `pre-${id}`);
        }
      }

      const candidates = occurrencesBetween(
        current.meds,
        new Date(nowMs - 2 * 60 * 60 * 1000),
        new Date(nowMs + 1000),
      );
      for (const occ of candidates) {
        if (occ.med.createdAt > 0 && occ.at.getTime() < occ.med.createdAt) continue;
        const dueAt = effectiveDueAt(occ, current.logs);
        if (dueAt === null) continue;
        const late = nowMs - dueAt;
        if (late < 0 || late > 10 * 60_000) continue;
        if (firedDueRef.current.get(occ.key) === dueAt) continue;
        if (alarmQueueRef.current.some((a) => a.key === occ.key)) continue;
        firedDueRef.current.set(occ.key, dueAt);
        const next = [...alarmQueueRef.current, occ];
        alarmQueueRef.current = next;
        setAlarmQueue(next);
      }
    };
    run();
    const id = window.setInterval(run, 1000);
    return () => window.clearInterval(id);
  }, [ready, lang, toast]);

  const alarm = alarmQueue[0] ?? null;

  useEffect(() => {
    if (!alarm) return;
    const tr = strings[lang];
    const label = [alarm.med.name, alarm.med.dose].filter(Boolean).join(' · ');
    void showLocalNotification(`${tr.alarmBadge} · ${formatTime(alarm.at)}`, label, `alarm-${alarm.key}`);
    const ring = () => {
      playTone(alarm.med.sound);
      vibrate([300, 150, 300]);
    };
    ring();
    const id = window.setInterval(ring, 3000);
    return () => window.clearInterval(id);
  }, [alarm, lang]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      meds: data.meds,
      logs: data.logs,
      settings: data.settings,
      now,
      lang,
      t,
      resolvedTheme,
      toasts,
      toast,
      saveMedication,
      deleteMedication,
      markOccurrence,
      setTheme,
      saveDefaults,
      importData,
      alarm,
      alarmAction,
      notifPerm,
      requestNotifications,
      sendTest,
      pushStatus,
      pushBusy,
      pushError,
      enablePush,
      disablePush,
      testPush,
      canInstall,
      isIos,
      isStandalone,
      installApp,
    }),
    [
      ready,
      data,
      now,
      lang,
      t,
      resolvedTheme,
      toasts,
      toast,
      saveMedication,
      deleteMedication,
      markOccurrence,
      setTheme,
      saveDefaults,
      importData,
      alarm,
      alarmAction,
      notifPerm,
      requestNotifications,
      sendTest,
      pushStatus,
      pushBusy,
      pushError,
      enablePush,
      disablePush,
      testPush,
      canInstall,
      isIos,
      isStandalone,
      installApp,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
