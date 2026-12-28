import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  Bell,
  Bike,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Gift,
  Lock,
  MapPin,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  Star,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ConfirmOrderOptions, ConfirmOrderResult } from '../../hooks/useWarkopStore';
import type {
  KategoriMenu,
  LogStamp,
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  StatusPesanan,
} from '../../types/warkop';
import { isSafeImageSrc } from '../../utils/image';
import {
  formatJam,
  formatPhoneDisplay,
  formatRupiah,
  formatWaktuRelatif,
  getActiveCycleNumber,
  getCategoryStyle,
  getMinOrderForStamp,
  getOrderPaymentMethod,
  getOrderProductSubtotal,
  getOrderServingLabel,
  getRewardStatus,
  getSafeExternalUrl,
  getTodayStampInfo,
  isEligibleForStamp,
  isHariIni,
  KATEGORI_LABEL,
  normalizePhoneDigits,
  searchCustomers,
} from '../../utils/loyalty';
import { playNewOrderChime, unlockAudio } from '../../utils/sound';
import { BrandLogo } from '../shared/BrandLogo';
import { PaymentProofModal } from '../shared/PaymentProofModal';
import { ReceiptPrintModal } from '../shared/ReceiptPrintModal';
import { getAlternatingStampShape, StampEmblem } from '../shared/StampEmblem';
import { DirectStampPanel } from './DirectStampPanel';

interface KasirViewProps {
  pengaturan: PengaturanWarkop;
  pesananList: Pesanan[];
  pelangganList: Pelanggan[];
  menuList?: MenuItem[];
  logStamp: LogStamp[];
  activeCashierName: string;
  onChangeCashierName: (name: string) => void;
  onAttachCustomerToOrder: (
    orderId: string,
    payload: { pelangganId?: string | null; nomorHp?: string }
  ) => Pesanan | null;
  onConfirmOrder: (
    orderId: string,
    options?: ConfirmOrderOptions
  ) => ConfirmOrderResult | null;
  onCancelOrder: (orderId: string, namaKasir: string) => void;
  onAdjustStamp: (
    pelangganId: string,
    delta: 1 | -1,
    keterangan?: string,
    namaKasir?: string
  ) => Pelanggan | null;
  onRedeemReward: (
    pelangganId: string,
    jenis: 'bonus' | 'utama',
    namaKasir?: string
  ) => void;
  onRegisterCustomer: (
    nama: string,
    nomorHp: string,
    beriStampPertama: boolean,
    namaKasir?: string
  ) => Pelanggan;
  focusStampSignal: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  audioBlocked: boolean;
  onAudioUnlocked: () => void;
  newOrderBanner: string | null;
  onDismissNewOrderBanner: () => void;
}

interface NoticeState {
  text: string;
  tone: 'success' | 'reward' | 'warning';
  customerId?: string;
}

