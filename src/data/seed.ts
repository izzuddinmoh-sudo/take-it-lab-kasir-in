import {
  DEFAULT_MIN_ORDER_FOR_STAMP,
  type PengaturanWarkop,
  type WarkopState,
} from '../types/warkop';

export const TAKE_IT_LAB_MAPS_URL = 'https://maps.app.goo.gl/vVvSfosiESFWCUaZ6?g_st=aw';
export const TAKE_IT_LAB_INSTAGRAM_URL =
  'https://www.instagram.com/takeitlab?knvt=MW0yNnJ4OGs2eTNxeg==';
export const TAKE_IT_LAB_TIKTOK_URL =
  'https://www.tiktok.com/@takeitlabpamekasan?_r=1&_t=ZS-9CIWY3jsV5L';
export const TAKE_IT_LAB_WA_NUMBER = '081553725589';
export const TAKE_IT_LAB_ADDRESS =
  'Perumahan Bazar Raya No.A1, Sobih, Bugih, Kec. Pamekasan, Kabupaten Pamekasan, Jawa Timur 69316';
export const TAKE_IT_LAB_HOURS =
  'Senin–Jumat 10.00–22.00 WIB · Sabtu–Minggu 10.00–23.00 WIB';

export function getDefaultWelcomeText(namaWarkop: string): string {
  const name = namaWarkop.trim() || 'TAKE IT LAB';
  return `Nikmati seduhan hangat dan camilan favorit di ${name}. Isi nama dan nomor WhatsApp sekali agar profil dan stamp langsung diingat otomatis.`;
}

/**
 * Memigrasikan pengaturan lama (sebelum pembaruan brand TAKE IT LAB / jam operasional resmi)
 * secara aman tanpa menimpa pengaturan baru yang sudah diubah oleh Owner.
 */
export function migrateLegacySettings(
  merged: PengaturanWarkop,
  fallback: PengaturanWarkop
): { settings: PengaturanWarkop; migrated: boolean } {
  const trimmedName = (merged.namaWarkop || '').trim();
  const isLegacyBrand = /^(irama kopi|warkop teras)$/i.test(trimmedName);
  const isLegacyTagline = /^(setia setiap saat|coffee\s*&\s*space)$/i.test(
    (merged.tagline || '').trim()
  );
  const trimmedAddress = (merged.alamatSingkat || '').trim();
  const isLegacyAddress = !trimmedAddress || /barurambat kota/i.test(trimmedAddress);
  const trimmedHours = (merged.jamBuka || '').trim();
  const isLegacyHours =
    !trimmedHours ||
    /^buka setiap hari\s*·?\s*08[.:]00\s*[–-]\s*23[.:]00$/i.test(trimmedHours) ||
    /^senin[–-]jumat\s+10\.00[–-]22\.00\s*·\s*sabtu[–-]minggu\s+10\.00[–-]23\.00$/i.test(
      trimmedHours
    );
  const isLegacyMaps =
    !merged.linkMaps.trim() || merged.linkMaps.includes('fVn3heMdjzQYL9b78');
  const isLegacyReview =
    !merged.linkReviewGoogle.trim() || merged.linkReviewGoogle.includes('fVn3heMdjzQYL9b78');
  const needsInstagram = isLegacyBrand && !merged.linkInstagram.trim();
  const needsTiktok = isLegacyBrand && !merged.linkTiktok.trim();
  const cleanedWaDigits = (merged.nomorWhatsApp || '').replace(/\D/g, '');
  const needsWa =
    !cleanedWaDigits ||
    cleanedWaDigits === '081553725489' ||
    cleanedWaDigits === '6281553725489';

  const rawJudul = merged.broadcastTemplate?.judulPromo ?? '';
  const rawPesan = merged.broadcastTemplate?.isiPesan ?? '';
  const hasLegacyBroadcast = /irama kopi/i.test(rawJudul) || /irama kopi/i.test(rawPesan);

  if (
    !isLegacyBrand &&
    !isLegacyTagline &&
    !isLegacyAddress &&
    !isLegacyHours &&
    !isLegacyMaps &&
    !isLegacyReview &&
    !needsInstagram &&
    !needsTiktok &&
    !needsWa &&
    !hasLegacyBroadcast
  ) {
    return { settings: merged, migrated: false };
  }

  return {
    migrated: true,
    settings: {
      ...merged,
      namaWarkop: isLegacyBrand ? fallback.namaWarkop : merged.namaWarkop,
      tagline:
        isLegacyTagline || (isLegacyBrand && !merged.tagline.trim())
          ? fallback.tagline
          : merged.tagline,
      alamatSingkat: isLegacyAddress ? fallback.alamatSingkat : merged.alamatSingkat,
      jamBuka: isLegacyHours ? fallback.jamBuka : merged.jamBuka,
      linkMaps: isLegacyMaps ? fallback.linkMaps : merged.linkMaps,
      linkReviewGoogle: isLegacyReview ? fallback.linkReviewGoogle : merged.linkReviewGoogle,
      linkInstagram: needsInstagram ? fallback.linkInstagram : merged.linkInstagram,
      linkTiktok: needsTiktok ? fallback.linkTiktok : merged.linkTiktok,
      nomorWhatsApp: needsWa ? fallback.nomorWhatsApp : merged.nomorWhatsApp,
      broadcastTemplate: hasLegacyBroadcast
        ? {
            ...merged.broadcastTemplate,
            judulPromo: rawJudul.replace(/irama kopi/gi, 'TAKE IT LAB'),
            isiPesan: rawPesan.replace(/irama kopi/gi, 'TAKE IT LAB'),
          }
        : merged.broadcastTemplate,
    },
  };
}

