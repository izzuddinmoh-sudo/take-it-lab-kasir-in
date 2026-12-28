import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Bike,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  MapPin,
  Minus,
  PenLine,
  Plus,
  QrCode,
  ShoppingBag,
  Stamp,
  Star,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { WhatsAppIcon } from '../shared/WhatsAppIcon';
import {
  ONGKIR_KURIR_KOTA,
  type CartItem,
  type MenuItem,
  type MetodePembayaran,
  type Pelanggan,
  type PengaturanWarkop,
  type Pesanan,
  type TipePengantaran,
  type TipePesanan,
} from '../../types/warkop';
import { compressPaymentProof, isSafeImageSrc } from '../../utils/image';
import {
  buildOrderWhatsAppUrl,
  formatJam,
  formatPhoneDisplay,
  formatRupiah,
  formatWaDisplay,
  getActiveCycleNumber,
  getCategoryStyle,
  getEffectiveMenuPrice,
  getMinOrderForStamp,
  getOrderPaymentMethod,
  getOrderProductSubtotal,
  KATEGORI_LABEL,
  getOrderServingLabel,
  getSafeExternalUrl,
  isEligibleForStamp,
  isMenuPromoActive,
  normalizePhoneDigits,
  type TodayStampInfo,
} from '../../utils/loyalty';
import { BrandLogo } from '../shared/BrandLogo';
import { GoogleMapsAddressPicker, parseCoordsFromMapsUrl } from './GoogleMapsAddressPicker';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  menuList: MenuItem[];
  pengaturan: PengaturanWarkop;
  customerName: string;
  customerPhone: string;
  matchedCustomer?: Pelanggan;
  todayStampInfo?: TodayStampInfo;
  onChangeName: (value: string) => void;
  onChangePhone: (value: string) => void;
  onSwitchAccount?: () => void;
  onUpdateQty: (menuId: string, delta: number) => void;
  onUpdateNote: (menuId: string, note: string) => void;
  onRemoveItem: (menuId: string) => void;
  onSubmitOrder: (payload: {
    tipe: TipePesanan;
    nomorMeja: string;
    catatanUmum: string;
    metodePembayaran: MetodePembayaran;
    tipePengantaran?: TipePengantaran;
    alamatPengiriman?: string;
    linkMapsPengiriman?: string;
    buktiBayarUrl?: string;
  }) => Pesanan | null;
  onOpenMenu?: () => void;
  onViewStampCard?: () => void;
  initialTable?: string;
  reviewUrl?: string | null;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  menuList,
  pengaturan,
  customerName,
  customerPhone,
  matchedCustomer,
  todayStampInfo,
  onChangeName,
  onChangePhone,
  onSwitchAccount,
  onUpdateQty,
  onUpdateNote,
  onRemoveItem,
  onSubmitOrder,
  onOpenMenu,
  onViewStampCard,
  initialTable,
  reviewUrl,
}: CartDrawerProps) {
  const [tipe, setTipe] = useState<TipePesanan>('meja');
  const [nomorMeja, setNomorMeja] = useState(initialTable || '01');
  const [tipePengantaran, setTipePengantaran] = useState<TipePengantaran>('ambil_sendiri');
  const [addressMode, setAddressMode] = useState<'manual' | 'maps'>('manual');
  const [alamatPengiriman, setAlamatPengiriman] = useState('');
  const [linkMapsPengiriman, setLinkMapsPengiriman] = useState('');
  const [selectedPinLabel, setSelectedPinLabel] = useState('');
  const [metodePembayaran, setMetodePembayaran] = useState<MetodePembayaran | null>(null);
  const [qrisImgFailed, setQrisImgFailed] = useState(false);
  const [buktiBayarUrl, setBuktiBayarUrl] = useState('');
  const [proofSizeKb, setProofSizeKb] = useState<number | null>(null);
  const [proofError, setProofError] = useState('');
  const [isProcessingProof, setIsProcessingProof] = useState(false);
  const [catatanUmum, setCatatanUmum] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<Pesanan | null>(null);
  const [submittedHadStampToday, setSubmittedHadStampToday] = useState(false);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const proofRequestIdRef = useRef(0);

  useEffect(() => {
    if (initialTable) setNomorMeja(initialTable);
  }, [initialTable]);

  useEffect(() => {
    setQrisImgFailed(false);
  }, [pengaturan.qrisImageUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSubmittedOrder(null);
        setErrorMsg('');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedItems = cart
    .map((ci) => {
      const menu = menuList.find((m) => m.id === ci.menuId);
      if (!menu) return null;
      return { ...ci, menu };
    })
    .filter((item): item is CartItem & { menu: MenuItem } => item !== null);

  const subtotal = resolvedItems.reduce(
    (sum, item) => sum + getEffectiveMenuPrice(item.menu) * item.jumlah,
    0
  );
  const isCourierDelivery = tipe === 'bungkus' && tipePengantaran === 'kurir';
  const ongkir = isCourierDelivery ? ONGKIR_KURIR_KOTA : 0;
  const grandTotal = subtotal + ongkir;
  const minOrderForStamp = getMinOrderForStamp(pengaturan);
  const stampRemaining = Math.max(0, minOrderForStamp - subtotal);
  const stampProgressPct =
    minOrderForStamp > 0 ? Math.min(100, Math.round((subtotal / minOrderForStamp) * 100)) : 100;
  const isSubtotalEligibleStamp = isEligibleForStamp(subtotal, pengaturan);
  const hasStampToday = Boolean(matchedCustomer && todayStampInfo?.alreadyEarnedToday);
  const trimmedCourierMaps = linkMapsPengiriman.trim();
  const safeCourierMapsUrl = getSafeExternalUrl(trimmedCourierMaps);
  const isCourierMapsInvalid = trimmedCourierMaps.length > 0 && !safeCourierMapsUrl;
  const hasCourierLocation =
    alamatPengiriman.trim().length > 0 || Boolean(safeCourierMapsUrl);
  const isCourierLocationMissing = isCourierDelivery && !hasCourierLocation;
  const isQrisProofMissing = metodePembayaran === 'qris' && !buktiBayarUrl;
  const canSubmitOrder =
    !isCourierLocationMissing &&
    metodePembayaran !== null &&
    !isQrisProofMissing &&
    !isProcessingProof;

  const processSelectedProof = async (file: File | undefined) => {
    if (!file) return;
    const reqId = ++proofRequestIdRef.current;
    setProofError('');
    setErrorMsg('');
    setIsProcessingProof(true);
    try {
      const { dataUrl, sizeKb } = await compressPaymentProof(file);
      if (proofRequestIdRef.current !== reqId) return;
      setBuktiBayarUrl(dataUrl);
      setProofSizeKb(sizeKb);
    } catch (err) {
      if (proofRequestIdRef.current !== reqId) return;
      setProofError(
        err instanceof Error ? err.message : 'Gagal memproses gambar bukti pembayaran.'
      );
    } finally {
      if (proofRequestIdRef.current === reqId) {
        setIsProcessingProof(false);
      }
      if (proofInputRef.current) {
        proofInputRef.current.value = '';
      }
    }
  };

  const handleRemoveProof = () => {
    proofRequestIdRef.current += 1;
    setBuktiBayarUrl('');
    setProofSizeKb(null);
    setProofError('');
    setIsProcessingProof(false);
    if (proofInputRef.current) {
      proofInputRef.current.value = '';
    }
  };

  const tableOptions = Array.from({ length: Math.max(1, pengaturan.jumlahMeja) }, (_, i) =>
    String(i + 1).padStart(2, '0')
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (resolvedItems.length === 0) {
      setErrorMsg('Pilih minimal satu menu terlebih dahulu.');
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Isi nama Anda agar kasir mudah memanggil pesanan.');
      return;
    }
    const trimmedPhone = customerPhone.trim();
    const normalizedPhone = normalizePhoneDigits(trimmedPhone);
    if (trimmedPhone.length > 0 && normalizedPhone.length < 8) {
      setErrorMsg(
        'Nomor HP / WhatsApp minimal 8 digit, atau kosongkan dulu untuk dilengkapi di kasir.'
      );
      return;
    }
    if (tipe === 'meja' && !nomorMeja.trim()) {
      setErrorMsg('Pilih nomor meja Anda.');
      return;
    }
    if (isCourierDelivery) {
      if (isCourierMapsInvalid) {
        setErrorMsg('Link Google Maps harus diawali dengan https:// atau http://.');
        return;
      }
      if (!hasCourierLocation) {
        setErrorMsg(
          addressMode === 'maps'
            ? 'Pilih titik/alamat di Google Maps atau tempel link Google Maps untuk layanan Kurir TAKE IT LAB.'
            : 'Isi Alamat Lengkap Pengiriman untuk layanan Kurir TAKE IT LAB.'
        );
        return;
      }
    }
    if (!metodePembayaran) {
      setErrorMsg('Pilih metode pembayaran (QRIS atau Bayar di Kasir) terlebih dahulu.');
      return;
    }
    if (metodePembayaran === 'qris' && !buktiBayarUrl) {
      setErrorMsg(
        'Silakan lakukan pembayaran QRIS dan unggah bukti transfer terlebih dahulu untuk melanjutkan pesanan.'
      );
      return;
    }

    const order = onSubmitOrder({
      tipe,
      nomorMeja,
      catatanUmum,
      metodePembayaran,
      tipePengantaran: tipe === 'bungkus' ? tipePengantaran : undefined,
      alamatPengiriman: isCourierDelivery ? alamatPengiriman.trim() : undefined,
      linkMapsPengiriman: isCourierDelivery ? linkMapsPengiriman.trim() : undefined,
      buktiBayarUrl: metodePembayaran === 'qris' ? buktiBayarUrl : undefined,
    });
    if (order) {
      setSubmittedOrder(order);
      setSubmittedHadStampToday(hasStampToday);
      setCatatanUmum('');
      setAddressMode('manual');
      setAlamatPengiriman('');
      setLinkMapsPengiriman('');
      setSelectedPinLabel('');
      setMetodePembayaran(null);
      setTipePengantaran('ambil_sendiri');
      handleRemoveProof();
    } else {
      setErrorMsg('Gagal mengirim pesanan. Coba unggah bukti bayar yang lebih ringan.');
    }
  };

  const handleClose = () => {
    setSubmittedOrder(null);
    setSubmittedHadStampToday(false);
    setErrorMsg('');
    onClose();
  };

  const submittedPayment = submittedOrder ? getOrderPaymentMethod(submittedOrder) : 'kasir';
  const submittedIsKurir =
    submittedOrder?.tipe === 'bungkus' && submittedOrder.tipePengantaran === 'kurir';
  const submittedEligibleStamp = submittedOrder
    ? isEligibleForStamp(getOrderProductSubtotal(submittedOrder), pengaturan)
    : false;
  const submittedMapsUrl = submittedOrder
    ? getSafeExternalUrl(submittedOrder.linkMapsPengiriman)
    : null;
  const waConfirmUrl =
    submittedOrder && (submittedPayment === 'qris' || submittedIsKurir)
      ? buildOrderWhatsAppUrl(submittedOrder, pengaturan)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Pesanan"
    >
      <div className="fixed inset-0 bg-ink/45 backdrop-blur-[2px] transition-opacity" onClick={handleClose} aria-hidden="true" />

      <div className="relative z-10 flex h-dvh w-full max-w-md flex-col bg-canvas sm:rounded-l-3xl shadow-float overflow-hidden">
        {/* Header drawer */}
        <div className="flex items-center justify-between bg-surface px-6 py-4 border-b border-line/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="xs" alt={`Logo ${pengaturan.namaWarkop}`} />
            <h2 className="text-lg font-bold tracking-tight text-ink truncate">
              {submittedOrder ? 'Pesanan Terkirim' : 'Keranjang Pesanan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas text-muted hover:bg-subtle hover:text-ink transition-colors"
            aria-label="Tutup keranjang"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Isi drawer */}
        {submittedOrder ? (
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-6 space-y-5">
            <div className="rounded-3xl bg-surface p-6 shadow-soft space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pandan-soft text-pandan">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="text-2xl font-bold tracking-tight text-ink">
                Pesanan berhasil dikirim ke kasir
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                Terima kasih, {submittedOrder.namaPelanggan}.{' '}
                {submittedPayment === 'qris'
                  ? `Pesanan Anda sudah diterima. Silakan tunjukkan atau kirim bukti bayar QRIS ke ${
                      submittedIsKurir ? 'kasir/kurir' : 'kasir'
                    }.`
                  : submittedIsKurir
                  ? 'Pesanan Anda sudah diterima dan akan segera diproses untuk pengantaran Kurir TAKE IT LAB.'
                  : 'Pesanan Anda sudah diterima dan silakan lanjutkan pembayaran di kasir.'}{' '}
                {submittedHadStampToday ? (
                  <>
                    Anda sudah menerima 1 stamp hari ini (berlaku maksimal 1×/hari), sehingga
                    transaksi ini tetap diproses tanpa stamp tambahan.
                  </>
                ) : !submittedEligibleStamp && minOrderForStamp > 0 ? (
                  <>
                    Total belanja produk di bawah {formatRupiah(minOrderForStamp)} (tidak termasuk
                    ongkir), sehingga transaksi ini belum termasuk +1 stamp.
                  </>
                ) : submittedOrder.nomorHp ? (
                  <>
                    Tambahan{' '}
                    <strong className="text-pandan font-semibold">+1 stamp</strong> otomatis
                    masuk setelah pembayaran dikonfirmasi (maks. 1×/hari).
                  </>
                ) : (
                  <>
                    Ingin mengumpulkan{' '}
                    <strong className="text-pandan font-semibold">+1 stamp</strong>? Lengkapi
                    nomor HP/WA atau sebutkan nama member Anda di kasir saat bayar (maks. 1×/hari).
                  </>
                )}
              </p>

              <div className="pt-4 mt-4 border-t border-line/80 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-muted shrink-0">Nama Pemesan</span>
                  <span className="font-semibold text-ink text-right truncate">
                    {submittedOrder.namaPelanggan}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted shrink-0">Kode Pesanan</span>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {submittedOrder.kodePesanan}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted shrink-0">Nomor WA</span>
                  {submittedOrder.nomorHp ? (
                    <span className="font-mono text-ink tabular-nums">
                      {formatPhoneDisplay(submittedOrder.nomorHp)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted text-right">
                      Belum diisi (lengkapi di kasir)
                    </span>
                  )}
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted shrink-0">Penyajian</span>
                  <span className="text-ink font-medium text-right">
                    {getOrderServingLabel(submittedOrder)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-muted shrink-0">Metode Bayar</span>
                  <span className="font-semibold text-pandan text-right">
                    {submittedPayment === 'qris' ? 'QRIS' : 'Bayar di Kasir'}
                  </span>
                </div>
                {submittedPayment === 'qris' && isSafeImageSrc(submittedOrder.buktiBayarUrl) && (
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <span className="text-muted shrink-0">Bukti Bayar</span>
                    <div className="inline-flex items-center gap-2">
                      <img
                        src={submittedOrder.buktiBayarUrl}
                        alt="Pratinjau bukti bayar QRIS"
                        className="h-10 w-10 rounded-lg border border-line object-cover bg-white"
                      />
                      <span className="text-xs font-medium text-pandan">Terlampir</span>
                    </div>
                  </div>
                )}
                {submittedIsKurir && submittedOrder.alamatPengiriman && (
                  <div className="flex justify-between gap-4">
                    <span className="text-muted shrink-0">Alamat</span>
                    <span className="text-ink text-right text-xs leading-relaxed">
                      {submittedOrder.alamatPengiriman}
                    </span>
                  </div>
                )}
                {submittedIsKurir && submittedMapsUrl && (
                  <div className="flex justify-between gap-4 items-center">
                    <span className="text-muted shrink-0">Titik Lokasi</span>
                    <a
                      href={submittedMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover"
                    >
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      <span>Buka Google Maps</span>
                    </a>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-line/80 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-sage">
                  Rincian menu
                </div>
                <ul className="divide-y divide-line/70 text-sm">
                  {submittedOrder.items.map((item, idx) => (
                    <li
                      key={`${item.menuId}-${idx}`}
                      className="py-2 flex justify-between gap-4"
                    >
                      <div>
                        <div className="text-ink">
                          <span className="font-mono tabular-nums">{item.jumlah}×</span>{' '}
                          {item.namaMenu}
                        </div>
                        {item.catatan && (
                          <div className="text-xs text-muted mt-0.5">
                            Catatan: {item.catatan}
                          </div>
                        )}
                      </div>
                      <div className="font-sans font-semibold tabular-nums text-ink shrink-0">
                        {formatRupiah(item.hargaSatuan * item.jumlah)}
                      </div>
                    </li>
                  ))}
                </ul>
                {(submittedOrder.ongkir ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 pt-2 border-t border-line/70 text-sm text-ink">
                    <span className="text-muted">Ongkir Kurir TAKE IT LAB</span>
                    <span className="font-sans font-semibold tabular-nums">
                      {formatRupiah(submittedOrder.ongkir ?? 0)}
                    </span>
                  </div>
                )}
                {submittedOrder.catatanUmum && (
                  <p className="text-xs text-muted pt-1">
                    Catatan tambahan: {submittedOrder.catatanUmum}
                  </p>
                )}
                <div className="flex justify-between pt-3 border-t border-line/80 font-bold text-pandan">
                  <span>Total Bayar</span>
                  <span className="font-sans tabular-nums">
                    {formatRupiah(submittedOrder.totalBayar)}
                  </span>
                </div>
              </div>

              {waConfirmUrl && (
                <div className="pt-3 border-t border-line/70 text-center space-y-1.5">
                  <a
                    href={waConfirmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[#25D366]/70 bg-[#128C7E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B6B5F] transition-colors whitespace-nowrap shadow-soft"
                  >
                    <WhatsAppIcon className="h-4.5 w-4.5" />
                    <span>Konfirmasi via WhatsApp</span>
                  </a>
                  <p className="text-[11px] text-muted tabular-nums">
                    {formatWaDisplay(pengaturan.nomorWhatsApp || '081553725589')} (WA Only)
                  </p>
                </div>
              )}

              <p className="pt-3 text-center text-[11px] uppercase tracking-[0.18em] text-muted">
                {pengaturan.namaWarkop}
                {pengaturan.tagline ? ` · ${pengaturan.tagline.toUpperCase()}` : ''}
              </p>
            </div>

            {reviewUrl && (
              <div className="rounded-3xl bg-gold-soft border border-gold-line p-5 space-y-2.5">
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]" />
                  ))}
                </div>
                <p className="text-xs text-ink/80 leading-relaxed">
                  Sambil menunggu pesanan disiapkan, bantu kami dengan ulasan singkat di
                  Google ya.
                </p>
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover"
                >
                  <span>Tulis Ulasan di Google</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenMenu?.();
                }}
                className="w-full min-h-[46px] rounded-full bg-pandan px-5 py-3 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
              >
                Kembali ke Menu
              </button>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onViewStampCard?.();
                }}
                className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 py-3 text-sm font-semibold text-ink hover:border-sage hover:text-pandan transition-colors whitespace-nowrap"
              >
                <Stamp className="h-4 w-4 text-pandan" aria-hidden="true" />
                <span>Lihat Kartu Stamp</span>
              </button>
            </div>
          </div>
        ) : resolvedItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center space-y-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface text-sage shadow-soft">
              <ShoppingBag className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="text-base font-semibold text-ink">Keranjang masih kosong</div>
            <p className="text-sm text-muted max-w-xs">
              Pilih minuman, makanan, atau cemilan dari daftar menu untuk mulai memesan.
            </p>
            <button
              type="button"
              onClick={() => {
                handleClose();
                onOpenMenu?.();
              }}
              className="mt-2 rounded-full bg-pandan px-6 py-3 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
            >
              Buka Daftar Menu
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-5 space-y-4">
              {/* Progres dinamis syarat minimal transaksi & batas harian stamp */}
              {(hasStampToday || minOrderForStamp > 0) && (
                <div
                  className={`rounded-2xl border px-4 py-3 space-y-2 ${
                    hasStampToday
                      ? 'border-gold-line bg-gold-soft/80 text-ink'
                      : isSubtotalEligibleStamp
                      ? 'border-sage-line bg-pandan-soft text-pandan-deep'
                      : 'border-gold-line bg-gold-soft/80 text-ink'
                  }`}
                >
                  {hasStampToday ? (
                    <>
                      <div className="flex items-center gap-2 text-xs font-semibold text-aren">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Stamp hari ini sudah digunakan (maks. 1×/hari)</span>
                      </div>
                      <p className="text-[11px] text-muted leading-relaxed">
                        Anda sudah menerima 1 stamp hari ini
                        {todayStampInfo?.lastStampAt
                          ? ` (${formatJam(todayStampInfo.lastStampAt)})`
                          : ''}
                        . Pesanan tetap diproses seperti biasa dan kuota +1 stamp berlaku lagi besok.
                      </p>
                    </>
                  ) : isSubtotalEligibleStamp ? (
                    <>
                      <div className="flex items-center gap-2 text-xs font-semibold text-pandan">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Selamat! Transaksi ini berhak dapat 1 Stamp</span>
                      </div>
                      <p className="text-[11px] text-muted tabular-nums">
                        Belanja produk: {formatRupiah(subtotal)} / {formatRupiah(minOrderForStamp)} ·
                        Tidak termasuk ongkir kurir · Maks. 1×/hari.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-xs font-semibold text-aren">
                        <Stamp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          Tambah {formatRupiah(stampRemaining)} lagi untuk dapat 1 Stamp!
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 6"
                        className="h-1.5 w-full overflow-hidden rounded-full"
                        aria-hidden="true"
                      >
                        <rect width="100" height="6" rx="3" fill="#f4ebe0" />
                        <rect width={stampProgressPct} height="6" rx="3" fill="#ea580c" />
                      </svg>
                      <p className="text-[11px] text-muted tabular-nums">
                        Belanja produk: {formatRupiah(subtotal)} / {formatRupiah(minOrderForStamp)} ·
                        Tidak termasuk ongkir kurir · Maks. 1×/hari.
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* Daftar item */}
              <div className="rounded-2xl bg-surface p-4 shadow-soft">
                <ul className="divide-y divide-line/70">
                  {resolvedItems.map(({ menu, jumlah, catatan }) => {
                    const hasPromo = isMenuPromoActive(menu);
                    const effectivePrice = getEffectiveMenuPrice(menu);
                    const categoryStyle = getCategoryStyle(menu.kategori);
                    return (
                    <li key={menu.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink">{menu.nama}</span>
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.07em] ${categoryStyle.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`}
                                aria-hidden="true"
                              />
                              <span>{KATEGORI_LABEL[menu.kategori]}</span>
                            </span>
                            {hasPromo && (
                              <span className="rounded bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                                PROMO
                              </span>
                            )}
                          </div>
                          <div className="flex items-baseline gap-1.5 mt-0.5 font-sans tabular-nums">
                            {hasPromo && (
                              <span className="text-[11px] text-muted line-through">
                                {formatRupiah(menu.harga)}
                              </span>
                            )}
                            <span className="text-xs font-bold text-pandan">
                              {formatRupiah(effectivePrice)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(menu.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-alert hover:bg-alert-soft transition-colors shrink-0"
                          aria-label={`Hapus ${menu.nama}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <input
                          type="text"
                          value={catatan}
                          onChange={(e) => onUpdateNote(menu.id, e.target.value)}
                          placeholder="Catatan (kurang gula, es, pedas)"
                          className="flex-1 min-w-0 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                        />
                        <div className="flex items-center gap-1 rounded-full bg-pandan-soft p-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(menu.id, -1)}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-pandan hover:bg-surface transition-colors"
                            aria-label={`Kurangi ${menu.nama}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums text-pandan-deep">
                            {jumlah}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(menu.id, 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-pandan hover:bg-surface transition-colors"
                            aria-label={`Tambah ${menu.nama}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              </div>

              {/* Pilihan meja / bungkus */}
              <div className="rounded-2xl bg-surface p-4 shadow-soft space-y-3">
                <div className="text-sm font-semibold text-ink">Pilihan penyajian</div>
                <div className="grid grid-cols-2 gap-1 rounded-full bg-subtle p-1">
                  <button
                    type="button"
                    onClick={() => setTipe('meja')}
                    className={`rounded-full py-2 px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      tipe === 'meja'
                        ? 'bg-pandan text-ivory shadow-soft'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Makan di Meja
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipe('bungkus');
                      if (errorMsg) setErrorMsg('');
                    }}
                    className={`rounded-full py-2 px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      tipe === 'bungkus'
                        ? 'bg-pandan text-ivory shadow-soft'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Take Away
                  </button>
                </div>

                {tipe === 'meja' ? (
                  <div>
                    <label
                      htmlFor="cart-meja"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Nomor Meja
                    </label>
                    <select
                      id="cart-meja"
                      value={nomorMeja}
                      onChange={(e) => setNomorMeja(e.target.value)}
                      className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                    >
                      {tableOptions.map((num) => (
                        <option key={num} value={num}>
                          Meja {num}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    <div className="text-xs font-medium text-muted">Opsi pengantaran</div>
                    <div className="space-y-2" role="radiogroup" aria-label="Opsi pengantaran Take Away">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={tipePengantaran === 'ambil_sendiri'}
                        onClick={() => {
                          setTipePengantaran('ambil_sendiri');
                          if (errorMsg) setErrorMsg('');
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                          tipePengantaran === 'ambil_sendiri'
                            ? 'border-pandan bg-pandan-soft/75 text-pandan-deep'
                            : 'border-line bg-canvas text-ink hover:border-sage'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Store className="h-4 w-4 text-pandan shrink-0" aria-hidden="true" />
                          <span className="text-xs sm:text-sm font-semibold">
                            Ambil Sendiri di Warkop
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-pandan shrink-0">
                          Gratis
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={tipePengantaran === 'kurir'}
                        onClick={() => {
                          setTipePengantaran('kurir');
                          if (errorMsg) setErrorMsg('');
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                          tipePengantaran === 'kurir'
                            ? 'border-pandan bg-pandan-soft/75 text-pandan-deep'
                            : 'border-line bg-canvas text-ink hover:border-sage'
                        }`}
                      >
                        <span className="inline-flex items-start gap-2.5 min-w-0">
                          <Bike className="h-4 w-4 text-pandan shrink-0 mt-0.5" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block text-xs sm:text-sm font-semibold">
                              Kurir TAKE IT LAB
                            </span>
                            <span className="block text-[11px] text-muted">
                              Khusus Area Kota
                            </span>
                          </span>
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-aren shrink-0">
                          +Rp10.000
                        </span>
                      </button>
                    </div>

                    {isCourierDelivery && (
                      <div className="rounded-xl border border-sage-line bg-canvas p-3 space-y-3">
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-ink">
                            Cara tentukan alamat pengiriman
                          </div>
                          <div
                            className="grid grid-cols-2 gap-1 rounded-full bg-subtle p-1"
                            role="tablist"
                            aria-label="Metode input alamat pengiriman"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={addressMode === 'manual'}
                              onClick={() => {
                                setAddressMode('manual');
                                if (errorMsg) setErrorMsg('');
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                addressMode === 'manual'
                                  ? 'bg-pandan text-ivory shadow-soft'
                                  : 'text-muted hover:text-ink'
                              }`}
                            >
                              <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Tulis Manual</span>
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={addressMode === 'maps'}
                              onClick={() => {
                                setAddressMode('maps');
                                if (errorMsg) setErrorMsg('');
                              }}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                addressMode === 'maps'
                                  ? 'bg-pandan text-ivory shadow-soft'
                                  : 'text-muted hover:text-ink'
                              }`}
                            >
                              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Google Maps</span>
                            </button>
                          </div>
                        </div>

                        {addressMode === 'manual' ? (
                          <div className="space-y-2">
                            <div>
                              <label
                                htmlFor="cart-address"
                                className="block text-xs font-medium text-ink mb-1"
                              >
                                Alamat Lengkap Pengiriman
                              </label>
                              <textarea
                                id="cart-address"
                                rows={3}
                                value={alamatPengiriman}
                                onChange={(e) => {
                                  setAlamatPengiriman(e.target.value);
                                  if (errorMsg) setErrorMsg('');
                                }}
                                placeholder="Contoh: Jl. Trunojoyo No. 12, dekat masjid, pagar putih"
                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none resize-none"
                              />
                            </div>
                            {safeCourierMapsUrl && (
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 min-w-0 text-ink">
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0 text-pandan"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    Titik Google Maps ikut terlampir
                                    {selectedPinLabel ? `: ${selectedPinLabel}` : ''}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLinkMapsPengiriman('');
                                    setSelectedPinLabel('');
                                  }}
                                  className="text-muted hover:text-ink underline shrink-0"
                                >
                                  Hapus
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <GoogleMapsAddressPicker
                              selectedMapsUrl={linkMapsPengiriman}
                              storeAddress={pengaturan.alamatSingkat}
                              onSelectLocation={(location) => {
                                setLinkMapsPengiriman(location.mapsUrl);
                                setSelectedPinLabel(
                                  location.label ||
                                    `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`
                                );
                                if (location.address) {
                                  setAlamatPengiriman(location.address);
                                }
                                if (errorMsg) setErrorMsg('');
                              }}
                            />

                            {safeCourierMapsUrl && (
                              <div className="flex items-start justify-between gap-2 rounded-xl border border-pandan/25 bg-surface px-3 py-2">
                                <div className="flex items-start gap-2 min-w-0">
                                  <CheckCircle2
                                    className="h-4 w-4 text-pandan shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-ink truncate">
                                      Titik Google Maps dipilih
                                    </div>
                                    <div className="text-[11px] text-muted truncate">
                                      {selectedPinLabel ||
                                        (() => {
                                          const parsed = parseCoordsFromMapsUrl(linkMapsPengiriman);
                                          return parsed
                                            ? `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`
                                            : 'Link lokasi siap dikirim ke kurir';
                                        })()}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <a
                                    href={safeCourierMapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-1 text-[11px] font-medium text-ink hover:border-pandan"
                                  >
                                    <span>Buka</span>
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLinkMapsPengiriman('');
                                      setSelectedPinLabel('');
                                    }}
                                    aria-label="Hapus titik Google Maps"
                                    className="rounded-full p-1 text-muted hover:bg-subtle hover:text-ink"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            )}

                            <div>
                              <label
                                htmlFor="cart-address-landmark"
                                className="block text-xs font-medium text-ink mb-1"
                              >
                                Detail / Patokan Lokasi (opsional)
                              </label>
                              <input
                                id="cart-address-landmark"
                                type="text"
                                value={alamatPengiriman}
                                onChange={(e) => {
                                  setAlamatPengiriman(e.target.value);
                                  if (errorMsg) setErrorMsg('');
                                }}
                                placeholder="Contoh: pagar hitam, sebelah masjid, rumah no. 4"
                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="cart-maps-link"
                                className="block text-xs font-medium text-muted mb-1"
                              >
                                Atau tempel link Google Maps (opsional)
                              </label>
                              <input
                                id="cart-maps-link"
                                type="url"
                                value={linkMapsPengiriman}
                                onChange={(e) => {
                                  setLinkMapsPengiriman(e.target.value);
                                  setSelectedPinLabel('');
                                  if (errorMsg) setErrorMsg('');
                                }}
                                placeholder="https://maps.app.goo.gl/..."
                                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs sm:text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
                              />
                              {isCourierMapsInvalid && (
                                <p role="alert" className="mt-1 text-[11px] text-alert">
                                  Link Google Maps harus diawali dengan https:// atau http://.
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        <p
                          className={`text-[11px] leading-relaxed ${
                            hasCourierLocation ? 'text-pandan' : 'text-aren font-medium'
                          }`}
                        >
                          {hasCourierLocation
                            ? 'Lokasi pengiriman siap dikirim ke kurir.'
                            : addressMode === 'maps'
                            ? 'Pilih titik/alamat di Google Maps atau tempel link Google Maps agar tombol kirim aktif.'
                            : 'Wajib isi Alamat Lengkap Pengiriman agar tombol kirim aktif.'}
                        </p>
                        {minOrderForStamp > 0 && (
                          <p className="text-[11px] text-muted">
                            Catatan: ongkir {formatRupiah(ONGKIR_KURIR_KOTA)} tidak dihitung ke
                            syarat minimal {formatRupiah(minOrderForStamp)} stamp.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cart-note-all"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Catatan tambahan (opsional)
                  </label>
                  <input
                    id="cart-note-all"
                    type="text"
                    value={catatanUmum}
                    onChange={(e) => setCatatanUmum(e.target.value)}
                    placeholder="Contoh: minta sendok/tisu, diantar bersamaan"
                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>

              {/* Identitas pemesan */}
              <div className="rounded-2xl bg-surface p-4 shadow-soft space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-ink">Data pemesan</div>
                  {onSwitchAccount && (customerName.trim() || customerPhone.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        onSwitchAccount();
                      }}
                      className="text-xs font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover whitespace-nowrap"
                    >
                      Ganti Akun / Pelanggan Lain
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cart-name"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Nama
                    </label>
                    <input
                      id="cart-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        if (errorMsg) setErrorMsg('');
                        onChangeName(e.target.value);
                      }}
                      placeholder="Nama panggilan"
                      className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cart-phone"
                      className="block text-xs font-medium text-muted mb-1"
                    >
                      Nomor HP / WA (opsional)
                    </label>
                    <input
                      id="cart-phone"
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        if (errorMsg) setErrorMsg('');
                        onChangePhone(e.target.value);
                      }}
                      placeholder="Boleh diisi di kasir"
                      className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink placeholder:font-sans placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                    />
                  </div>
                </div>
                <p
                  className={`text-[11px] leading-relaxed ${
                    matchedCustomer ? 'text-pandan font-medium' : 'text-muted'
                  }`}
                >
                  {matchedCustomer
                    ? `Terhubung dengan member ${matchedCustomer.nama} (${matchedCustomer.stampSaatIni}/${pengaturan.targetStamp} stamp · Siklus #${getActiveCycleNumber(matchedCustomer)}). ${
                        hasStampToday
                          ? 'Stamp hari ini sudah diterima (maks. 1×/hari).'
                          : !isSubtotalEligibleStamp && minOrderForStamp > 0
                          ? `Tambah ${formatRupiah(stampRemaining)} lagi agar dapat +1 stamp.`
                          : 'Otomatis +1 stamp setelah bayar (maks. 1×/hari).'
                      }`
                    : normalizePhoneDigits(customerPhone).length >= 8
                    ? 'Otomatis diingat di perangkat ini. +1 stamp dicatat setelah pembayaran di kasir (maks. 1×/hari).'
                    : 'Nomor HP boleh dikosongkan—Anda tetap bisa memesan sekarang, lalu melengkapinya di kasir saat bayar untuk mendapat stamp (maks. 1×/hari).'}
                </p>
              </div>

              {/* Metode pembayaran (wajib dipilih) */}
              <div className="rounded-2xl bg-surface p-4 shadow-soft space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-ink">
                    Metode pembayaran <span className="text-alert">*</span>
                  </div>
                  {!metodePembayaran && (
                    <span className="text-[11px] font-medium text-aren">Wajib dipilih</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pilih metode pembayaran">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={metodePembayaran === 'qris'}
                    onClick={() => {
                      setMetodePembayaran('qris');
                      if (errorMsg) setErrorMsg('');
                    }}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                      metodePembayaran === 'qris'
                        ? 'border-pandan bg-pandan-soft/75 text-pandan-deep'
                        : 'border-line bg-canvas text-ink hover:border-sage'
                    }`}
                  >
                    <QrCode className="h-4 w-4 text-pandan" aria-hidden="true" />
                    <span className="text-xs sm:text-sm font-semibold">QRIS</span>
                    <span className="text-[11px] text-muted leading-tight">
                      Scan & simpan bukti
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={metodePembayaran === 'kasir'}
                    onClick={() => {
                      setMetodePembayaran('kasir');
                      if (errorMsg) setErrorMsg('');
                    }}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                      metodePembayaran === 'kasir'
                        ? 'border-pandan bg-pandan-soft/75 text-pandan-deep'
                        : 'border-line bg-canvas text-ink hover:border-sage'
                    }`}
                  >
                    <Banknote className="h-4 w-4 text-pandan" aria-hidden="true" />
                    <span className="text-xs sm:text-sm font-semibold">Bayar di Kasir</span>
                    <span className="text-[11px] text-muted leading-tight">
                      {isCourierDelivery ? 'Bayar ke kurir / kasir' : 'Bayar langsung di kasir'}
                    </span>
                  </button>
                </div>

                {metodePembayaran === 'qris' && (
                  <div className="rounded-2xl border border-gold-line bg-gold-soft/65 p-3.5 text-center space-y-3">
                    <div className="rounded-xl bg-surface/90 border border-gold-line/70 px-3 py-2">
                      <div className="text-[11px] font-medium text-muted">
                        Total yang harus dibayar
                      </div>
                      <div className="font-sans text-lg font-bold tabular-nums text-pandan">
                        {formatRupiah(grandTotal)}
                      </div>
                    </div>

                    {isSafeImageSrc(pengaturan.qrisImageUrl) && !qrisImgFailed ? (
                      <div className="mx-auto w-full max-w-[230px] overflow-hidden rounded-xl border border-line bg-white p-2 shadow-soft">
                        <img
                          src={pengaturan.qrisImageUrl}
                          alt={`Kode QRIS ${pengaturan.namaWarkop}`}
                          referrerPolicy="no-referrer"
                          onError={() => setQrisImgFailed(true)}
                          className="w-full h-auto object-contain"
                        />
                      </div>
                    ) : (
                      <div className="mx-auto flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-gold bg-surface px-4 py-5 text-muted">
                        <QrCode className="h-8 w-8 text-sage" aria-hidden="true" />
                        <p className="text-xs leading-relaxed">
                          Gambar kode QRIS belum diunggah. Minta kode QRIS ke kasir atau
                          hubungi WhatsApp warkop, lalu unggah bukti bayar di bawah ini.
                        </p>
                      </div>
                    )}

                    {/* Kolom wajib upload bukti pembayaran QRIS */}
                    <div className="rounded-xl border border-dashed border-pandan/35 bg-surface p-3 text-left space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="cart-proof-input"
                          className="text-xs font-semibold text-ink"
                        >
                          Upload Bukti Pembayaran (JPG/PNG/Screenshot){' '}
                          <span className="text-alert">*</span>
                        </label>
                        {buktiBayarUrl ? (
                          <span className="text-[11px] font-semibold text-pandan whitespace-nowrap">
                            Siap
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-alert whitespace-nowrap">
                            Wajib
                          </span>
                        )}
                      </div>

                      <input
                        ref={proofInputRef}
                        id="cart-proof-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void processSelectedProof(e.target.files?.[0])}
                        className="sr-only"
                      />

                      {buktiBayarUrl ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={buktiBayarUrl}
                            alt="Pratinjau bukti pembayaran"
                            className="h-20 w-20 shrink-0 rounded-xl border border-line object-cover bg-canvas"
                          />
                          <div className="min-w-0 flex-1 space-y-2">
                            <p className="text-[11px] text-pandan font-medium">
                              Bukti transfer berhasil dipilih
                              {proofSizeKb ? ` (${proofSizeKb} KB)` : ''}.
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessingProof}
                                onClick={() => proofInputRef.current?.click()}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-sage-line bg-canvas px-3 py-1 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory transition-colors"
                              >
                                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ganti</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessingProof}
                                onClick={handleRemoveProof}
                                className="text-xs font-medium text-alert underline underline-offset-4 hover:opacity-80"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isProcessingProof}
                          onClick={() => proofInputRef.current?.click()}
                          className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl border border-pandan/30 bg-pandan-soft/75 px-3.5 py-2 text-xs font-semibold text-pandan-deep hover:bg-pandan hover:text-ivory disabled:opacity-60 transition-colors"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isProcessingProof
                              ? 'Mengompres bukti bayar...'
                              : 'Pilih / Upload Bukti Transfer'}
                          </span>
                        </button>
                      )}

                      {proofError && (
                        <p role="alert" className="text-[11px] font-medium text-alert">
                          {proofError}
                        </p>
                      )}
                    </div>

                    <p className="text-[11px] font-medium text-ink/85 leading-relaxed">
                      {isQrisProofMissing
                        ? 'Silakan lakukan pembayaran QRIS dan unggah bukti transfer terlebih dahulu untuk melanjutkan pesanan.'
                        : 'Bukti transfer akan dikirim langsung ke kasir untuk verifikasi.'}
                    </p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl border border-alert/30 bg-alert-soft px-4 py-3 text-xs font-medium text-alert"
                >
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Footer checkout */}
            <div className="border-t border-line/80 bg-surface px-6 py-4 space-y-2.5">
              {ongkir > 0 && (
                <div className="space-y-1 pb-2 border-b border-line/70 text-xs">
                  <div className="flex items-center justify-between text-muted">
                    <span>Subtotal menu</span>
                    <span className="font-sans tabular-nums">{formatRupiah(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-ink">
                    <span>Ongkir Kurir TAKE IT LAB</span>
                    <span className="font-sans font-semibold tabular-nums text-aren">
                      +{formatRupiah(ongkir)}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted">Total bayar</span>
                <span className="font-sans text-xl font-bold tabular-nums tracking-tight text-pandan">
                  {formatRupiah(grandTotal)}
                </span>
              </div>
              <p
                className={`text-xs leading-relaxed ${
                  isQrisProofMissing || isCourierLocationMissing
                    ? 'text-aren font-medium'
                    : 'text-muted'
                }`}
              >
                {isCourierLocationMissing
                  ? 'Lengkapi alamat pengiriman atau link Google Maps untuk mengaktifkan tombol kirim.'
                  : !metodePembayaran
                  ? 'Pilih metode pembayaran (QRIS atau Bayar di Kasir) terlebih dahulu.'
                  : isProcessingProof
                  ? 'Sedang memproses gambar bukti pembayaran...'
                  : isQrisProofMissing
                  ? 'Silakan lakukan pembayaran QRIS dan unggah bukti transfer terlebih dahulu untuk melanjutkan pesanan.'
                  : hasStampToday
                  ? 'Anda sudah menerima 1 stamp hari ini (maks. 1×/hari). Pesanan tetap diproses tanpa stamp tambahan.'
                  : !isSubtotalEligibleStamp && minOrderForStamp > 0
                  ? `Belanja produk di bawah ${formatRupiah(minOrderForStamp)} (di luar ongkir), transaksi ini belum mendapat +1 stamp.`
                  : metodePembayaran === 'qris'
                  ? 'Bukti bayar QRIS siap dikirim. +1 stamp diberikan setelah kasir memverifikasi (maks. 1×/hari).'
                  : matchedCustomer || normalizePhoneDigits(customerPhone).length >= 8
                  ? 'Bayar langsung di kasir. +1 stamp diberikan setelah pesanan lunas (maks. 1×/hari).'
                  : 'Bayar langsung di kasir. Lengkapi nomor HP di kasir jika ingin mendapat +1 stamp (maks. 1×/hari).'}
              </p>
              <button
                type="submit"
                disabled={!canSubmitOrder}
                className="w-full min-h-[46px] rounded-full bg-pandan px-5 py-3 text-sm font-semibold text-ivory hover:bg-pandan-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-soft whitespace-nowrap"
              >
                Kirim Pesanan ke Kasir
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
