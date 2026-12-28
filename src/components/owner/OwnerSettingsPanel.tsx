import { useEffect, useRef, useState } from 'react';
import { getCustomerBaseUrl } from '../../utils/routing';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  KategoriMenu,
  MenuItem,
  MotifMenu,
  PengaturanWarkop,
  ThermalPaperWidth,
} from '../../types/warkop';
import { fetchMenusSnapshot, isMenuDocWithinLimit } from '../../data/firestoreService';
import { HERO_IMAGE_URL, getDefaultWelcomeText } from '../../data/seed';
import { FIREBASE_PROJECT_ID } from '../../lib/firebase';
import { compressProductPhoto, compressQrisImage, isSafeImageSrc } from '../../utils/image';
import {
  formatRupiah,
  formatWaDisplay,
  getCategoryStyle,
  getEffectiveMenuPrice,
  getSafeExternalUrl,
  isMenuPromoActive,
  KATEGORI_LABEL,
} from '../../utils/loyalty';
import { MenuImage } from '../shared/MenuImage';

interface OwnerSettingsPanelProps {
  pengaturan: PengaturanWarkop;
  menuList: MenuItem[];
  onSaveSettings: (next: PengaturanWarkop) => boolean | void;
  onPatchSettings: (patch: Partial<PengaturanWarkop>) => boolean;
  onUpsertMenu: (item: Omit<MenuItem, 'id' | 'diperbaruiPada'> & { id?: string }) => boolean;
  onRestoreMenus: (items: MenuItem[]) => { updated: number; created: number; skipped: number };
  onToggleMenuAvailability: (menuId: string) => void;
  onDeleteMenu: (menuId: string) => void;
  onClearOperationalData: () => void;
}

const MOTIF_OPTIONS: Array<{ value: MotifMenu; label: string }> = [
  { value: 'kopi_es', label: 'Minuman kopi dingin' },
  { value: 'kopi_panas', label: 'Kopi panas / cangkir' },
  { value: 'teh_tarik', label: 'Teh tarik / susu' },
  { value: 'jahe_susu', label: 'Wedang hangat' },
  { value: 'jeruk_es', label: 'Es jeruk / segar' },
  { value: 'mie_bowl', label: 'Mie / mangkuk' },
  { value: 'nasi_telur', label: 'Nasi & lauk' },
  { value: 'roti_bakar', label: 'Roti bakar' },
  { value: 'pisang_goreng', label: 'Pisang / gorengan' },
  { value: 'kentang_sosis', label: 'Kentang & sosis' },
];

const VALID_MOTIFS = new Set<MotifMenu>(MOTIF_OPTIONS.map((opt) => opt.value));

interface MenuBackupPreview {
  fileName: string;
  items: MenuItem[];
  updatedCount: number;
  createdCount: number;
  skippedCount: number;
}

function parseMenuBackupJson(
  rawText: string,
  existingIds: Set<string>
): { ok: true; items: MenuItem[]; updatedCount: number; createdCount: number; skippedCount: number } | { ok: false; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      message: 'File JSON tidak dapat dibaca. Pastikan format file backup benar.',
    };
  }

  let rawEntries: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawEntries = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.menus)) {
      rawEntries = obj.menus;
    }
  }

  if (!rawEntries) {
    return {
      ok: false,
      message: 'Struktur file tidak sesuai. File harus berupa daftar menu atau backup `menus` (.json).',
    };
  }

  if (rawEntries.length === 0) {
    return {
      ok: false,
      message: 'File backup tidak berisi data menu apa pun.',
    };
  }

  const nowIso = new Date().toISOString();
  const deduped = new Map<string, MenuItem>();
  let skippedCount = 0;

  for (const entry of rawEntries) {
    if (!entry || typeof entry !== 'object') {
      skippedCount += 1;
      continue;
    }
    const raw = entry as Record<string, unknown>;
    const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
    const rawNama = typeof raw.nama === 'string' ? raw.nama.trim() : '';
    if (!rawId || rawId.includes('/') || !rawNama) {
      skippedCount += 1;
      continue;
    }

    const kategori: KategoriMenu =
      raw.kategori === 'minuman' || raw.kategori === 'makanan' || raw.kategori === 'cemilan'
        ? raw.kategori
        : 'minuman';
    const harga =
      typeof raw.harga === 'number' && Number.isFinite(raw.harga)
        ? Math.max(0, Math.round(raw.harga))
        : Number.isFinite(Number(raw.harga))
        ? Math.max(0, Math.round(Number(raw.harga)))
        : 0;
    const rawPromo =
      typeof raw.hargaPromo === 'number' && Number.isFinite(raw.hargaPromo)
        ? Math.round(raw.hargaPromo)
        : undefined;
    const promoAktif =
      Boolean(raw.promoAktif) && rawPromo !== undefined && rawPromo > 0 && rawPromo < harga;
    const rawMotif = typeof raw.motif === 'string' ? (raw.motif as MotifMenu) : 'kopi_es';
    const motif: MotifMenu = VALID_MOTIFS.has(rawMotif) ? rawMotif : 'kopi_es';
    const rawImageUrl =
      typeof raw.imageUrl === 'string' && raw.imageUrl.trim() && isSafeImageSrc(raw.imageUrl.trim())
        ? raw.imageUrl.trim()
        : undefined;

    const item: MenuItem = {
      id: rawId,
      nama: rawNama,
      kategori,
      harga,
      hargaPromo: promoAktif ? rawPromo : undefined,
      promoAktif,
      deskripsi: typeof raw.deskripsi === 'string' ? raw.deskripsi.trim() : '',
      tersedia: typeof raw.tersedia === 'boolean' ? raw.tersedia : true,
      favorit: Boolean(raw.favorit),
      imageUrl: rawImageUrl,
      motif,
      diperbaruiPada:
        typeof raw.diperbaruiPada === 'string' && raw.diperbaruiPada.trim()
          ? raw.diperbaruiPada.trim()
          : nowIso,
    };

    if (!isMenuDocWithinLimit(item)) {
      skippedCount += 1;
      continue;
    }

    deduped.set(rawId, item);
  }

  const items = Array.from(deduped.values());
  if (items.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada item menu valid yang dapat dipulihkan dari file ini.',
    };
  }

  let updatedCount = 0;
  let createdCount = 0;
  for (const item of items) {
    if (existingIds.has(item.id)) updatedCount += 1;
    else createdCount += 1;
  }

  return { ok: true, items, updatedCount, createdCount, skippedCount };
}

interface MenuFormState {
  id?: string;
  nama: string;
  kategori: KategoriMenu;
  harga: string;
  promoAktif: boolean;
  hargaPromo: string;
  deskripsi: string;
  tersedia: boolean;
  favorit: boolean;
  motif: MotifMenu;
  imageUrl?: string;
}

const EMPTY_MENU_FORM: MenuFormState = {
  nama: '',
  kategori: 'minuman',
  harga: '',
  promoAktif: false,
  hargaPromo: '',
  deskripsi: '',
  tersedia: true,
  favorit: false,
  motif: 'kopi_es',
};

