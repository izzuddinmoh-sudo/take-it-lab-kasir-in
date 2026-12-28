import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyPendingOpsToState,
  bootstrapFirestoreIfEmpty,
  createSyncOpId,
  enqueueCoalescedOp,
  executeSyncOperation,
  isMenuDocWithinLimit,
  isOrderDocWithinLimit,
  isSettingsDocWithinLimit,
  loadPendingOps,
  PENDING_OPS_STORAGE_KEY,
  savePendingOps,
  subscribeToWarkopFirestore,
  type SyncOperation,
  type WarkopMeta,
} from '../data/firestoreService';
import { localWarkopRepository } from '../data/repository';
import {
  buildFirestoreErrorInfo,
  classifyFirestoreError,
  FIREBASE_PROJECT_ID,
  OperationType,
  testFirestoreConnection,
  type FriendlyFirestoreError,
  type SyncErrorKind,
} from '../lib/firebase';
import {
  ONGKIR_KURIR_KOTA,
  type ItemPesanan,
  type LogStamp,
  type MenuItem,
  type MetodePembayaran,
  type Pelanggan,
  type PengaturanWarkop,
  type Pesanan,
  type TipePengantaran,
  type TipePesanan,
  type WarkopState,
} from '../types/warkop';
import { isSafeImageSrc } from '../utils/image';
import {
  createId,
  getActiveCycleNumber,
  getOrderProductSubtotal,
  getRewardStatus,
  getSafeExternalUrl,
  getTodayStampInfo,
  getUnclaimedMainRewards,
  isEligibleForStamp,
  isHariIni,
  normalizePhoneDigits,
} from '../utils/loyalty';

export interface CreateOrderInput {
  pelangganId?: string;
  namaPelanggan: string;
  nomorHp: string;
  tipe: TipePesanan;
  nomorMeja: string;
  items: ItemPesanan[];
  catatanUmum: string;
  metodePembayaran: MetodePembayaran;
  tipePengantaran?: TipePengantaran;
  alamatPengiriman?: string;
  linkMapsPengiriman?: string;
  buktiBayarUrl?: string;
}

export interface ConfirmOrderOptions {
  namaKasir?: string;
  /** Nomor HP/WA yang dilengkapi kasir sebelum konfirmasi bayar. */
  nomorHp?: string;
  /** ID unik internal pelanggan yang ditautkan kasir. */
  pelangganId?: string;
  /** Setel false untuk mengonfirmasi bayar tanpa memberikan stamp. */
  grantStamp?: boolean;
  /** Izinkan pemberian stamp walau subtotal produk di bawah minimal (khusus override PIN Owner). */
  ownerOverride?: boolean;
}

export interface ConfirmOrderResult {
  pesanan: Pesanan;
  pelanggan: Pelanggan | null;
  stampAdded: boolean;
  stampSkippedReason?: 'no_phone' | 'below_minimum' | 'daily_limit' | 'manual_skip';
  isNewCustomer: boolean;
  unlockedReward: 'utama' | 'bonus' | null;
  /** Nomor siklus yang baru saja selesai apabila slot stamp penuh dan otomatis diulang. */
  completedCycle?: number;
  /** Nomor siklus baru yang langsung aktif setelah reset otomatis. */
  newCycle?: number;
}

export interface SyncNotice {
  kind: SyncErrorKind;
  message: string;
}

function isFriendlyFirestoreError(value: unknown): value is FriendlyFirestoreError {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    'kind' in (value as Record<string, unknown>) &&
    'message' in (value as Record<string, unknown>) &&
    'info' in (value as Record<string, unknown>)
  );
}

function makeOfflineNotice(): FriendlyFirestoreError {
  return {
    kind: 'offline',
    message:
      'Koneksi ke Cloud Firestore sedang terganggu. Data tetap tersimpan di perangkat ini dan akan dikirim otomatis saat kembali online.',
    info: buildFirestoreErrorInfo(
      new Error('The client is offline.'),
      OperationType.GET,
      `${FIREBASE_PROJECT_ID}/connection`
    ),
  };
}

function extractOrderNumber(kodePesanan: string): number {
  const match = /^WRK-(\d+)$/i.exec(kodePesanan.trim());
  return match ? Number(match[1]) || 0 : 0;
}

/**
 * Terapkan penambahan 1 stamp dengan siklus otomatis berulang:
 * ketika slot penuh (>= targetStamp), sistem mencatat hadiah utama siap klaim,
 * menaikkan nomor siklus aktif, lalu mengulang kartu stamp dari 0 (atau sisa modulo)
 * sambil menjaga totalStampSeumurHidup tetap utuh.
 */
function applyPositiveStampWithCycle(
  base: Pelanggan,
  pengaturan: PengaturanWarkop,
  addCount: number,
  nowIso: string,
  cashier?: string,
  pesananKode?: string
): {
  customer: Pelanggan;
  completedCycle?: number;
  newCycle: number;
  cycleLog?: LogStamp;
} {
  const target = Math.max(1, pengaturan.targetStamp);
  const currentCycle = getActiveCycleNumber(base);
  const currentUnclaimed = getUnclaimedMainRewards(base);
  const rawNext = base.stampSaatIni + addCount;

  if (rawNext >= target) {
    const completedCount = Math.floor(rawNext / target);
    const remainder = rawNext % target;
    const nextCycle = currentCycle + completedCount;
    const nextUnclaimed = currentUnclaimed + completedCount;
    const customer: Pelanggan = {
      ...base,
      stampSaatIni: remainder,
      siklusSaatIni: nextCycle,
      hadiahUtamaTersedia: nextUnclaimed,
      bonusTengahDiklaimSiklusIni: false,
    };
    const logTime = new Date(Date.parse(nowIso) + 1).toISOString();
    const cycleLog: LogStamp = {
      id: createId('log'),
      pelangganId: customer.id,
      namaPelanggan: customer.nama,
      tipe: 'siklus_selesai',
      perubahanStamp: 0,
      stampSesudah: remainder,
      keterangan: `Siklus #${currentCycle} selesai (${target}/${target}). Hadiah utama siap diklaim: ${pengaturan.namaHadiahUtama}. Kartu otomatis diulang ke ${remainder}/${target} (Siklus #${nextCycle}).`,
      pesananKode,
      namaKasir: cashier,
      dibuatPada: logTime,
    };
    return { customer, completedCycle: currentCycle, newCycle: nextCycle, cycleLog };
  }

  return {
    customer: {
      ...base,
      stampSaatIni: rawNext,
      siklusSaatIni: currentCycle,
      hadiahUtamaTersedia: currentUnclaimed > 0 ? currentUnclaimed : undefined,
    },
    newCycle: currentCycle,
  };
}

