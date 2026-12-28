import type { WarkopState } from '../types/warkop';
import { createId } from '../utils/loyalty';
import { createSeedState, migrateLegacySettings } from './seed';

const STORAGE_KEY = 'warkop_teras_state_v1';

/**
 * Kontrak penyimpanan data.
 * Saat ini memakai localStorage agar langsung berjalan tanpa setup server.
 * Untuk berpindah ke Firebase Firestore atau Supabase, cukup buat implementasi
 * baru dari antarmuka ini yang membaca/menulis koleksi:
 *   - settings (PengaturanWarkop)
 *   - menus (MenuItem[])
 *   - customers (Pelanggan[])
 *   - orders (Pesanan[])
 *   - stamp_logs (LogStamp[])
 */
export interface SaveResult {
  ok: boolean;
  quotaExceeded?: boolean;
}

export interface WarkopRepository {
  load(): WarkopState;
  save(state: WarkopState): SaveResult;
  reset(): WarkopState;
  storageKey: string;
}

export const localWarkopRepository: WarkopRepository = {
  storageKey: STORAGE_KEY,

  load(): WarkopState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createSeedState();
        this.save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw) as Partial<WarkopState>;
      const fallback = createSeedState();
      if (!parsed.pengaturan || !Array.isArray(parsed.menu) || !Array.isArray(parsed.pelanggan)) {
        this.save(fallback);
        return fallback;
      }
      const mergedSettings = {
        ...fallback.pengaturan,
        ...parsed.pengaturan,
        teksSambutan:
          typeof parsed.pengaturan?.teksSambutan === 'string' &&
          parsed.pengaturan.teksSambutan.trim()
            ? parsed.pengaturan.teksSambutan.trim()
            : fallback.pengaturan.teksSambutan,
        nomorWhatsApp:
          typeof parsed.pengaturan?.nomorWhatsApp === 'string' &&
          parsed.pengaturan.nomorWhatsApp.replace(/\D/g, '').length >= 8
            ? parsed.pengaturan.nomorWhatsApp.replace(/\D/g, '')
            : typeof parsed.pengaturan?.nomorWhatsApp === 'undefined'
            ? fallback.pengaturan.nomorWhatsApp
            : parsed.pengaturan.nomorWhatsApp.trim(),
        qrisImageUrl:
          typeof parsed.pengaturan?.qrisImageUrl === 'string'
            ? parsed.pengaturan.qrisImageUrl.trim()
            : fallback.pengaturan.qrisImageUrl,
        paperWidth:
          parsed.pengaturan?.paperWidth === '80mm' ||
          parsed.pengaturan?.paperWidth === '58mm'
            ? parsed.pengaturan.paperWidth
            : fallback.pengaturan.paperWidth ?? '58mm',
        reviewCardImageUrl:
          typeof parsed.pengaturan?.reviewCardImageUrl === 'string'
            ? parsed.pengaturan.reviewCardImageUrl.trim()
            : fallback.pengaturan.reviewCardImageUrl,
        linkInstagram:
          typeof parsed.pengaturan?.linkInstagram === 'string'
            ? parsed.pengaturan.linkInstagram.trim()
            : fallback.pengaturan.linkInstagram,
        linkTiktok:
          typeof parsed.pengaturan?.linkTiktok === 'string'
            ? parsed.pengaturan.linkTiktok.trim()
            : fallback.pengaturan.linkTiktok,
        minOrderForStamp:
          typeof parsed.pengaturan?.minOrderForStamp === 'number' &&
          Number.isFinite(parsed.pengaturan.minOrderForStamp) &&
          parsed.pengaturan.minOrderForStamp >= 0
            ? Math.round(parsed.pengaturan.minOrderForStamp)
            : fallback.pengaturan.minOrderForStamp,
        broadcastTemplate:
          parsed.pengaturan?.broadcastTemplate &&
          typeof parsed.pengaturan.broadcastTemplate === 'object'
            ? {
                judulPromo:
                  typeof parsed.pengaturan.broadcastTemplate.judulPromo === 'string'
                    ? parsed.pengaturan.broadcastTemplate.judulPromo
                    : fallback.pengaturan.broadcastTemplate.judulPromo,
                isiPesan:
                  typeof parsed.pengaturan.broadcastTemplate.isiPesan === 'string'
                    ? parsed.pengaturan.broadcastTemplate.isiPesan
                    : fallback.pengaturan.broadcastTemplate.isiPesan,
                tampilkanBanner: Boolean(parsed.pengaturan.broadcastTemplate.tampilkanBanner),
                diperbaruiPada:
                  typeof parsed.pengaturan.broadcastTemplate.diperbaruiPada === 'string'
                    ? parsed.pengaturan.broadcastTemplate.diperbaruiPada
                    : undefined,
              }
            : fallback.pengaturan.broadcastTemplate,
        daftarKasir:
          Array.isArray(parsed.pengaturan?.daftarKasir) &&
          parsed.pengaturan.daftarKasir.length > 0
            ? parsed.pengaturan.daftarKasir
            : fallback.pengaturan.daftarKasir,
        pinKasir:
          typeof parsed.pengaturan?.pinKasir === 'string' &&
          parsed.pengaturan.pinKasir.trim().length >= 4
            ? parsed.pengaturan.pinKasir.trim()
            : fallback.pengaturan.pinKasir,
        pinOwner:
          typeof parsed.pengaturan?.pinOwner === 'string' &&
          parsed.pengaturan.pinOwner.trim().length >= 4
            ? parsed.pengaturan.pinOwner.trim()
            : fallback.pengaturan.pinOwner,
      };
      const { settings: finalSettings, migrated: didMigrateBrand } = migrateLegacySettings(
        mergedSettings,
        fallback.pengaturan
      );

      const nextPesanan = Array.isArray(parsed.pesanan)
        ? parsed.pesanan
        : fallback.pesanan;
      const nextLogs = Array.isArray(parsed.logStamp)
        ? parsed.logStamp
        : fallback.logStamp;

      // Pastikan setiap profil pelanggan memiliki ID unik internal yang tidak kosong.
      const seenCustomerIds = new Set<string>();
      let repairedCustomerIds = false;
      const nextPelanggan = parsed.pelanggan.map((p) => {
        const rawId = typeof p.id === 'string' ? p.id.trim() : '';
        if (rawId && !seenCustomerIds.has(rawId)) {
          seenCustomerIds.add(rawId);
          return p;
        }
        repairedCustomerIds = true;
        const freshId = createId('cust');
        seenCustomerIds.add(freshId);
        return { ...p, id: freshId };
      });

      const nextState: WarkopState = {
        ...fallback,
        ...parsed,
        pengaturan: finalSettings,
        pelanggan: nextPelanggan,
        pesanan: nextPesanan,
        logStamp: nextLogs,
      };
      if (didMigrateBrand || repairedCustomerIds) {
        this.save(nextState);
      }
      return nextState;
    } catch {
      return createSeedState();
    }
  },

  save(state: WarkopState): SaveResult {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return { ok: true };
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' ||
          err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
          err.code === 22 ||
          err.code === 1014);
      if (isQuota) {
        try {
          // Pertahankan seluruh bukti bayar pesanan menunggu & 8 riwayat terbaru di cache lokal.
          let keptHistoryProofs = 0;
          const trimmedOrders = state.pesanan.map((order) => {
            if (!order.buktiBayarUrl || order.status === 'menunggu') return order;
            keptHistoryProofs += 1;
            if (keptHistoryProofs <= 8) return order;
            const { buktiBayarUrl: _omit, ...rest } = order;
            return rest;
          });
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ ...state, pesanan: trimmedOrders })
          );
          return { ok: true };
        } catch {
          return { ok: false, quotaExceeded: true };
        }
      }
      return { ok: false, quotaExceeded: isQuota };
    }
  },

  reset(): WarkopState {
    const fresh = createSeedState();
    this.save(fresh);
    return fresh;
  },
};