export function OwnerSettingsPanel({
  pengaturan,
  menuList,
  onSaveSettings,
  onPatchSettings,
  onUpsertMenu,
  onRestoreMenus,
  onToggleMenuAvailability,
  onDeleteMenu,
  onClearOperationalData,
}: OwnerSettingsPanelProps) {
  const [form, setForm] = useState<PengaturanWarkop>(pengaturan);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showKasirPin, setShowKasirPin] = useState(false);
  const [newCashierInput, setNewCashierInput] = useState('');
  const [cashierLinkCopied, setCashierLinkCopied] = useState(false);

  const [menuCategoryFilter, setMenuCategoryFilter] = useState<'semua' | KategoriMenu>('semua');
  const [editingMenu, setEditingMenu] = useState<MenuFormState | null>(null);
  const [menuError, setMenuError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoInfo, setPhotoInfo] = useState('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [qrisError, setQrisError] = useState('');
  const [qrisInfo, setQrisInfo] = useState('');
  const [isProcessingQris, setIsProcessingQris] = useState(false);
  const [qrisPreviewFailed, setQrisPreviewFailed] = useState(false);
  const [reviewImgError, setReviewImgError] = useState('');
  const [reviewImgInfo, setReviewImgInfo] = useState('');
  const [isProcessingReviewImg, setIsProcessingReviewImg] = useState(false);
  const [reviewImgPreviewFailed, setReviewImgPreviewFailed] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isExportingMenus, setIsExportingMenus] = useState(false);
  const [isReadingBackup, setIsReadingBackup] = useState(false);
  const [menuBackupPreview, setMenuBackupPreview] = useState<MenuBackupPreview | null>(null);
  const [menuBackupStatus, setMenuBackupStatus] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [paperSavedNotice, setPaperSavedNotice] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);
  const reviewImgInputRef = useRef<HTMLInputElement>(null);
  const menuBackupInputRef = useRef<HTMLInputElement>(null);
  const menuFormRef = useRef<HTMLFormElement>(null);
  const photoRequestIdRef = useRef(0);
  const qrisRequestIdRef = useRef(0);
  const reviewImgRequestIdRef = useRef(0);

  useEffect(() => {
    setForm(pengaturan);
    setQrisPreviewFailed(false);
    setReviewImgPreviewFailed(false);
  }, [pengaturan]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessingQris || isProcessingReviewImg) return;
    setSettingsError('');
    setSettingsSaved(false);

    if (!form.namaWarkop.trim()) {
      setSettingsError('Nama warkop tidak boleh kosong.');
      return;
    }
    const target = Number(form.targetStamp);
    const bonusAt = Number(form.bonusTengahAt);
    const meja = Number(form.jumlahMeja);
    const minOrder = Number(form.minOrderForStamp);

    if (!Number.isInteger(target) || target < 3 || target > 20) {
      setSettingsError('Target jumlah stamp harus antara 3 sampai 20.');
      return;
    }
    if (!Number.isInteger(bonusAt) || bonusAt < 0 || bonusAt >= target) {
      setSettingsError(
        `Stamp bonus tengah harus lebih kecil dari target (${target}), atau isi 0 jika tanpa bonus tengah.`
      );
      return;
    }
    if (!Number.isInteger(minOrder) || minOrder < 0 || minOrder > 10_000_000) {
      setSettingsError('Minimal transaksi stamp harus antara Rp 0 sampai Rp 10.000.000.');
      return;
    }
    if (!Number.isInteger(meja) || meja < 1 || meja > 60) {
      setSettingsError('Jumlah meja harus antara 1 sampai 60.');
      return;
    }

    const trimmedMaps = form.linkMaps.trim();
    if (trimmedMaps && !getSafeExternalUrl(trimmedMaps)) {
      setSettingsError('Link Google Maps harus diawali dengan https:// atau http://.');
      return;
    }
    const trimmedReview = form.linkReviewGoogle.trim();
    if (trimmedReview && !getSafeExternalUrl(trimmedReview)) {
      setSettingsError('Link Review Google harus diawali dengan https:// atau http://.');
      return;
    }
    const cleanedWa = (form.nomorWhatsApp ?? '').replace(/\D/g, '');
    if (cleanedWa.length > 0 && cleanedWa.length < 8) {
      setSettingsError('Nomor WhatsApp warkop minimal 8 digit angka.');
      return;
    }
    const trimmedInstagram = (form.linkInstagram ?? '').trim();
    if (trimmedInstagram && !getSafeExternalUrl(trimmedInstagram)) {
      setSettingsError('Link Instagram harus diawali dengan https:// atau http://.');
      return;
    }
    const trimmedTiktok = (form.linkTiktok ?? '').trim();
    if (trimmedTiktok && !getSafeExternalUrl(trimmedTiktok)) {
      setSettingsError('Link TikTok harus diawali dengan https:// atau http://.');
      return;
    }
    const trimmedQris = (form.qrisImageUrl ?? '').trim();
    if (trimmedQris && !isSafeImageSrc(trimmedQris)) {
      setSettingsError(
        'Gambar QRIS tidak valid. Unggah file gambar atau tempel URL yang diawali https://.'
      );
      return;
    }
    const trimmedReviewImg = (form.reviewCardImageUrl ?? '').trim();
    if (trimmedReviewImg && !isSafeImageSrc(trimmedReviewImg)) {
      setSettingsError(
        'Foto kartu Ulasan Pelanggan tidak valid. Unggah file gambar atau tempel URL yang diawali https://.'
      );
      return;
    }

    const cleanedKasirPin = form.pinKasir.replace(/\D/g, '');
    if (cleanedKasirPin.length < 4 || cleanedKasirPin.length > 6) {
      setSettingsError('PIN Kasir harus berupa 4 sampai 6 digit angka.');
      return;
    }

    const cleanedPin = form.pinOwner.replace(/\D/g, '');
    if (cleanedPin.length < 4 || cleanedPin.length > 6) {
      setSettingsError('PIN Owner harus berupa 4 sampai 6 digit angka.');
      return;
    }
    if (cleanedKasirPin === cleanedPin) {
      setSettingsError('PIN Kasir dan PIN Owner harus berbeda agar akses laporan tetap terjaga.');
      return;
    }

    const cleanedCashiers = form.daftarKasir
      .map((n) => n.trim())
      .filter((n, idx, arr) => n.length > 0 && arr.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === idx);

    const saved = onSaveSettings({
      ...form,
      namaWarkop: form.namaWarkop.trim(),
      tagline: form.tagline.trim(),
      teksSambutan:
        (form.teksSambutan ?? '').trim() || getDefaultWelcomeText(form.namaWarkop),
      alamatSingkat: form.alamatSingkat.trim(),
      jamBuka: form.jamBuka.trim(),
      linkMaps: trimmedMaps,
      linkReviewGoogle: trimmedReview,
      nomorWhatsApp: cleanedWa || '081553725589',
      qrisImageUrl: trimmedQris,
      reviewCardImageUrl: trimmedReviewImg,
      linkInstagram: trimmedInstagram,
      linkTiktok: trimmedTiktok,
      minOrderForStamp: minOrder,
      targetStamp: target,
      bonusTengahAt: bonusAt,
      jumlahMeja: meja,
      namaBonusTengah: form.namaBonusTengah.trim(),
      syaratBonusTengah: form.syaratBonusTengah.trim(),
      namaHadiahUtama: form.namaHadiahUtama.trim(),
      syaratHadiahUtama: form.syaratHadiahUtama.trim(),
      daftarKasir: cleanedCashiers,
      pinKasir: cleanedKasirPin,
      pinOwner: cleanedPin,
    });
    if (saved === false) {
      setSettingsError(
        'Ukuran gambar QRIS, foto ulasan, atau data pengaturan terlalu besar. Gunakan gambar yang lebih ringan atau tempel URL gambar.'
      );
      return;
    }
    setQrisInfo('');
    setReviewImgInfo('');
    setSettingsSaved(true);
  };

  const handleAddCashierToList = () => {
    const cleaned = newCashierInput.trim();
    if (cleaned.length < 2) return;
    const exists = form.daftarKasir.some(
      (n) => n.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (!exists) {
      setForm({ ...form, daftarKasir: [...form.daftarKasir, cleaned] });
      setSettingsSaved(false);
    }
    setNewCashierInput('');
  };

  const handleRemoveCashierFromList = (target: string) => {
    setForm({
      ...form,
      daftarKasir: form.daftarKasir.filter((n) => n !== target),
    });
    setSettingsSaved(false);
  };

  const handleCopyCashierLink = async () => {
    try {
      const url = `${getCustomerBaseUrl()}/kasir`;
      await navigator.clipboard.writeText(url);
      setCashierLinkCopied(true);
      window.setTimeout(() => setCashierLinkCopied(false), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi.
    }
  };

  const processSelectedQris = async (file: File | undefined) => {
    if (!file) return;
    const reqId = ++qrisRequestIdRef.current;
    setQrisError('');
    setQrisInfo('');
    setSettingsError('');
    setIsProcessingQris(true);
    try {
      const { dataUrl, sizeKb } = await compressQrisImage(file);
      if (qrisRequestIdRef.current !== reqId) return;
      setQrisPreviewFailed(false);
      setForm((prev) => ({ ...prev, qrisImageUrl: dataUrl }));
      setSettingsSaved(false);
      setQrisInfo(`Gambar QRIS siap (${sizeKb} KB). Klik "Simpan Pengaturan" untuk menerapkan.`);
    } catch (err) {
      if (qrisRequestIdRef.current !== reqId) return;
      setQrisError(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    } finally {
      if (qrisRequestIdRef.current === reqId) {
        setIsProcessingQris(false);
      }
      if (qrisInputRef.current) {
        qrisInputRef.current.value = '';
      }
    }
  };

  const handleRemoveQris = () => {
    qrisRequestIdRef.current += 1;
    setQrisError('');
    setQrisInfo('');
    setIsProcessingQris(false);
    setQrisPreviewFailed(false);
    if (qrisInputRef.current) {
      qrisInputRef.current.value = '';
    }
    setForm((prev) => ({ ...prev, qrisImageUrl: '' }));
    setSettingsSaved(false);
  };

  const processSelectedReviewImg = async (file: File | undefined) => {
    if (!file) return;
    const reqId = ++reviewImgRequestIdRef.current;
    setReviewImgError('');
    setReviewImgInfo('');
    setSettingsError('');
    setIsProcessingReviewImg(true);
    try {
      const { dataUrl, sizeKb } = await compressProductPhoto(file);
      if (reviewImgRequestIdRef.current !== reqId) return;
      setReviewImgPreviewFailed(false);
      setForm((prev) => ({ ...prev, reviewCardImageUrl: dataUrl }));
      setSettingsSaved(false);
      setReviewImgInfo(
        `Foto kartu ulasan siap (${sizeKb} KB). Klik "Simpan Pengaturan" untuk menerapkan.`
      );
    } catch (err) {
      if (reviewImgRequestIdRef.current !== reqId) return;
      setReviewImgError(
        err instanceof Error ? err.message : 'Gagal memproses foto kartu ulasan.'
      );
    } finally {
      if (reviewImgRequestIdRef.current === reqId) {
        setIsProcessingReviewImg(false);
      }
      if (reviewImgInputRef.current) {
        reviewImgInputRef.current.value = '';
      }
    }
  };

  const handleResetReviewImg = () => {
    reviewImgRequestIdRef.current += 1;
    setReviewImgError('');
    setReviewImgInfo('Foto akan dikembalikan ke foto default kafe setelah disimpan.');
    setIsProcessingReviewImg(false);
    setReviewImgPreviewFailed(false);
    if (reviewImgInputRef.current) {
      reviewImgInputRef.current.value = '';
    }
    setForm((prev) => ({ ...prev, reviewCardImageUrl: '' }));
    setSettingsSaved(false);
  };

  const resetPhotoFeedback = () => {
    photoRequestIdRef.current += 1;
    setPhotoError('');
    setPhotoInfo('');
    setIsProcessingPhoto(false);
    setIsDraggingPhoto(false);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handleCloseMenuForm = () => {
    resetPhotoFeedback();
    setEditingMenu(null);
    setMenuError('');
  };

  const scrollToMenuForm = () => {
    window.requestAnimationFrame(() => {
      menuFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const handleStartAddMenu = () => {
    resetPhotoFeedback();
    setEditingMenu({ ...EMPTY_MENU_FORM });
    setMenuError('');
    setConfirmDeleteId(null);
    scrollToMenuForm();
  };

  const handleStartEditMenu = (item: MenuItem) => {
    resetPhotoFeedback();
    setEditingMenu({
      id: item.id,
      nama: item.nama,
      kategori: item.kategori,
      harga: String(item.harga),
      promoAktif: Boolean(item.promoAktif),
      hargaPromo:
        typeof item.hargaPromo === 'number' && item.hargaPromo > 0
          ? String(item.hargaPromo)
          : '',
      deskripsi: item.deskripsi,
      tersedia: item.tersedia,
      favorit: item.favorit,
      motif: item.motif,
      imageUrl: item.imageUrl,
    });
    setMenuError('');
    setConfirmDeleteId(null);
    scrollToMenuForm();
  };

  const processSelectedPhoto = async (file: File | undefined) => {
    if (!file) return;
    const reqId = ++photoRequestIdRef.current;
    setPhotoError('');
    setPhotoInfo('');
    setMenuError('');
    setIsProcessingPhoto(true);
    try {
      const { dataUrl, sizeKb } = await compressProductPhoto(file);
      if (photoRequestIdRef.current !== reqId) return;
      setEditingMenu((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
      setPhotoInfo(`Foto siap disimpan (${sizeKb} KB).`);
    } catch (err) {
      if (photoRequestIdRef.current !== reqId) return;
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses foto produk.'
      );
    } finally {
      if (photoRequestIdRef.current === reqId) {
        setIsProcessingPhoto(false);
      }
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = () => {
    resetPhotoFeedback();
    setMenuError('');
    setEditingMenu((prev) => (prev ? { ...prev, imageUrl: undefined } : prev));
  };

  const handleSaveMenu = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMenu || isProcessingPhoto) return;
    setMenuError('');

    if (!editingMenu.nama.trim()) {
      setMenuError('Nama menu wajib diisi.');
      return;
    }
    const hargaNum = Number(editingMenu.harga);
    if (!Number.isFinite(hargaNum) || hargaNum < 1000) {
      setMenuError('Masukkan harga yang valid (minimal Rp 1.000).');
      return;
    }
    const roundedHarga = Math.round(hargaNum);
    const trimmedPromo = editingMenu.hargaPromo.trim();
    let parsedPromo: number | undefined;

    if (editingMenu.promoAktif) {
      const promoNum = Number(trimmedPromo);
      if (!trimmedPromo || !Number.isFinite(promoNum) || Math.round(promoNum) <= 0) {
        setMenuError('Masukkan harga promo yang valid (lebih besar dari Rp 0).');
        return;
      }
      if (Math.round(promoNum) >= roundedHarga) {
        setMenuError(
          `Harga promo harus lebih kecil dari harga normal (${formatRupiah(roundedHarga)}).`
        );
        return;
      }
      parsedPromo = Math.round(promoNum);
    } else if (trimmedPromo) {
      const promoNum = Number(trimmedPromo);
      if (
        Number.isFinite(promoNum) &&
        Math.round(promoNum) > 0 &&
        Math.round(promoNum) < roundedHarga
      ) {
        parsedPromo = Math.round(promoNum);
      }
    }

    const saved = onUpsertMenu({
      id: editingMenu.id,
      nama: editingMenu.nama.trim(),
      kategori: editingMenu.kategori,
      harga: roundedHarga,
      promoAktif: editingMenu.promoAktif,
      hargaPromo: parsedPromo,
      deskripsi: editingMenu.deskripsi.trim() || 'Menu pilihan TAKE IT LAB.',
      tersedia: editingMenu.tersedia,
      favorit: editingMenu.favorit,
      motif: editingMenu.motif,
      imageUrl: editingMenu.imageUrl,
    });
    if (!saved) {
      setMenuError(
        'Penyimpanan browser penuh. Hapus foto pada beberapa menu lain atau simpan menu ini tanpa foto.'
      );
      return;
    }
    resetPhotoFeedback();
    setEditingMenu(null);
  };

  const filteredMenus = menuList.filter(
    (m) => menuCategoryFilter === 'semua' || m.kategori === menuCategoryFilter
  );

  return (
    <div className="space-y-10">
      {/* Bagian 1: Profil Warkop & Program Stamp */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-3xl bg-surface p-6 sm:p-7 shadow-card space-y-6"
      >
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Profil Warkop & Aturan Stamp
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Perubahan langsung berlaku di halaman Customer, Kasir, dan pesan WhatsApp otomatis.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-nama" className="block text-xs font-medium text-muted mb-1">
              Nama Warkop
            </label>
            <input
              id="set-nama"
              type="text"
              value={form.namaWarkop}
              onChange={(e) => {
                setForm({ ...form, namaWarkop: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="Contoh: TAKE IT LAB"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-meja" className="block text-xs font-medium text-muted mb-1">
              Jumlah Meja
            </label>
            <input
              id="set-meja"
              type="number"
              min={1}
              max={60}
              value={form.jumlahMeja}
              onChange={(e) => {
                setForm({ ...form, jumlahMeja: Number(e.target.value) });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-alamat" className="block text-xs font-medium text-muted mb-1">
              Alamat Singkat
            </label>
            <input
              id="set-alamat"
              type="text"
              value={form.alamatSingkat}
              onChange={(e) => {
                setForm({ ...form, alamatSingkat: e.target.value });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-jam" className="block text-xs font-medium text-muted mb-1">
              Jam Buka
            </label>
            <input
              id="set-jam"
              type="text"
              value={form.jamBuka}
              onChange={(e) => {
                setForm({ ...form, jamBuka: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="Senin–Jumat 10.00–22.00 WIB · Sabtu–Minggu 10.00–23.00 WIB"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-muted">
              Default: Senin–Jumat 10.00–22.00 WIB · Sabtu–Minggu 10.00–23.00 WIB
            </p>
          </div>
          <div>
            <label htmlFor="set-tagline" className="block text-xs font-medium text-muted mb-1">
              Tagline / Slogan (opsional)
            </label>
            <input
              id="set-tagline"
              type="text"
              value={form.tagline}
              onChange={(e) => {
                setForm({ ...form, tagline: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="Contoh: Cafe & Space"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label htmlFor="set-sambutan" className="block text-xs font-medium text-muted">
                Teks Sambutan Halaman Utama
              </label>
              <button
                type="button"
                onClick={() => {
                  setForm({
                    ...form,
                    teksSambutan: getDefaultWelcomeText(form.namaWarkop),
                  });
                  setSettingsSaved(false);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-pandan hover:text-pandan-hover hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset ke Default</span>
              </button>
            </div>
            <textarea
              id="set-sambutan"
              rows={3}
              value={form.teksSambutan ?? ''}
              onChange={(e) => {
                setForm({ ...form, teksSambutan: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder={getDefaultWelcomeText(form.namaWarkop)}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink leading-relaxed focus:border-pandan focus:bg-surface focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-muted">
              Ditampilkan di bagian atas halaman pelanggan, tepat di bawah judul utama.
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="set-maps" className="block text-xs font-medium text-muted">
                Link Google Maps (opsional)
              </label>
              {getSafeExternalUrl(form.linkMaps) && (
                <a
                  href={getSafeExternalUrl(form.linkMaps) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-pandan hover:underline"
                >
                  <span>Cek link</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              id="set-maps"
              type="url"
              value={form.linkMaps}
              onChange={(e) => {
                setForm({ ...form, linkMaps: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="https://maps.app.goo.gl/..."
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="set-review" className="block text-xs font-medium text-muted">
                Link Review Google (untuk tombol & QR ulasan pelanggan)
              </label>
              {getSafeExternalUrl(form.linkReviewGoogle) && (
                <a
                  href={getSafeExternalUrl(form.linkReviewGoogle) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-pandan hover:underline"
                >
                  <span>Cek link</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              id="set-review"
              type="url"
              value={form.linkReviewGoogle}
              onChange={(e) => {
                setForm({ ...form, linkReviewGoogle: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="https://g.page/r/.../review"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
            <p className="text-[11px] text-muted mt-1">
              Saat ini membuka halaman Google Maps {form.namaWarkop || 'warkop'}. Agar langsung
              terbuka ke kotak bintang 5, tempel tautan “Minta ulasan” dari Google Profil Bisnis
              (contoh: https://g.page/r/.../review).
            </p>
          </div>
        </div>

        {/* Kontak WhatsApp, Media Sosial & Kode QRIS */}
        <div className="pt-5 border-t border-line grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-ink">
              Kontak WhatsApp, Media Sosial &amp; QRIS
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Tampil di footer halaman pelanggan serta layar checkout/konfirmasi pesanan.
            </p>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="set-wa" className="block text-xs font-medium text-muted mb-1">
              Nomor WhatsApp Warkop (WA Only)
            </label>
            <input
              id="set-wa"
              type="tel"
              inputMode="numeric"
              value={form.nomorWhatsApp ?? ''}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^\d+\s-]/g, '');
                setForm({ ...form, nomorWhatsApp: cleaned });
                setSettingsSaved(false);
              }}
              placeholder="081553725589"
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
            <p className="text-[11px] text-muted mt-1">
              {(form.nomorWhatsApp ?? '').replace(/\D/g, '').length >= 8
                ? `Tampil sebagai: ${formatWaDisplay(form.nomorWhatsApp)} (WA Only). Digunakan di footer dan tombol konfirmasi pesanan QRIS/Kurir.`
                : 'Default: 0815-5372-5589 (WA Only).'}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="set-instagram" className="block text-xs font-medium text-muted">
                Link Instagram (opsional)
              </label>
              {getSafeExternalUrl(form.linkInstagram) && (
                <a
                  href={getSafeExternalUrl(form.linkInstagram) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-pandan hover:underline"
                >
                  <span>Cek link</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              id="set-instagram"
              type="url"
              value={form.linkInstagram ?? ''}
              onChange={(e) => {
                setForm({ ...form, linkInstagram: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="https://instagram.com/..."
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="set-tiktok" className="block text-xs font-medium text-muted">
                Link TikTok (opsional)
              </label>
              {getSafeExternalUrl(form.linkTiktok) && (
                <a
                  href={getSafeExternalUrl(form.linkTiktok) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-pandan hover:underline"
                >
                  <span>Cek link</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <input
              id="set-tiktok"
              type="url"
              value={form.linkTiktok ?? ''}
              onChange={(e) => {
                setForm({ ...form, linkTiktok: e.target.value });
                setSettingsSaved(false);
              }}
              placeholder="https://tiktok.com/@..."
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-start gap-4 rounded-2xl border border-dashed border-sage-line bg-canvas p-4">
            <div className="w-32 sm:w-36 shrink-0">
              {isSafeImageSrc(form.qrisImageUrl) && !qrisPreviewFailed ? (
                <div className="overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-soft">
                  <img
                    src={form.qrisImageUrl}
                    alt={`Pratinjau QRIS ${form.namaWarkop || 'warkop'}`}
                    referrerPolicy="no-referrer"
                    onError={() => setQrisPreviewFailed(true)}
                    className="w-full max-h-40 object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-32 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-surface px-2 text-center text-muted">
                  <QrCode className="h-7 w-7 text-sage" aria-hidden="true" />
                  <span className="text-[11px]">Belum ada QRIS</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <label htmlFor="set-qris-file" className="block text-xs font-semibold text-ink">
                  Gambar Kode QRIS (opsional)
                </label>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  Tampil saat pelanggan memilih pembayaran QRIS. Rasio asli gambar dipertahankan
                  agar kode QR tetap mudah dipindai.
                </p>
              </div>

              <input
                ref={qrisInputRef}
                id="set-qris-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void processSelectedQris(e.target.files?.[0])}
                className="sr-only"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isProcessingQris}
                  onClick={() => qrisInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sage-line bg-surface px-4 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isProcessingQris
                      ? 'Memproses QRIS...'
                      : form.qrisImageUrl?.trim()
                      ? 'Ganti Gambar QRIS'
                      : 'Unggah Gambar QRIS'}
                  </span>
                </button>

                {form.qrisImageUrl?.trim() && !isProcessingQris && (
                  <button
                    type="button"
                    onClick={handleRemoveQris}
                    className="text-xs font-medium text-alert underline underline-offset-4 hover:opacity-80 whitespace-nowrap"
                  >
                    Hapus QRIS
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="set-qris-url" className="sr-only">
                  Atau URL gambar kode QRIS
                </label>
                <input
                  id="set-qris-url"
                  type="url"
                  value={form.qrisImageUrl?.startsWith('data:') ? '' : (form.qrisImageUrl ?? '')}
                  onChange={(e) => {
                    setQrisPreviewFailed(false);
                    setQrisError('');
                    setQrisInfo('');
                    setForm({ ...form, qrisImageUrl: e.target.value });
                    setSettingsSaved(false);
                  }}
                  placeholder="Atau tempel URL gambar QRIS (https://...)"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                />
                {form.qrisImageUrl?.startsWith('data:') && (
                  <p className="text-[11px] text-muted mt-1">
                    Menggunakan gambar yang diunggah. Tempel URL di atas jika ingin mengganti dengan
                    tautan gambar.
                  </p>
                )}
              </div>

              {qrisInfo && !qrisError && (
                <p className="text-xs font-medium text-pandan">{qrisInfo}</p>
              )}
              {qrisError && (
                <p role="alert" className="text-xs font-medium text-alert">
                  {qrisError}
                </p>
              )}
              {qrisPreviewFailed && form.qrisImageUrl?.trim() && (
                <p role="alert" className="text-xs font-medium text-alert">
                  Gambar dari URL tersebut gagal dimuat. Periksa kembali tautan atau unggah file
                  gambar langsung.
                </p>
              )}
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-start gap-4 rounded-2xl border border-dashed border-sage-line bg-canvas p-4">
            <div className="w-32 sm:w-40 shrink-0 space-y-1">
              <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-line bg-surface shadow-soft">
                {isSafeImageSrc(form.reviewCardImageUrl) && !reviewImgPreviewFailed ? (
                  <img
                    src={form.reviewCardImageUrl}
                    alt={`Pratinjau foto kartu ulasan ${form.namaWarkop || 'kafe'}`}
                    referrerPolicy="no-referrer"
                    onError={() => setReviewImgPreviewFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Foto default kartu ulasan kafe"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <p className="text-[10px] font-medium text-center text-muted">
                {isSafeImageSrc(form.reviewCardImageUrl) && !reviewImgPreviewFailed
                  ? 'Foto Kustom'
                  : 'Default Kafe'}
              </p>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <label htmlFor="set-review-img-file" className="block text-xs font-semibold text-ink">
                  Foto Kartu Ulasan Pelanggan (opsional)
                </label>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">
                  Tampil di sisi kanan kartu “Ulasan Pelanggan” pada halaman utama Customer. Jika
                  dikosongkan, otomatis menampilkan foto default kafe.
                </p>
              </div>

              <input
                ref={reviewImgInputRef}
                id="set-review-img-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void processSelectedReviewImg(e.target.files?.[0])}
                className="sr-only"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isProcessingReviewImg}
                  onClick={() => reviewImgInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sage-line bg-surface px-4 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isProcessingReviewImg
                      ? 'Memproses foto...'
                      : form.reviewCardImageUrl?.trim()
                      ? 'Ganti Foto'
                      : 'Unggah Foto'}
                  </span>
                </button>

                {form.reviewCardImageUrl?.trim() && !isProcessingReviewImg && (
                  <button
                    type="button"
                    onClick={handleResetReviewImg}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-muted hover:text-ink hover:border-ink/40 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset ke Default</span>
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="set-review-img-url" className="sr-only">
                  Atau URL foto kartu ulasan pelanggan
                </label>
                <input
                  id="set-review-img-url"
                  type="url"
                  value={
                    form.reviewCardImageUrl?.startsWith('data:')
                      ? ''
                      : (form.reviewCardImageUrl ?? '')
                  }
                  onChange={(e) => {
                    setReviewImgPreviewFailed(false);
                    setReviewImgError('');
                    setReviewImgInfo('');
                    setForm({ ...form, reviewCardImageUrl: e.target.value });
                    setSettingsSaved(false);
                  }}
                  placeholder="Atau tempel URL foto kafe (https://...)"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                />
                {form.reviewCardImageUrl?.startsWith('data:') && (
                  <p className="text-[11px] text-muted mt-1">
                    Menggunakan foto yang diunggah. Tempel URL di atas jika ingin mengganti dengan
                    tautan gambar.
                  </p>
                )}
              </div>

              {reviewImgInfo && !reviewImgError && (
                <p className="text-xs font-medium text-pandan">{reviewImgInfo}</p>
              )}
              {reviewImgError && (
                <p role="alert" className="text-xs font-medium text-alert">
                  {reviewImgError}
                </p>
              )}
              {reviewImgPreviewFailed && form.reviewCardImageUrl?.trim() && (
                <p role="alert" className="text-xs font-medium text-alert">
                  Foto dari URL tersebut gagal dimuat. Pratinjau menampilkan foto default kafe.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-line grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-target" className="block text-xs font-medium text-muted mb-1">
              Target Jumlah Stamp (Hadiah Utama)
            </label>
            <input
              id="set-target"
              type="number"
              min={3}
              max={20}
              value={form.targetStamp}
              onChange={(e) => {
                setForm({ ...form, targetStamp: Number(e.target.value) });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-bonus-at" className="block text-xs font-medium text-muted mb-1">
              Bonus Tengah di Stamp ke- (isi 0 jika tidak ada)
            </label>
            <input
              id="set-bonus-at"
              type="number"
              min={0}
              max={19}
              value={form.bonusTengahAt}
              onChange={(e) => {
                setForm({ ...form, bonusTengahAt: Number(e.target.value) });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-min-stamp" className="block text-xs font-medium text-muted mb-1">
              Minimal Transaksi untuk 1 Stamp (Rp)
            </label>
            <input
              id="set-min-stamp"
              type="number"
              min={0}
              max={10000000}
              step={1000}
              value={form.minOrderForStamp}
              onChange={(e) => {
                setForm({ ...form, minOrderForStamp: Number(e.target.value) });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
            <p className="text-[11px] text-muted mt-1">
              Default Rp 50.000. Ongkir kurir tidak dihitung ke syarat minimal. Isi 0 jika tanpa
              minimal transaksi. Berlaku maksimal 1 stamp per pelanggan dalam 1 hari.
            </p>
          </div>
          <div>
            <label htmlFor="set-bonus-nama" className="block text-xs font-medium text-muted mb-1">
              Hadiah Bonus Tengah
            </label>
            <input
              id="set-bonus-nama"
              type="text"
              value={form.namaBonusTengah}
              onChange={(e) => {
                setForm({ ...form, namaBonusTengah: e.target.value });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-bonus-syarat" className="block text-xs font-medium text-muted mb-1">
              Syarat Bonus Tengah
            </label>
            <input
              id="set-bonus-syarat"
              type="text"
              value={form.syaratBonusTengah}
              onChange={(e) => {
                setForm({ ...form, syaratBonusTengah: e.target.value });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-utama-nama" className="block text-xs font-medium text-muted mb-1">
              Hadiah Utama
            </label>
            <input
              id="set-utama-nama"
              type="text"
              value={form.namaHadiahUtama}
              onChange={(e) => {
                setForm({ ...form, namaHadiahUtama: e.target.value });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-utama-syarat" className="block text-xs font-medium text-muted mb-1">
              Syarat Hadiah Utama
            </label>
            <input
              id="set-utama-syarat"
              type="text"
              value={form.syaratHadiahUtama}
              onChange={(e) => {
                setForm({ ...form, syaratHadiahUtama: e.target.value });
                setSettingsSaved(false);
              }}
              className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        {/* Akses Owner & Daftar Kasir */}
        <div className="pt-5 border-t border-line grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="set-pin-kasir" className="block text-xs font-medium text-muted">
                PIN Akses Kasir (4–6 digit angka)
              </label>
              <div className="relative">
                <input
                  id="set-pin-kasir"
                  type={showKasirPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pinKasir}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setForm({ ...form, pinKasir: digits });
                    setSettingsSaved(false);
                  }}
                  placeholder="4–6 digit angka"
                  className="w-full rounded-lg border border-line bg-canvas pl-3.5 pr-10 py-2.5 text-sm font-mono tabular-nums tracking-widest text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKasirPin((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  aria-label={showKasirPin ? 'Sembunyikan PIN Kasir' : 'Tampilkan PIN Kasir'}
                >
                  {showKasirPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                Melindungi rute <span className="font-mono">/kasir</span> agar pelanggan tidak bisa membuka antrean pesanan.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="set-pin" className="block text-xs font-medium text-muted">
                PIN Akses Owner (4–6 digit angka)
              </label>
              <div className="relative">
                <input
                  id="set-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pinOwner}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setForm({ ...form, pinOwner: digits });
                    setSettingsSaved(false);
                  }}
                  placeholder="4–6 digit angka"
                  className="w-full rounded-lg border border-line bg-canvas pl-3.5 pr-10 py-2.5 text-sm font-mono tabular-nums tracking-widest text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  aria-label={showPin ? 'Sembunyikan PIN Owner' : 'Tampilkan PIN Owner'}
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                Mengunci rute <span className="font-mono">/owner</span> agar laporan omzet dan pengaturan tetap aman.
              </p>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleCopyCashierLink}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover"
              >
                {cashierLinkCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Link khusus kasir tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Salin link khusus layar kasir</span>
                  </>
                )}
              </button>
              <p className="text-[11px] text-muted mt-0.5">
                Membuka rute khusus <span className="font-mono">/kasir</span> yang dilindungi PIN Kasir.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="set-add-cashier" className="block text-xs font-medium text-muted">
              Daftar Nama Kasir (pilihan cepat saat ganti shift)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="set-add-cashier"
                type="text"
                value={newCashierInput}
                onChange={(e) => setNewCashierInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCashierToList();
                  }
                }}
                placeholder="Tambah nama kasir..."
                className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCashierToList}
                className="min-h-[42px] rounded-full border border-sage-line bg-sage-soft/65 px-4 py-2 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan transition-colors whitespace-nowrap"
              >
                Tambah
              </button>
            </div>
            {form.daftarKasir.length === 0 ? (
              <p className="text-xs text-muted">
                Belum ada daftar kasir. Kasir tetap bisa mengetik namanya langsung saat bertugas.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {form.daftarKasir.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
                  >
                    <span>{name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCashierFromList(name)}
                      className="text-muted hover:text-alert"
                      aria-label={`Hapus kasir ${name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="md:col-span-2 rounded-2xl border border-line bg-canvas/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Printer className="h-3.5 w-3.5 text-pandan" aria-hidden="true" />
                <span>Ukuran Kertas Nota Thermal Default</span>
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                Disimpan terpisah (merge field <code>paperWidth</code>) sehingga PIN dan gambar QRIS
                tidak ikut berubah. Pilihan dapat diganti cepat di pratinjau nota.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center rounded-full border border-line bg-surface p-0.5">
                {(['58mm', '80mm'] as ThermalPaperWidth[]).map((w) => {
                  const active = (form.paperWidth ?? '58mm') === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, paperWidth: w }));
                        const ok = onPatchSettings({ paperWidth: w });
                        setPaperSavedNotice(ok);
                      }}
                      aria-pressed={active}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-pandan text-ivory shadow-soft'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>
              {paperSavedNotice && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pandan">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Tersimpan
                </span>
              )}
            </div>
          </div>
        </div>

        {settingsError && (
          <p className="text-xs font-medium text-alert" role="alert">
            {settingsError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div>
            {settingsSaved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pandan">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Pengaturan berhasil disimpan.
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={isProcessingQris || isProcessingReviewImg}
            className="min-h-[44px] rounded-full bg-pandan px-6 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover disabled:opacity-60 transition-colors shadow-soft whitespace-nowrap"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* Bagian 2: Kelola Menu & Harga */}
      <section className="rounded-3xl bg-surface p-6 sm:p-7 shadow-soft space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">
              Daftar Menu & Harga
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Tambah menu baru, unggah foto produk, ubah harga, backup, atau pulihkan data menu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExportingMenus || isReadingBackup}
              onClick={async () => {
                setMenuBackupStatus(null);
                setIsExportingMenus(true);
                try {
                  const remote = await fetchMenusSnapshot();
                  const sourceMenus = remote.ok ? remote.items : menuList;
                  const payload = {
                    version: 1,
                    collection: 'menus',
                    projectId: FIREBASE_PROJECT_ID,
                    exportedAt: new Date().toISOString(),
                    count: sourceMenus.length,
                    menus: sourceMenus,
                  };
                  const blob = new Blob([JSON.stringify(payload, null, 2)], {
                    type: 'application/json;charset=utf-8',
                  });
                  const dateTag = new Date().toISOString().slice(0, 10);
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = `backup-menu-takeitlab-${dateTag}.json`;
                  document.body.appendChild(anchor);
                  anchor.click();
                  document.body.removeChild(anchor);
                  URL.revokeObjectURL(url);
                  setMenuBackupStatus({
                    tone: 'ok',
                    text: remote.ok
                      ? `Backup berhasil diunduh (${sourceMenus.length} menu dari Cloud Firestore).`
                      : `Backup diunduh dari data perangkat (${sourceMenus.length} menu). Koneksi Cloud Firestore sedang terganggu.`,
                  });
                } catch {
                  setMenuBackupStatus({
                    tone: 'err',
                    text: 'Gagal membuat file backup menu. Silakan coba lagi.',
                  });
                } finally {
                  setIsExportingMenus(false);
                }
              }}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:border-pandan hover:bg-pandan-soft/60 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isExportingMenus ? 'Menyiapkan...' : 'Export Backup Menu (.json)'}</span>
            </button>
            <button
              type="button"
              disabled={isReadingBackup || isExportingMenus}
              onClick={() => {
                setMenuBackupStatus(null);
                menuBackupInputRef.current?.click();
              }}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:border-pandan hover:bg-pandan-soft/60 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isReadingBackup ? 'Membaca file...' : 'Import/Restore Menu (.json)'}</span>
            </button>
            <input
              ref={menuBackupInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setMenuBackupStatus(null);
                setMenuBackupPreview(null);
                setIsReadingBackup(true);
                try {
                  const text = await file.text();
                  const existingIds = new Set(menuList.map((m) => m.id));
                  const result = parseMenuBackupJson(text, existingIds);
                  if (!result.ok) {
                    setMenuBackupStatus({ tone: 'err', text: result.message });
                  } else {
                    setMenuBackupPreview({
                      fileName: file.name,
                      items: result.items,
                      updatedCount: result.updatedCount,
                      createdCount: result.createdCount,
                      skippedCount: result.skippedCount,
                    });
                  }
                } catch {
                  setMenuBackupStatus({
                    tone: 'err',
                    text: 'File backup gagal dibaca. Pastikan file .json tidak rusak.',
                  });
                } finally {
                  setIsReadingBackup(false);
                }
              }}
            />
            <button
              type="button"
              onClick={handleStartAddMenu}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-pandan px-5 py-2 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Menu</span>
            </button>
          </div>
        </div>

        {/* Status export / import backup menu */}
        {menuBackupStatus && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
              menuBackupStatus.tone === 'ok'
                ? 'border-sage-line bg-pandan-soft/70 text-ink'
                : 'border-alert/30 bg-alert-soft text-alert'
            }`}
          >
            <span className="inline-flex items-start gap-2">
              {menuBackupStatus.tone === 'ok' && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-pandan" aria-hidden="true" />
              )}
              <span>{menuBackupStatus.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setMenuBackupStatus(null)}
              className="shrink-0 text-muted hover:text-ink"
              aria-label="Tutup pemberitahuan backup menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Konfirmasi upsert/merge sebelum restore menu ke Firestore */}
        {menuBackupPreview && (
          <div className="rounded-2xl border border-pandan/40 bg-pandan-soft/45 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">
                  Konfirmasi Restore Menu ({menuBackupPreview.fileName})
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Ditemukan{' '}
                  <strong className="font-semibold text-ink tabular-nums">
                    {menuBackupPreview.items.length} menu valid
                  </strong>{' '}
                  ({menuBackupPreview.updatedCount} diperbarui berdasarkan ID,{' '}
                  {menuBackupPreview.createdCount} menu baru ditambahkan
                  {menuBackupPreview.skippedCount > 0
                    ? `, ${menuBackupPreview.skippedCount} dilewati`
                    : ''}
                  ).
                </p>
                <p className="text-[11px] text-muted leading-relaxed">
                  Menggunakan mode <strong>upsert/merge</strong> berdasarkan ID menu: menu lain di
                  Cloud Firestore tetap aman dan tidak terhapus. Data <code>settings/main</code>,
                  rute, dan PIN tidak berubah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuBackupPreview(null)}
                className="shrink-0 text-muted hover:text-ink"
                aria-label="Batalkan restore menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMenuBackupPreview(null)}
                className="min-h-[38px] rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = onRestoreMenus(menuBackupPreview.items);
                  setMenuBackupPreview(null);
                  const total = res.updated + res.created;
                  setMenuBackupStatus({
                    tone: total > 0 ? 'ok' : 'err',
                    text:
                      total > 0
                        ? `Berhasil memulihkan ${total} menu (${res.updated} diperbarui, ${res.created} ditambahkan${
                            res.skipped > 0 ? `, ${res.skipped} dilewati` : ''
                          }) ke Cloud Firestore dengan mode merge.`
                        : 'Tidak ada menu valid yang berhasil dipulihkan.',
                  });
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-pandan px-4 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pulihkan {menuBackupPreview.items.length} Menu</span>
              </button>
            </div>
          </div>
        )}

        {/* Form tambah / edit menu */}
        {editingMenu && (
          <form
            ref={menuFormRef}
            onSubmit={handleSaveMenu}
            className="scroll-mt-24 rounded-2xl border border-sage-line bg-sage-soft/45 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                {editingMenu.id ? 'Edit Menu' : 'Tambah Menu Baru'}
              </h3>
              <button
                type="button"
                onClick={handleCloseMenuForm}
                className="text-muted hover:text-ink"
                aria-label="Tutup form menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Unggah foto produk */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isDraggingPhoto) setIsDraggingPhoto(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setIsDraggingPhoto(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(false);
                void processSelectedPhoto(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-dashed p-4 transition-colors ${
                isDraggingPhoto
                  ? 'border-pandan bg-pandan-soft/80'
                  : 'border-sage-line bg-surface'
              }`}
            >
              <div className="w-36 sm:w-40 aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-line bg-subtle">
                <MenuImage
                  src={editingMenu.imageUrl}
                  alt={editingMenu.nama.trim() || 'Pratinjau foto produk'}
                  motif={editingMenu.motif}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <label
                    htmlFor="menu-photo-input"
                    className="block text-xs font-semibold text-ink"
                  >
                    Foto Produk (opsional)
                  </label>
                  <p className="text-xs text-muted mt-0.5 leading-relaxed">
                    Pilih atau tarik foto JPG, PNG, atau WebP (maks. 8 MB). Foto otomatis
                    dirapikan ke ukuran kartu 4:3; jika kosong akan memakai ilustrasi cadangan.
                  </p>
                </div>

                <input
                  ref={photoInputRef}
                  id="menu-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void processSelectedPhoto(e.target.files?.[0])}
                  className="sr-only"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-sage-line bg-surface px-4 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isProcessingPhoto
                        ? 'Memproses foto...'
                        : editingMenu.imageUrl
                        ? 'Ganti Foto'
                        : 'Upload Foto'}
                    </span>
                  </button>

                  {editingMenu.imageUrl && !isProcessingPhoto && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-xs font-medium text-alert underline underline-offset-4 hover:opacity-80 whitespace-nowrap"
                    >
                      Hapus Foto
                    </button>
                  )}
                </div>

                {photoInfo && !photoError && (
                  <p className="text-xs font-medium text-pandan">{photoInfo}</p>
                )}
                {photoError && (
                  <p role="alert" className="text-xs font-medium text-alert">
                    {photoError}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Nama Menu
                </label>
                <input
                  type="text"
                  value={editingMenu.nama}
                  onChange={(e) => setEditingMenu({ ...editingMenu, nama: e.target.value })}
                  placeholder="Contoh: Es Kopi Pandan"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-pandan focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Kategori</label>
                <select
                  value={editingMenu.kategori}
                  onChange={(e) =>
                    setEditingMenu({
                      ...editingMenu,
                      kategori: e.target.value as KategoriMenu,
                    })
                  }
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-pandan focus:outline-none"
                >
                  <option value="minuman">Minuman</option>
                  <option value="makanan">Makanan</option>
                  <option value="cemilan">Cemilan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Harga (Rp)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={editingMenu.harga}
                  onChange={(e) => setEditingMenu({ ...editingMenu, harga: e.target.value })}
                  placeholder="15000"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-muted mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  value={editingMenu.deskripsi}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, deskripsi: e.target.value })
                  }
                  placeholder="Keterangan singkat rasa atau porsi menu"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-pandan focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Ilustrasi (jika tanpa foto)
                </label>
                <select
                  value={editingMenu.motif}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, motif: e.target.value as MotifMenu })
                  }
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-pandan focus:outline-none"
                >
                  {MOTIF_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pengaturan harga promo per menu */}
            <div className="rounded-xl border border-line bg-surface p-3.5 space-y-3">
              <label
                htmlFor="menu-promo-aktif"
                className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer"
              >
                <input
                  id="menu-promo-aktif"
                  type="checkbox"
                  checked={editingMenu.promoAktif}
                  onChange={(e) => {
                    setEditingMenu({ ...editingMenu, promoAktif: e.target.checked });
                    if (menuError) setMenuError('');
                  }}
                  className="h-4 w-4 accent-pandan"
                />
                <span>Aktifkan Harga Promo</span>
              </label>
              {editingMenu.promoAktif && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label
                      htmlFor="menu-harga-promo"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Harga Promo (Rp)
                    </label>
                    <input
                      id="menu-harga-promo"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={editingMenu.hargaPromo}
                      onChange={(e) => {
                        setEditingMenu({ ...editingMenu, hargaPromo: e.target.value });
                        if (menuError) setMenuError('');
                      }}
                      placeholder="Contoh: 12000"
                      className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-muted leading-relaxed">
                    Harus lebih besar dari Rp 0 dan lebih rendah dari harga normal. Harga promo
                    otomatis dipakai di menu, keranjang, dan perhitungan minimal stamp.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-ink">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingMenu.tersedia}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, tersedia: e.target.checked })
                  }
                  className="h-4 w-4 accent-pandan"
                />
                <span>Tersedia untuk dipesan</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingMenu.favorit}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, favorit: e.target.checked })
                  }
                  className="h-4 w-4 accent-pandan"
                />
                <span>Tampilkan di urutan teratas (Favorit)</span>
              </label>
            </div>

            {menuError && (
              <p className="text-xs font-medium text-alert" role="alert">
                {menuError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseMenuForm}
                className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-subtle"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isProcessingPhoto}
                className="rounded-full bg-pandan px-5 py-2 text-xs font-semibold text-ivory hover:bg-pandan-hover disabled:opacity-60 shadow-soft"
              >
                {editingMenu.id ? 'Simpan Perubahan' : 'Tambahkan Menu'}
              </button>
            </div>
          </form>
        )}

        {/* Filter kategori */}
        <div className="flex flex-wrap items-center gap-2">
          {(['semua', 'minuman', 'makanan', 'cemilan'] as const).map((cat) => {
            const isSelected = menuCategoryFilter === cat;
            const catStyle = cat === 'semua' ? null : getCategoryStyle(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setMenuCategoryFilter(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected
                    ? catStyle
                      ? catStyle.tabActiveClass
                      : 'bg-pandan text-ivory shadow-soft'
                    : 'bg-canvas text-muted border border-line hover:border-sage hover:text-pandan'
                }`}
              >
                {catStyle && (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isSelected ? 'bg-white/90' : catStyle.dotClass
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{KATEGORI_LABEL[cat]}</span>
              </button>
            );
          })}
        </div>

        {/* Tabel menu */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-muted">
                <th className="py-2.5 pr-4 font-medium">Menu</th>
                <th className="py-2.5 px-3 font-medium">Kategori</th>
                <th className="py-2.5 px-3 font-medium text-right">Harga</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 pl-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {filteredMenus.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center">
                    {menuList.length === 0 ? (
                      <div className="space-y-2.5">
                        <p className="text-sm font-semibold text-ink">
                          Belum ada menu yang ditambahkan
                        </p>
                        <p className="text-xs text-muted max-w-sm mx-auto">
                          Mulai input menu makanan, minuman, atau cemilan asli agar langsung
                          tampil di halaman pemesanan pelanggan.
                        </p>
                        <button
                          type="button"
                          onClick={handleStartAddMenu}
                          className="inline-flex items-center gap-1.5 rounded-full bg-pandan px-4 py-2 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tambah Menu Pertama</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-ink">
                          Tidak ada menu di kategori {KATEGORI_LABEL[menuCategoryFilter]}
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuCategoryFilter('semua')}
                          className="inline-flex rounded-full bg-pandan-soft px-3.5 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory transition-colors"
                        >
                          Tampilkan semua kategori
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
              filteredMenus.map((item) => {
                const hasPromo = isMenuPromoActive(item);
                const effectivePrice = getEffectiveMenuPrice(item);
                const categoryStyle = getCategoryStyle(item.kategori);
                return (
                <tr key={item.id} className="hover:bg-canvas/70">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3 min-w-[200px]">
                      <div className="w-12 aspect-[4/3] shrink-0 overflow-hidden rounded-lg border border-line/80 bg-subtle">
                        <MenuImage src={item.imageUrl} alt={item.nama} motif={item.motif} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                          <span className="truncate">{item.nama}</span>
                          {hasPromo && (
                            <span className="rounded bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white shrink-0">
                              PROMO
                            </span>
                          )}
                          {item.favorit && (
                            <span className="inline-flex items-center gap-0.5 text-xs text-ink font-semibold shrink-0">
                              <Star
                                className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]"
                                aria-hidden="true"
                              />
                              <span>Favorit</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted line-clamp-1">{item.deskripsi}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${categoryStyle.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`}
                        aria-hidden="true"
                      />
                      <span>{KATEGORI_LABEL[item.kategori]}</span>
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                    {hasPromo ? (
                      <div className="flex flex-col items-end leading-tight">
                        <span className="text-[11px] text-muted line-through">
                          {formatRupiah(item.harga)}
                        </span>
                        <span className="font-bold text-ink">{formatRupiah(effectivePrice)}</span>
                      </div>
                    ) : (
                      formatRupiah(item.harga)
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onToggleMenuAvailability(item.id)}
                      className={`text-xs font-semibold underline underline-offset-4 ${
                        item.tersedia ? 'text-pandan' : 'text-alert'
                      }`}
                    >
                      {item.tersedia ? 'Tersedia' : 'Habis'}
                    </button>
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    {confirmDeleteId === item.id ? (
                      <span className="inline-flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-muted hover:text-ink"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMenu(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="font-semibold text-alert hover:underline"
                        >
                          Hapus
                        </button>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEditMenu(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                          aria-label={`Edit ${item.nama}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-alert-soft hover:text-alert"
                          aria-label={`Hapus ${item.nama}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bagian 3: Kosongkan data operasional */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-line/80 bg-surface p-5 sm:p-6">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-ink">
            Kosongkan Data Operasional
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Menghapus seluruh pelanggan, pesanan, riwayat stamp, dan statistik kunjungan agar
            dasbor bersih dari nol. Katalog menu serta pengaturan toko tetap tersimpan.
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-subtle"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                onClearOperationalData();
                setConfirmReset(false);
                handleCloseMenuForm();
              }}
              className="rounded-full bg-alert px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Ya, Kosongkan Data
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kosongkan Data Operasional</span>
          </button>
        )}
      </section>
    </div>
  );
}
