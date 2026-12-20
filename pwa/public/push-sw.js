/* eslint-disable no-restricted-globals */
(() => {
  const STRINGS = {
    ru: {
      appName: 'TabletkaOn',
      alarmTitle: 'ПОРА ПРИНЯТЬ',
      genericBody: 'Пора принять лекарство',
      testBody: 'Фоновые напоминания работают',
    },
    en: {
      appName: 'TabletkaOn',
      alarmTitle: 'TIME TO TAKE',
      genericBody: 'Time to take your medication',
      testBody: 'Background reminders are working',
    },
  };

  function stringsFor(lang) {
    return STRINGS[lang === 'en' ? 'en' : 'ru'];
  }

  function pad2(v) {
    return String(v).padStart(2, '0');
  }

  function hhmm(minutes) {
    const value = typeof minutes === 'number' && Number.isFinite(minutes) ? minutes : 0;
    return `${pad2(Math.floor(value / 60))}:${pad2(value % 60)}`;
  }

  function readState() {
    return new Promise((resolve) => {
      let req;
      try {
        req = indexedDB.open('tabletkaon', 1);
      } catch {
        resolve(null);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('kv')) {
            db.close();
            resolve(null);
            return;
          }
          const tx = db.transaction('kv', 'readonly');
          const getReq = tx.objectStore('kv').get('state');
          getReq.onsuccess = () => {
            const raw = getReq.result;
            db.close();
            if (typeof raw !== 'string') {
              resolve(null);
              return;
            }
            try {
              resolve(JSON.parse(raw));
            } catch {
              resolve(null);
            }
          };
          getReq.onerror = () => {
            db.close();
            resolve(null);
          };
        } catch {
          try {
            db.close();
          } catch {
            // ignore
          }
          resolve(null);
        }
      };
    });
  }

  function latestLog(logs, occurrenceKey) {
    let best = null;
    if (!Array.isArray(logs)) return null;
    for (const log of logs) {
      if (!log || log.occurrenceKey !== occurrenceKey) continue;
      if (best === null || (log.actedAt || 0) >= (best.actedAt || 0)) best = log;
    }
    return best;
  }

  async function isAppVisible() {
    try {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      return wins.some((w) => w.focused === true || w.visibilityState === 'visible');
    } catch {
      return false;
    }
  }

  async function resolveDose(data) {
    const state = await readState();
    if (!state) {
      return { kind: 'generic', occurrenceKey: data.occurrenceKey };
    }
    const meds = Array.isArray(state.meds) ? state.meds : [];
    const med = meds.find((m) => m && m.id === data.medId);
    if (!med) return { kind: 'skip' };
    const last = latestLog(state.logs, data.occurrenceKey);
    if (last && (last.status === 'taken' || last.status === 'skipped' || last.status === 'snoozed')) {
      return { kind: 'skip' };
    }
    if (await isAppVisible()) return { kind: 'skip' };
    const timeLabel = hhmm(data.timeMin);
    const body = [med.name, med.dose].filter(Boolean).join(' · ');
    return { kind: 'med', occurrenceKey: data.occurrenceKey, timeLabel, body };
  }

  self.addEventListener('push', (event) => {
    event.waitUntil(
      (async () => {
        let data = null;
        try {
          data = event.data ? event.data.json() : null;
        } catch {
          data = null;
        }
        const lang = data && data.lang === 'en' ? 'en' : 'ru';
        const s = stringsFor(lang);
        const scope = self.registration.scope;
        const icon = new URL('icons/icon-192.png', scope).href;
        const base = { icon, badge: icon, data: { url: scope } };

        if (data && data.type === 'test') {
          await self.registration.showNotification(s.appName, {
            ...base,
            body: s.testBody,
            tag: 'tabletkaon-test',
          });
          return;
        }

        if (!data || data.type !== 'dose' || typeof data.medId !== 'string' || typeof data.occurrenceKey !== 'string') {
          await self.registration.showNotification(s.appName, {
            ...base,
            body: s.genericBody,
            tag: 'tabletkaon-generic',
          });
          return;
        }

        const resolved = await resolveDose(data);
        if (resolved.kind === 'skip') return;
        if (resolved.kind === 'generic') {
          await self.registration.showNotification(`${s.alarmTitle} · ${hhmm(data.timeMin)}`, {
            ...base,
            body: s.genericBody,
            tag: resolved.occurrenceKey,
            data: { url: scope, occurrenceKey: resolved.occurrenceKey },
          });
          return;
        }
        await self.registration.showNotification(`${s.alarmTitle} · ${resolved.timeLabel}`, {
          ...base,
          body: resolved.body || s.genericBody,
          tag: resolved.occurrenceKey,
          data: { url: scope, occurrenceKey: resolved.occurrenceKey },
        });
      })(),
    );
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const data = event.notification.data || {};
    const targetUrl = typeof data.url === 'string' && data.url ? data.url : self.registration.scope;
    event.waitUntil(
      (async () => {
        try {
          const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
          for (const win of wins) {
            if (typeof win.focus === 'function') {
              try {
                await win.focus();
                return;
              } catch {
                // try next window
              }
            }
          }
        } catch {
          // fall through to openWindow
        }
        if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
      })(),
    );
  });
})();
