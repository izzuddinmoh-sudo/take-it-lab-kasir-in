import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  OperationType,
  reportFirestoreError,
  type FriendlyFirestoreError,
} from '../lib/firebase';
import type {
  LogStamp,
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  WarkopState,
} from '../types/warkop';
import { createId } from '../utils/loyalty';
import { createSeedState, migrateLegacySettings } from './seed';

export const FIRESTORE_COLLECTIONS = {
  settings: 'settings',
  menus: 'menus',
  customers: 'customers',
  orders: 'orders',
  stampLogs: 'stamp_logs',
} as const;

export const FIRESTORE_TENANT_ID =
  (import.meta.env.VITE_FIREBASE_TENANT_ID as string | undefined)?.trim() ||
  'irama-kopi-7f9a2c';

const TENANTS_ROOT_COLLECTION = 'tenants';
const SETTINGS_MAIN_ID = 'main';
const SETTINGS_META_ID = 'meta';
const MAX_FIRESTORE_DOC_BYTES = 900_000;
const BATCH_CHUNK_LIMIT = 400;

function tenantCollection(colName: string) {
  return collection(db, TENANTS_ROOT_COLLECTION, FIRESTORE_TENANT_ID, colName);
}

function tenantDoc(colName: string, docId: string) {
  return doc(db, TENANTS_ROOT_COLLECTION, FIRESTORE_TENANT_ID, colName, docId);
}

function withTenantId<T extends Record<string, unknown>>(payload: T) {
  return stripUndefined({
    ...payload,
    _tenantId: FIRESTORE_TENANT_ID,
  });
}

export interface WarkopMeta {
  baselineKunjunganHarian: Record<number, number>;
  seedTimestamp: string;
  nomorUrutPesanan: number;
  initializedAt?: string;
}

export type SyncOperation =
  | { opId: string; kind: 'save_settings'; settings: PengaturanWarkop }
  | { opId: string; kind: 'patch_settings'; patch: Partial<PengaturanWarkop> }
  | { opId: string; kind: 'upsert_menu'; item: MenuItem }
  | { opId: string; kind: 'upsert_menus_batch'; items: MenuItem[] }
  | { opId: string; kind: 'delete_menu'; id: string }
  | {
      opId: string;
      kind: 'create_order';
      order: Pesanan;
      meta: WarkopMeta;
    }
  | { opId: string; kind: 'upsert_order'; order: Pesanan }
  | {
      opId: string;
      kind: 'confirm_order';
      order: Pesanan;
      customer?: Pelanggan;
      log?: LogStamp;
      extraLogs?: LogStamp[];
    }
  | {
      opId: string;
      kind: 'upsert_customer_with_log';
      customer: Pelanggan;
      log?: LogStamp;
      extraLogs?: LogStamp[];
    }
  | { opId: string; kind: 'clear_operational'; meta: WarkopMeta }
  | { opId: string; kind: 'reset_all'; state: WarkopState };

export const PENDING_OPS_STORAGE_KEY = 'irama_kopi_firestore_pending_v1';

/** Menghapus properti bernilai undefined secara rekursif karena Firestore menolaknya. */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => stripUndefined(entry)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

export function estimateDocBytes(payload: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(stripUndefined(payload))).length;
  } catch {
    return 0;
  }
}

export function isMenuDocWithinLimit(item: MenuItem): boolean {
  return estimateDocBytes(item) <= MAX_FIRESTORE_DOC_BYTES;
}

export function isSettingsDocWithinLimit(settings: PengaturanWarkop): boolean {
  return estimateDocBytes(settings) <= MAX_FIRESTORE_DOC_BYTES;
}

export function isOrderDocWithinLimit(order: Pesanan): boolean {
  return estimateDocBytes(order) <= MAX_FIRESTORE_DOC_BYTES;
}

function serializeMeta(meta: WarkopMeta) {
  const baseline: Record<string, number> = {};
  for (const [k, v] of Object.entries(meta.baselineKunjunganHarian)) {
    baseline[String(k)] = Number(v) || 0;
  }
  return withTenantId({
    baselineKunjunganHarian: baseline,
    seedTimestamp: meta.seedTimestamp,
    nomorUrutPesanan: Math.max(0, Math.floor(Number(meta.nomorUrutPesanan) || 0)),
    initializedAt: meta.initializedAt ?? new Date().toISOString(),
  });
}

