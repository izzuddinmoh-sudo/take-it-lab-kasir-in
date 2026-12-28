import {
  DEFAULT_MIN_ORDER_FOR_STAMP,
  type LogStamp,
  type MenuItem,
  type MetodePembayaran,
  type Pelanggan,
  type PengaturanWarkop,
  type Pesanan,
  type SegmenPelanggan,
} from '../types/warkop';

/** Format angka ke Rupiah tanpa desimal (misal: Rp 18.000). */
export function formatRupiah(nominal: number): string {
  const safe = Number.isFinite(nominal) ? Math.round(nominal) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

/** Cek apakah harga promo pada menu sedang aktif dan valid (lebih rendah dari harga normal). */
export function isMenuPromoActive(
  item: Pick<MenuItem, 'harga' | 'hargaPromo' | 'promoAktif'>
): boolean {
  return (
    Boolean(item.promoAktif) &&
    typeof item.hargaPromo === 'number' &&
    Number.isFinite(item.hargaPromo) &&
    item.hargaPromo > 0 &&
    item.hargaPromo < item.harga
  );
}

/** Ambil harga jual efektif menu (harga promo jika aktif, selain itu harga normal). */
export function getEffectiveMenuPrice(
  item: Pick<MenuItem, 'harga' | 'hargaPromo' | 'promoAktif'>
): number {
  return isMenuPromoActive(item) ? Math.round(item.hargaPromo as number) : item.harga;
}

/** Bersihkan nomor HP menjadi hanya digit untuk pencarian & perbandingan konsisten. */
export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('62') && digits.length >= 10) {
    return '0' + digits.slice(2);
  }
  if (digits.startsWith('8') && digits.length >= 9) {
    return '0' + digits;
  }
  return digits;
}

/** Format nomor HP menjadi format internasional 628xxx khusus tautan wa.me. */
export function formatPhoneForWa(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

/** Tampilkan nomor HP agar rapi dibaca (misal: 0812-3456-7890). */
export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 9) return raw.trim();
  const part1 = digits.slice(0, 4);
  const part2 = digits.slice(4, 8);
  const part3 = digits.slice(8);
  return `${part1}-${part2}-${part3}`;
}

/** Tampilkan nomor WhatsApp kontak warkop dalam format rapi (misal: 0815-5372-5589). */
export function formatWaDisplay(raw: string): string {
  return formatPhoneDisplay(normalizePhoneDigits(raw) || raw);
}

/** Hitung selisih hari bulat dari tanggal ISO hingga sekarang. */
export function hitungHariSejak(isoDate: string): number {
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) return 0;
  const diffMs = Date.now() - then;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/** Tampilkan waktu relatif ramah dalam Bahasa Indonesia. */