export const HERO_IMAGE_URL = '/src/assets/images/hero_warkop_table_1797424508217.jpg';
export const BG_COFFEE_HERO_URL = '/src/assets/images/bg_coffee_hero_1797430479514.jpg';
export const BG_COFFEE_CANVAS_URL = '/src/assets/images/bg_coffee_canvas_1797430481443.jpg';
export const BG_STAMP_COFFEE_URL = '/src/assets/images/bg_stamp_coffee_1797430482243.jpg';

/**
 * State awal aplikasi TAKE IT LAB:
 * - Mempertahankan katalog menu contoh agar tampilan katalog langsung bisa dilihat & diuji.
 * - Pelanggan, pesanan, dan riwayat stamp selalu dimulai bersih (tanpa data dummy).
 */
export function createSeedState(): WarkopState {
  const nowIso = new Date().toISOString();

  return {
    pengaturan: {
      namaWarkop: 'TAKE IT LAB',
      tagline: 'Cafe & Space',
      teksSambutan: getDefaultWelcomeText('TAKE IT LAB'),
      alamatSingkat: TAKE_IT_LAB_ADDRESS,
      jamBuka: TAKE_IT_LAB_HOURS,
      linkMaps: TAKE_IT_LAB_MAPS_URL,
      linkReviewGoogle: TAKE_IT_LAB_MAPS_URL,
      nomorWhatsApp: TAKE_IT_LAB_WA_NUMBER,
      qrisImageUrl: '',
      reviewCardImageUrl: '',
      linkInstagram: TAKE_IT_LAB_INSTAGRAM_URL,
      linkTiktok: TAKE_IT_LAB_TIKTOK_URL,
      minOrderForStamp: DEFAULT_MIN_ORDER_FOR_STAMP,
      broadcastTemplate: {
        judulPromo: 'Promo Spesial TAKE IT LAB',
        isiPesan:
          'Halo {nama}, mampir ke TAKE IT LAB yuk! Ada promo spesial hari ini sambil kumpulkan stamp kamu.',
        tampilkanBanner: false,
      },
      targetStamp: 10,
      bonusTengahAt: 5,
      namaBonusTengah: 'Gratis 1 Es Teh Tarik atau Gorengan',
      syaratBonusTengah: 'Berlaku 1 kali setiap siklus, diklaim langsung di kasir.',
      namaHadiahUtama: 'Gratis 1 Kopi Susu + 1 Roti Bakar',
      syaratHadiahUtama: 'Menukar 10 stamp untuk menu favorit pilihan (maks. Rp 35.000).',
      jumlahMeja: 12,
      daftarKasir: ['Kasir'],
      pinKasir: '2025',
      pinOwner: '1234',
      paperWidth: '58mm',
    },
    menu: [
      {
        id: 'menu_kopi_susu',
        nama: 'Es Kopi Susu Gula Aren',
        kategori: 'minuman',
        harga: 18000,
        hargaPromo: 15000,
        promoAktif: true,
        deskripsi: 'Espresso robusta, susu segar, dan gula aren asli.',
        tersedia: true,
        favorit: true,
        imageUrl: '/src/assets/images/menu_kopi_susu_1797424510191.jpg',
        motif: 'kopi_es',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_kopi_tubruk',
        nama: 'Kopi Tubruk Robusta',
        kategori: 'minuman',
        harga: 10000,
        deskripsi: 'Seduhan kopi hitam klasik beraroma pekat, panas atau hangat.',
        tersedia: true,
        favorit: true,
        imageUrl: '/src/assets/images/menu_kopi_tubruk_1797424508561.jpg',
        motif: 'kopi_panas',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_teh_tarik',
        nama: 'Es Teh Tarik Susu',
        kategori: 'minuman',
        harga: 15000,
        deskripsi: 'Racikan teh hitam pekat dengan susu kental creamy, segar diminum dingin.',
        tersedia: true,
        favorit: false,
        motif: 'teh_tarik',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_indomie_nyemek',
        nama: 'Indomie Goreng Nyemek Telur',
        kategori: 'makanan',
        harga: 17000,
        deskripsi: 'Mie goreng kuah kental gurih pedas dengan telur orak-arik & sayuran segar.',
        tersedia: true,
        favorit: true,
        imageUrl: '/src/assets/images/menu_indomie_nyemek_1797424510082.jpg',
        motif: 'mie_bowl',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_nasi_goreng',
        nama: 'Nasi Goreng Kampung Telur',
        kategori: 'makanan',
        harga: 22000,
        hargaPromo: 19000,
        promoAktif: true,
        deskripsi: 'Nasi goreng bumbu rempah rumahan dengan telur mata sapi dan kerupuk.',
        tersedia: true,
        favorit: false,
        motif: 'nasi_telur',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_roti_bakar',
        nama: 'Roti Bakar Cokelat Keju',
        kategori: 'cemilan',
        harga: 16000,
        deskripsi: 'Roti panggang mentega hangat berisi cokelat lumer dan taburan keju parut.',
        tersedia: true,
        favorit: true,
        imageUrl: '/src/assets/images/menu_roti_bakar_1797424511401.jpg',
        motif: 'roti_bakar',
        diperbaruiPada: nowIso,
      },
      {
        id: 'menu_pisang_goreng',
        nama: 'Pisang Goreng Krispi',
        kategori: 'cemilan',
        harga: 14000,
        deskripsi: 'Pisang kepok manis balut tepung renyah, nikmat untuk teman santai di kafe.',
        tersedia: true,
        favorit: false,
        imageUrl: '/src/assets/images/menu_pisang_goreng_1797424510322.jpg',
        motif: 'pisang_goreng',
        diperbaruiPada: nowIso,
      },
    ],
    pelanggan: [],
    pesanan: [],
    logStamp: [],
    // Mulai bersih dari nol kunjungan (0=Minggu .. 6=Sabtu)
    baselineKunjunganHarian: {
      0: 0,
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
      6: 0,
    },
    seedTimestamp: nowIso,
    nomorUrutPesanan: 0,
  };
}