function parseMeta(raw: Record<string, unknown> | undefined): WarkopMeta | null {
  if (!raw) return null;
  const fallback = createSeedState();
  const rawBaseline =
    raw.baselineKunjunganHarian && typeof raw.baselineKunjunganHarian === 'object'
      ? (raw.baselineKunjunganHarian as Record<string, unknown>)
      : null;

  const baseline: Record<number, number> = { ...fallback.baselineKunjunganHarian };
  if (rawBaseline) {
    for (const [k, v] of Object.entries(rawBaseline)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx <= 6) {
        baseline[idx] = Number(v) || 0;
      }
    }
  }

  return {
    baselineKunjunganHarian: baseline,
    seedTimestamp:
      typeof raw.seedTimestamp === 'string' && raw.seedTimestamp
        ? raw.seedTimestamp
        : fallback.seedTimestamp,
    nomorUrutPesanan:
      typeof raw.nomorUrutPesanan === 'number' && Number.isFinite(raw.nomorUrutPesanan)
        ? Math.max(0, Math.floor(raw.nomorUrutPesanan))
        : fallback.nomorUrutPesanan,
    initializedAt: typeof raw.initializedAt === 'string' ? raw.initializedAt : undefined,
  };
}

function parseSettings(raw: Record<string, unknown> | undefined): PengaturanWarkop | null {
  if (!raw) return null;
  const fallback = createSeedState().pengaturan;
  const partial = raw as Partial<PengaturanWarkop>;
  const merged: PengaturanWarkop = {
    ...fallback,
    ...partial,
    teksSambutan:
      typeof partial.teksSambutan === 'string' && partial.teksSambutan.trim()
        ? partial.teksSambutan.trim()
        : fallback.teksSambutan,
    nomorWhatsApp:
      typeof partial.nomorWhatsApp === 'string'
        ? partial.nomorWhatsApp.replace(/\D/g, '')
        : fallback.nomorWhatsApp,
    qrisImageUrl:
      typeof partial.qrisImageUrl === 'string'
        ? partial.qrisImageUrl.trim()
        : fallback.qrisImageUrl,
    reviewCardImageUrl:
      typeof partial.reviewCardImageUrl === 'string'
        ? partial.reviewCardImageUrl.trim()
        : fallback.reviewCardImageUrl,
    linkInstagram:
      typeof partial.linkInstagram === 'string'
        ? partial.linkInstagram.trim()
        : fallback.linkInstagram,
    linkTiktok:
      typeof partial.linkTiktok === 'string'
        ? partial.linkTiktok.trim()
        : fallback.linkTiktok,
    minOrderForStamp:
      typeof partial.minOrderForStamp === 'number' &&
      Number.isFinite(partial.minOrderForStamp) &&
      partial.minOrderForStamp >= 0
        ? Math.round(partial.minOrderForStamp)
        : fallback.minOrderForStamp,
    broadcastTemplate:
      partial.broadcastTemplate && typeof partial.broadcastTemplate === 'object'
        ? {
            judulPromo:
              typeof partial.broadcastTemplate.judulPromo === 'string'
                ? partial.broadcastTemplate.judulPromo
                : fallback.broadcastTemplate.judulPromo,
            isiPesan:
              typeof partial.broadcastTemplate.isiPesan === 'string'
                ? partial.broadcastTemplate.isiPesan
                : fallback.broadcastTemplate.isiPesan,
            tampilkanBanner: Boolean(partial.broadcastTemplate.tampilkanBanner),
            diperbaruiPada:
              typeof partial.broadcastTemplate.diperbaruiPada === 'string'
                ? partial.broadcastTemplate.diperbaruiPada
                : undefined,
          }
        : fallback.broadcastTemplate,
    daftarKasir:
      Array.isArray(partial.daftarKasir) && partial.daftarKasir.length > 0
        ? partial.daftarKasir.filter(
            (n): n is string => typeof n === 'string' && n.trim().length > 0
          )
        : fallback.daftarKasir,
    pinKasir:
      typeof partial.pinKasir === 'string' && partial.pinKasir.trim().length >= 4
        ? partial.pinKasir.trim()
        : fallback.pinKasir,
    pinOwner:
      typeof partial.pinOwner === 'string' && partial.pinOwner.trim().length >= 4
        ? partial.pinOwner.trim()
        : fallback.pinOwner,
    paperWidth:
      partial.paperWidth === '80mm' || partial.paperWidth === '58mm'
        ? partial.paperWidth
        : fallback.paperWidth ?? '58mm',
  };
  return migrateLegacySettings(merged, fallback).settings;
}

