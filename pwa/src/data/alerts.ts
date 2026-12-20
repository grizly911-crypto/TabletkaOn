export type NotifPermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

export function notificationPermission(): NotifPermissionState {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotifPermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return notificationPermission();
  }
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
}

function tone(ctx: AudioContext, freq: number, at: number, dur: number, peak: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export function playTone(kind: string, volume = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const v = Math.max(0, Math.min(1, volume));
  if (kind === 'chime') {
    const notes = [783.99, 987.77, 1174.66];
    notes.forEach((freq, i) => {
      tone(ctx, freq, now + i * 0.16, 0.5, 0.2 * v);
      tone(ctx, freq * 2, now + i * 0.16, 0.35, 0.05 * v);
    });
  } else {
    [0, 0.28].forEach((offset) => {
      tone(ctx, 880, now + offset, 0.7, 0.22 * v);
      tone(ctx, 1760, now + offset, 0.45, 0.07 * v);
    });
  }
}

export function vibrate(pattern: number[]): void {
  try {
    const nav = navigator as Navigator & { vibrate?: (pattern: number[]) => boolean };
    nav.vibrate?.(pattern);
  } catch {
    // ignore
  }
}

export async function showLocalNotification(title: string, body: string, tag: string): Promise<void> {
  if (notificationPermission() !== 'granted') return;
  const icon = new URL(`${import.meta.env.BASE_URL}icons/icon-192.png`, window.location.href).href;
  const options: NotificationOptions = { body, icon, badge: icon, tag };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // fall through to constructor
  }
  try {
    new Notification(title, options);
  } catch {
    // notifications not available in this context
  }
}