export function KasirView({
  pengaturan,
  pesananList,
  pelangganList,
  menuList = [],
  logStamp,
  activeCashierName,
  onChangeCashierName,
  onAttachCustomerToOrder,
  onConfirmOrder,
  onCancelOrder,
  onAdjustStamp,
  onRedeemReward,
  onRegisterCustomer,
  focusStampSignal,
  soundEnabled,
  onToggleSound,
  audioBlocked,
  onAudioUnlocked,
  newOrderBanner,
  onDismissNewOrderBanner,
}: KasirViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusPesanan>('menunggu');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [isEditingCashier, setIsEditingCashier] = useState(!activeCashierName.trim());
  const [cashierDraft, setCashierDraft] = useState(activeCashierName);
  const [cashierError, setCashierError] = useState('');
  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [prefillRegister, setPrefillRegister] = useState<{
    token: number;
    query: string;
  } | null>(null);
  const [orderContactDrafts, setOrderContactDrafts] = useState<Record<string, string>>({});
  const [orderContactErrors, setOrderContactErrors] = useState<Record<string, string>>({});
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [proofModalOrder, setProofModalOrder] = useState<Pesanan | null>(null);
  const [receiptModalOrder, setReceiptModalOrder] = useState<Pesanan | null>(null);
  const [overrideOpenOrderId, setOverrideOpenOrderId] = useState<string | null>(null);
  const [overridePinDraft, setOverridePinDraft] = useState('');
  const [overridePinError, setOverridePinError] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const quickBoxRef = useRef<HTMLDivElement | null>(null);
  const cashierInputRef = useRef<HTMLInputElement | null>(null);
  const cashierBoxRef = useRef<HTMLDivElement | null>(null);

  const quickResults = useMemo(
    () => searchCustomers(pelangganList, quickQuery, 6),
    [pelangganList, quickQuery]
  );

  const menuCategoryMap = useMemo(() => {
    const map = new Map<string, KategoriMenu>();
    for (const m of menuList) {
      map.set(m.id, m.kategori);
    }
    return map;
  }, [menuList]);

  useEffect(() => {
    setCashierDraft(activeCashierName);
    if (!activeCashierName.trim()) {
      setIsEditingCashier(true);
    }
  }, [activeCashierName]);

  useEffect(() => {
    if (focusStampSignal === 0) return;
    document
      .getElementById('cari-pelanggan-kasir')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      quickInputRef.current?.focus();
    }, 120);
  }, [focusStampSignal]);

  useEffect(() => {
    if (!quickOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (quickBoxRef.current && !quickBoxRef.current.contains(event.target as Node)) {
        setQuickOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQuickOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [quickOpen]);

  // Buka kunci audio browser secara otomatis saat kasir mengetuk layar pertama kali.
  useEffect(() => {
    if (!soundEnabled) return;
    const handleGesture = () => {
      unlockAudio().then((ok) => {
        if (ok) onAudioUnlocked();
      });
    };
    window.addEventListener('pointerdown', handleGesture, { once: true });
    window.addEventListener('keydown', handleGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, [soundEnabled, audioBlocked, onAudioUnlocked]);

  const handleTestSound = async () => {
    const played = await playNewOrderChime();
    if (played) onAudioUnlocked();
  };

  const counts = useMemo(() => {
    let menunggu = 0;
    let selesaiHariIni = 0;
    let batalHariIni = 0;

    for (const o of pesananList) {
      if (o.status === 'menunggu') {
        menunggu += 1;
      } else if (o.status === 'selesai' && isHariIni(o.diselesaikanPada || o.dibuatPada)) {
        selesaiHariIni += 1;
      } else if (
        o.status === 'dibatalkan' &&
        isHariIni(o.diselesaikanPada || o.dibuatPada)
      ) {
        batalHariIni += 1;
      }
    }

    const stampHariIni = logStamp.filter(
      (l) =>
        (l.tipe === 'tambah_pesanan' || l.tipe === 'tambah_manual') &&
        isHariIni(l.dibuatPada)
    ).length;

    return { menunggu, selesaiHariIni, batalHariIni, stampHariIni };
  }, [pesananList, logStamp]);

  const filteredOrders = useMemo(() => {
    const list = pesananList.filter((o) => {
      if (o.status !== statusFilter) return false;
      if (statusFilter === 'menunggu') return true;
      return isHariIni(o.diselesaikanPada || o.dibuatPada);
    });
    // Antrean menunggu diurutkan dari yang paling lama masuk agar adil; selesai terbaru di atas.
    return [...list].sort((a, b) => {
      const ta = new Date(a.diselesaikanPada || a.dibuatPada).getTime();
      const tb = new Date(b.diselesaikanPada || b.dibuatPada).getTime();
      return statusFilter === 'menunggu'
        ? new Date(a.dibuatPada).getTime() - new Date(b.dibuatPada).getTime()
        : tb - ta;
    });
  }, [pesananList, statusFilter]);

  const ensureCashierName = (): string | null => {
    const active = activeCashierName.trim();
    if (active.length >= 2) return active;
    const draft = cashierDraft.trim();
    if (draft.length >= 2) {
      onChangeCashierName(draft);
      setIsEditingCashier(false);
      setCashierError('');
      return draft;
    }
    setIsEditingCashier(true);
    setCashierError('Pilih atau isi nama kasir bertugas sebelum memproses transaksi.');
    cashierBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => cashierInputRef.current?.focus(), 180);
    return null;
  };

  const handleSaveCashier = (e?: FormEvent) => {
    e?.preventDefault();
    const cleaned = cashierDraft.trim();
    if (cleaned.length < 2) {
      setCashierError('Nama kasir minimal 2 huruf.');
      cashierInputRef.current?.focus();
      return;
    }
    onChangeCashierName(cleaned);
    setIsEditingCashier(false);
    setCashierError('');
  };

  const handlePickCashier = (name: string) => {
    onChangeCashierName(name);
    setCashierDraft(name);
    setIsEditingCashier(false);
    setCashierError('');
  };

  const findCustomerForOrder = (order: Pesanan): Pelanggan | undefined => {
    if (order.pelangganId) {
      const byId = pelangganList.find((p) => p.id === order.pelangganId);
      if (byId) return byId;
    }
    const digits = normalizePhoneDigits(order.nomorHp);
    if (digits.length >= 8) {
      return pelangganList.find((p) => normalizePhoneDigits(p.nomorHp) === digits);
    }
    return undefined;
  };

  const clearOrderDraft = (orderId: string) => {
    setOrderContactDrafts((prev) => {
      if (!(orderId in prev)) return prev;
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    setOrderContactErrors((prev) => {
      if (!(orderId in prev)) return prev;
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
    setEditingOrderId((prev) => (prev === orderId ? null : prev));
  };

  const handleLinkCustomerToOrder = (orderId: string, customer: Pelanggan) => {
    onAttachCustomerToOrder(orderId, { pelangganId: customer.id });
    clearOrderDraft(orderId);
  };

  const handleSaveOrderPhone = (orderId: string) => {
    const raw = (orderContactDrafts[orderId] ?? '').trim();
    if (!raw) {
      setOrderContactErrors((prev) => ({
        ...prev,
        [orderId]: 'Ketik nomor HP/WA minimal 8 digit atau pilih member yang cocok.',
      }));
      return;
    }
    const digits = normalizePhoneDigits(raw);
    if (digits.length >= 8) {
      onAttachCustomerToOrder(orderId, { nomorHp: digits });
      clearOrderDraft(orderId);
      return;
    }
    const matches = searchCustomers(pelangganList, raw, 2);
    if (matches.length === 1) {
      onAttachCustomerToOrder(orderId, { pelangganId: matches[0].id });
      clearOrderDraft(orderId);
      return;
    }
    setOrderContactErrors((prev) => ({
      ...prev,
      [orderId]:
        matches.length > 1
          ? 'Ada beberapa member cocok. Pilih salah satu dari daftar di bawah.'
          : 'Nomor HP/WA minimal 8 digit, atau pilih member dari daftar.',
    }));
  };

  const handleConfirm = (
    order: Pesanan,
    extra?: { grantStamp?: boolean; ownerOverride?: boolean }
  ) => {
    const cashier = ensureCashierName();
    if (!cashier) return;

    const draft = (orderContactDrafts[order.id] ?? '').trim();
    let confirmOptions: ConfirmOrderOptions = { namaKasir: cashier, ...extra };

    if (draft.length > 0) {
      const digits = normalizePhoneDigits(draft);
      if (digits.length < 8) {
        setOrderContactErrors((prev) => ({
          ...prev,
          [order.id]:
            'Nomor HP/WA kurang lengkap (minimal 8 digit). Lengkapi, pilih member, atau kosongkan untuk bayar tanpa stamp.',
        }));
        return;
      }
      confirmOptions = { namaKasir: cashier, nomorHp: digits, ...extra };
    }

    const res = onConfirmOrder(order.id, confirmOptions);
    if (!res) return;
    setConfirmCancelId(null);
    clearOrderDraft(order.id);
    if (overrideOpenOrderId === order.id) {
      setOverrideOpenOrderId(null);
      setOverridePinDraft('');
      setOverridePinError('');
    }

    if (!res.stampAdded || !res.pelanggan) {
      const reasonText =
        res.stampSkippedReason === 'daily_limit'
          ? 'karena pelanggan sudah menerima 1 stamp hari ini (maks. 1×/hari)'
          : res.stampSkippedReason === 'below_minimum'
          ? `karena belanja produk di bawah minimal ${formatRupiah(getMinOrderForStamp(pengaturan))}`
          : res.stampSkippedReason === 'manual_skip'
          ? 'sesuai konfirmasi kasir'
          : 'karena nomor HP/WA belum diisi';
      setNotice({
        tone: 'success',
        text: `${res.pesanan.kodePesanan} selesai dibayar (kasir: ${cashier}) tanpa stamp ${reasonText}.`,
      });
      return;
    }

    const overrideTag = res.pesanan.stampOverrideOwner ? ' (override owner)' : '';
    const activeCycle = getActiveCycleNumber(res.pelanggan);
    if (res.completedCycle !== undefined) {
      const nextCycle = res.newCycle ?? res.completedCycle + 1;
      setSelectedCustomerId(res.pelanggan.id);
      setNotice({
        tone: 'reward',
        customerId: res.pelanggan.id,
        text: `${res.pesanan.kodePesanan} lunas (+1 stamp${overrideTag}) oleh ${cashier}. ${res.pelanggan.nama} menyelesaikan Siklus #${res.completedCycle} & mencapai Hadiah Utama! Kartu otomatis diulang ke ${res.pelanggan.stampSaatIni}/${pengaturan.targetStamp} (Siklus #${nextCycle}).`,
      });
    } else if (res.unlockedReward === 'utama') {
      setSelectedCustomerId(res.pelanggan.id);
      setNotice({
        tone: 'reward',
        customerId: res.pelanggan.id,
        text: `${res.pesanan.kodePesanan} lunas (+1 stamp${overrideTag}) oleh ${cashier}. ${res.pelanggan.nama} kini ${res.pelanggan.stampSaatIni}/${pengaturan.targetStamp} dan mencapai Hadiah Utama!`,
      });
    } else if (res.unlockedReward === 'bonus') {
      setSelectedCustomerId(res.pelanggan.id);
      setNotice({
        tone: 'reward',
        customerId: res.pelanggan.id,
        text: `${res.pesanan.kodePesanan} lunas (+1 stamp${overrideTag}) oleh ${cashier}. ${res.pelanggan.nama} mencapai Bonus Tengah (${pengaturan.namaBonusTengah})!`,
      });
    } else {
      setNotice({
        tone: 'success',
        text: `${res.pesanan.kodePesanan} selesai dibayar (kasir: ${cashier}). +1 stamp${overrideTag} ditambahkan untuk ${res.pelanggan.nama} (saldo ${res.pelanggan.stampSaatIni}/${pengaturan.targetStamp} · Siklus #${activeCycle}).`,
      });
    }
  };

  const handleCancel = (orderId: string) => {
    const cashier = ensureCashierName();
    if (!cashier) return;
    onCancelOrder(orderId, cashier);
    setConfirmCancelId(null);
    clearOrderDraft(orderId);
    if (overrideOpenOrderId === orderId) {
      setOverrideOpenOrderId(null);
      setOverridePinDraft('');
      setOverridePinError('');
    }
  };

  const handleAdjust = (pelangganId: string, delta: 1 | -1, keterangan?: string): boolean => {
    const cashier = ensureCashierName();
    if (!cashier) return false;
    const target = pelangganList.find((p) => p.id === pelangganId);
    const updated = onAdjustStamp(pelangganId, delta, keterangan, cashier);
    if (!target) return Boolean(updated);
    if (!updated) {
      if (delta > 0 && getTodayStampInfo(target, logStamp).alreadyEarnedToday) {
        setNotice({
          tone: 'warning',
          text: `${target.nama} sudah menerima 1 stamp hari ini (maksimal 1×/hari). Gunakan tombol -1 jika ingin mengoreksi salah input.`,
        });
      }
      return false;
    }
    if (delta > 0 && target.stampSaatIni + 1 >= pengaturan.targetStamp) {
      const prevCycle = getActiveCycleNumber(target);
      const remainder = (target.stampSaatIni + 1) % pengaturan.targetStamp;
      setNotice({
        tone: 'reward',
        customerId: target.id,
        text: `+1 stamp ditambahkan untuk ${target.nama} oleh ${cashier}. Siklus #${prevCycle} selesai & Hadiah Utama siap diklaim! Kartu otomatis diulang ke ${remainder}/${pengaturan.targetStamp} (Siklus #${prevCycle + 1}).`,
      });
      return true;
    }
    const nextStamp = Math.max(0, target.stampSaatIni + delta);
    setNotice({
      tone: 'success',
      text:
        delta > 0
          ? `+1 stamp ditambahkan untuk ${target.nama} oleh ${cashier} (saldo ${nextStamp}/${pengaturan.targetStamp} · Siklus #${getActiveCycleNumber(target)}).`
          : `Stamp ${target.nama} dikoreksi -1 oleh ${cashier} (saldo ${nextStamp}/${pengaturan.targetStamp} · Siklus #${getActiveCycleNumber(target)}).`,
    });
    return true;
  };

  const handleRedeem = (pelangganId: string, jenis: 'bonus' | 'utama'): boolean => {
    const cashier = ensureCashierName();
    if (!cashier) return false;
    const target = pelangganList.find((p) => p.id === pelangganId);
    onRedeemReward(pelangganId, jenis, cashier);
    if (!target) return true;
    setNotice({
      tone: 'reward',
      text:
        jenis === 'bonus'
          ? `Bonus tengah ditukarkan untuk ${target.nama} (kasir: ${cashier}): ${pengaturan.namaBonusTengah}.`
          : `Hadiah utama ditukarkan untuk ${target.nama} (kasir: ${cashier}): ${pengaturan.namaHadiahUtama}.`,
    });
    return true;
  };

  const handleRegisterWalkIn = (
    nama: string,
    nomorHp: string,
    beriStampPertama: boolean
  ): Pelanggan | null => {
    let cashier: string | undefined;
    if (beriStampPertama) {
      const resolved = ensureCashierName();
      if (!resolved) return null;
      cashier = resolved;
    } else if (activeCashierName.trim()) {
      cashier = activeCashierName.trim();
    }
    return onRegisterCustomer(nama, nomorHp, beriStampPertama, cashier);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header halaman kasir & kontrol audio */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">
            <BrandLogo size="sm" alt={`Logo ${pengaturan.namaWarkop}`} />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sage">
              {pengaturan.namaWarkop}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
              Layar Kasir
            </h1>
            <p className="text-sm text-muted">
              Khusus operasional transaksi harian: konfirmasi pesanan masuk, tambah stamp, dan
              penukaran hadiah.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={async () => {
              if (!soundEnabled) {
                const ok = await unlockAudio();
                if (ok) onAudioUnlocked();
              }
              onToggleSound();
            }}
            aria-pressed={soundEnabled}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              soundEnabled
                ? 'border-sage-line bg-sage-soft text-pandan hover:bg-pandan-soft'
                : 'border-line bg-surface text-muted hover:text-ink hover:bg-subtle'
            }`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Suara Aktif</span>
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                <span>Suara Mati</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleTestSound}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-xs sm:text-sm font-medium text-ink hover:bg-subtle transition-colors whitespace-nowrap"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Tes Suara</span>
          </button>
        </div>
      </div>

      {/* Peringatan jika browser menahan bunyi otomatis sebelum ada klik */}
      {soundEnabled && audioBlocked && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-gold-line bg-gold-soft px-5 py-3.5 text-xs sm:text-sm text-ink"
        >
          <span>
            Browser menahan bunyi otomatis sebelum ada sentuhan di layar. Tekan{' '}
            <strong className="font-semibold">Aktifkan Bunyi</strong> agar notifikasi
            pesanan langsung berbunyi.
          </span>
          <button
            type="button"
            onClick={handleTestSound}
            className="rounded-full bg-aren px-4 py-2 text-xs font-semibold text-ivory hover:opacity-90 whitespace-nowrap self-start sm:self-auto"
          >
            Aktifkan Bunyi
          </button>
        </div>
      )}

      {/* Banner pesanan baru masuk */}
      {newOrderBanner && (
        <div
          role="alert"
          className="flex items-start sm:items-center justify-between gap-3 rounded-2xl bg-pandan text-ivory px-5 py-3.5 text-sm shadow-soft"
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <Bell
              className="h-4 w-4 text-white shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <span className="font-semibold">{newOrderBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNewOrderBanner}
            className="text-ivory/80 hover:text-ivory shrink-0"
            aria-label="Tutup notifikasi pesanan baru"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Identitas kasir bertugas */}
      <div
        ref={cashierBoxRef}
        className={`rounded-2xl border px-5 py-4 space-y-3 transition-colors ${
          cashierError || !activeCashierName.trim()
            ? 'border-gold-line bg-gold-soft/85'
            : 'border-sage-line bg-sage-soft/65'
        }`}
      >
        {isEditingCashier ? (
          <form onSubmit={handleSaveCashier} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <label
                htmlFor="active-cashier-input"
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-ink whitespace-nowrap shrink-0"
              >
                <UserCheck className="h-4 w-4 text-pandan" aria-hidden="true" />
                <span>Nama Kasir Bertugas</span>
              </label>
              <div className="flex flex-1 items-center gap-2">
                <input
                  ref={cashierInputRef}
                  id="active-cashier-input"
                  type="text"
                  value={cashierDraft}
                  onChange={(e) => {
                    setCashierDraft(e.target.value);
                    if (cashierError) setCashierError('');
                  }}
                  placeholder="Ketik nama kasir..."
                  className="w-full sm:max-w-xs rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[38px] rounded-full bg-pandan px-4 py-2 text-xs sm:text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap"
                >
                  Simpan
                </button>
                {activeCashierName.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCashierDraft(activeCashierName);
                      setIsEditingCashier(false);
                      setCashierError('');
                    }}
                    className="text-xs text-muted underline underline-offset-4 hover:text-ink whitespace-nowrap"
                  >
                    Batal
                  </button>
                )}
              </div>
            </div>

            {pengaturan.daftarKasir.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>Pilih cepat:</span>
                {pengaturan.daftarKasir.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handlePickCashier(name)}
                    className="rounded-full border border-sage-line bg-surface px-3 py-1 font-medium text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan transition-colors whitespace-nowrap"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            {cashierError ? (
              <p role="alert" className="text-xs font-medium text-alert">
                {cashierError}
              </p>
            ) : (
              <p className="text-xs text-muted">
                Nama kasir otomatis tercatat pada setiap transaksi dan muncul di laporan Owner.
              </p>
            )}
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-ink/80">
              <UserCheck className="h-4 w-4 text-pandan shrink-0" aria-hidden="true" />
              <span>Kasir bertugas:</span>
              <span className="font-semibold text-pandan-deep">{activeCashierName}</span>
              <span aria-hidden="true" className="hidden sm:inline text-muted">
                ·
              </span>
              <span className="text-xs text-muted hidden sm:inline">
                Tercatat otomatis di laporan Owner
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCashierDraft(activeCashierName);
                setIsEditingCashier(true);
                setCashierError('');
                window.setTimeout(() => cashierInputRef.current?.focus(), 60);
              }}
              className="rounded-full bg-surface border border-sage-line px-3.5 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan transition-colors whitespace-nowrap"
            >
              Ganti Kasir
            </button>
          </div>
        )}
      </div>

      {/* Ringkasan operasional hari ini (tanpa total omzet/laporan lengkap) */}
      <section
        aria-label="Ringkasan operasional hari ini"
        className="grid grid-cols-3 overflow-hidden rounded-3xl bg-surface shadow-card divide-x divide-line/80"
      >
        <div className="p-4 sm:p-6">
          <div className="text-xs text-muted">Pesanan Menunggu</div>
          <div
            className={`mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums ${
              counts.menunggu > 0 ? 'text-aren' : 'text-ink'
            }`}
          >
            {counts.menunggu}
          </div>
        </div>
        <div className="p-4 sm:p-6">
          <div className="text-xs text-muted">Selesai Hari Ini</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
            {counts.selesaiHariIni}
          </div>
        </div>
        <div className="bg-pandan p-4 sm:p-6 text-ivory">
          <div className="text-xs text-ivory/80">Stamp Hari Ini</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ivory">
            {counts.stampHariIni}
          </div>
        </div>
      </section>

      {/* Banner notifikasi aksi */}
      {notice && (
        <div
          role="status"
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm ${
            notice.tone === 'reward' || notice.tone === 'warning'
              ? 'border-gold-line bg-gold-soft text-ink'
              : 'border-sage-line bg-pandan-soft text-ink'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.tone === 'reward' ? (
              <Gift className="h-4 w-4 text-aren mt-0.5 shrink-0" aria-hidden="true" />
            ) : notice.tone === 'warning' ? (
              <AlertTriangle className="h-4 w-4 text-aren mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-pandan mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">{notice.text}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
            {notice.customerId && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerId(notice.customerId ?? null);
                  document
                    .getElementById('stamp-langsung')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="text-xs font-semibold text-pandan underline underline-offset-4 whitespace-nowrap"
              >
                Tukar sekarang
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-muted hover:text-ink"
              aria-label="Tutup pemberitahuan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Pencarian cepat pelanggan (Nama / Nomor HP/WA) untuk stamp & klaim hadiah */}
      <section
        id="cari-pelanggan-kasir"
        ref={quickBoxRef}
        aria-label="Pencarian cepat pelanggan"
        className="relative scroll-mt-24 rounded-3xl bg-surface p-3.5 sm:p-4 shadow-soft"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-pandan"
              aria-hidden="true"
            />
            <input
              ref={quickInputRef}
              type="search"
              value={quickQuery}
              onFocus={() => setQuickOpen(true)}
              onChange={(e) => {
                setQuickQuery(e.target.value);
                setQuickOpen(true);
              }}
              placeholder="Cari cepat pelanggan (Nama atau Nomor HP / WA)..."
              aria-label="Cari cepat pelanggan berdasarkan nama atau nomor HP atau WhatsApp"
              className="w-full rounded-full border border-line bg-canvas pl-11 pr-10 py-2.5 text-sm text-ink placeholder:text-muted/75 focus:border-pandan focus:bg-surface focus:outline-none transition-colors"
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => {
                  setQuickQuery('');
                  quickInputRef.current?.focus();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink transition-colors"
                aria-label="Hapus pencarian pelanggan"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="text-xs text-muted px-1 sm:px-0 shrink-0 tabular-nums">
            {pelangganList.length} member · tambah stamp atau klaim hadiah
          </p>
        </div>

        {quickOpen && quickQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-float">
            {quickResults.length === 0 ? (
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-muted">
                  Tidak ada pelanggan yang cocok dengan “
                  <strong className="font-semibold text-ink">{quickQuery.trim()}</strong>”.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPrefillRegister({ token: Date.now(), query: quickQuery.trim() });
                    setQuickOpen(false);
                    setQuickQuery('');
                    document
                      .getElementById('stamp-langsung')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-pandan px-3.5 py-1.5 font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Daftarkan Member Baru</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-line/80 max-h-80 overflow-y-auto">
                {quickResults.map((p) => {
                  const rs = getRewardStatus(p, pengaturan);
                  const quickTodayStamp = getTodayStampInfo(p, logStamp);
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-canvas/80 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(p.id);
                          setQuickOpen(false);
                          setQuickQuery('');
                          document
                            .getElementById('stamp-langsung')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-sm font-semibold text-ink truncate">
                          {p.nama}
                        </div>
                        <div className="text-xs text-muted font-mono tabular-nums truncate">
                          {formatPhoneDisplay(p.nomorHp)}
                          <span className="font-sans"> · Siklus #{getActiveCycleNumber(p)}</span>
                          <span className="sm:hidden text-pandan font-semibold">
                            {' '}
                            · {p.stampSaatIni}/{pengaturan.targetStamp}
                          </span>
                          {quickTodayStamp.alreadyEarnedToday && (
                            <span className="font-sans text-muted font-medium">
                              {' '}
                              · Sudah stamp hari ini
                            </span>
                          )}
                          {rs.adaHadiahSiap && (
                            <span className="font-sans font-semibold text-ink">
                              {' '}
                              ·{' '}
                              {rs.hadiahUtamaTersedia > 0
                                ? `Hadiah utama siap (${rs.hadiahUtamaTersedia}×)`
                                : rs.jenisHadiahSiap === 'utama'
                                ? 'Hadiah utama siap'
                                : 'Bonus tengah siap'}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-pandan mr-1">
                          <StampEmblem
                            shape={p.stampSaatIni > 0 ? getAlternatingStampShape(p.stampSaatIni) : 'scalloped'}
                            className="h-4 w-4"
                            backdropClass="bg-surface"
                          />
                          <span>
                            {p.stampSaatIni}/{pengaturan.targetStamp}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={quickTodayStamp.alreadyEarnedToday}
                          title={
                            quickTodayStamp.alreadyEarnedToday
                              ? 'Sudah menerima 1 stamp hari ini (maksimal 1×/hari).'
                              : undefined
                          }
                          onClick={() => {
                            if (handleAdjust(p.id, 1, 'Tambah stamp cepat dari pencarian kasir')) {
                              setSelectedCustomerId(p.id);
                            }
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-pandan-soft px-3 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-pandan-soft disabled:hover:text-pandan transition-colors whitespace-nowrap"
                          aria-label={
                            quickTodayStamp.alreadyEarnedToday
                              ? `${p.nama} sudah menerima 1 stamp hari ini`
                              : `Tambah 1 stamp untuk ${p.nama}`
                          }
                        >
                          {quickTodayStamp.alreadyEarnedToday ? (
                            <span>1×/hari</span>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>+1</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomerId(p.id);
                            setQuickOpen(false);
                            setQuickQuery('');
                            document
                              .getElementById('stamp-langsung')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className={`inline-flex min-h-[34px] items-center rounded-full px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            rs.adaHadiahSiap
                              ? 'bg-aren text-ivory hover:opacity-90'
                              : 'border border-line bg-surface text-ink hover:border-sage hover:text-pandan'
                          }`}
                        >
                          {rs.adaHadiahSiap ? 'Tukar' : 'Pilih'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Workspace 2 kolom: Antrean Pesanan & Panel Stamp Langsung */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        <section id="antrean-pesanan" className="xl:col-span-7 scroll-mt-24 min-w-0 space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight text-ink">
                Antrean Pesanan Web
              </h2>
              <div
                className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 rounded-full bg-subtle p-1 self-start"
                role="tablist"
                aria-label="Filter status pesanan"
              >
                {(
                  [
                    { id: 'menunggu', label: `Menunggu (${counts.menunggu})` },
                    { id: 'selesai', label: `Selesai (${counts.selesaiHariIni})` },
                    { id: 'dibatalkan', label: `Batal (${counts.batalHariIni})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === tab.id}
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setConfirmCancelId(null);
                      setOverrideOpenOrderId(null);
                      setOverridePinDraft('');
                      setOverridePinError('');
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                      statusFilter === tab.id
                        ? 'bg-pandan text-ivory shadow-soft'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            {statusFilter !== 'menunggu' && (
              <p className="text-xs text-muted">
                Menampilkan transaksi hari ini saja. Rekap omzet dan riwayat tanggal lain tersedia
                di Dasbor Owner.
              </p>
            )}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-3xl bg-surface py-14 px-6 text-center shadow-soft space-y-2">
              <div className="text-base font-semibold text-ink">
                {statusFilter === 'menunggu'
                  ? 'Belum ada pesanan menunggu'
                  : statusFilter === 'selesai'
                  ? 'Belum ada pesanan selesai hari ini'
                  : 'Tidak ada pesanan dibatalkan hari ini'}
              </div>
              <p className="text-sm text-muted">
                {statusFilter === 'menunggu'
                  ? 'Pesanan baru yang dikirim pelanggan dari tab Customer akan langsung muncul di sini.'
                  : 'Transaksi yang diproses hari ini akan tampil otomatis di sini.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const customer = findCustomerForOrder(order);
                const orderPhoneDigits = normalizePhoneDigits(order.nomorHp);
                const hasOrderPhone = orderPhoneDigits.length >= 8;
                const contactDraft = orderContactDrafts[order.id] ?? '';
                const draftDigits = normalizePhoneDigits(contactDraft);
                const isOverridingPhone =
                  editingOrderId === order.id && draftDigits.length >= 8;
                const draftMatchedCustomer =
                  draftDigits.length >= 8
                    ? pelangganList.find(
                        (p) => normalizePhoneDigits(p.nomorHp) === draftDigits
                      )
                    : undefined;
                const previewCustomer = isOverridingPhone
                  ? draftMatchedCustomer
                  : customer ?? draftMatchedCustomer;
                const hasCustomerIdentity =
                  Boolean(previewCustomer) || hasOrderPhone || draftDigits.length >= 8;
                const productSubtotal = getOrderProductSubtotal(order);
                const minOrderForStamp = getMinOrderForStamp(pengaturan);
                const meetsMinStamp = isEligibleForStamp(productSubtotal, pengaturan);
                const stampShortfall = Math.max(0, minOrderForStamp - productSubtotal);
                const todayStampInfo = getTodayStampInfo(previewCustomer, logStamp);
                const alreadyEarnedStampToday = todayStampInfo.alreadyEarnedToday;
                const willGrantStamp =
                  hasCustomerIdentity && meetsMinStamp && !alreadyEarnedStampToday;
                const hasPaymentProof = isSafeImageSrc(order.buktiBayarUrl);
                const isPhoneBoxOpen =
                  order.status === 'menunggu' &&
                  ((!customer && !hasOrderPhone) || editingOrderId === order.id);
                const draftSuggestions =
                  isPhoneBoxOpen && contactDraft.trim().length >= 2
                    ? searchCustomers(pelangganList, contactDraft, 4)
                    : [];
                const contactError = orderContactErrors[order.id];

                const currentStamp = previewCustomer ? previewCustomer.stampSaatIni : 0;
                const activeCycle = previewCustomer ? getActiveCycleNumber(previewCustomer) : 1;
                const reward = previewCustomer
                  ? getRewardStatus(previewCustomer, pengaturan)
                  : null;
                const afterPayReward =
                  order.status === 'menunggu' && willGrantStamp
                    ? getRewardStatus(
                        {
                          stampSaatIni: currentStamp + 1,
                          bonusTengahDiklaimSiklusIni:
                            previewCustomer?.bonusTengahDiklaimSiklusIni ?? false,
                        },
                        pengaturan
                      )
                    : null;

                const willCompleteCycle =
                  order.status === 'menunggu' &&
                  willGrantStamp &&
                  currentStamp + 1 >= pengaturan.targetStamp;
                const willUnlockMain =
                  Boolean(afterPayReward?.hadiahUtamaSiap) && !reward?.hadiahUtamaSiap;
                const willUnlockBonus =
                  Boolean(afterPayReward?.bonusTengahSiap) && !reward?.bonusTengahSiap;
                const linkedDifferentName =
                  Boolean(customer) &&
                  customer!.nama.trim().toLowerCase() !==
                    order.namaPelanggan.trim().toLowerCase();

                const paymentMethod = getOrderPaymentMethod(order);
                const isKurirOrder =
                  order.tipe === 'bungkus' && order.tipePengantaran === 'kurir';
                const courierMapsUrl =
                  getSafeExternalUrl(order.linkMapsPengiriman) ??
                  (isKurirOrder && order.alamatPengiriman
                    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        order.alamatPengiriman
                      )}`
                    : null);

                return (
                  <article
                    key={order.id}
                    className="rounded-3xl bg-surface p-5 sm:p-6 shadow-soft space-y-4"
                  >
                    {/* Baris atas tiket */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/80">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                          {order.kodePesanan}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-ink">
                          {getOrderServingLabel(order)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            paymentMethod === 'qris'
                              ? 'border-gold-line bg-gold-soft text-aren'
                              : 'border-line bg-subtle text-ink'
                          }`}
                        >
                          {paymentMethod === 'qris' ? (
                            <QrCode className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Banknote className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{paymentMethod === 'qris' ? 'QRIS' : 'Kasir'}</span>
                        </span>
                        {hasPaymentProof && (
                          <button
                            type="button"
                            onClick={() => setProofModalOrder(order)}
                            className="inline-flex items-center gap-1 rounded-full border border-sage-line bg-pandan-soft px-2.5 py-0.5 text-[11px] font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan transition-colors whitespace-nowrap"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>Lihat Bukti Bayar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptModalOrder(order)}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink hover:border-pandan hover:bg-pandan-soft hover:text-pandan transition-colors whitespace-nowrap"
                        >
                          <Printer className="h-3 w-3" aria-hidden="true" />
                          <span>Cetak Nota</span>
                        </button>
                        {isKurirOrder && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sage-line bg-pandan-soft px-2 py-0.5 text-[11px] font-semibold text-pandan">
                            <Bike className="h-3 w-3" aria-hidden="true" />
                            <span>Kurir</span>
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatWaktuRelatif(order.dibuatPada)}</span>
                      </div>
                      <span className="font-mono text-xs text-muted tabular-nums">
                        {formatJam(order.dibuatPada)}
                      </span>
                    </div>

                    {/* Info pelanggan & saldo stamp */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-base font-semibold text-ink truncate">
                          {order.namaPelanggan}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                          {hasOrderPhone ? (
                            <span className="font-mono tabular-nums">
                              {formatPhoneDisplay(order.nomorHp)}
                            </span>
                          ) : (
                            <span>
                              {order.status === 'menunggu'
                                ? 'Belum ada nomor HP / WA'
                                : 'Tanpa nomor HP / WA'}
                            </span>
                          )}
                          {linkedDifferentName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-pandan font-medium">
                                Member: {customer!.nama}
                              </span>
                            </>
                          )}
                          {order.status === 'menunggu' &&
                            (customer || hasOrderPhone) &&
                            editingOrderId !== order.id && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOrderId(order.id);
                                    setOrderContactDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: '',
                                    }));
                                    setOrderContactErrors((prev) => {
                                      const next = { ...prev };
                                      delete next[order.id];
                                      return next;
                                    });
                                  }}
                                  className="font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover whitespace-nowrap"
                                >
                                  Ubah
                                </button>
                              </>
                            )}
                        </div>
                      </div>
                      <div className="text-xs sm:text-right shrink-0">
                        {hasCustomerIdentity ? (
                          <>
                            <div className="text-muted tabular-nums">
                              {previewCustomer
                                ? `Stamp saat ini · Siklus #${activeCycle}`
                                : 'Pelanggan baru'}
                            </div>
                            <div className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-pandan sm:justify-end">
                              <StampEmblem
                                shape={currentStamp > 0 ? getAlternatingStampShape(currentStamp) : 'scalloped'}
                                className="h-5 w-5"
                                backdropClass="bg-surface"
                              />
                              <span>
                                {currentStamp} / {pengaturan.targetStamp} stamp
                              </span>
                            </div>
                            {order.status === 'menunggu' && alreadyEarnedStampToday ? (
                              <div className="mt-0.5 text-[11px] font-medium text-aren">
                                Sudah stamp hari ini (1×/hari)
                              </div>
                            ) : order.status === 'menunggu' &&
                              !meetsMinStamp &&
                              minOrderForStamp > 0 ? (
                              <div className="mt-0.5 text-[11px] font-medium text-aren">
                                Di bawah min. {formatRupiah(minOrderForStamp)}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <div className="text-muted">
                              {order.status === 'menunggu' ? 'Belum ada no. HP' : 'Tanpa no. HP'}
                            </div>
                            <div className="mt-0.5 text-xs font-medium text-muted">
                              Tanpa stamp
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Lengkapi nomor HP / tautkan member langsung di kasir saat pesanan menunggu */}
                    {isPhoneBoxOpen && (
                      <div className="rounded-2xl border border-gold-line bg-gold-soft/75 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <label
                            htmlFor={`order-contact-${order.id}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-aren"
                          >
                            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {customer || hasOrderPhone
                                ? 'Ganti nomor HP atau tautkan member lain'
                                : meetsMinStamp
                                ? 'Nomor HP / WA belum diisi — lengkapi untuk +1 stamp'
                                : 'Nomor HP / WA belum diisi (opsional — di bawah min. stamp)'}
                            </span>
                          </label>
                          {editingOrderId === order.id && (
                            <div className="flex items-center gap-3">
                              {(customer || hasOrderPhone) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAttachCustomerToOrder(order.id, {
                                      pelangganId: null,
                                      nomorHp: '',
                                    });
                                    clearOrderDraft(order.id);
                                  }}
                                  className="text-[11px] font-medium text-muted underline underline-offset-4 hover:text-alert whitespace-nowrap"
                                >
                                  Lepas nomor
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => clearOrderDraft(order.id)}
                                className="text-[11px] font-semibold text-ink underline underline-offset-4 whitespace-nowrap"
                              >
                                Tutup
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            id={`order-contact-${order.id}`}
                            type="text"
                            value={contactDraft}
                            onChange={(e) => {
                              const value = e.target.value;
                              setOrderContactDrafts((prev) => ({
                                ...prev,
                                [order.id]: value,
                              }));
                              if (contactError) {
                                setOrderContactErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[order.id];
                                  return next;
                                });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveOrderPhone(order.id);
                              }
                            }}
                            placeholder="Cari nama/HP member atau ketik no. HP baru..."
                            className="flex-1 min-w-0 rounded-xl border border-gold-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                          />
                          {contactDraft.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSaveOrderPhone(order.id)}
                              className="min-h-[36px] rounded-full bg-pandan px-3.5 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap shrink-0"
                            >
                              Simpan
                            </button>
                          )}
                        </div>

                        {draftSuggestions.length > 0 && (
                          <ul className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line bg-surface">
                            {draftSuggestions.map((m) => (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  onClick={() => handleLinkCustomerToOrder(order.id, m)}
                                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-pandan-soft/60 transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-ink truncate">
                                      {m.nama}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted tabular-nums">
                                      {formatPhoneDisplay(m.nomorHp)}
                                    </div>
                                  </div>
                                  <span className="font-mono text-[11px] font-semibold text-pandan tabular-nums shrink-0">
                                    {m.stampSaatIni}/{pengaturan.targetStamp}
                                    {getTodayStampInfo(m, logStamp).alreadyEarnedToday
                                      ? ' · Sudah stamp'
                                      : ''}
                                    {' · Pilih'}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}

                        {contactError ? (
                          <p role="alert" className="text-[11px] font-medium text-alert">
                            {contactError}
                          </p>
                        ) : !customer && !hasOrderPhone && contactDraft.trim().length === 0 ? (
                          <p className="text-[11px] text-ink/75 leading-relaxed">
                            {meetsMinStamp
                              ? 'Pelanggan tetap bisa bayar tanpa nomor HP (tanpa stamp), atau lengkapi di sini agar +1 stamp langsung tercatat.'
                              : 'Pelanggan tetap bisa bayar tanpa nomor HP. Lengkapi nomor HP jika ingin menautkan transaksi ke profil member.'}
                          </p>
                        ) : null}
                      </div>
                    )}

                    {/* Penanda otomatis bonus / hadiah */}
                    {order.status === 'menunggu' && reward?.adaHadiahSiap && (
                      <div className="flex items-start justify-between gap-3 rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-xs">
                        <div className="flex items-start gap-2 text-ink">
                          {reward.hadiahUtamaSiap ? (
                            <Gift className="h-4 w-4 text-aren shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <Star className="h-4 w-4 text-aren fill-gold/40 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          <span>
                            <strong className="font-semibold text-ink">
                              {reward.hadiahUtamaTersedia > 0
                                ? `Hadiah utama siap diklaim (${reward.hadiahUtamaTersedia}×)`
                                : reward.hadiahUtamaSiap
                                ? 'Hadiah utama siap diklaim'
                                : 'Bonus tengah siap diklaim'}
                            </strong>{' '}
                            — tawarkan {reward.namaHadiahSiap}.
                          </span>
                        </div>
                        {previewCustomer && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomerId(previewCustomer.id);
                              document
                                .getElementById('stamp-langsung')
                                ?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="font-semibold text-ink underline underline-offset-4 whitespace-nowrap shrink-0"
                          >
                            Tukar
                          </button>
                        )}
                      </div>
                    )}

                    {order.status === 'menunggu' && willCompleteCycle ? (
                      <div className="rounded-2xl border border-sage-line bg-pandan-soft px-4 py-2.5 text-xs text-pandan font-medium tabular-nums">
                        Setelah konfirmasi bayar (+1 stamp), Siklus #{activeCycle} selesai &amp; Hadiah Utama ({pengaturan.namaHadiahUtama}) siap diklaim. Kartu otomatis diulang ke 0/{pengaturan.targetStamp}.
                      </div>
                    ) : order.status === 'menunggu' &&
                      !reward?.adaHadiahSiap &&
                      (willUnlockMain || willUnlockBonus) ? (
                        <div className="rounded-2xl border border-sage-line bg-pandan-soft px-4 py-2.5 text-xs text-pandan font-medium">
                          Setelah konfirmasi bayar (+1 stamp), pelanggan mencapai{' '}
                          {willUnlockMain
                            ? `Hadiah Utama (${pengaturan.namaHadiahUtama}).`
                            : `Bonus Tengah (${pengaturan.namaBonusTengah}).`}
                        </div>
                      ) : null}

                    {/* Penanda kelayakan minimal transaksi & batas harian stamp */}
                    {order.status === 'menunggu' &&
                      (alreadyEarnedStampToday ? (
                        <div className="flex items-start gap-2 rounded-2xl border border-gold-line bg-gold-soft/90 px-4 py-2.5 text-xs text-ink">
                          <AlertTriangle
                            className="h-4 w-4 text-aren shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">
                            <strong className="font-semibold text-aren">
                              Batas stamp harian tercapai
                            </strong>{' '}
                            · Pelanggan sudah menerima 1 stamp hari ini
                            {todayStampInfo.lastStampAt
                              ? ` (${formatJam(todayStampInfo.lastStampAt)})`
                              : ''}
                            . Berlaku maksimal 1× per hari.
                            {!meetsMinStamp && minOrderForStamp > 0
                              ? ` Belanja produk juga di bawah min. ${formatRupiah(minOrderForStamp)}.`
                              : ''}
                          </span>
                        </div>
                      ) : minOrderForStamp > 0 ? (
                        meetsMinStamp ? (
                          <div className="flex items-center gap-2 rounded-2xl border border-sage-line bg-pandan-soft/75 px-4 py-2.5 text-xs font-medium text-pandan">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                              Memenuhi syarat 1 Stamp (produk{' '}
                              <span className="font-mono font-semibold tabular-nums">
                                {formatRupiah(productSubtotal)}
                              </span>{' '}
                              · maks. 1×/hari).
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-start gap-2 rounded-2xl border border-gold-line bg-gold-soft/90 px-4 py-2.5 text-xs text-ink">
                            <AlertTriangle
                              className="h-4 w-4 text-aren shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span className="leading-relaxed">
                              <strong className="font-semibold text-aren">
                                Belum memenuhi syarat stamp
                              </strong>{' '}
                              · kurang{' '}
                              <span className="font-mono font-semibold tabular-nums">
                                {formatRupiah(stampShortfall)}
                              </span>{' '}
                              dari min.{' '}
                              <span className="font-mono font-semibold tabular-nums">
                                {formatRupiah(minOrderForStamp)}
                              </span>{' '}
                              (di luar ongkir).
                            </span>
                          </div>
                        )
                      ) : null)}

                    {/* Info pengantaran Kurir TAKE IT LAB */}
                    {isKurirOrder && (
                      <div className="rounded-2xl border border-sage-line bg-pandan-soft/55 px-4 py-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-pandan-deep">
                            <Bike className="h-3.5 w-3.5 text-pandan shrink-0" aria-hidden="true" />
                            <span>Pengantaran Kurir TAKE IT LAB</span>
                          </span>
                          {courierMapsUrl && (
                            <a
                              href={courierMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-pandan px-3 py-1 text-[11px] font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap"
                            >
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span>Buka Google Maps</span>
                              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        {order.alamatPengiriman ? (
                          <p className="text-ink leading-relaxed">
                            <span className="text-muted">Alamat: </span>
                            {order.alamatPengiriman}
                          </p>
                        ) : (
                          <p className="text-muted">
                            Pelanggan melampirkan titik lokasi melalui link Google Maps.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Rincian item pesanan */}
                    <ul className="divide-y divide-line text-sm">
                      {order.items.map((item, idx) => {
                        const kategori = menuCategoryMap.get(item.menuId);
                        const categoryStyle = kategori ? getCategoryStyle(kategori) : null;
                        return (
                        <li
                          key={`${item.menuId}-${idx}`}
                          className="py-2 flex items-start justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-ink">
                              <span>
                                <span className="font-mono font-semibold tabular-nums">
                                  {item.jumlah}×
                                </span>{' '}
                                {item.namaMenu}
                              </span>
                              {kategori && categoryStyle && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.07em] ${categoryStyle.badgeClass}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`}
                                    aria-hidden="true"
                                  />
                                  <span>{KATEGORI_LABEL[kategori]}</span>
                                </span>
                              )}
                            </div>
                            {item.catatan && (
                              <div className="text-xs text-aren font-medium mt-0.5">
                                Catatan: {item.catatan}
                              </div>
                            )}
                          </div>
                          <span className="font-mono text-sm tabular-nums text-ink shrink-0">
                            {formatRupiah(item.hargaSatuan * item.jumlah)}
                          </span>
                        </li>
                        );
                      })}
                    </ul>

                    {(order.ongkir ?? 0) > 0 && (
                      <div className="flex items-center justify-between gap-4 text-xs sm:text-sm pt-2 border-t border-line/70">
                        <span className="text-muted">Ongkir Kurir TAKE IT LAB</span>
                        <span className="font-mono font-semibold tabular-nums text-ink">
                          {formatRupiah(order.ongkir ?? 0)}
                        </span>
                      </div>
                    )}

                    {order.catatanUmum && (
                      <div className="text-xs text-muted bg-canvas rounded-2xl px-3.5 py-2.5 border border-line/80">
                        Catatan tambahan: <span className="text-ink">{order.catatanUmum}</span>
                      </div>
                    )}

                    {/* Footer total & tombol aksi */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3.5 border-t border-line/80">
                      <div>
                        <div className="text-xs text-muted">Total bayar</div>
                        <div className="font-mono text-lg font-semibold tabular-nums text-pandan-deep">
                          {formatRupiah(order.totalBayar)}
                        </div>
                      </div>

                      {order.status === 'menunggu' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {confirmCancelId === order.id ? (
                            <div className="flex items-center gap-2 rounded-full border border-alert/35 bg-alert-soft px-3.5 py-2 text-xs">
                              <span className="font-medium text-alert">Batalkan?</span>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="text-muted hover:text-ink font-medium"
                              >
                                Tidak
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancel(order.id)}
                                className="rounded-full bg-alert px-3 py-1 font-semibold text-white"
                              >
                                Ya, Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(order.id)}
                              className="min-h-[44px] rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-muted hover:text-alert hover:border-alert/40 transition-colors whitespace-nowrap"
                            >
                              Batalkan
                            </button>
                          )}

                          {hasCustomerIdentity && alreadyEarnedStampToday ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleConfirm(order, { grantStamp: false })}
                                className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-pandan px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
                              >
                                <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                                <span>Konfirmasi Bayar (Tanpa Stamp)</span>
                              </button>
                              <button
                                type="button"
                                disabled
                                title="Pelanggan sudah menerima 1 stamp hari ini (berlaku maksimal 1× dalam 1 hari)."
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-gold-line bg-gold-soft/65 px-3.5 py-2 text-xs font-semibold text-aren/85 opacity-80 cursor-not-allowed whitespace-nowrap"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sudah Stamp Hari Ini (1×/hari)</span>
                              </button>
                            </>
                          ) : hasCustomerIdentity && !meetsMinStamp ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleConfirm(order, { grantStamp: false })}
                                className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-pandan px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
                              >
                                <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                                <span>Konfirmasi Bayar (Tanpa Stamp)</span>
                              </button>
                              <button
                                type="button"
                                disabled
                                title={`Minimal belanja produk ${formatRupiah(minOrderForStamp)} (di luar ongkir) untuk mendapatkan 1 stamp.`}
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-gold-line bg-gold-soft/65 px-3.5 py-2 text-xs font-semibold text-aren/85 opacity-80 cursor-not-allowed whitespace-nowrap"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>+1 Stamp (Min. {formatRupiah(minOrderForStamp)})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const isOpening = overrideOpenOrderId !== order.id;
                                  setOverrideOpenOrderId(isOpening ? order.id : null);
                                  setOverridePinDraft('');
                                  setOverridePinError('');
                                }}
                                aria-expanded={overrideOpenOrderId === order.id}
                                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:border-sage hover:text-pandan transition-colors whitespace-nowrap"
                              >
                                <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                                <span>Override Owner</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConfirm(order)}
                              className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-pandan px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
                            >
                              <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                              <span>
                                {willGrantStamp
                                  ? 'Konfirmasi Bayar & +1 Stamp'
                                  : 'Konfirmasi Bayar (Tanpa Stamp)'}
                              </span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-muted sm:text-right">
                          {order.status === 'selesai' ? (
                            <span className="text-pandan">
                              Lunas ·{' '}
                              {order.stampDiberikan
                                ? order.stampOverrideOwner
                                  ? '+1 stamp (override owner)'
                                  : '+1 stamp tercatat'
                                : 'tanpa stamp'}
                              {order.namaKasir ? ` · Kasir: ${order.namaKasir}` : ''}
                              {order.diselesaikanPada
                                ? ` · ${formatJam(order.diselesaikanPada)}`
                                : ''}
                            </span>
                          ) : (
                            <span className="text-alert">
                              Pesanan dibatalkan
                              {order.namaKasir ? ` · Kasir: ${order.namaKasir}` : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Panel override PIN Owner untuk transaksi di bawah minimal stamp */}
                    {order.status === 'menunggu' &&
                      hasCustomerIdentity &&
                      !alreadyEarnedStampToday &&
                      !meetsMinStamp &&
                      overrideOpenOrderId === order.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const expected = pengaturan.pinOwner.replace(/\D/g, '').trim();
                            const entered = overridePinDraft.replace(/\D/g, '').trim();
                            if (!expected || entered !== expected) {
                              setOverridePinError('PIN Owner tidak sesuai.');
                              return;
                            }
                            setOverridePinError('');
                            handleConfirm(order, { grantStamp: true, ownerOverride: true });
                          }}
                          className="rounded-2xl border border-gold-line bg-gold-soft/75 p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <label
                              htmlFor={`override-pin-${order.id}`}
                              className="inline-flex items-center gap-1.5 font-semibold text-ink"
                            >
                              <Lock className="h-3.5 w-3.5 text-aren" aria-hidden="true" />
                              <span>Override Khusus Owner (+1 Stamp)</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setOverrideOpenOrderId(null);
                                setOverridePinDraft('');
                                setOverridePinError('');
                              }}
                              className="text-[11px] font-medium text-muted underline underline-offset-4 hover:text-ink"
                            >
                              Batal
                            </button>
                          </div>
                          <p className="text-[11px] text-ink/80 leading-relaxed">
                            Masukkan PIN Owner untuk tetap memberikan +1 stamp meski belanja produk
                            di bawah {formatRupiah(minOrderForStamp)}.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              id={`override-pin-${order.id}`}
                              type="password"
                              inputMode="numeric"
                              maxLength={6}
                              value={overridePinDraft}
                              onChange={(e) => {
                                setOverridePinDraft(e.target.value.replace(/\D/g, '').slice(0, 6));
                                if (overridePinError) setOverridePinError('');
                              }}
                              placeholder="PIN Owner (4–6 digit)"
                              autoComplete="off"
                              className="w-44 rounded-xl border border-gold-line bg-surface px-3 py-2 text-sm font-mono tracking-widest text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-aren px-4 py-2 text-xs font-semibold text-ivory hover:opacity-90 transition-opacity whitespace-nowrap"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Konfirmasi &amp; +1 Stamp</span>
                            </button>
                          </div>
                          {overridePinError && (
                            <p role="alert" className="text-[11px] font-medium text-alert">
                              {overridePinError}
                            </p>
                          )}
                        </form>
                      )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Kolom kanan: Stamp Langsung */}
        <div className="xl:col-span-5 min-w-0">
          <DirectStampPanel
            pelangganList={pelangganList}
            logStamp={logStamp}
            pengaturan={pengaturan}
            selectedCustomerId={selectedCustomerId}
            onSelectCustomerId={setSelectedCustomerId}
            onAdjustStamp={handleAdjust}
            onRedeemReward={handleRedeem}
            onRegisterCustomer={handleRegisterWalkIn}
            searchInputRef={searchInputRef}
            prefillRegister={prefillRegister}
          />
        </div>
      </div>

      <PaymentProofModal order={proofModalOrder} onClose={() => setProofModalOrder(null)} />
      <ReceiptPrintModal
        order={receiptModalOrder}
        pengaturan={pengaturan}
        customer={
          receiptModalOrder
            ? pelangganList.find(
                (p) =>
                  (receiptModalOrder.pelangganId && p.id === receiptModalOrder.pelangganId) ||
                  (receiptModalOrder.nomorHp &&
                    normalizePhoneDigits(p.nomorHp) ===
                      normalizePhoneDigits(receiptModalOrder.nomorHp))
              ) ?? null
            : null
        }
        menuList={menuList}
        onClose={() => setReceiptModalOrder(null)}
      />
    </div>
  );
}