function parseMenu(id: string, raw: Record<string, unknown>): MenuItem {
  const m = raw as Partial<MenuItem>;
  const harga =
    typeof m.harga === 'number' && Number.isFinite(m.harga)
      ? Math.max(0, Math.round(m.harga))
      : 0;
  const hargaPromo =
    typeof m.hargaPromo === 'number' && Number.isFinite(m.hargaPromo) && m.hargaPromo > 0
      ? Math.round(m.hargaPromo)
      : undefined;
  return {
    id,
    nama: typeof m.nama === 'string' ? m.nama : 'Menu',
    kategori:
      m.kategori === 'minuman' || m.kategori === 'makanan' || m.kategori === 'cemilan'
        ? m.kategori
        : 'minuman',
    harga,
    hargaPromo,
    promoAktif: Boolean(m.promoAktif) && hargaPromo !== undefined && hargaPromo < harga,
    deskripsi: typeof m.deskripsi === 'string' ? m.deskripsi : '',
    tersedia: typeof m.tersedia === 'boolean' ? m.tersedia : true,
    favorit: Boolean(m.favorit),
    imageUrl: typeof m.imageUrl === 'string' && m.imageUrl ? m.imageUrl : undefined,
    motif: m.motif ?? 'kopi_es',
    diperbaruiPada:
      typeof m.diperbaruiPada === 'string' && m.diperbaruiPada
        ? m.diperbaruiPada
        : new Date().toISOString(),
  };
}

function parseCustomer(id: string, raw: Record<string, unknown>): Pelanggan {
  const p = raw as Partial<Pelanggan>;
  const now = new Date().toISOString();
  const siklusSaatIni =
    typeof p.siklusSaatIni === 'number' && Number.isFinite(p.siklusSaatIni) && p.siklusSaatIni >= 1
      ? Math.floor(p.siklusSaatIni)
      : undefined;
  const hadiahUtamaTersedia =
    typeof p.hadiahUtamaTersedia === 'number' &&
    Number.isFinite(p.hadiahUtamaTersedia) &&
    p.hadiahUtamaTersedia > 0
      ? Math.floor(p.hadiahUtamaTersedia)
      : undefined;
  return {
    id,
    nama: typeof p.nama === 'string' ? p.nama : 'Pelanggan',
    nomorHp: typeof p.nomorHp === 'string' ? p.nomorHp : '',
    stampSaatIni: typeof p.stampSaatIni === 'number' ? Math.max(0, p.stampSaatIni) : 0,
    siklusSaatIni,
    hadiahUtamaTersedia,
    bonusTengahDiklaimSiklusIni: Boolean(p.bonusTengahDiklaimSiklusIni),
    totalStampSeumurHidup:
      typeof p.totalStampSeumurHidup === 'number' ? Math.max(0, p.totalStampSeumurHidup) : 0,
    totalKunjungan: typeof p.totalKunjungan === 'number' ? Math.max(0, p.totalKunjungan) : 0,
    bonusTengahDiklaim:
      typeof p.bonusTengahDiklaim === 'number' ? Math.max(0, p.bonusTengahDiklaim) : 0,
    hadiahUtamaDiklaim:
      typeof p.hadiahUtamaDiklaim === 'number' ? Math.max(0, p.hadiahUtamaDiklaim) : 0,
    terakhirBerkunjung:
      typeof p.terakhirBerkunjung === 'string' && p.terakhirBerkunjung
        ? p.terakhirBerkunjung
        : now,
    terakhirDapatStamp:
      typeof p.terakhirDapatStamp === 'string' && p.terakhirDapatStamp
        ? p.terakhirDapatStamp
        : undefined,
    dibuatPada: typeof p.dibuatPada === 'string' && p.dibuatPada ? p.dibuatPada : now,
  };
}

