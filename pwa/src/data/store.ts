import { normalizeDoseLog, normalizeMedication, type DoseLog, type Medication } from '../domain/models';
import { normalizeSettings, type AppSettings } from '../domain/settings';

export interface PersistedState {
  meds: Medication[];
  logs: DoseLog[];
  settings: AppSettings;
}

const DB_NAME = 'tabletkaon';
const STORE = 'kv';
const KEY = 'state';
const LS_KEY = 'tabletkaon_state_v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = openDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function idbGet(): Promise<string | null> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
  });
}

async function idbSet(value: string): Promise<void> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
  });
}

function normalizeState(raw: unknown): PersistedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const meds: Medication[] = [];
  if (Array.isArray(obj.meds)) {
    for (const item of obj.meds) {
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
  return { meds, logs, settings: normalizeSettings(obj.settings) };
}

export async function loadPersisted(): Promise<PersistedState | null> {
  let raw: string | null = null;
  try {
    raw = await idbGet();
  } catch {
    raw = null;
  }
  if (!raw) {
    try {
      raw = localStorage.getItem(LS_KEY);
    } catch {
      raw = null;
    }
  }
  if (!raw) return null;
  try {
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function savePersisted(state: PersistedState): Promise<void> {
  const raw = JSON.stringify(state);
  try {
    await idbSet(raw);
  } catch {
    try {
      localStorage.setItem(LS_KEY, raw);
    } catch {
      // storage unavailable: keep in-memory state only
    }
  }
}

export function requestPersistentStorage(): void {
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    // ignore
  }
}
