import type { AppState, OfflineQueueEntry } from './types';

const DB_NAME = 'TakeItLabPOS';
const DB_VERSION = 1;
const STORE_STATE = 'state';
const STORE_QUEUE = 'offlineQueue';
const STATE_KEY = 'outlet_state_v1';
const FALLBACK_STATE_KEY = 'takeitlab_fallback_state_v1';
const FALLBACK_QUEUE_KEY = 'takeitlab_fallback_queue_v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_STATE)) {
            db.createObjectStore(STORE_STATE);
          }
          if (!db.objectStoreNames.contains(STORE_QUEUE)) {
            const store = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
            store.createIndex('synced', 'synced', { unique: false });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function loadAppState(tenantId?: string): Promise<AppState | null> {
  const db = await openDatabase();
  let loaded: AppState | null = null;

  if (db) {
    loaded = await new Promise<AppState | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_STATE, 'readonly');
        const req = tx.objectStore(STORE_STATE).get(STATE_KEY);
        req.onsuccess = () => resolve((req.result as AppState | undefined) ?? null);
        req.onerror = () => resolve(loadFallbackState());
      } catch {
        resolve(loadFallbackState());
      }
    });
  } else {
    loaded = loadFallbackState();
  }

  if (!loaded) return null;
  if (tenantId && loaded.settings?.tenantId && loaded.settings.tenantId !== tenantId) {
    return null;
  }
  return loaded;
}

export async function saveAppState(state: AppState): Promise<void> {
  const db = await openDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_STATE, 'readwrite');
        tx.objectStore(STORE_STATE).put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          saveFallbackState(state);
          resolve();
        };
      } catch {
        saveFallbackState(state);
        resolve();
      }
    });
    return;
  }
  saveFallbackState(state);
}

export async function enqueueOfflineOp(entry: OfflineQueueEntry): Promise<void> {
  const db = await openDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          saveFallbackQueue([...loadFallbackQueue(), entry]);
          resolve();
        };
      } catch {
        saveFallbackQueue([...loadFallbackQueue(), entry]);
        resolve();
      }
    });
    return;
  }
  saveFallbackQueue([...loadFallbackQueue(), entry]);
}

export async function enqueueOfflineMutation(input: {
  tenantId: string;
  collection: string;
  docId: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const entry = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tenantId: input.tenantId,
    collection: input.collection,
    docId: input.docId,
    payload: input.payload,
    createdAt: new Date().toISOString(),
    synced: false,
  } as unknown as OfflineQueueEntry;

  await enqueueOfflineOp(entry);
}

export async function getOfflineQueue(): Promise<OfflineQueueEntry[]> {
  const db = await openDatabase();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readonly');
        const req = tx.objectStore(STORE_QUEUE).getAll();
        req.onsuccess = () => {
          const all = (req.result as OfflineQueueEntry[]) ?? [];
          all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          resolve(all);
        };
        req.onerror = () => resolve(loadFallbackQueue());
      } catch {
        resolve(loadFallbackQueue());
      }
    });
  }
  return loadFallbackQueue();
}

export async function markQueueSynced(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const db = await openDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        const store = tx.objectStore(STORE_QUEUE);
        ids.forEach((id) => {
          const getReq = store.get(id);
          getReq.onsuccess = () => {
            const record = getReq.result as OfflineQueueEntry | undefined;
            if (record) {
              store.put({ ...record, synced: true });
            }
          };
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    return;
  }
  const updated = loadFallbackQueue().map((item) =>
    idSet.has(item.id) ? { ...item, synced: true } : item
  );
  saveFallbackQueue(updated);
}

export async function clearSyncedQueue(): Promise<void> {
  const db = await openDatabase();
  if (db) {
    const all = await getOfflineQueue();
    const syncedIds = all.filter((e) => e.synced).map((e) => e.id);
    if (syncedIds.length === 0) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        const store = tx.objectStore(STORE_QUEUE);
        syncedIds.forEach((id) => store.delete(id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    return;
  }
  saveFallbackQueue(loadFallbackQueue().filter((e) => !e.synced));
}

export async function clearOfflineQueue(): Promise<void> {
  const db = await openDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readwrite');
        tx.objectStore(STORE_QUEUE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    localStorage.removeItem(FALLBACK_QUEUE_KEY);
  } catch {
    // ignore storage errors
  }
}

function loadFallbackState(): AppState | null {
  try {
    const raw = localStorage.getItem(FALLBACK_STATE_KEY);
    return raw ? (JSON.parse(raw) as AppState) : null;
  } catch {
    return null;
  }
}

function saveFallbackState(state: AppState): void {
  try {
    localStorage.setItem(FALLBACK_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function loadFallbackQueue(): OfflineQueueEntry[] {
  try {
    const raw = localStorage.getItem(FALLBACK_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueueEntry[]) : [];
  } catch {
    return [];
  }
}

function saveFallbackQueue(queue: OfflineQueueEntry[]): void {
  try {
    localStorage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore quota errors
  }
}