function parseOrder(id: string, raw: Record<string, unknown>): Pesanan {
  const o = raw as Partial<Pesanan>;
  const now = new Date().toISOString();
  return {
    id,
    kodePesanan: typeof o.kodePesanan === 'string' ? o.kodePesanan : 'WRK-000',
    pelangganId: typeof o.pelangganId === 'string' && o.pelangganId ? o.pelangganId : undefined,
    namaPelanggan: typeof o.namaPelanggan === 'string' ? o.namaPelanggan : 'Pelanggan',
    nomorHp: typeof o.nomorHp === 'string' ? o.nomorHp : '',
    tipe: o.tipe === 'bungkus' ? 'bungkus' : 'meja',
    nomorMeja: typeof o.nomorMeja === 'string' ? o.nomorMeja : '',
    items: Array.isArray(o.items) ? o.items : [],
    catatanUmum: typeof o.catatanUmum === 'string' ? o.catatanUmum : '',
    totalBayar: typeof o.totalBayar === 'number' ? Math.max(0, o.totalBayar) : 0,
    status: o.status === 'selesai' || o.status === 'dibatalkan' ? o.status : 'menunggu',
    stampDiberikan: Boolean(o.stampDiberikan),
    metodePembayaran:
      o.metodePembayaran === 'qris' || o.metodePembayaran === 'kasir'
        ? o.metodePembayaran
        : undefined,
    tipePengantaran:
      o.tipePengantaran === 'kurir' || o.tipePengantaran === 'ambil_sendiri'
        ? o.tipePengantaran
        : undefined,
    ongkir:
      typeof o.ongkir === 'number' && Number.isFinite(o.ongkir) && o.ongkir > 0
        ? Math.round(o.ongkir)
        : undefined,
    alamatPengiriman:
      typeof o.alamatPengiriman === 'string' && o.alamatPengiriman.trim()
        ? o.alamatPengiriman.trim()
        : undefined,
    linkMapsPengiriman:
      typeof o.linkMapsPengiriman === 'string' && o.linkMapsPengiriman.trim()
        ? o.linkMapsPengiriman.trim()
        : undefined,
    buktiBayarUrl:
      typeof o.buktiBayarUrl === 'string' && o.buktiBayarUrl.trim()
        ? o.buktiBayarUrl.trim()
        : undefined,
    stampOverrideOwner: Boolean(o.stampOverrideOwner) ? true : undefined,
    namaKasir: typeof o.namaKasir === 'string' && o.namaKasir ? o.namaKasir : undefined,
    dibuatPada: typeof o.dibuatPada === 'string' && o.dibuatPada ? o.dibuatPada : now,
    diselesaikanPada:
      typeof o.diselesaikanPada === 'string' && o.diselesaikanPada
        ? o.diselesaikanPada
        : undefined,
  };
}

function parseLog(id: string, raw: Record<string, unknown>): LogStamp {
  const l = raw as Partial<LogStamp>;
  return {
    id,
    pelangganId: typeof l.pelangganId === 'string' ? l.pelangganId : '',
    namaPelanggan: typeof l.namaPelanggan === 'string' ? l.namaPelanggan : 'Pelanggan',
    tipe:
      l.tipe === 'tambah_pesanan' ||
      l.tipe === 'tambah_manual' ||
      l.tipe === 'koreksi_kurang' ||
      l.tipe === 'siklus_selesai' ||
      l.tipe === 'tukar_bonus_tengah' ||
      l.tipe === 'tukar_hadiah_utama'
        ? l.tipe
        : 'tambah_manual',
    perubahanStamp: typeof l.perubahanStamp === 'number' ? l.perubahanStamp : 0,
    stampSesudah: typeof l.stampSesudah === 'number' ? Math.max(0, l.stampSesudah) : 0,
    keterangan: typeof l.keterangan === 'string' ? l.keterangan : '',
    pesananKode: typeof l.pesananKode === 'string' && l.pesananKode ? l.pesananKode : undefined,
    namaKasir: typeof l.namaKasir === 'string' && l.namaKasir ? l.namaKasir : undefined,
    dibuatPada:
      typeof l.dibuatPada === 'string' && l.dibuatPada
        ? l.dibuatPada
        : new Date().toISOString(),
  };
}

async function commitChunked(
  tasks: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  for (let i = 0; i < tasks.length; i += BATCH_CHUNK_LIMIT) {
    const chunk = tasks.slice(i, i + BATCH_CHUNK_LIMIT);
    const batch = writeBatch(db);
    for (const fn of chunk) {
      fn(batch);
    }
    await batch.commit();
  }
}