export function formatWaktuRelatif(isoDate: string): string {
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) return '-';
  const diffMin = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Kemarin';
  if (diffDay < 30) return `${diffDay} hari lalu`;
  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth} bulan lalu`;
}

export const NAMA_BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const NAMA_BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

/** Format jam singkat lokal (misal: 14.25). */
export function formatJam(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

/** Format tanggal singkat lokal (misal: 16 Des 2026). */
export function formatTanggalSingkat(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '-';
  return `${date.getDate()} ${NAMA_BULAN_SINGKAT_ID[date.getMonth()]} ${date.getFullYear()}`;
}

/** Ubah Date menjadi string YYYY-MM-DD sesuai zona waktu lokal browser. */
export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Cek apakah tanggal ISO berada pada hari kalender yang sama dengan hari ini. */
export function isHariIni(isoDate?: string): boolean {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** Cari profil pelanggan yang cocok berdasarkan nomor HP atau nama lengkap/sebagian. */
export function findMatchingCustomer(
  pelangganList: Pelanggan[],
  namaInput: string,
  phoneInput: string
): Pelanggan | undefined {
  const normalizedPhone = normalizePhoneDigits(phoneInput);
  if (normalizedPhone.length >= 6) {
    const exactPhone = pelangganList.find(
      (p) => normalizePhoneDigits(p.nomorHp) === normalizedPhone
    );
    if (exactPhone) return exactPhone;

    const tailPhone = pelangganList.find((p) =>
      normalizePhoneDigits(p.nomorHp).endsWith(normalizedPhone)
    );
    if (tailPhone) return tailPhone;
  }

  const trimmedName = namaInput.trim().toLowerCase();
  if (trimmedName.length >= 3) {
    const exactName = pelangganList.find(
      (p) => p.nama.trim().toLowerCase() === trimmedName
    );
    if (exactName) return exactName;

    const firstWordMatches = pelangganList.filter((p) =>
      p.nama.trim().toLowerCase().startsWith(trimmedName)
    );
    if (firstWordMatches.length === 1) return firstWordMatches[0];
  }

  return undefined;
}

/** Cari daftar pelanggan berdasarkan nama atau nomor HP/WA (mendukung 08, +62, maupun potongan digit). */
export function searchCustomers(
  pelangganList: Pelanggan[],
  query: string,
  limit = 6
): Pelanggan[] {
  const q = query.trim().toLowerCase();
  const rawDigits = query.replace(/\D/g, '');
  const normDigits = normalizePhoneDigits(query);
  if (!q && rawDigits.length === 0) return [];

  return pelangganList
    .filter((p) => {
      if (q && p.nama.toLowerCase().includes(q)) return true;
      if (rawDigits.length > 0) {
        const pNorm = normalizePhoneDigits(p.nomorHp);
        const pRaw = p.nomorHp.replace(/\D/g, '');
        if (pNorm.includes(rawDigits) || pRaw.includes(rawDigits)) return true;
        if (normDigits.length > 0 && pNorm.includes(normDigits)) return true;
        if (rawDigits.startsWith('62') && pNorm.includes('0' + rawDigits.slice(2))) return true;
      }
      return false;
    })
    .slice(0, limit);
}

/** Jumlah hadiah utama siap klaim yang tersimpan dari siklus sebelumnya. */
export function getUnclaimedMainRewards(
  pelanggan: Pick<Pelanggan, 'hadiahUtamaTersedia'>
): number {
  return typeof pelanggan.hadiahUtamaTersedia === 'number' &&
    Number.isFinite(pelanggan.hadiahUtamaTersedia)
    ? Math.max(0, Math.floor(pelanggan.hadiahUtamaTersedia))
    : 0;
}

/** Nomor putaran/siklus kartu stamp aktif (minimal 1). */
export function getActiveCycleNumber(
  pelanggan: Pick<Pelanggan, 'siklusSaatIni' | 'hadiahUtamaDiklaim' | 'hadiahUtamaTersedia'>
): number {
  if (
    typeof pelanggan.siklusSaatIni === 'number' &&
    Number.isFinite(pelanggan.siklusSaatIni) &&
    pelanggan.siklusSaatIni >= 1
  ) {
    return Math.floor(pelanggan.siklusSaatIni);
  }
  return Math.max(
    1,
    Math.max(0, pelanggan.hadiahUtamaDiklaim || 0) + getUnclaimedMainRewards(pelanggan) + 1
  );
}

/** Total siklus penuh yang telah diselesaikan pelanggan sepanjang waktu. */
export function getCompletedCyclesCount(
  pelanggan: Pick<Pelanggan, 'siklusSaatIni' | 'hadiahUtamaDiklaim' | 'hadiahUtamaTersedia'>
): number {
  return Math.max(0, getActiveCycleNumber(pelanggan) - 1);
}

export interface RewardStatus {
  hadiahUtamaSiap: boolean;
  /** Hadiah utama yang tersimpan dari siklus yang sudah otomatis selesai & reset. */
  hadiahUtamaTersedia: number;
  /** Total hadiah utama siap klaim (termasuk data lama dengan stamp >= target). */
  jumlahHadiahUtamaSiap: number;
  bonusTengahSiap: boolean;
  adaHadiahSiap: boolean;
  targetBerikutnyaLabel: string;
  targetBerikutnyaAngka: number;
  sisaKeTargetBerikutnya: number;
  sisaKeHadiahUtama: number;
  namaHadiahSiap: string;
  jenisHadiahSiap: 'utama' | 'bonus' | null;
}

/** Evaluasi status kelayakan bonus tengah dan hadiah utama pelanggan. */
export function getRewardStatus(
  pelanggan: Pick<
    Pelanggan,
    'stampSaatIni' | 'bonusTengahDiklaimSiklusIni' | 'hadiahUtamaTersedia'
  >,
  pengaturan: PengaturanWarkop
): RewardStatus {
  const { targetStamp, bonusTengahAt, namaBonusTengah, namaHadiahUtama } = pengaturan;
  const safeTarget = Math.max(1, targetStamp);
  const stamp = Math.max(0, pelanggan.stampSaatIni);

  const hadiahUtamaTersedia = getUnclaimedMainRewards(pelanggan);
  const legacyMainReady = Math.floor(stamp / safeTarget);
  const jumlahHadiahUtamaSiap = hadiahUtamaTersedia + legacyMainReady;
  const hadiahUtamaSiap = jumlahHadiahUtamaSiap > 0;
  const bonusTengahSiap =
    bonusTengahAt > 0 &&
    bonusTengahAt < safeTarget &&
    stamp >= bonusTengahAt &&
    !pelanggan.bonusTengahDiklaimSiklusIni;

  const sisaKeHadiahUtama = Math.max(0, safeTarget - stamp);
  const menujuBonus =
    bonusTengahAt > 0 &&
    bonusTengahAt < safeTarget &&
    !pelanggan.bonusTengahDiklaimSiklusIni &&
    stamp < bonusTengahAt;

  const targetBerikutnyaAngka = menujuBonus ? bonusTengahAt : safeTarget;
  const targetBerikutnyaLabel = menujuBonus ? namaBonusTengah : namaHadiahUtama;
  const sisaKeTargetBerikutnya = Math.max(0, targetBerikutnyaAngka - stamp);

  let namaHadiahSiap = '';
  let jenisHadiahSiap: 'utama' | 'bonus' | null = null;
  if (hadiahUtamaSiap) {
    namaHadiahSiap = namaHadiahUtama;
    jenisHadiahSiap = 'utama';
  } else if (bonusTengahSiap) {
    namaHadiahSiap = namaBonusTengah;
    jenisHadiahSiap = 'bonus';
  }

  return {
    hadiahUtamaSiap,
    hadiahUtamaTersedia,
    jumlahHadiahUtamaSiap,
    bonusTengahSiap,
    adaHadiahSiap: hadiahUtamaSiap || bonusTengahSiap,
    targetBerikutnyaLabel,
    targetBerikutnyaAngka,
    sisaKeTargetBerikutnya,
    sisaKeHadiahUtama,
    namaHadiahSiap,
    jenisHadiahSiap,
  };
}

export interface SegmentMeta {
  id: SegmenPelanggan;
  label: string;
  deskripsiSingkat: string;
  textClass: string;
}

export const SEGMENT_LIST: SegmentMeta[] = [
  {
    id: 'hadiah_siap',
    label: 'Hadiah Siap Diklaim',
    deskripsiSingkat: 'Sudah mencapai bonus tengah atau hadiah utama.',
    textClass: 'text-pandan font-semibold',
  },
  {
    id: 'hampir_dapat',
    label: 'Hampir Dapat Hadiah',
    deskripsiSingkat: 'Tinggal 1–2 stamp lagi menuju bonus atau hadiah.',
    textClass: 'text-aren font-semibold',
  },
  {
    id: 'setia_aktif',
    label: 'Pelanggan Setia / Aktif',
    deskripsiSingkat: 'Rutin mampir dalam 2 minggu terakhir.',
    textClass: 'text-ink font-medium',
  },
  {
    id: 'mulai_jarang',
    label: 'Mulai Jarang Datang',
    deskripsiSingkat: 'Belum berkunjung 14–29 hari terakhir.',
    textClass: 'text-aren font-medium',
  },
  {
    id: 'lama_tidak_mampir',
    label: 'Sudah Lama Tidak Mampir',
    deskripsiSingkat: 'Belum berkunjung 30 hari atau lebih.',
    textClass: 'text-alert font-medium',
  },
];

export const SEGMENT_MAP: Record<SegmenPelanggan, SegmentMeta> = SEGMENT_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SegmenPelanggan, SegmentMeta>
);

/** Kelompokkan pelanggan secara otomatis berdasarkan progres stamp & recency kunjungan. */
export function classifyCustomerSegment(
  pelanggan: Pelanggan,
  pengaturan: PengaturanWarkop
): SegmenPelanggan {
  const reward = getRewardStatus(pelanggan, pengaturan);
  if (reward.adaHadiahSiap) return 'hadiah_siap';

  const hariSejak = hitungHariSejak(pelanggan.terakhirBerkunjung);
  if (hariSejak >= 30) return 'lama_tidak_mampir';

  if (reward.sisaKeTargetBerikutnya >= 1 && reward.sisaKeTargetBerikutnya <= 2 && hariSejak < 21) {
    return 'hampir_dapat';
  }

  if (hariSejak >= 14) return 'mulai_jarang';
  return 'setia_aktif';
}

/** Susun pesan sapaan WhatsApp otomatis yang ramah dan relevan sesuai status pelanggan. */
export function buildWhatsAppGreeting(
  pelanggan: Pelanggan,
  pengaturan: PengaturanWarkop
): { segmen: SegmenPelanggan; message: string; url: string } {
  const segmen = classifyCustomerSegment(pelanggan, pengaturan);
  const reward = getRewardStatus(pelanggan, pengaturan);
  const hariSejak = hitungHariSejak(pelanggan.terakhirBerkunjung);
  const namaDepan = pelanggan.nama.trim().split(/\s+/)[0] || pelanggan.nama;
  const warkop = pengaturan.namaWarkop;

  let message = '';
  switch (segmen) {
    case 'hadiah_siap': {
      const jenis = reward.jenisHadiahSiap === 'utama' ? 'hadiah utama' : 'bonus tengah';
      if (reward.jenisHadiahSiap === 'utama' && reward.hadiahUtamaTersedia > 0) {
        message = `Halo Kak ${namaDepan}, kabar baik dari ${warkop}! Siklus kartu stamp Kakak sudah selesai dan ${jenis} (${reward.namaHadiahSiap}) siap diklaim (progres putaran baru saat ini ${pelanggan.stampSaatIni}/${pengaturan.targetStamp}). Yuk mampir kapan saja, cukup sebutkan nama atau nomor WA ini ke kasir ya.`;
      } else {
        message = `Halo Kak ${namaDepan}, kabar baik dari ${warkop}! Stamp Kakak sekarang sudah ${pelanggan.stampSaatIni}/${pengaturan.targetStamp} dan ${jenis} (${reward.namaHadiahSiap}) sudah siap diklaim. Yuk mampir kapan saja, cukup sebutkan nama atau nomor WA ini ke kasir ya.`;
      }
      break;
    }
    case 'hampir_dapat': {
      message = `Halo Kak ${namaDepan}, semangat hari ini! Sekadar info dari ${warkop}, stamp Kakak sekarang ${pelanggan.stampSaatIni}/${pengaturan.targetStamp} — tinggal ${reward.sisaKeTargetBerikutnya} stamp lagi untuk dapat ${reward.targetBerikutnyaLabel}. Mampir ngopi yuk biar makin dekat!`;
      break;
    }
    case 'setia_aktif': {
      message = `Halo Kak ${namaDepan}, terima kasih ya sudah sering mampir ke ${warkop}. Saat ini saldo stamp Kakak ${pelanggan.stampSaatIni}/${pengaturan.targetStamp}. Lagi pengen ngopi atau nyemil hari ini? Ditunggu di kedai ya Kak!`;
      break;
    }
    case 'mulai_jarang': {
      message = `Halo Kak ${namaDepan}, apa kabar? Rasanya sudah sekitar ${hariSejak} hari nih belum mampir ke ${warkop}. Saldo stamp Kakak (${pelanggan.stampSaatIni}/${pengaturan.targetStamp}) masih tersimpan aman kok. Kalau lagi santai, mampir ngopi sebentar yuk!`;
      break;
    }
    case 'lama_tidak_mampir': {
      message = `Halo Kak ${namaDepan}, lama tidak berjumpa! Kami di ${warkop} kangen nih. Tenang saja, ${pelanggan.stampSaatIni} stamp Kakak masih aman tersimpan. Kapan-kapan mampir lagi ya buat ngopi santai, kami tunggu!`;
      break;
    }
  }

  const waPhone = formatPhoneForWa(pelanggan.nomorHp);
  const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
  return { segmen, message, url };
}

export interface DailyVisitPoint {
  dayIndex: number; // 0=Minggu .. 6=Sabtu
  labelSingkat: string;
  labelPenuh: string;
  total: number;
  rataRata: number;
}

const ORDERED_WEEKDAYS: Array<{ index: number; singkat: string; penuh: string }> = [
  { index: 1, singkat: 'Sen', penuh: 'Senin' },
  { index: 2, singkat: 'Sel', penuh: 'Selasa' },
  { index: 3, singkat: 'Rab', penuh: 'Rabu' },
  { index: 4, singkat: 'Kam', penuh: 'Kamis' },
  { index: 5, singkat: 'Jum', penuh: 'Jumat' },
  { index: 6, singkat: 'Sab', penuh: 'Sabtu' },
  { index: 0, singkat: 'Min', penuh: 'Minggu' },
];

/** Hitung tren kunjungan 4 minggu terakhir murni dari riwayat stamp asli di Firestore. */
export function buildWeeklyVisitTrend(
  _baseline: Record<number, number>,
  logStamp: LogStamp[],
  _seedTimestamp: string
): DailyVisitPoint[] {
  const perDay: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const windowStartMs = Date.now() - 28 * 24 * 60 * 60 * 1000;

  for (const log of logStamp) {
    if (log.tipe !== 'tambah_pesanan' && log.tipe !== 'tambah_manual') continue;
    const t = new Date(log.dibuatPada).getTime();
    if (Number.isFinite(t) && t >= windowStartMs) {
      const d = new Date(t).getDay();
      perDay[d] = (perDay[d] ?? 0) + 1;
    }
  }

  return ORDERED_WEEKDAYS.map((day) => {
    const total = perDay[day.index] ?? 0;
    return {
      dayIndex: day.index,
      labelSingkat: day.singkat,
      labelPenuh: day.penuh,
      total,
      rataRata: Math.round((total / 4) * 10) / 10,
    };
  });
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export const KATEGORI_LABEL: Record<string, string> = {
  semua: 'Semua',
  minuman: 'Minuman',
  makanan: 'Makanan',
  cemilan: 'Cemilan',
};

export interface CategoryVisualStyle {
  label: string;
  cardClass: string;
  badgeClass: string;
  dotClass: string;
  tabActiveClass: string;
}

/** Gaya visual konsisten untuk membedakan Makanan (hangat/terakota) vs Minuman (dingin/slate). */
export function getCategoryStyle(kategori?: string): CategoryVisualStyle {
  switch (kategori) {
    case 'makanan':
      return {
        label: 'Makanan',
        cardClass: 'border-amber-200/90 bg-[#fffaf5] hover:border-amber-300',
        badgeClass: 'border-amber-300/80 bg-amber-100/90 text-amber-900',
        dotClass: 'bg-amber-600',
        tabActiveClass: 'bg-amber-800 text-white shadow-soft',
      };
    case 'minuman':
      return {
        label: 'Minuman',
        cardClass: 'border-slate-300/85 bg-[#f4f7fb] hover:border-slate-400/90',
        badgeClass: 'border-slate-300/90 bg-slate-200/80 text-slate-800',
        dotClass: 'bg-slate-600',
        tabActiveClass: 'bg-slate-800 text-white shadow-soft',
      };
    case 'cemilan':
      return {
        label: 'Cemilan',
        cardClass: 'border-neutral-200/90 bg-surface hover:border-neutral-300',
        badgeClass: 'border-neutral-300/80 bg-neutral-100 text-neutral-700',
        dotClass: 'bg-neutral-500',
        tabActiveClass: 'bg-neutral-800 text-white shadow-soft',
      };
    default:
      return {
        label: 'Menu',
        cardClass: 'border-line/80 bg-surface hover:border-neutral-300',
        badgeClass: 'border-line bg-subtle text-muted',
        dotClass: 'bg-neutral-400',
        tabActiveClass: 'bg-pandan text-ivory shadow-soft',
      };
  }
}

/** Pastikan tautan eksternal memakai skema http/https sebelum dipasang ke href. */
export function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getOrderPaymentMethod(
  order: Pick<Pesanan, 'metodePembayaran'>
): MetodePembayaran {
  return order.metodePembayaran === 'qris' ? 'qris' : 'kasir';
}

export function getOrderServingLabel(
  order: Pick<Pesanan, 'tipe' | 'nomorMeja' | 'tipePengantaran'>
): string {
  if (order.tipe === 'meja') return `Meja ${order.nomorMeja}`;
  if (order.tipePengantaran === 'kurir') return 'Take Away · Kurir';
  return 'Take Away · Ambil Sendiri';
}

/** Susun tautan WhatsApp konfirmasi otomatis berisi nama pemesan dan total pesanan. */
export function buildOrderWhatsAppUrl(
  order: Pick<
    Pesanan,
    'kodePesanan' | 'namaPelanggan' | 'totalBayar' | 'metodePembayaran' | 'tipePengantaran'
  >,
  pengaturan: Pick<PengaturanWarkop, 'namaWarkop' | 'nomorWhatsApp'>
): string | null {
  const waPhone = formatPhoneForWa(pengaturan.nomorWhatsApp || '081553725589');
  if (waPhone.length < 10) return null;

  const isQris = getOrderPaymentMethod(order) === 'qris';
  const isKurir = order.tipePengantaran === 'kurir';
  const details: string[] = [];
  if (isQris) details.push('QRIS');
  if (isKurir) details.push('Kurir TAKE IT LAB');
  const note = details.length > 0 ? ` (${details.join(' · ')})` : '';
  const suffix = isQris
    ? ' Berikut saya kirimkan bukti pembayaran QRIS.'
    : ' Mohon konfirmasi pengantarannya ya, terima kasih!';

  const message = `Halo ${pengaturan.namaWarkop}, saya ${order.namaPelanggan.trim()}. Saya ingin konfirmasi pesanan ${order.kodePesanan} dengan total ${formatRupiah(order.totalBayar)}${note}.${suffix}`;
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

/** Hitung subtotal belanja produk saja (tidak termasuk ongkir kurir). */
export function getOrderProductSubtotal(
  order: Pick<Pesanan, 'items' | 'totalBayar' | 'ongkir'>
): number {
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items.reduce(
      (sum, item) => sum + Math.max(0, item.hargaSatuan) * Math.max(0, item.jumlah),
      0
    );
  }
  return Math.max(0, (order.totalBayar || 0) - (order.ongkir ?? 0));
}

export function getMinOrderForStamp(
  pengaturan: Pick<PengaturanWarkop, 'minOrderForStamp'>
): number {
  return typeof pengaturan.minOrderForStamp === 'number' &&
    Number.isFinite(pengaturan.minOrderForStamp) &&
    pengaturan.minOrderForStamp >= 0
    ? Math.round(pengaturan.minOrderForStamp)
    : DEFAULT_MIN_ORDER_FOR_STAMP;
}

export function isEligibleForStamp(
  productSubtotal: number,
  pengaturan: Pick<PengaturanWarkop, 'minOrderForStamp'>
): boolean {
  const min = getMinOrderForStamp(pengaturan);
  return min <= 0 || productSubtotal >= min;
}

export interface TodayStampInfo {
  alreadyEarnedToday: boolean;
  netEarnedToday: number;
  lastStampAt?: string;
}

/**
 * Evaluasi apakah pelanggan sudah menerima stamp hari ini (maksimal 1x/hari kalender).
 * Melacak log hari ini secara kronologis agar koreksi -1 atas kesalahan input hari ini
 * membuka kembali kuota harian, tanpa membatalkan stamp yang baru masuk setelah koreksi
 * kesalahan dari hari sebelumnya.
 */
export function getTodayStampInfo(
  pelanggan: Pick<Pelanggan, 'id' | 'terakhirDapatStamp'> | null | undefined,
  logStamp: LogStamp[] = []
): TodayStampInfo {
  if (!pelanggan) {
    return { alreadyEarnedToday: false, netEarnedToday: 0 };
  }

  const todayLogs = logStamp
    .filter(
      (log) =>
        log.pelangganId === pelanggan.id &&
        isHariIni(log.dibuatPada) &&
        (log.tipe === 'tambah_pesanan' ||
          log.tipe === 'tambah_manual' ||
          log.tipe === 'koreksi_kurang')
    )
    .sort((a, b) => a.dibuatPada.localeCompare(b.dibuatPada));

  if (todayLogs.length > 0) {
    let netEarnedToday = 0;
    let latestAddedToday: string | undefined;

    for (const log of todayLogs) {
      if (log.tipe === 'tambah_pesanan' || log.tipe === 'tambah_manual') {
        netEarnedToday += Math.max(1, Math.round(log.perubahanStamp || 1));
        latestAddedToday = log.dibuatPada;
      } else if (log.tipe === 'koreksi_kurang') {
        const deduction = Math.max(1, Math.round(Math.abs(log.perubahanStamp || 1)));
        netEarnedToday = Math.max(0, netEarnedToday - deduction);
      }
    }

    return {
      alreadyEarnedToday: netEarnedToday > 0,
      netEarnedToday,
      lastStampAt: netEarnedToday > 0 ? latestAddedToday : undefined,
    };
  }

  if (pelanggan.terakhirDapatStamp && isHariIni(pelanggan.terakhirDapatStamp)) {
    return {
      alreadyEarnedToday: true,
      netEarnedToday: 1,
      lastStampAt: pelanggan.terakhirDapatStamp,
    };
  }

  return { alreadyEarnedToday: false, netEarnedToday: 0 };
}

/** Ganti placeholder {nama} pada template broadcast dengan nama pelanggan. */
export function formatBroadcastMessage(template: string, customerName: string): string {
  const resolved = customerName.trim() || 'Sahabat TAKE IT LAB';
  return template.replace(/\{nama\}/gi, resolved);
}
