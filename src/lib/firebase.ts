import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { enqueueOfflineMutation, getOfflineQueue, markQueueSynced } from './db';

const firebaseConfig: FirebaseOptions = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyB0GrIEvjBydQ2rlhZoFlNbPzue1E3nUjo',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'irama-kopi-dev.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'irama-kopi-dev',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'irama-kopi-dev.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '190889016601',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:190889016601:web:231ccc49ff4bf78a861988',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-0E9RHEHF1V',
};

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(firebaseApp);

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId ?? 'irama-kopi-dev';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code: string | null;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export type SyncErrorKind = 'offline' | 'permission' | 'quota' | 'payload' | 'unknown';

export interface FriendlyFirestoreError {
  kind: SyncErrorKind;
  message: string;
  info: FirestoreErrorInfo;
}

export interface TenantMutationInput {
  tenantId: string;
  collectionName: string;
  docId: string;
  payload: Record<string, unknown>;
}

export interface FlushQueueResult {
  syncedCount: number;
  remainingCount: number;
  message?: string;
  lastError?: string;
}

export function extractFirebaseErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    code: extractFirebaseErrorCode(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
}

export function classifyFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FriendlyFirestoreError {
  const info = buildFirestoreErrorInfo(error, operationType, path);
  const code = (info.code ?? '').toLowerCase();
  const msg = info.error.toLowerCase();

  if (
    code.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  ) {
    return {
      kind: 'permission',
      message: `Akses Cloud Firestore (${FIREBASE_PROJECT_ID}) belum diizinkan oleh aturan keamanan Firebase. Perubahan tetap aman tersimpan di perangkat ini.`,
      info,
    };
  }

  if (code.includes('resource-exhausted') || msg.includes('quota exceeded')) {
    return {
      kind: 'quota',
      message:
        'Kuota harian Cloud Firestore sedang penuh. Data tetap tersimpan di perangkat ini dan akan pulih saat kuota direset.',
      info,
    };
  }

  if (
    code.includes('invalid-argument') &&
    (msg.includes('exceeds the maximum allowed size') || msg.includes('too large'))
  ) {
    return {
      kind: 'payload',
      message:
        'Ukuran data terlalu besar untuk dikirim ke database. Coba gunakan foto menu yang lebih kecil.',
      info,
    };
  }

  if (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('failed-precondition') ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('network')
  ) {
    return {
      kind: 'offline',
      message:
        'Koneksi ke Cloud Firestore sedang terganggu. Data tetap tersimpan di perangkat ini dan akan dikirim otomatis saat kembali online.',
      info,
    };
  }

  return {
    kind: 'unknown',
    message:
      'Sebagian perubahan belum terkirim ke Cloud Firestore. Data aman di perangkat ini—silakan coba kirim ulang.',
    info,
  };
}

/**
 * Mencatat error Firestore dengan format JSON terstruktur dan mengembalikan
 * pesan ramah berbahasa Indonesia agar UI tidak pernah macet atau gelap.
 */
export function reportFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FriendlyFirestoreError {
  const classified = classifyFirestoreError(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(classified.info));
  return classified;
}

/**
 * Validasi awal koneksi ke server Cloud Firestore saat aplikasi dimuat.
 * Jika aturan keamanan menolak `test/connection`, server tetap dianggap terjangkau.
 */
export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  offline: boolean;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true, offline: false };
  } catch (error) {
    const code = (extractFirebaseErrorCode(error) ?? '').toLowerCase();
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (
      code.includes('permission-denied') ||
      message.includes('missing or insufficient permissions')
    ) {
      return { reachable: true, offline: false };
    }
    if (
      message.includes('the client is offline') ||
      code.includes('unavailable') ||
      code.includes('deadline-exceeded')
    ) {
      console.error(
        'Firestore connection check: client is offline. Periksa koneksi internet atau konfigurasi Firebase.'
      );
      return { reachable: false, offline: true };
    }
    return { reachable: true, offline: false };
  }
}

export async function queueTenantMutation(input: TenantMutationInput): Promise<void> {
  const path = `tenants/${input.tenantId}/${input.collectionName}/${input.docId}`;
  const normalizedPayload = {
    ...input.payload,
    updatedAt:
      typeof input.payload.updatedAt === 'string'
        ? input.payload.updatedAt
        : new Date().toISOString(),
  };

  try {
    await setDoc(
      doc(db, 'tenants', input.tenantId, input.collectionName, input.docId),
      normalizedPayload,
      { merge: true }
    );
  } catch (err) {
    reportFirestoreError(err, OperationType.WRITE, path);
    await enqueueOfflineMutation({
      tenantId: input.tenantId,
      collection: input.collectionName,
      docId: input.docId,
      payload: normalizedPayload,
    });
  }
}

export async function flushOfflineQueue(tenantId: string): Promise<FlushQueueResult> {
  const queue = await getOfflineQueue();
  const pending = queue.filter((q) => !q.synced);
  if (pending.length === 0) {
    return { syncedCount: 0, remainingCount: 0, message: 'Antrean offline kosong.' };
  }

  let syncedCount = 0;
  const syncedIds: string[] = [];
  let lastError: string | undefined;

  for (const entry of pending) {
    const targetTenant = entry.tenantId || tenantId;
    const path = `tenants/${targetTenant}/${entry.collection}/${entry.docId}`;
    try {
      await setDoc(
        doc(db, 'tenants', targetTenant, entry.collection, entry.docId),
        entry.payload,
        { merge: true }
      );
      syncedCount += 1;
      syncedIds.push(entry.id);
    } catch (err) {
      const friendly = reportFirestoreError(err, OperationType.WRITE, path);
      lastError = friendly.message;
    }
  }

  if (syncedIds.length > 0) {
    await markQueueSynced(syncedIds);
  }

  return {
    syncedCount,
    remainingCount: pending.length - syncedCount,
    lastError,
  };
}

export function subscribeTenantCollection<T extends { id: string; updatedAt?: string }>(
  tenantId: string,
  collectionName: 'items' | 'ingredients',
  onData: (rows: T[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const colRef = collection(db, 'tenants', tenantId, collectionName);
  return onSnapshot(
    colRef,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
      onData(rows);
    },
    (err) => {
      const friendly = reportFirestoreError(
        err,
        OperationType.LIST,
        `tenants/${tenantId}/${collectionName}`
      );
      onError?.(friendly.message);
    }
  );
}

export async function pullTenantCollection<T extends { id: string; updatedAt?: string }>(
  tenantId: string,
  collectionName: 'items' | 'ingredients'
): Promise<T[]> {
  const snap = await getDocs(collection(db, 'tenants', tenantId, collectionName));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}