export function useWarkopStore() {
  const initialPendingRef = useRef<SyncOperation[] | null>(null);
  if (initialPendingRef.current === null) {
    initialPendingRef.current = loadPendingOps();
  }

  const [state, setState] = useState<WarkopState>(() => {
    const cached = localWarkopRepository.load();
    return applyPendingOpsToState(cached, initialPendingRef.current ?? []);
  });

  const stateRef = useRef<WarkopState>(state);
  stateRef.current = state;

  const remoteStateRef = useRef<WarkopState>(state);
  const pendingOpsRef = useRef<SyncOperation[]>(initialPendingRef.current);
  const flushingRef = useRef(false);
  const isSubscribedRef = useRef(false);
  const mountedRef = useRef(true);
  const dismissedErrorKeyRef = useRef<string | null>(null);
  const syncNoticeRef = useRef<SyncNotice | null>(null);
  const retryRequestedRef = useRef(false);

  const [pendingCount, setPendingCount] = useState<number>(initialPendingRef.current.length);
  const [syncNotice, setSyncNotice] = useState<SyncNotice | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isOrdersHydrated, setIsOrdersHydrated] = useState(false);
  const [syncEpoch, setSyncEpoch] = useState(0);

  syncNoticeRef.current = syncNotice;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showSyncError = useCallback((error: FriendlyFirestoreError, force: boolean) => {
    if (!mountedRef.current) return;
    const key = `${error.kind}:${error.message}`;
    if (!force && dismissedErrorKeyRef.current === key) {
      return;
    }
    if (force) {
      dismissedErrorKeyRef.current = null;
    }
    setSyncNotice((prev) => {
      if (prev && prev.kind === error.kind && prev.message === error.message) {
        return prev;
      }
      const next: SyncNotice = { kind: error.kind, message: error.message };
      syncNoticeRef.current = next;
      return next;
    });
  }, []);

  const clearSyncNotice = useCallback(() => {
    if (!mountedRef.current) return;
    dismissedErrorKeyRef.current = null;
    syncNoticeRef.current = null;
    setSyncNotice(null);
  }, []);

  const dismissSyncNotice = useCallback(() => {
    const current = syncNoticeRef.current;
    dismissedErrorKeyRef.current = current ? `${current.kind}:${current.message}` : null;
    syncNoticeRef.current = null;
    setSyncNotice(null);
  }, []);

  const flushPendingOps = useCallback(
    async (forceShowError = false): Promise<boolean> => {
      if (flushingRef.current) return pendingOpsRef.current.length === 0;
      flushingRef.current = true;
      let hadError = false;

      try {
        while (pendingOpsRef.current.length > 0 && mountedRef.current) {
          const head = pendingOpsRef.current[0];
          try {
            await executeSyncOperation(head);
            if (!mountedRef.current) break;

            const stillPresent = pendingOpsRef.current.some((op) => op.opId === head.opId);
            if (stillPresent) {
              remoteStateRef.current = applyPendingOpsToState(remoteStateRef.current, [head]);
              const nextQueue = pendingOpsRef.current.filter((op) => op.opId !== head.opId);
              pendingOpsRef.current = nextQueue;
              savePendingOps(nextQueue);
              setPendingCount(nextQueue.length);
            }
          } catch (err) {
            hadError = true;
            const friendly = isFriendlyFirestoreError(err)
              ? err
              : classifyFirestoreError(err, OperationType.WRITE, 'sync');

            if (friendly.kind === 'payload') {
              // Hapus satu operasi yang melebihi batas ukuran agar tidak menghambat pesanan berikutnya.
              const nextQueue = pendingOpsRef.current.filter((op) => op.opId !== head.opId);
              pendingOpsRef.current = nextQueue;
              savePendingOps(nextQueue);
              if (mountedRef.current) {
                setPendingCount(nextQueue.length);
              }
              showSyncError(friendly, true);
              continue;
            }

            showSyncError(friendly, forceShowError);
            break;
          }
        }

        if (!hadError && pendingOpsRef.current.length === 0 && mountedRef.current) {
          const current = syncNoticeRef.current;
          if (!current || current.kind !== 'payload') {
            clearSyncNotice();
          }
        }
        return !hadError;
      } finally {
        flushingRef.current = false;
      }
    },
    [clearSyncNotice, showSyncError]
  );

  const enqueueOp = useCallback(
    (op: SyncOperation) => {
      const nextQueue = enqueueCoalescedOp(pendingOpsRef.current, op);
      pendingOpsRef.current = nextQueue;
      savePendingOps(nextQueue);
      setPendingCount(nextQueue.length);
      void flushPendingOps(true);
    },
    [flushPendingOps]
  );

  // Inisialisasi koneksi, seed sekali bila database kosong, dan pasang listener real-time Firestore.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    isSubscribedRef.current = false;

    const finishRetry = () => {
      if (retryRequestedRef.current && mountedRef.current) {
        retryRequestedRef.current = false;
        setIsRetrying(false);
      }
    };

    const startSync = async () => {
      const probe = await testFirestoreConnection();
      if (cancelled || !mountedRef.current) return;

      if (probe.offline) {
        setIsOrdersHydrated(true);
        showSyncError(makeOfflineNotice(), retryRequestedRef.current);
        finishRetry();
        return;
      }

      const bootstrap = await bootstrapFirestoreIfEmpty(stateRef.current);
      if (cancelled || !mountedRef.current) return;

      if (!bootstrap.ok) {
        setIsOrdersHydrated(true);
        showSyncError(bootstrap.error, retryRequestedRef.current);
        finishRetry();
        return;
      }

      isSubscribedRef.current = true;
      unsubscribe = subscribeToWarkopFirestore({
        onPatch: (patch, source) => {
          if (cancelled || !mountedRef.current) return;

          const base = remoteStateRef.current;
          const nextRemote: WarkopState = {
            ...base,
            pengaturan: patch.pengaturan ?? base.pengaturan,
            baselineKunjunganHarian:
              patch.meta?.baselineKunjunganHarian ?? base.baselineKunjunganHarian,
            seedTimestamp: patch.meta?.seedTimestamp ?? base.seedTimestamp,
            nomorUrutPesanan:
              patch.meta !== undefined
                ? Math.max(base.nomorUrutPesanan, patch.meta.nomorUrutPesanan)
                : base.nomorUrutPesanan,
            menu: patch.menu ?? base.menu,
            pelanggan: patch.pelanggan ?? base.pelanggan,
            pesanan: patch.pesanan ?? base.pesanan,
            logStamp: patch.logStamp ?? base.logStamp,
          };

          remoteStateRef.current = nextRemote;
          const merged = applyPendingOpsToState(nextRemote, pendingOpsRef.current);
          localWarkopRepository.save(merged);
          stateRef.current = merged;
          setState(merged);

          if (source === 'pesanan') {
            setIsOrdersHydrated(true);
          }

          if (pendingOpsRef.current.length === 0) {
            const current = syncNoticeRef.current;
            if (current && (current.kind === 'offline' || current.kind === 'permission')) {
              clearSyncNotice();
            }
          }
        },
        onError: (error) => {
          if (cancelled || !mountedRef.current) return;
          if (error.info.path === 'orders') {
            setIsOrdersHydrated(true);
          }
          showSyncError(error, false);
        },
      });

      if (pendingOpsRef.current.length > 0) {
        await flushPendingOps(retryRequestedRef.current);
      } else if (syncNoticeRef.current && syncNoticeRef.current.kind !== 'payload') {
        clearSyncNotice();
      }

      finishRetry();
    };

    void startSync();

    return () => {
      cancelled = true;
      isSubscribedRef.current = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [syncEpoch, clearSyncNotice, flushPendingOps, showSyncError]);

  // Otomatis sambungkan ulang & kirim antrean tertunda saat koneksi internet kembali aktif.
  useEffect(() => {
    const handleOnline = () => {
      if (!isSubscribedRef.current) {
        setSyncEpoch((prev) => prev + 1);
      } else if (pendingOpsRef.current.length > 0) {
        void flushPendingOps(false);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [flushPendingOps]);

  const retrySync = useCallback(async () => {
    dismissedErrorKeyRef.current = null;
    if (isRetrying) return;
    setIsRetrying(true);

    if (!isSubscribedRef.current) {
      retryRequestedRef.current = true;
      setSyncEpoch((prev) => prev + 1);
      return;
    }

    const probe = await testFirestoreConnection();
    if (!mountedRef.current) return;
    if (probe.offline) {
      showSyncError(makeOfflineNotice(), true);
      setIsRetrying(false);
      return;
    }

    if (pendingOpsRef.current.length > 0) {
      await flushPendingOps(true);
      if (mountedRef.current) setIsRetrying(false);
      return;
    }

    if (syncNoticeRef.current?.kind === 'permission') {
      retryRequestedRef.current = true;
      setSyncEpoch((prev) => prev + 1);
      return;
    }

    clearSyncNotice();
    if (mountedRef.current) setIsRetrying(false);
  }, [clearSyncNotice, flushPendingOps, isRetrying, showSyncError]);

  const updateState = useCallback(
    (updater: (prev: WarkopState) => WarkopState, abortOnQuota = false): boolean => {
      const next = updater(stateRef.current);
      if (next === stateRef.current) return true;
      const result = localWarkopRepository.save(next);
      if (!result.ok && result.quotaExceeded && abortOnQuota) {
        return false;
      }
      stateRef.current = next;
      setState(next);
      return true;
    },
    []
  );

  // Sinkronkan perubahan jika Customer & Kasir dibuka pada dua tab browser sekaligus.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PENDING_OPS_STORAGE_KEY) {
        const reloaded = loadPendingOps();
        pendingOpsRef.current = reloaded;
        setPendingCount(reloaded.length);
        return;
      }
      if (event.key === localWarkopRepository.storageKey && event.newValue) {
        const loaded = localWarkopRepository.load();
        const merged = applyPendingOpsToState(loaded, pendingOpsRef.current);
        stateRef.current = merged;
        setState(merged);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const createOrder = useCallback(
    (input: CreateOrderInput): Pesanan | null => {
      const now = new Date().toISOString();
      const digits = normalizePhoneDigits(input.nomorHp);
      const validPhone = digits.length >= 8 ? digits : '';
      const itemsSubtotal = input.items.reduce(
        (sum, item) => sum + item.hargaSatuan * item.jumlah,
        0
      );
      const tipePengantaran: TipePengantaran | undefined =
        input.tipe === 'bungkus'
          ? input.tipePengantaran === 'kurir'
            ? 'kurir'
            : 'ambil_sendiri'
          : undefined;
      const isKurir = tipePengantaran === 'kurir';
      const ongkir = isKurir ? ONGKIR_KURIR_KOTA : 0;
      const totalBayar = itemsSubtotal + ongkir;
      const trimmedAddress = isKurir ? input.alamatPengiriman?.trim() || undefined : undefined;
      const safeMapsLink = isKurir
        ? getSafeExternalUrl(input.linkMapsPengiriman) ?? undefined
        : undefined;
      const safeProofUrl =
        input.metodePembayaran === 'qris' && isSafeImageSrc(input.buktiBayarUrl)
          ? input.buktiBayarUrl.trim()
          : undefined;

      const probeOrder: Pesanan = {
        id: 'probe',
        kodePesanan: 'WRK-9999',
        namaPelanggan: input.namaPelanggan.trim(),
        nomorHp: validPhone,
        tipe: input.tipe,
        nomorMeja: input.tipe === 'meja' ? input.nomorMeja.trim() || '01' : '',
        items: input.items,
        catatanUmum: input.catatanUmum.trim(),
        totalBayar,
        status: 'menunggu',
        stampDiberikan: false,
        metodePembayaran: input.metodePembayaran,
        tipePengantaran,
        ongkir: ongkir > 0 ? ongkir : undefined,
        alamatPengiriman: trimmedAddress,
        linkMapsPengiriman: safeMapsLink,
        buktiBayarUrl: safeProofUrl,
        dibuatPada: now,
      };
      if (!isOrderDocWithinLimit(probeOrder)) {
        showSyncError(
          {
            kind: 'payload',
            message:
              'Ukuran gambar bukti pembayaran terlalu besar untuk disimpan. Silakan pilih gambar yang lebih ringan.',
            info: buildFirestoreErrorInfo(
              new Error('Order document exceeds maximum allowed size.'),
              OperationType.WRITE,
              'orders/new'
            ),
          },
          true
        );
        return null;
      }

      let createdOrder!: Pesanan;
      let nextMeta!: WarkopMeta;

      updateState((prev) => {
        const maxOrderNum = prev.pesanan.reduce(
          (max, o) => Math.max(max, extractOrderNumber(o.kodePesanan)),
          prev.nomorUrutPesanan
        );
        const nextNum = maxOrderNum + 1;
        const kodePesanan = `WRK-${String(nextNum).padStart(3, '0')}`;

        let existing: Pelanggan | undefined;
        if (input.pelangganId) {
          const byId = prev.pelanggan.find((p) => p.id === input.pelangganId);
          if (byId && (!validPhone || normalizePhoneDigits(byId.nomorHp) === validPhone)) {
            existing = byId;
          }
        }
        if (!existing && validPhone) {
          existing = prev.pelanggan.find(
            (p) => normalizePhoneDigits(p.nomorHp) === validPhone
          );
        }

        createdOrder = {
          id: createId('ord'),
          kodePesanan,
          pelangganId: existing?.id,
          namaPelanggan: input.namaPelanggan.trim(),
          nomorHp: existing?.nomorHp ? normalizePhoneDigits(existing.nomorHp) : validPhone,
          tipe: input.tipe,
          nomorMeja: input.tipe === 'meja' ? input.nomorMeja.trim() || '01' : '',
          items: input.items,
          catatanUmum: input.catatanUmum.trim(),
          totalBayar,
          status: 'menunggu',
          stampDiberikan: false,
          metodePembayaran: input.metodePembayaran,
          tipePengantaran,
          ongkir: ongkir > 0 ? ongkir : undefined,
          alamatPengiriman: trimmedAddress,
          linkMapsPengiriman: safeMapsLink,
          buktiBayarUrl: safeProofUrl,
          dibuatPada: now,
        };

        nextMeta = {
          baselineKunjunganHarian: prev.baselineKunjunganHarian,
          seedTimestamp: prev.seedTimestamp,
          nomorUrutPesanan: nextNum,
        };

        return {
          ...prev,
          pesanan: [createdOrder, ...prev.pesanan],
          nomorUrutPesanan: nextNum,
        };
      });

      enqueueOp({
        opId: createSyncOpId(),
        kind: 'create_order',
        order: createdOrder,
        meta: nextMeta,
      });

      return createdOrder;
    },
    [enqueueOp, showSyncError, updateState]
  );

  const attachCustomerToOrder = useCallback(
    (
      orderId: string,
      payload: { pelangganId?: string | null; nomorHp?: string }
    ): Pesanan | null => {
      let updated: Pesanan | null = null;
      let didChange = false;

      updateState((prev) => {
        const order = prev.pesanan.find((o) => o.id === orderId);
        if (!order || order.status !== 'menunggu') return prev;

        let nextPelangganId: string | undefined;
        let nextNomorHp = '';

        if (payload.pelangganId) {
          const linked = prev.pelanggan.find((p) => p.id === payload.pelangganId);
          if (linked) {
            nextPelangganId = linked.id;
            nextNomorHp = normalizePhoneDigits(linked.nomorHp);
          }
        } else if (payload.nomorHp !== undefined) {
          const digits = normalizePhoneDigits(payload.nomorHp);
          if (digits.length >= 8) {
            const matched = prev.pelanggan.find(
              (p) => normalizePhoneDigits(p.nomorHp) === digits
            );
            nextPelangganId = matched?.id;
            nextNomorHp = matched ? normalizePhoneDigits(matched.nomorHp) : digits;
          } else {
            nextPelangganId = undefined;
            nextNomorHp = '';
          }
        }

        if (order.pelangganId === nextPelangganId && order.nomorHp === nextNomorHp) {
          updated = order;
          return prev;
        }

        didChange = true;
        updated = {
          ...order,
          pelangganId: nextPelangganId,
          nomorHp: nextNomorHp,
        };

        return {
          ...prev,
          pesanan: prev.pesanan.map((o) => (o.id === orderId ? updated! : o)),
        };
      });

      if (didChange && updated) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_order',
          order: updated,
        });
      }

      return updated;
    },
    [enqueueOp, updateState]
  );

  const confirmOrderAndAddStamp = useCallback(
    (orderId: string, options?: ConfirmOrderOptions): ConfirmOrderResult | null => {
      const now = new Date().toISOString();
      const cashier = options?.namaKasir?.trim() || undefined;
      let result: ConfirmOrderResult | null = null;
      let confirmedOrder: Pesanan | null = null;
      let confirmedCustomer: Pelanggan | undefined;
      let confirmedLog: LogStamp | undefined;
      let extraLogs: LogStamp[] | undefined;

      updateState((prev) => {
        const order = prev.pesanan.find((o) => o.id === orderId);
        if (!order || order.status !== 'menunggu') return prev;

        const hasOverridePhone = options?.nomorHp !== undefined;
        const targetCustomerId =
          options?.pelangganId !== undefined
            ? options.pelangganId
            : hasOverridePhone
            ? undefined
            : order.pelangganId;
        const rawPhone =
          options?.nomorHp !== undefined ? options.nomorHp : order.nomorHp;
        const digits = normalizePhoneDigits(rawPhone);
        const validPhone = digits.length >= 8 ? digits : '';

        let existingIndex = -1;
        if (targetCustomerId) {
          existingIndex = prev.pelanggan.findIndex((p) => p.id === targetCustomerId);
        }
        if (existingIndex < 0 && validPhone) {
          existingIndex = prev.pelanggan.findIndex(
            (p) => normalizePhoneDigits(p.nomorHp) === validPhone
          );
        }

        const linkedCustomer = existingIndex >= 0 ? prev.pelanggan[existingIndex] : null;
        const alreadyEarnedToday = getTodayStampInfo(
          linkedCustomer,
          prev.logStamp
        ).alreadyEarnedToday;
        const productSubtotal = getOrderProductSubtotal(order);
        const meetsMinOrder = isEligibleForStamp(productSubtotal, prev.pengaturan);
        const usedOwnerOverride =
          !alreadyEarnedToday && !meetsMinOrder && Boolean(options?.ownerOverride);
        const wantsStamp = options?.grantStamp ?? true;
        const canGrantStamp =
          wantsStamp && !alreadyEarnedToday && (meetsMinOrder || usedOwnerOverride);

        // Jika sudah mencapai batas 1 stamp/hari, tidak memenuhi minimal belanja,
        // atau kasir memilih tanpa stamp, selesaikan pesanan tanpa menambah stamp.
        if (!canGrantStamp) {
          const updatedOrder: Pesanan = {
            ...order,
            pelangganId: linkedCustomer?.id,
            nomorHp: linkedCustomer?.nomorHp || validPhone,
            status: 'selesai',
            stampDiberikan: false,
            namaKasir: cashier,
            diselesaikanPada: now,
          };

          confirmedOrder = updatedOrder;
          result = {
            pesanan: updatedOrder,
            pelanggan: linkedCustomer,
            stampAdded: false,
            stampSkippedReason: alreadyEarnedToday
              ? 'daily_limit'
              : !meetsMinOrder
              ? 'below_minimum'
              : 'manual_skip',
            isNewCustomer: false,
            unlockedReward: null,
          };

          return {
            ...prev,
            pesanan: prev.pesanan.map((o) => (o.id === orderId ? updatedOrder : o)),
          };
        }

        // Jika belum ada member tertaut dan nomor HP belum diisi, selesaikan tanpa membuat profil kosong.
        if (existingIndex < 0 && !validPhone) {
          const updatedOrder: Pesanan = {
            ...order,
            pelangganId: undefined,
            nomorHp: '',
            status: 'selesai',
            stampDiberikan: false,
            namaKasir: cashier,
            diselesaikanPada: now,
          };

          confirmedOrder = updatedOrder;
          result = {
            pesanan: updatedOrder,
            pelanggan: null,
            stampAdded: false,
            stampSkippedReason: 'no_phone',
            isNewCustomer: false,
            unlockedReward: null,
          };

          return {
            ...prev,
            pesanan: prev.pesanan.map((o) => (o.id === orderId ? updatedOrder : o)),
          };
        }

        let updatedCustomer: Pelanggan;
        let isNewCustomer = false;
        let unlockedReward: 'utama' | 'bonus' | null = null;
        let completedCycle: number | undefined;
        let newCycle: number | undefined;
        let cycleLog: LogStamp | undefined;
        const nextPelanggan = [...prev.pelanggan];

        if (existingIndex >= 0) {
          const current = nextPelanggan[existingIndex];
          const beforeStatus = getRewardStatus(current, prev.pengaturan);
          const currentName = current.nama.trim();
          const baseUpdated: Pelanggan = {
            ...current,
            nama:
              currentName && currentName !== 'Pelanggan'
                ? current.nama
                : order.namaPelanggan.trim() || current.nama,
            nomorHp: current.nomorHp || validPhone,
            totalStampSeumurHidup: current.totalStampSeumurHidup + 1,
            totalKunjungan: current.totalKunjungan + 1,
            terakhirBerkunjung: now,
            terakhirDapatStamp: now,
          };
          const applied = applyPositiveStampWithCycle(
            baseUpdated,
            prev.pengaturan,
            1,
            now,
            cashier,
            order.kodePesanan
          );
          updatedCustomer = applied.customer;
          completedCycle = applied.completedCycle;
          newCycle = applied.newCycle;
          cycleLog = applied.cycleLog;

          const afterStatus = getRewardStatus(updatedCustomer, prev.pengaturan);
          if (
            completedCycle !== undefined ||
            afterStatus.jumlahHadiahUtamaSiap > beforeStatus.jumlahHadiahUtamaSiap
          ) {
            unlockedReward = 'utama';
          } else if (!beforeStatus.bonusTengahSiap && afterStatus.bonusTengahSiap) {
            unlockedReward = 'bonus';
          }
          nextPelanggan[existingIndex] = updatedCustomer;
        } else {
          isNewCustomer = true;
          const freshBase: Pelanggan = {
            id: createId('cust'),
            nama: order.namaPelanggan.trim() || 'Pelanggan',
            nomorHp: validPhone,
            stampSaatIni: 0,
            siklusSaatIni: 1,
            bonusTengahDiklaimSiklusIni: false,
            totalStampSeumurHidup: 1,
            totalKunjungan: 1,
            bonusTengahDiklaim: 0,
            hadiahUtamaDiklaim: 0,
            terakhirBerkunjung: now,
            terakhirDapatStamp: now,
            dibuatPada: now,
          };
          const applied = applyPositiveStampWithCycle(
            freshBase,
            prev.pengaturan,
            1,
            now,
            cashier,
            order.kodePesanan
          );
          updatedCustomer = applied.customer;
          completedCycle = applied.completedCycle;
          newCycle = applied.newCycle;
          cycleLog = applied.cycleLog;

          const afterStatus = getRewardStatus(updatedCustomer, prev.pengaturan);
          if (completedCycle !== undefined || afterStatus.hadiahUtamaSiap) {
            unlockedReward = 'utama';
          } else if (afterStatus.bonusTengahSiap) {
            unlockedReward = 'bonus';
          }
          nextPelanggan.unshift(updatedCustomer);
        }

        const updatedOrder: Pesanan = {
          ...order,
          pelangganId: updatedCustomer.id,
          nomorHp: updatedCustomer.nomorHp || validPhone,
          status: 'selesai',
          stampDiberikan: true,
          stampOverrideOwner: usedOwnerOverride ? true : undefined,
          namaKasir: cashier,
          diselesaikanPada: now,
        };

        const newLog: LogStamp = {
          id: createId('log'),
          pelangganId: updatedCustomer.id,
          namaPelanggan: updatedCustomer.nama,
          tipe: 'tambah_pesanan',
          perubahanStamp: 1,
          stampSesudah: updatedCustomer.stampSaatIni,
          keterangan: `Konfirmasi bayar pesanan ${order.kodePesanan}${
            usedOwnerOverride ? ' (override owner)' : ''
          }${completedCycle !== undefined ? ` · Siklus #${completedCycle} penuh` : ''}`,
          pesananKode: order.kodePesanan,
          namaKasir: cashier,
          dibuatPada: now,
        };

        confirmedOrder = updatedOrder;
        confirmedCustomer = updatedCustomer;
        confirmedLog = newLog;
        extraLogs = cycleLog ? [cycleLog] : undefined;

        result = {
          pesanan: updatedOrder,
          pelanggan: updatedCustomer,
          stampAdded: true,
          isNewCustomer,
          unlockedReward,
          completedCycle,
          newCycle,
        };

        return {
          ...prev,
          pelanggan: nextPelanggan,
          pesanan: prev.pesanan.map((o) => (o.id === orderId ? updatedOrder : o)),
          logStamp: cycleLog ? [cycleLog, newLog, ...prev.logStamp] : [newLog, ...prev.logStamp],
        };
      });

      if (confirmedOrder) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'confirm_order',
          order: confirmedOrder,
          customer: confirmedCustomer,
          log: confirmedLog,
          extraLogs,
        });
      }

      return result;
    },
    [enqueueOp, updateState]
  );

  const cancelOrder = useCallback(
    (orderId: string, namaKasir?: string) => {
      const now = new Date().toISOString();
      const cashier = namaKasir?.trim() || undefined;
      let cancelledOrder: Pesanan | null = null;

      updateState((prev) => {
        const target = prev.pesanan.find(
          (o) => o.id === orderId && o.status === 'menunggu'
        );
        if (!target) return prev;

        cancelledOrder = {
          ...target,
          status: 'dibatalkan',
          namaKasir: cashier,
          diselesaikanPada: now,
        };

        return {
          ...prev,
          pesanan: prev.pesanan.map((o) => (o.id === orderId ? cancelledOrder! : o)),
        };
      });

      if (cancelledOrder) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_order',
          order: cancelledOrder,
        });
      }
    },
    [enqueueOp, updateState]
  );

  const adjustCustomerStamp = useCallback(
    (
      pelangganId: string,
      delta: 1 | -1,
      keterangan?: string,
      namaKasir?: string
    ): Pelanggan | null => {
      const now = new Date().toISOString();
      const cashier = namaKasir?.trim() || undefined;
      let updated: Pelanggan | null = null;
      let createdLog: LogStamp | undefined;
      let extraLogs: LogStamp[] | undefined;

      updateState((prev) => {
        const idx = prev.pelanggan.findIndex((p) => p.id === pelangganId);
        if (idx < 0) return prev;
        const current = prev.pelanggan[idx];
        let cycleLog: LogStamp | undefined;
        let completedCycle: number | undefined;

        const baseNote =
          keterangan?.trim() ||
          (delta > 0 ? 'Pesan langsung di kasir' : 'Koreksi stamp oleh kasir');
        let nextStampSesudah = current.stampSaatIni;

        if (delta > 0) {
          if (getTodayStampInfo(current, prev.logStamp).alreadyEarnedToday) {
            return prev;
          }
          const baseUpdated: Pelanggan = {
            ...current,
            totalStampSeumurHidup: current.totalStampSeumurHidup + 1,
            totalKunjungan: current.totalKunjungan + 1,
            terakhirBerkunjung: now,
            terakhirDapatStamp: now,
          };
          const applied = applyPositiveStampWithCycle(
            baseUpdated,
            prev.pengaturan,
            1,
            now,
            cashier
          );
          updated = applied.customer;
          cycleLog = applied.cycleLog;
          completedCycle = applied.completedCycle;
          nextStampSesudah = updated.stampSaatIni;
        } else {
          const nextStamp = Math.max(0, current.stampSaatIni + delta);
          if (nextStamp === current.stampSaatIni) return prev;
          nextStampSesudah = nextStamp;
          updated = {
            ...current,
            stampSaatIni: nextStamp,
            totalStampSeumurHidup: Math.max(0, current.totalStampSeumurHidup - 1),
            bonusTengahDiklaimSiklusIni:
              nextStamp < prev.pengaturan.bonusTengahAt
                ? false
                : current.bonusTengahDiklaimSiklusIni,
          };
        }

        const log: LogStamp = {
          id: createId('log'),
          pelangganId: updated.id,
          namaPelanggan: updated.nama,
          tipe: delta > 0 ? 'tambah_manual' : 'koreksi_kurang',
          perubahanStamp: delta,
          stampSesudah: nextStampSesudah,
          keterangan:
            completedCycle !== undefined
              ? `${baseNote} · Siklus #${completedCycle} penuh`
              : baseNote,
          namaKasir: cashier,
          dibuatPada: now,
        };

        // Jika koreksi -1 menghapus stamp yang diterima hari ini, reset terakhirDapatStamp
        // agar kuota 1x/hari terbuka kembali di seluruh perangkat.
        if (delta < 0 && updated.terakhirDapatStamp && isHariIni(updated.terakhirDapatStamp)) {
          const afterToday = getTodayStampInfo({ id: updated.id }, [log, ...prev.logStamp]);
          if (!afterToday.alreadyEarnedToday) {
            const priorPositive = prev.logStamp
              .filter(
                (entry) =>
                  entry.pelangganId === updated!.id &&
                  !isHariIni(entry.dibuatPada) &&
                  (entry.tipe === 'tambah_pesanan' || entry.tipe === 'tambah_manual')
              )
              .sort((a, b) => b.dibuatPada.localeCompare(a.dibuatPada))[0];
            updated = {
              ...updated,
              terakhirDapatStamp: priorPositive?.dibuatPada,
            };
          }
        }

        const nextPelanggan = [...prev.pelanggan];
        nextPelanggan[idx] = updated;
        createdLog = log;
        extraLogs = cycleLog ? [cycleLog] : undefined;

        return {
          ...prev,
          pelanggan: nextPelanggan,
          logStamp: cycleLog ? [cycleLog, log, ...prev.logStamp] : [log, ...prev.logStamp],
        };
      });

      if (updated) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_customer_with_log',
          customer: updated,
          log: createdLog,
          extraLogs,
        });
      }

      return updated;
    },
    [enqueueOp, updateState]
  );

  const registerWalkInCustomer = useCallback(
    (
      nama: string,
      nomorHp: string,
      beriStampPertama: boolean,
      namaKasir?: string
    ): Pelanggan => {
      const now = new Date().toISOString();
      const digits = normalizePhoneDigits(nomorHp);
      const cashier = namaKasir?.trim() || undefined;
      let created!: Pelanggan;
      let wasCreated = false;
      let createdLog: LogStamp | undefined;
      let extraLogs: LogStamp[] | undefined;

      updateState((prev) => {
        const existing = digits
          ? prev.pelanggan.find((p) => normalizePhoneDigits(p.nomorHp) === digits)
          : undefined;

        if (existing) {
          created = existing;
          return prev;
        }

        wasCreated = true;
        const freshBase: Pelanggan = {
          id: createId('cust'),
          nama: nama.trim(),
          nomorHp: digits || nomorHp.trim(),
          stampSaatIni: 0,
          siklusSaatIni: 1,
          bonusTengahDiklaimSiklusIni: false,
          totalStampSeumurHidup: beriStampPertama ? 1 : 0,
          totalKunjungan: beriStampPertama ? 1 : 0,
          bonusTengahDiklaim: 0,
          hadiahUtamaDiklaim: 0,
          terakhirBerkunjung: now,
          terakhirDapatStamp: beriStampPertama ? now : undefined,
          dibuatPada: now,
        };

        let cycleLog: LogStamp | undefined;
        if (beriStampPertama) {
          const applied = applyPositiveStampWithCycle(
            freshBase,
            prev.pengaturan,
            1,
            now,
            cashier
          );
          created = applied.customer;
          cycleLog = applied.cycleLog;
          createdLog = {
            id: createId('log'),
            pelangganId: created.id,
            namaPelanggan: created.nama,
            tipe: 'tambah_manual',
            perubahanStamp: 1,
            stampSesudah: created.stampSaatIni,
            keterangan: 'Daftar pelanggan baru & stamp pertama di kasir',
            namaKasir: cashier,
            dibuatPada: now,
          };
          extraLogs = cycleLog ? [cycleLog] : undefined;
        } else {
          created = freshBase;
        }

        const nextLogs = cycleLog
          ? [cycleLog, ...(createdLog ? [createdLog] : []), ...prev.logStamp]
          : createdLog
          ? [createdLog, ...prev.logStamp]
          : prev.logStamp;

        return {
          ...prev,
          pelanggan: [created, ...prev.pelanggan],
          logStamp: nextLogs,
        };
      });

      if (wasCreated) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_customer_with_log',
          customer: created,
          log: createdLog,
          extraLogs,
        });
      }

      return created;
    },
    [enqueueOp, updateState]
  );

  const redeemReward = useCallback(
    (pelangganId: string, jenis: 'bonus' | 'utama', namaKasir?: string): boolean => {
      const now = new Date().toISOString();
      const cashier = namaKasir?.trim() || undefined;
      let success = false;
      let updatedCustomer: Pelanggan | null = null;
      let createdLog: LogStamp | undefined;

      updateState((prev) => {
        const idx = prev.pelanggan.findIndex((p) => p.id === pelangganId);
        if (idx < 0) return prev;
        const current = prev.pelanggan[idx];
        const status = getRewardStatus(current, prev.pengaturan);

        let updated: Pelanggan;
        let log: LogStamp;

        if (jenis === 'bonus') {
          if (!status.bonusTengahSiap) return prev;
          updated = {
            ...current,
            bonusTengahDiklaimSiklusIni: true,
            bonusTengahDiklaim: current.bonusTengahDiklaim + 1,
          };
          log = {
            id: createId('log'),
            pelangganId: current.id,
            namaPelanggan: current.nama,
            tipe: 'tukar_bonus_tengah',
            perubahanStamp: 0,
            stampSesudah: updated.stampSaatIni,
            keterangan: `Tukar bonus tengah: ${prev.pengaturan.namaBonusTengah}`,
            namaKasir: cashier,
            dibuatPada: now,
          };
        } else {
          if (!status.hadiahUtamaSiap) return prev;
          const unclaimed = getUnclaimedMainRewards(current);
          if (unclaimed > 0) {
            const nextUnclaimed = unclaimed - 1;
            updated = {
              ...current,
              hadiahUtamaTersedia: nextUnclaimed > 0 ? nextUnclaimed : undefined,
              hadiahUtamaDiklaim: current.hadiahUtamaDiklaim + 1,
            };
            log = {
              id: createId('log'),
              pelangganId: current.id,
              namaPelanggan: current.nama,
              tipe: 'tukar_hadiah_utama',
              perubahanStamp: 0,
              stampSesudah: updated.stampSaatIni,
              keterangan: `Klaim hadiah utama: ${prev.pengaturan.namaHadiahUtama}`,
              namaKasir: cashier,
              dibuatPada: now,
            };
          } else {
            const safeTarget = Math.max(1, prev.pengaturan.targetStamp);
            const sisa = Math.max(0, current.stampSaatIni - safeTarget);
            const nextCycle = getActiveCycleNumber(current) + 1;
            updated = {
              ...current,
              stampSaatIni: sisa,
              siklusSaatIni: nextCycle,
              hadiahUtamaTersedia: undefined,
              bonusTengahDiklaimSiklusIni: false,
              hadiahUtamaDiklaim: current.hadiahUtamaDiklaim + 1,
            };
            log = {
              id: createId('log'),
              pelangganId: current.id,
              namaPelanggan: current.nama,
              tipe: 'tukar_hadiah_utama',
              perubahanStamp: -safeTarget,
              stampSesudah: updated.stampSaatIni,
              keterangan: `Tukar hadiah utama: ${prev.pengaturan.namaHadiahUtama} (lanjut Siklus #${nextCycle})`,
              namaKasir: cashier,
              dibuatPada: now,
            };
          }
        }

        success = true;
        updatedCustomer = updated;
        createdLog = log;
        const nextPelanggan = [...prev.pelanggan];
        nextPelanggan[idx] = updated;

        return {
          ...prev,
          pelanggan: nextPelanggan,
          logStamp: [log, ...prev.logStamp],
        };
      });

      if (success && updatedCustomer) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_customer_with_log',
          customer: updatedCustomer,
          log: createdLog,
        });
      }

      return success;
    },
    [enqueueOp, updateState]
  );

  const updateSettings = useCallback(
    (nextSettings: PengaturanWarkop): boolean => {
      if (!isSettingsDocWithinLimit(nextSettings)) {
        showSyncError(
          {
            kind: 'payload',
            message:
              'Ukuran gambar QRIS atau data pengaturan melebihi batas Cloud Firestore. Pilih gambar lebih ringan atau tempel URL gambar.',
            info: buildFirestoreErrorInfo(
              new Error('Settings document exceeds maximum allowed size.'),
              OperationType.WRITE,
              'settings/main'
            ),
          },
          true
        );
        return false;
      }

      const saved = updateState(
        (prev) => ({
          ...prev,
          pengaturan: nextSettings,
        }),
        true
      );
      if (saved) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'save_settings',
          settings: nextSettings,
        });
      }
      return saved;
    },
    [enqueueOp, showSyncError, updateState]
  );

  const updateSettingsPatch = useCallback(
    (patch: Partial<PengaturanWarkop>): boolean => {
      const merged: PengaturanWarkop = { ...stateRef.current.pengaturan, ...patch };
      if (!isSettingsDocWithinLimit(merged)) {
        return false;
      }
      const saved = updateState((prev) => ({
        ...prev,
        pengaturan: { ...prev.pengaturan, ...patch },
      }), true);
      if (saved) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'patch_settings',
          patch,
        });
      }
      return saved;
    },
    [enqueueOp, updateState]
  );

  const upsertMenuItem = useCallback(
    (item: Omit<MenuItem, 'id' | 'diperbaruiPada'> & { id?: string }): boolean => {
      const now = new Date().toISOString();
      const existing = item.id
        ? stateRef.current.menu.find((m) => m.id === item.id)
        : undefined;

      if (item.id && !existing) {
        return false;
      }

      const hasValidPromo =
        Boolean(item.promoAktif) &&
        typeof item.hargaPromo === 'number' &&
        Number.isFinite(item.hargaPromo) &&
        item.hargaPromo > 0 &&
        item.hargaPromo < item.harga;
      const normalizedPromo = hasValidPromo
        ? { promoAktif: true, hargaPromo: Math.round(item.hargaPromo as number) }
        : { promoAktif: false, hargaPromo: undefined };

      const candidate: MenuItem = existing
        ? { ...existing, ...item, ...normalizedPromo, id: existing.id, diperbaruiPada: now }
        : { ...item, ...normalizedPromo, id: createId('menu'), diperbaruiPada: now };

      if (!isMenuDocWithinLimit(candidate)) {
        showSyncError(
          {
            kind: 'payload',
            message:
              'Ukuran foto atau data menu melebihi batas Cloud Firestore. Pilih foto lain yang lebih ringan.',
            info: buildFirestoreErrorInfo(
              new Error('Menu document exceeds maximum allowed size.'),
              OperationType.WRITE,
              `menus/${candidate.id}`
            ),
          },
          true
        );
        return false;
      }

      const saved = updateState((prev) => {
        if (existing) {
          return {
            ...prev,
            menu: prev.menu.map((m) => (m.id === existing.id ? candidate : m)),
          };
        }
        return {
          ...prev,
          menu: [...prev.menu, candidate],
        };
      }, true);

      if (saved) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_menu',
          item: candidate,
        });
      }

      return saved;
    },
    [enqueueOp, showSyncError, updateState]
  );

  const restoreMenuItems = useCallback(
    (items: MenuItem[]): { updated: number; created: number; skipped: number } => {
      const now = new Date().toISOString();
      const dedupedById = new Map<string, MenuItem>();
      let skipped = 0;

      for (const rawItem of items) {
        const trimmedId = (rawItem.id || '').trim();
        if (!trimmedId || trimmedId.includes('/')) {
          skipped += 1;
          continue;
        }
        const harga =
          typeof rawItem.harga === 'number' && Number.isFinite(rawItem.harga)
            ? Math.max(0, Math.round(rawItem.harga))
            : 0;
        const hasValidPromo =
          Boolean(rawItem.promoAktif) &&
          typeof rawItem.hargaPromo === 'number' &&
          Number.isFinite(rawItem.hargaPromo) &&
          rawItem.hargaPromo > 0 &&
          rawItem.hargaPromo < harga;
        const normalizedPromo = hasValidPromo
          ? { promoAktif: true, hargaPromo: Math.round(rawItem.hargaPromo as number) }
          : { promoAktif: false, hargaPromo: undefined };

        const candidate: MenuItem = {
          ...rawItem,
          ...normalizedPromo,
          id: trimmedId,
          harga,
          diperbaruiPada: rawItem.diperbaruiPada?.trim() || now,
        };

        if (!isMenuDocWithinLimit(candidate)) {
          skipped += 1;
          continue;
        }
        dedupedById.set(trimmedId, candidate);
      }

      const validItems = Array.from(dedupedById.values());
      if (validItems.length === 0) {
        return { updated: 0, created: 0, skipped };
      }

      const existingIds = new Set(stateRef.current.menu.map((m) => m.id));
      let updated = 0;
      let created = 0;
      for (const item of validItems) {
        if (existingIds.has(item.id)) updated += 1;
        else created += 1;
      }

      const saved = updateState((prev) => {
        const mergedMap = new Map(prev.menu.map((m) => [m.id, m]));
        for (const item of validItems) {
          const prevItem = mergedMap.get(item.id);
          mergedMap.set(item.id, prevItem ? { ...prevItem, ...item } : item);
        }
        const mergedList = Array.from(mergedMap.values()).sort((a, b) =>
          a.nama.localeCompare(b.nama, 'id')
        );
        return {
          ...prev,
          menu: mergedList,
        };
      }, true);

      if (saved) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_menus_batch',
          items: validItems,
        });
      }

      return { updated, created, skipped };
    },
    [enqueueOp, updateState]
  );

  const toggleMenuAvailability = useCallback(
    (menuId: string) => {
      const now = new Date().toISOString();
      let toggled: MenuItem | null = null;

      updateState((prev) => {
        const target = prev.menu.find((m) => m.id === menuId);
        if (!target) return prev;
        toggled = { ...target, tersedia: !target.tersedia, diperbaruiPada: now };
        return {
          ...prev,
          menu: prev.menu.map((m) => (m.id === menuId ? toggled! : m)),
        };
      });

      if (toggled) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'upsert_menu',
          item: toggled,
        });
      }
    },
    [enqueueOp, updateState]
  );

  const deleteMenuItem = useCallback(
    (menuId: string) => {
      let existed = false;
      updateState((prev) => {
        if (!prev.menu.some((m) => m.id === menuId)) return prev;
        existed = true;
        return {
          ...prev,
          menu: prev.menu.filter((m) => m.id !== menuId),
        };
      });

      if (existed) {
        enqueueOp({
          opId: createSyncOpId(),
          kind: 'delete_menu',
          id: menuId,
        });
      }
    },
    [enqueueOp, updateState]
  );

  const clearOperationalData = useCallback((): WarkopState => {
    const nowIso = new Date().toISOString();
    const zeroBaseline: Record<number, number> = {
      0: 0,
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
      6: 0,
    };
    const nextState: WarkopState = {
      ...stateRef.current,
      pelanggan: [],
      pesanan: [],
      logStamp: [],
      baselineKunjunganHarian: zeroBaseline,
      seedTimestamp: nowIso,
      nomorUrutPesanan: 0,
    };
    localWarkopRepository.save(nextState);
    remoteStateRef.current = nextState;
    stateRef.current = nextState;
    setState(nextState);
    enqueueOp({
      opId: createSyncOpId(),
      kind: 'clear_operational',
      meta: {
        baselineKunjunganHarian: zeroBaseline,
        seedTimestamp: nowIso,
        nomorUrutPesanan: 0,
        initializedAt: nowIso,
      },
    });
    return nextState;
  }, [enqueueOp]);

  const resetDemoData = useCallback((): WarkopState => {
    const fresh = localWarkopRepository.reset();
    remoteStateRef.current = fresh;
    stateRef.current = fresh;
    setState(fresh);
    enqueueOp({
      opId: createSyncOpId(),
      kind: 'reset_all',
      state: fresh,
    });
    return fresh;
  }, [enqueueOp]);

  return {
    state,
    syncNotice,
    pendingCount,
    isRetrying,
    isOrdersHydrated,
    retrySync,
    dismissSyncNotice,
    createOrder,
    attachCustomerToOrder,
    confirmOrderAndAddStamp,
    cancelOrder,
    adjustCustomerStamp,
    registerWalkInCustomer,
    redeemReward,
    updateSettings,
    updateSettingsPatch,
    upsertMenuItem,
    restoreMenuItems,
    toggleMenuAvailability,
    deleteMenuItem,
    clearOperationalData,
    resetDemoData,
  };
}
