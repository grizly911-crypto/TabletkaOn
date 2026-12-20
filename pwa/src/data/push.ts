import type { Medication } from '../domain/models';
import type { Lang } from '../i18n/strings';

export const PUSH_API_BASE = (import.meta.env.VITE_PUSH_API ?? '').trim().replace(/\/+$/, '');

export interface PushScheduleMed {
  id: string;
  times: number[];
  weekdays: number[];
  endsOn: string | null;
  createdAt: number;
}

export interface PushSchedule {
  timezone: string;
  lang: Lang;
  meds: PushScheduleMed[];
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof PushManager !== 'undefined' &&
    typeof Notification !== 'undefined'
  );
}

export function isIOSDevice(): boolean {
  try {
    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  } catch {
    return false;
  }
}

export function isStandaloneMode(): boolean {
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    return (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function buildPushSchedule(
  meds: Medication[],
  lang: Lang,
  timeZone: string = deviceTimeZone(),
): PushSchedule {
  return {
    timezone: timeZone,
    lang,
    meds: meds.map((m) => ({
      id: m.id,
      times: [...m.times],
      weekdays: [...m.weekdays],
      endsOn: m.endsOn,
      createdAt: m.createdAt,
    })),
  };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function requestJson<T>(base: string, action: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base}?action=${action}`, { cache: 'no-store', ...init });
  if (!res.ok) throw new Error(`push api ${action} failed: ${res.status}`);
  return (await res.json()) as T;
}

function postJson<T>(base: string, action: string, body: unknown): Promise<T> {
  return requestJson<T>(base, action, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function fetchVapidPublicKey(base: string): Promise<string> {
  const data = await requestJson<{ vapidPublicKey?: unknown }>(base, 'config', { method: 'GET' });
  if (typeof data.vapidPublicKey !== 'string' || data.vapidPublicKey.length < 16) {
    throw new Error('push config is invalid');
  }
  return data.vapidPublicKey;
}

export async function getPushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  const reg = await getPushRegistration();
  if (!reg || !('pushManager' in reg)) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

function subscriptionPayload(sub: PushSubscription): Record<string, unknown> {
  const json = sub.toJSON();
  return {
    endpoint: sub.endpoint,
    expirationTime: sub.expirationTime ?? null,
    keys: json.keys ?? {},
  };
}

export async function syncPushSubscription(
  base: string,
  sub: PushSubscription,
  meds: Medication[],
  lang: Lang,
): Promise<void> {
  await postJson(base, 'sync', {
    subscription: subscriptionPayload(sub),
    schedule: buildPushSchedule(meds, lang),
  });
}

export async function enablePushSubscription(
  base: string,
  meds: Medication[],
  lang: Lang,
): Promise<{ status: 'subscribed'; subscription: PushSubscription } | { status: 'denied' }> {
  if (!pushSupported()) throw new Error('push is not supported');
  if (Notification.permission !== 'granted') {
    let permission: NotificationPermission = 'denied';
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
    if (permission !== 'granted') return { status: 'denied' };
  }
  const vapidKey = await fetchVapidPublicKey(base);
  const reg = await navigator.serviceWorker.ready;
  if (!reg.pushManager) throw new Error('push manager is unavailable');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
    });
  }
  await syncPushSubscription(base, sub, meds, lang);
  return { status: 'subscribed', subscription: sub };
}

export async function disablePushSubscription(base: string, sub: PushSubscription): Promise<void> {
  try {
    await postJson(base, 'unsubscribe', { endpoint: sub.endpoint });
  } catch {
    // server record is best-effort; still remove the local subscription
  }
  await sub.unsubscribe();
}

export async function sendTestPush(base: string, sub: PushSubscription, lang: Lang): Promise<void> {
  await postJson(base, 'test', { subscription: subscriptionPayload(sub), lang });
}
