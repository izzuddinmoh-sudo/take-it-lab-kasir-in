/**
 * Model data utama aplikasi operasional warkop (single-tenant).
 * Struktur field disusun rata dan serializable agar siap dipetakan langsung
 * ke koleksi Firebase Firestore atau tabel Supabase di tahap integrasi cloud.
 */

export type RoleTab = 'customer' | 'kasir' | 'owner';

export type KategoriMenu = 'minuman' | 'makanan' | 'cemilan';

export type MotifMenu =
  | 'kopi_es'
  | 'kopi_panas'
  | 'teh_tarik'
  | 'jahe_susu'
  | 'jeruk_es'
  | 'mie_bowl'
  | 'nasi_telur'
  | 'roti_bakar'
  | 'pisang_goreng'
  | 'kentang_sosis';

/** Koleksi/tabel: menus */
export interface MenuItem {
  id: string;
  nama: string;
  kategori: KategoriMenu;
  harga: number;
  /** Harga promo opsional yang berlaku saat promoAktif bernilai true. */
  hargaPromo?: number;
  /** Mengaktifkan harga promo pada katalog menu, keranjang, dan perhitungan transaksi. */
  promoAktif?: boolean;
  deskripsi: string;
  tersedia: boolean;
  favorit: boolean;
  imageUrl?: string;
  motif: MotifMenu;
  diperbaruiPada: string;
}

/** Koleksi/tabel: customers */
export interface Pelanggan {
  id: string;
  nama: string;
  nomorHp: string;
  /** Saldo stamp pada siklus berjalan (otomatis kembali ke 0 saat mencapai target). */
  stampSaatIni: number;
  /** Nomor putaran/siklus kartu stamp aktif (dimulai dari 1, bertambah otomatis saat penuh). */
  siklusSaatIni?: number;
  /** Jumlah hadiah utama siap klaim dari siklus yang telah selesai dan belum diserahkan. */
  hadiahUtamaTersedia?: number;
  /** Menandai apakah bonus tengah sudah diklaim pada siklus stamp saat ini. */
  bonusTengahDiklaimSiklusIni: boolean;
  totalStampSeumurHidup: number;
  totalKunjungan: number;
  bonusTengahDiklaim: number;
  hadiahUtamaDiklaim: number;
  terakhirBerkunjung: string;
  /** Waktu ISO terakhir pelanggan menerima +1 stamp (untuk batas maksimal 1x/hari). */
  terakhirDapatStamp?: string;
  dibuatPada: string;
}

export interface ItemPesanan {
  menuId: string;
  namaMenu: string;
  hargaSatuan: number;
  jumlah: number;
  catatan: string;
}

export type TipePesanan = 'meja' | 'bungkus';

export type MetodePembayaran = 'kasir' | 'qris';

export type TipePengantaran = 'ambil_sendiri' | 'kurir';

export const ONGKIR_KURIR_KOTA = 10000;

export const DEFAULT_MIN_ORDER_FOR_STAMP = 50000;

export type StatusPesanan = 'menunggu' | 'selesai' | 'dibatalkan';

/** Koleksi/tabel: orders */
export interface Pesanan {
  id: string;
  kodePesanan: string;
  pelangganId?: string;
  namaPelanggan: string;
  nomorHp: string;
  tipe: TipePesanan;
  nomorMeja: string;
  items: ItemPesanan[];
  catatanUmum: string;
  totalBayar: number;
  status: StatusPesanan;
  stampDiberikan: boolean;
  /** Metode pembayaran pilihan pelanggan (default 'kasir' untuk pesanan lama). */
  metodePembayaran?: MetodePembayaran;
  /** Sub-opsi pengantaran khusus pesanan bungkus / Take Away. */
  tipePengantaran?: TipePengantaran;
  /** Biaya ongkos kirim (Rp 10.000 jika memakai Kurir TAKE IT LAB). */
  ongkir?: number;
  /** Alamat lengkap pengiriman khusus Kurir TAKE IT LAB. */
  alamatPengiriman?: string;
  /** Tautan Google Maps titik pengiriman khusus Kurir TAKE IT LAB. */
  linkMapsPengiriman?: string;
  /** Bukti transfer pembayaran QRIS (data URL ringan terkompresi). */
  buktiBayarUrl?: string;
  /** Menandai stamp diberikan lewat override PIN Owner meski di bawah minimal belanja. */
  stampOverrideOwner?: boolean;
  /** Nama kasir yang memproses (mengonfirmasi/membatalkan) pesanan. */
  namaKasir?: string;
  dibuatPada: string;
  diselesaikanPada?: string;
}