async function writeFullStateToFirestore(state: WarkopState, clearExisting: boolean): Promise<void> {
  const tasks: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  if (clearExisting) {
    const colNames = [
      FIRESTORE_COLLECTIONS.menus,
      FIRESTORE_COLLECTIONS.customers,
      FIRESTORE_COLLECTIONS.orders,
      FIRESTORE_COLLECTIONS.stampLogs,
    ] as const;
    for (const colName of colNames) {
      const snap = await getDocs(tenantCollection(colName));
      snap.forEach((docSnap) => {
        tasks.push((batch) => batch.delete(docSnap.ref));
      });
    }
  }

  tasks.push((batch) =>
    batch.set(
      tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_MAIN_ID),
      withTenantId(state.pengaturan as unknown as Record<string, unknown>)
    )
  );
  tasks.push((batch) =>
    batch.set(
      tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_META_ID),
      serializeMeta({
        baselineKunjunganHarian: state.baselineKunjunganHarian,
        seedTimestamp: state.seedTimestamp,
        nomorUrutPesanan: state.nomorUrutPesanan,
        initializedAt: new Date().toISOString(),
      })
    )
  );

  for (const item of state.menu) {
    tasks.push((batch) =>
      batch.set(
        tenantDoc(FIRESTORE_COLLECTIONS.menus, item.id),
        withTenantId(item as unknown as Record<string, unknown>)
      )
    );
  }
  for (const customer of state.pelanggan) {
    tasks.push((batch) =>
      batch.set(
        tenantDoc(FIRESTORE_COLLECTIONS.customers, customer.id),
        withTenantId(customer as unknown as Record<string, unknown>)
      )
    );
  }
  for (const order of state.pesanan) {
    tasks.push((batch) =>
      batch.set(
        tenantDoc(FIRESTORE_COLLECTIONS.orders, order.id),
        withTenantId(order as unknown as Record<string, unknown>)
      )
    );
  }
  for (const log of state.logStamp) {
    tasks.push((batch) =>
      batch.set(
        tenantDoc(FIRESTORE_COLLECTIONS.stampLogs, log.id),
        withTenantId(log as unknown as Record<string, unknown>)
      )
    );
  }

  await commitChunked(tasks);
}

/** Menghapus hanya data operasional (customers, orders, stamp_logs) dan mereset statistik kunjungan, tanpa menyentuh menu & pengaturan. */
async function clearOperationalDataInFirestore(meta: WarkopMeta): Promise<void> {
  const tasks: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const colNames = [
    FIRESTORE_COLLECTIONS.customers,
    FIRESTORE_COLLECTIONS.orders,
    FIRESTORE_COLLECTIONS.stampLogs,
  ] as const;

  for (const colName of colNames) {
    const snap = await getDocs(tenantCollection(colName));
    snap.forEach((docSnap) => {
      tasks.push((batch) => batch.delete(docSnap.ref));
    });
  }

  tasks.push((batch) =>
    batch.set(
      tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_META_ID),
      serializeMeta({
        baselineKunjunganHarian: meta.baselineKunjunganHarian,
        seedTimestamp: meta.seedTimestamp,
        nomorUrutPesanan: 0,
        initializedAt: meta.initializedAt ?? new Date().toISOString(),
      })
    )
  );

  await commitChunked(tasks);
}

/**
 * Memastikan database Firestore baru terisi data awal sekali saja menggunakan
 * dokumen penanda `settings/meta.initializedAt`. Tidak pernah dipanggil di dalam `onSnapshot`.
 */
export async function bootstrapFirestoreIfEmpty(
  localState: WarkopState
): Promise<{ ok: true; seeded: boolean } | { ok: false; error: FriendlyFirestoreError }> {
  try {
    const [metaSnap, mainSnap, menuProbe, customerProbe, orderProbe] = await Promise.all([
      getDoc(tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_META_ID)),
      getDoc(tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_MAIN_ID)),
      getDocs(query(tenantCollection(FIRESTORE_COLLECTIONS.menus), limit(1))),
      getDocs(query(tenantCollection(FIRESTORE_COLLECTIONS.customers), limit(1))),
      getDocs(query(tenantCollection(FIRESTORE_COLLECTIONS.orders), limit(1))),
    ]);

    const hasRemoteData =
      metaSnap.exists() ||
      mainSnap.exists() ||
      !menuProbe.empty ||
      !customerProbe.empty ||
      !orderProbe.empty;

    if (hasRemoteData) {
      return { ok: true, seeded: false };
    }

    await writeFullStateToFirestore(localState, false);
    return { ok: true, seeded: true };
  } catch (error) {
    return {
      ok: false,
      error: reportFirestoreError(
        error,
        OperationType.GET,
        `tenants/${FIRESTORE_TENANT_ID}/settings/meta`
      ),
    };
  }
}