export type TipeLogStamp =
  | 'tambah_pesanan'
  | 'tambah_manual'
  | 'koreksi_kurang'
  | 'siklus_selesai'
  | 'tukar_bonus_tengah'
  | 'tukar_hadiah_utama';

/** Koleksi/tabel: stamp_logs */
export interface LogStamp {
  id: string;
  pelangganId: string;
  namaPelanggan: string;
  tipe: TipeLogStamp;
  perubahanStamp: number;
  stampSesudah: number;
  keterangan: string;
  pesananKode?: string;
  /** Nama kasir yang mencatat aktivitas stamp atau penukaran hadiah. */
  namaKasir?: string;
  dibuatPada: string;
}

export interface BroadcastTemplate {
  judulPromo: string;
  isiPesan: string;
  tampilkanBanner: boolean;
  diperbaruiPada?: string;
}

/** Dokumen tunggal/tabel: settings */
export interface PengaturanWarkop {
  namaWarkop: string;
  tagline: string;
  /** Teks sambutan di bawah judul utama halaman pelanggan. */
  teksSambutan: string;
  alamatSingkat: string;
  jamBuka: string;
  linkMaps: string;
  linkReviewGoogle: string;
  /** Nomor WhatsApp resmi warkop (WA Only) untuk kontak & konfirmasi pesanan. */
  nomorWhatsApp: string;
  /** URL atau data URL gambar kode QRIS untuk pembayaran pelanggan. */
  qrisImageUrl: string;
  /** URL atau data URL foto di sisi kanan kartu Ulasan Pelanggan (kosong = foto default kafe). */
  reviewCardImageUrl: string;
  /** Tautan akun Instagram resmi warkop (opsional). */
  linkInstagram: string;
  /** Tautan akun TikTok resmi warkop (opsional). */
  linkTiktok: string;
  /** Minimal subtotal belanja produk (di luar ongkir) untuk mendapatkan 1 stamp. */
  minOrderForStamp: number;
  /** Template pesan sapaan promo & opsi banner di halaman pelanggan. */
  broadcastTemplate: BroadcastTemplate;
  targetStamp: number;
  bonusTengahAt: number;
  namaBonusTengah: string;
  syaratBonusTengah: string;
  namaHadiahUtama: string;
  syaratHadiahUtama: string;
  jumlahMeja: number;
  /** Daftar pilihan nama kasir yang bertugas untuk memudahkan pergantian shift. */
  daftarKasir: string[];
  /** PIN (4–6 digit) untuk mengunci akses Layar Kasir (/kasir). */
  pinKasir: string;
  /** PIN (4–6 digit) untuk mengunci akses Dasbor Owner (/owner). */
  pinOwner: string;
  /** Ukuran default kertas nota thermal ('58mm' atau '80mm'). */
  paperWidth?: ThermalPaperWidth;
}

export type ThermalPaperWidth = '58mm' | '80mm';

export type SegmenPelanggan =
  | 'hadiah_siap'
  | 'hampir_dapat'
  | 'setia_aktif'
  | 'mulai_jarang'
  | 'lama_tidak_mampir';

/**
 * Snapshot state lokal seluruh outlet.
 * Saat migrasi ke Firebase/Supabase, setiap properti ini dibaca/ditulis
 * per koleksi melalui implementasi WarkopRepository.
 */
export interface WarkopState {
  pengaturan: PengaturanWarkop;
  menu: MenuItem[];
  pelanggan: Pelanggan[];
  pesanan: Pesanan[];
  logStamp: LogStamp[];
  /** Ringkasan kunjungan historis 4 minggu terakhir per hari (0=Minggu .. 6=Sabtu). */
  baselineKunjunganHarian: Record<number, number>;
  /** Penanda waktu awal seed agar penambahan stamp baru otomatis menambah grafik harian. */
  seedTimestamp: string;
  nomorUrutPesanan: number;
}

export interface CartItem {
  menuId: string;
  jumlah: number;
  catatan: string;
}