export async function fetchMenusSnapshot(): Promise<
  { ok: true; items: MenuItem[] } | { ok: false; error: FriendlyFirestoreError }
> {
  try {
    const snap = await getDocs(tenantCollection(FIRESTORE_COLLECTIONS.menus));
    const items = snap.docs
      .map((docSnap) => parseMenu(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    return { ok: true, items };
  } catch (error) {
    return {
      ok: false,
      error: reportFirestoreError(
        error,
        OperationType.LIST,
        `tenants/${FIRESTORE_TENANT_ID}/${FIRESTORE_COLLECTIONS.menus}`
      ),
    };
  }
}

export async function executeSyncOperation(op: SyncOperation): Promise<void> {
  try {
    switch (op.kind) {
      case 'save_settings': {
        await setDoc(
          tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_MAIN_ID),
          withTenantId(op.settings as unknown as Record<string, unknown>),
          { merge: true }
        );
        return;
      }
      case 'patch_settings': {
        await setDoc(
          tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_MAIN_ID),
          withTenantId(op.patch as unknown as Record<string, unknown>),
          { merge: true }
        );
        return;
      }
      case 'upsert_menu': {
        await setDoc(
          tenantDoc(FIRESTORE_COLLECTIONS.menus, op.item.id),
          withTenantId(op.item as unknown as Record<string, unknown>)
        );
        return;
      }
      case 'upsert_menus_batch': {
        const tasks = op.items.map((item) => {
          return (batch: ReturnType<typeof writeBatch>) => {
            batch.set(
              tenantDoc(FIRESTORE_COLLECTIONS.menus, item.id),
              withTenantId(item as unknown as Record<string, unknown>),
              { merge: true }
            );
          };
        });
        await commitChunked(tasks);
        return;
      }
      case 'delete_menu': {
        await deleteDoc(tenantDoc(FIRESTORE_COLLECTIONS.menus, op.id));
        return;
      }
      case 'create_order': {
        const batch = writeBatch(db);
        batch.set(
          tenantDoc(FIRESTORE_COLLECTIONS.orders, op.order.id),
          withTenantId(op.order as unknown as Record<string, unknown>)
        );
        batch.set(
          tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_META_ID),
          serializeMeta(op.meta),
          { merge: true }
        );
        await batch.commit();
        return;
      }
      case 'upsert_order': {
        await setDoc(
          tenantDoc(FIRESTORE_COLLECTIONS.orders, op.order.id),
          withTenantId(op.order as unknown as Record<string, unknown>)
        );
        return;
      }
      case 'confirm_order': {
        const batch = writeBatch(db);
        batch.set(
          tenantDoc(FIRESTORE_COLLECTIONS.orders, op.order.id),
          withTenantId(op.order as unknown as Record<string, unknown>)
        );
        if (op.customer) {
          batch.set(
            tenantDoc(FIRESTORE_COLLECTIONS.customers, op.customer.id),
            withTenantId(op.customer as unknown as Record<string, unknown>)
          );
        }
        if (op.log) {
          batch.set(
            tenantDoc(FIRESTORE_COLLECTIONS.stampLogs, op.log.id),
            withTenantId(op.log as unknown as Record<string, unknown>)
          );
        }
        if (op.extraLogs) {
          for (const extra of op.extraLogs) {
            batch.set(
              tenantDoc(FIRESTORE_COLLECTIONS.stampLogs, extra.id),
              withTenantId(extra as unknown as Record<string, unknown>)
            );
          }
        }
        await batch.commit();
        return;
      }
      case 'upsert_customer_with_log': {
        const batch = writeBatch(db);
        batch.set(
          tenantDoc(FIRESTORE_COLLECTIONS.customers, op.customer.id),
          withTenantId(op.customer as unknown as Record<string, unknown>)
        );
        if (op.log) {
          batch.set(
            tenantDoc(FIRESTORE_COLLECTIONS.stampLogs, op.log.id),
            withTenantId(op.log as unknown as Record<string, unknown>)
          );
        }
        if (op.extraLogs) {
          for (const extra of op.extraLogs) {
            batch.set(
              tenantDoc(FIRESTORE_COLLECTIONS.stampLogs, extra.id),
              withTenantId(extra as unknown as Record<string, unknown>)
            );
          }
        }
        await batch.commit();
        return;
      }
      case 'clear_operational': {
        await clearOperationalDataInFirestore(op.meta);
        return;
      }
      case 'reset_all': {
        await writeFullStateToFirestore(op.state, true);
        return;
      }
    }
  } catch (error) {
    const prefix = `tenants/${FIRESTORE_TENANT_ID}`;
    const path =
      op.kind === 'save_settings'
        ? `${prefix}/settings/main`
        : op.kind === 'upsert_menu'
        ? `${prefix}/menus/${op.item.id}`
        : op.kind === 'delete_menu'
        ? `${prefix}/menus/${op.id}`
        : op.kind === 'create_order' || op.kind === 'upsert_order' || op.kind === 'confirm_order'
        ? `${prefix}/orders/${op.order.id}`
        : op.kind === 'upsert_customer_with_log'
        ? `${prefix}/customers/${op.customer.id}`
        : op.kind === 'clear_operational'
        ? `${prefix}/settings/meta`
        : `${prefix}/reset_all`;
    const operationType = op.kind === 'delete_menu' ? OperationType.DELETE : OperationType.WRITE;
    throw reportFirestoreError(error, operationType, path);
  }
}

export interface RemotePatch {
  pengaturan?: PengaturanWarkop;
  meta?: WarkopMeta;
  menu?: MenuItem[];
  pelanggan?: Pelanggan[];
  pesanan?: Pesanan[];
  logStamp?: LogStamp[];
}

export interface SubscribeCallbacks {
  onPatch: (patch: RemotePatch, source: keyof RemotePatch) => void;
  onError: (error: FriendlyFirestoreError) => void;
}

/**
 * Berlangganan pembaruan real-time dari seluruh koleksi TAKE IT LAB dengan batas query.
 * Tidak pernah menulis balik ke Firestore di dalam callback `onSnapshot`.
 */
export function subscribeToWarkopFirestore(callbacks: SubscribeCallbacks): Unsubscribe {
  const unsubscribers: Unsubscribe[] = [];
  const prefix = `tenants/${FIRESTORE_TENANT_ID}`;

  unsubscribers.push(
    onSnapshot(
      tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_MAIN_ID),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = parseSettings(snap.data() as Record<string, unknown>);
        if (parsed) callbacks.onPatch({ pengaturan: parsed }, 'pengaturan');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.GET, `${prefix}/settings/main`));
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      tenantDoc(FIRESTORE_COLLECTIONS.settings, SETTINGS_META_ID),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = parseMeta(snap.data() as Record<string, unknown>);
        if (parsed) callbacks.onPatch({ meta: parsed }, 'meta');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.GET, `${prefix}/settings/meta`));
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      query(tenantCollection(FIRESTORE_COLLECTIONS.menus), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((d) => parseMenu(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        callbacks.onPatch({ menu: list }, 'menu');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.LIST, `${prefix}/menus`));
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      query(
        tenantCollection(FIRESTORE_COLLECTIONS.customers),
        orderBy('terakhirBerkunjung', 'desc'),
        limit(500)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => parseCustomer(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.terakhirBerkunjung.localeCompare(a.terakhirBerkunjung));
        callbacks.onPatch({ pelanggan: list }, 'pelanggan');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.LIST, `${prefix}/customers`));
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      query(
        tenantCollection(FIRESTORE_COLLECTIONS.orders),
        orderBy('dibuatPada', 'desc'),
        limit(400)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => parseOrder(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.dibuatPada.localeCompare(a.dibuatPada));
        callbacks.onPatch({ pesanan: list }, 'pesanan');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.LIST, `${prefix}/orders`));
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      query(
        tenantCollection(FIRESTORE_COLLECTIONS.stampLogs),
        orderBy('dibuatPada', 'desc'),
        limit(600)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => parseLog(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.dibuatPada.localeCompare(a.dibuatPada));
        callbacks.onPatch({ logStamp: list }, 'logStamp');
      },
      (error) => {
        callbacks.onError(reportFirestoreError(error, OperationType.LIST, `${prefix}/stamp_logs`));
      }
    )
  );

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

export function createSyncOpId(): string {
  return createId('op');
}

export function loadPendingOps(): SyncOperation[] {
  try {
    const raw = window.localStorage.getItem(PENDING_OPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncOperation[]) : [];
  } catch {
    return [];
  }
}

export function savePendingOps(ops: SyncOperation[]): void {
  try {
    if (ops.length === 0) {
      window.localStorage.removeItem(PENDING_OPS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PENDING_OPS_STORAGE_KEY, JSON.stringify(ops));
    }
  } catch {
    // Tetap pertahankan antrean di memori bila kuota localStorage penuh.
  }
}

export function enqueueCoalescedOp(
  queue: SyncOperation[],
  nextOp: SyncOperation
): SyncOperation[] {
  if (nextOp.kind === 'reset_all') {
    return [nextOp];
  }
  if (nextOp.kind === 'clear_operational') {
    return [
      ...queue.filter(
        (op) =>
          op.kind === 'save_settings' ||
          op.kind === 'upsert_menu' ||
          op.kind === 'delete_menu'
      ),
      nextOp,
    ];
  }
  if (nextOp.kind === 'save_settings') {
    return [...queue.filter((op) => op.kind !== 'save_settings'), nextOp];
  }
  return [...queue, nextOp];
}

function upsertById<T extends { id: string }>(list: T[], item: T, prepend = false): T[] {
  const idx = list.findIndex((entry) => entry.id === item.id);
  if (idx >= 0) {
    const copy = [...list];
    copy[idx] = item;
    return copy;
  }
  return prepend ? [item, ...list] : [...list, item];
}

/**
 * Melapisi perubahan lokal yang belum terkirim ke atas snapshot Firestore terbaru
 * agar data yang baru dibuat pengguna tidak sempat berkedip hilang saat sinkronisasi.
 */
export function applyPendingOpsToState(
  base: WarkopState,
  pending: SyncOperation[]
): WarkopState {
  if (pending.length === 0) return base;

  let next = base;
  for (const op of pending) {
    switch (op.kind) {
      case 'clear_operational':
        next = {
          ...next,
          pelanggan: [],
          pesanan: [],
          logStamp: [],
          baselineKunjunganHarian: op.meta.baselineKunjunganHarian,
          seedTimestamp: op.meta.seedTimestamp,
          nomorUrutPesanan: 0,
        };
        break;
      case 'reset_all':
        next = op.state;
        break;
      case 'save_settings':
        next = { ...next, pengaturan: op.settings };
        break;
      case 'patch_settings':
        next = { ...next, pengaturan: { ...next.pengaturan, ...op.patch } };
        break;
      case 'upsert_menu':
        next = { ...next, menu: upsertById(next.menu, op.item) };
        break;
      case 'upsert_menus_batch': {
        let nextMenu = next.menu;
        for (const item of op.items) {
          nextMenu = upsertById(nextMenu, item);
        }
        next = { ...next, menu: nextMenu };
        break;
      }
      case 'delete_menu':
        next = { ...next, menu: next.menu.filter((m) => m.id !== op.id) };
        break;
      case 'create_order':
        next = {
          ...next,
          pesanan: upsertById(next.pesanan, op.order, true),
          nomorUrutPesanan: Math.max(next.nomorUrutPesanan, op.meta.nomorUrutPesanan),
        };
        break;
      case 'upsert_order':
        next = { ...next, pesanan: upsertById(next.pesanan, op.order, true) };
        break;
      case 'confirm_order': {
        let nextLogs = op.log ? upsertById(next.logStamp, op.log, true) : next.logStamp;
        if (op.extraLogs) {
          for (const extra of op.extraLogs) {
            nextLogs = upsertById(nextLogs, extra, true);
          }
        }
        next = {
          ...next,
          pesanan: upsertById(next.pesanan, op.order, true),
          pelanggan: op.customer
            ? upsertById(next.pelanggan, op.customer, true)
            : next.pelanggan,
          logStamp: nextLogs,
        };
        break;
      }
      case 'upsert_customer_with_log': {
        let nextLogs = op.log ? upsertById(next.logStamp, op.log, true) : next.logStamp;
        if (op.extraLogs) {
          for (const extra of op.extraLogs) {
            nextLogs = upsertById(nextLogs, extra, true);
          }
        }
        next = {
          ...next,
          pelanggan: upsertById(next.pelanggan, op.customer, true),
          logStamp: nextLogs,
        };
        break;
      }
    }
  }
  return next;
}
