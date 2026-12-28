import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Megaphone,
  ShoppingBag,
  Star,
  UserPlus,
  X,
} from 'lucide-react';
import { HERO_IMAGE_URL, getDefaultWelcomeText } from '../../data/seed';
import type {
  CartItem,
  KategoriMenu,
  LogStamp,
  MenuItem,
  MetodePembayaran,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  TipePengantaran,
  TipePesanan,
} from '../../types/warkop';
import {
  DEVICE_CUSTOMER_KEY,
  clearRememberedCustomer,
  loadRememberedCustomer,
  saveRememberedCustomer,
} from '../../utils/customerIdentity';
import { isSafeImageSrc } from '../../utils/image';
import {
  formatBroadcastMessage,
  formatPhoneDisplay,
  formatRupiah,
  getActiveCycleNumber,
  getEffectiveMenuPrice,
  getSafeExternalUrl,
  getTodayStampInfo,
  normalizePhoneDigits,
} from '../../utils/loyalty';
import { MenuImage } from '../shared/MenuImage';
import { CartDrawer } from './CartDrawer';
import { MenuSection } from './MenuSection';
import { StampCard } from './StampCard';

interface CustomerViewProps {
  pengaturan: PengaturanWarkop;
  menuList: MenuItem[];
  pelangganList: Pelanggan[];
  logStamp: LogStamp[];
  cart: CartItem[];
  cartOpen: boolean;
  onJumpToMenu: (category?: 'semua' | KategoriMenu) => void;
  requestedMenuCategory?: { category: 'semua' | KategoriMenu; seq: number };
  onOpenCart: () => void;
  onCloseCart: () => void;
  onUpdateQty: (menuId: string, delta: number) => void;
  onUpdateNote: (menuId: string, note: string) => void;
  onRemoveItem: (menuId: string) => void;
  onSubmitOrder: (payload: {
    pelangganId?: string;
    namaPelanggan: string;
    nomorHp: string;
    tipe: TipePesanan;
    nomorMeja: string;
    catatanUmum: string;
    metodePembayaran: MetodePembayaran;
    tipePengantaran?: TipePengantaran;
    alamatPengiriman?: string;
    linkMapsPengiriman?: string;
    buktiBayarUrl?: string;
  }) => Pesanan | null;
  onRegisterCustomer: (nama: string, nomorHp: string) => Pelanggan;
  initialTable?: string;
}

export function CustomerView({
  pengaturan,
  menuList,
  pelangganList,
  logStamp,
  cart,
  cartOpen,
  onJumpToMenu,
  requestedMenuCategory,
  onOpenCart,
  onCloseCart,
  onUpdateQty,
  onUpdateNote,
  onRemoveItem,
  onSubmitOrder,
  onRegisterCustomer,
  initialTable,
}: CustomerViewProps) {
  const mapsUrl = getSafeExternalUrl(pengaturan.linkMaps);
  const reviewUrl = getSafeExternalUrl(
    pengaturan.linkReviewGoogle || pengaturan.linkMaps
  );
  const [initialSaved] = useState(() => loadRememberedCustomer());
  const [savedCustomerId, setSavedCustomerId] = useState<string | null>(
    initialSaved?.pelangganId ?? null
  );
  const [customerName, setCustomerName] = useState(initialSaved?.nama ?? '');
  const [customerPhone, setCustomerPhone] = useState(initialSaved?.nomorHp ?? '');
  const [isIdentityLocked, setIsIdentityLocked] = useState(Boolean(initialSaved));
  const [memberError, setMemberError] = useState<string | null>(null);
  const [justJoinedName, setJustJoinedName] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [customReviewImgFailed, setCustomReviewImgFailed] = useState(false);
  const customReviewImgSrc = isSafeImageSrc(pengaturan.reviewCardImageUrl)
    ? pengaturan.reviewCardImageUrl.trim()
    : '';
  useEffect(() => {
    setCustomReviewImgFailed(false);
  }, [customReviewImgSrc]);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  const normalizedPhone = normalizePhoneDigits(customerPhone);

  // Cocokkan profil berdasarkan ID unik internal di balik layar atau nomor HP/WA.
  const matchedCustomer = useMemo(() => {
    if (savedCustomerId) {
      const byId = pelangganList.find((p) => p.id === savedCustomerId);
      if (
        byId &&
        (isIdentityLocked ||
          (normalizedPhone.length >= 8 &&
            normalizePhoneDigits(byId.nomorHp) === normalizedPhone))
      ) {
        return byId;
      }
    }
    if (normalizedPhone.length >= 8) {
      return pelangganList.find(
        (p) => normalizePhoneDigits(p.nomorHp) === normalizedPhone
      );
    }
    return undefined;
  }, [pelangganList, savedCustomerId, normalizedPhone, isIdentityLocked]);

  const todayStampInfo = useMemo(
    () => getTodayStampInfo(matchedCustomer, logStamp),
    [matchedCustomer, logStamp]
  );

  // Simpan & perbarui identitas pelanggan otomatis di localStorage perangkat ini.
  useEffect(() => {
    if (matchedCustomer) {
      const canonicalPhone = normalizePhoneDigits(matchedCustomer.nomorHp);
      if (savedCustomerId !== matchedCustomer.id) {
        setSavedCustomerId(matchedCustomer.id);
      }
      if (isIdentityLocked) {
        if (customerName !== matchedCustomer.nama) {
          setCustomerName(matchedCustomer.nama);
        }
        if (canonicalPhone && normalizedPhone !== canonicalPhone) {
          setCustomerPhone(canonicalPhone);
        }
      }
      saveRememberedCustomer({
        pelangganId: matchedCustomer.id,
        nama: matchedCustomer.nama,
        nomorHp: canonicalPhone || normalizedPhone,
      });
      return;
    }

    if (customerName.trim().length >= 2 && normalizedPhone.length >= 8) {
      saveRememberedCustomer({
        nama: customerName.trim(),
        nomorHp: normalizedPhone,
      });
    }
  }, [
    matchedCustomer,
    savedCustomerId,
    isIdentityLocked,
    customerName,
    normalizedPhone,
  ]);

  // Sinkronkan perubahan identitas jika pelanggan mengganti akun di tab lain perangkat ini.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DEVICE_CUSTOMER_KEY) return;
      const latest = loadRememberedCustomer();
      if (!latest) {
        setSavedCustomerId(null);
        setCustomerName('');
        setCustomerPhone('');
        setIsIdentityLocked(false);
        setMemberError(null);
        setJustJoinedName(null);
        return;
      }
      setSavedCustomerId(latest.pelangganId ?? null);
      setCustomerName(latest.nama);
      setCustomerPhone(latest.nomorHp);
      setIsIdentityLocked(true);
      setMemberError(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const hasTypedIdentity =
    customerName.trim().length > 0 || normalizedPhone.length > 0;
  const hasCompleteIdentity =
    customerName.trim().length >= 2 && normalizedPhone.length >= 8;
  const showRememberedCard =
    isIdentityLocked && (Boolean(matchedCustomer) || hasCompleteIdentity);

  const availableMenus = useMemo(
    () => menuList.filter((item) => item.tersedia),
    [menuList]
  );

  const minPrice = useMemo(() => {
    if (availableMenus.length === 0) return 0;
    return Math.min(...availableMenus.map((m) => getEffectiveMenuPrice(m)));
  }, [availableMenus]);

  const cartSummary = useMemo(() => {
    let totalItems = 0;
    let totalPrice = 0;
    for (const ci of cart) {
      const menu = availableMenus.find((m) => m.id === ci.menuId);
      if (menu) {
        totalItems += ci.jumlah;
        totalPrice += getEffectiveMenuPrice(menu) * ci.jumlah;
      }
    }
    return { totalItems, totalPrice };
  }, [cart, availableMenus]);

  const handleNameChange = (value: string) => {
    setCustomerName(value);
    if (memberError) setMemberError(null);
    if (justJoinedName) setJustJoinedName(null);
  };

  const handlePhoneChange = (value: string) => {
    setCustomerPhone(value);
    if (memberError) setMemberError(null);
    if (justJoinedName) setJustJoinedName(null);
    const nextNorm = normalizePhoneDigits(value);
    if (savedCustomerId) {
      const currentSaved = pelangganList.find((p) => p.id === savedCustomerId);
      if (!currentSaved || normalizePhoneDigits(currentSaved.nomorHp) !== nextNorm) {
        setSavedCustomerId(null);
      }
    }
    if (nextNorm.length >= 8 && !customerName.trim()) {
      const match = pelangganList.find(
        (p) => normalizePhoneDigits(p.nomorHp) === nextNorm
      );
      if (match) {
        setCustomerName(match.nama);
        setSavedCustomerId(match.id);
      }
    }
  };

  const handleSwitchAccount = () => {
    clearRememberedCustomer();
    setSavedCustomerId(null);
    setCustomerName('');
    setCustomerPhone('');
    setIsIdentityLocked(false);
    setMemberError(null);
    setJustJoinedName(null);
    if (!cartOpen) {
      window.setTimeout(() => nameInputRef.current?.focus(), 40);
    }
  };

  const handleJoinMember = (event?: FormEvent) => {
    event?.preventDefault();
    if (matchedCustomer) {
      setIsIdentityLocked(true);
      return;
    }

    const trimmedName = customerName.trim();
    if (trimmedName.length < 2) {
      setMemberError('Isi nama Anda (minimal 2 huruf) untuk gabung member.');
      setIsIdentityLocked(false);
      window.setTimeout(() => nameInputRef.current?.focus(), 40);
      return;
    }

    if (normalizedPhone.length < 8) {
      setMemberError('Isi nomor HP / WhatsApp yang aktif (minimal 8 digit).');
      setIsIdentityLocked(false);
      window.setTimeout(() => phoneInputRef.current?.focus(), 40);
      return;
    }

    const alreadyExists = pelangganList.some(
      (p) => normalizePhoneDigits(p.nomorHp) === normalizedPhone
    );
    const member = onRegisterCustomer(trimmedName, customerPhone);
    const canonicalPhone = normalizePhoneDigits(member.nomorHp) || normalizedPhone;
    setSavedCustomerId(member.id);
    setCustomerName(member.nama);
    setCustomerPhone(canonicalPhone);
    setIsIdentityLocked(true);
    setMemberError(null);
    saveRememberedCustomer({
      pelangganId: member.id,
      nama: member.nama,
      nomorHp: canonicalPhone,
    });
    if (!alreadyExists) {
      setJustJoinedName(member.nama);
    }
  };

  const broadcast = pengaturan.broadcastTemplate;
  const broadcastTitle = broadcast?.judulPromo?.trim() ?? '';
  const broadcastBody = broadcast?.isiPesan?.trim() ?? '';
  const broadcastKey = `${broadcastTitle}|${broadcastBody}|${broadcast?.diperbaruiPada ?? ''}`;
  const showPromoBanner =
    Boolean(broadcast?.tampilkanBanner) &&
    (broadcastTitle.length > 0 || broadcastBody.length > 0) &&
    dismissedBannerKey !== broadcastKey;
  const greetingName =
    (matchedCustomer?.nama || customerName).trim().split(/\s+/)[0] ||
    `Sahabat ${pengaturan.namaWarkop}`;

  return (
    <div className={cartSummary.totalItems > 0 ? 'pb-24 lg:pb-16' : 'pb-10 lg:pb-16'}>
      {/* Bagian 1: Hero hangat berpola kafe — di HP mengalir: sambutan ringkas -> Kartu Stamp -> status pelanggan */}
      <section className="relative overflow-hidden bg-[#fffdf9] text-ink border-b border-line">
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#fffdf9]/95 via-[#faf7f2]/88 to-[#f4ece0]/85"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-cafe-pattern-hero"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-9 lg:py-12">
          {showPromoBanner && (
            <div
              role="region"
              aria-label="Info promo terbaru"
              className="mb-5 sm:mb-7 flex items-start justify-between gap-3 rounded-2xl border border-[#E7C9B4] bg-[#FFF1E6] px-4 py-3 text-ink shadow-soft"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pandan text-white">
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  {broadcastTitle && (
                    <div className="text-xs sm:text-sm font-bold text-ink">
                      {broadcastTitle}
                    </div>
                  )}
                  {broadcastBody && (
                    <p className="text-xs sm:text-sm text-ink/85 leading-relaxed whitespace-pre-line">
                      {formatBroadcastMessage(broadcastBody, greetingName)}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedBannerKey(broadcastKey)}
                aria-label="Tutup banner promo"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface/80 hover:text-ink transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-x-9 lg:gap-y-6 lg:items-center">
            {/* 1. Sambutan & judul */}
            <div className="lg:col-span-6 lg:col-start-1 lg:row-start-1 space-y-2 sm:space-y-3 min-w-0 lg:self-end">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                {initialTable && (
                  <>
                    <span className="text-ink">Meja {initialTable}</span>
                    <span aria-hidden="true" className="text-neutral-400">
                      ·
                    </span>
                  </>
                )}
                <span>{pengaturan.namaWarkop}</span>
                {pengaturan.tagline?.trim() && (
                  <>
                    <span aria-hidden="true" className="text-neutral-400">
                      ·
                    </span>
                    <span>{pengaturan.tagline}</span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[2.55rem] font-bold tracking-tight leading-[1.14] text-ink text-balance">
                Pesan dari meja, kumpulkan stamp tiap kunjungan.
              </h1>
              <p className="text-xs sm:text-sm lg:text-base text-muted leading-relaxed max-w-lg">
                {pengaturan.teksSambutan?.trim() || getDefaultWelcomeText(pengaturan.namaWarkop)}
              </p>

              <div className="hidden lg:flex pt-2 flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onJumpToMenu('semua')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-pandan px-6 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
                >
                  <span>Lihat Daftar Menu</span>
                  <ArrowDown className="h-4 w-4 text-white" aria-hidden="true" />
                </button>
                <span className="text-sm font-medium text-muted tabular-nums">
                  {availableMenus.length} pilihan
                  {minPrice > 0 ? ` · mulai ${formatRupiah(minPrice)}` : ''}
                </span>
              </div>
            </div>

            {/* 2. Kartu Progres Stamp (tampil langsung di atas pada HP, kolom kanan di desktop) */}
            <div
              id="kartu-stamp"
              className="lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-2 scroll-mt-24 min-w-0"
            >
              <StampCard
                pelanggan={matchedCustomer}
                pengaturan={pengaturan}
                todayStampInfo={todayStampInfo}
                hasTypedIdentity={hasTypedIdentity}
                typedName={customerName}
              />
            </div>

            {/* 3. Status & identitas pelanggan (tepat di bawah Kartu Stamp pada HP) */}
            <div className="lg:col-span-6 lg:col-start-1 lg:row-start-2 min-w-0 lg:self-start">
              {showRememberedCard ? (
                <div className="rounded-3xl bg-surface p-4 sm:p-5 text-ink shadow-card space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-sage">
                        Profil tersimpan di perangkat ini
                      </div>
                      <div className="mt-0.5 text-base sm:text-lg font-bold tracking-tight text-ink truncate">
                        {matchedCustomer ? matchedCustomer.nama : customerName.trim()}
                      </div>
                      <div className="font-mono text-xs tabular-nums text-muted">
                        {formatPhoneDisplay(
                          matchedCustomer ? matchedCustomer.nomorHp : normalizedPhone
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSwitchAccount}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:border-sage hover:text-pandan transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ganti Akun / Pelanggan Lain</span>
                    </button>
                  </div>

                  <div className="pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    {matchedCustomer ? (
                      <p className="inline-flex items-center gap-1.5 text-pandan font-medium">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          {justJoinedName
                            ? `Selamat bergabung, ${matchedCustomer.nama}! Kartu stamp Anda sudah aktif.`
                            : `Member terdaftar · ${matchedCustomer.stampSaatIni}/${pengaturan.targetStamp} stamp (Siklus #${getActiveCycleNumber(matchedCustomer)})`}
                        </span>
                      </p>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 text-ink font-medium">
                        <UserPlus
                          className="h-4 w-4 text-pandan shrink-0"
                          aria-hidden="true"
                        />
                        <span>Gabung member yuk untuk mengumpulkan stamp!</span>
                      </p>
                    )}

                    {!matchedCustomer && (
                      <button
                        type="button"
                        onClick={() => handleJoinMember()}
                        className="inline-flex min-h-[36px] items-center justify-center rounded-full bg-pandan px-4 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap"
                      >
                        Daftar Member
                      </button>
                    )}
                  </div>

                  {memberError && (
                    <p role="alert" className="text-xs font-medium text-alert">
                      {memberError}
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleJoinMember}
                  noValidate
                  className="rounded-3xl bg-surface p-4 sm:p-5 text-ink shadow-card space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="cust-name"
                        className="block text-xs font-medium text-muted mb-1"
                      >
                        Nama Anda
                      </label>
                      <input
                        ref={nameInputRef}
                        id="cust-name"
                        type="text"
                        autoComplete="name"
                        value={customerName}
                        onChange={(e) => handleNameChange(e.target.value)}
                        placeholder="Masukkan nama lengkap"
                        className="w-full rounded-2xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cust-phone"
                        className="block text-xs font-medium text-muted mb-1"
                      >
                        Nomor HP / WhatsApp
                      </label>
                      <input
                        ref={phoneInputRef}
                        id="cust-phone"
                        type="tel"
                        autoComplete="tel"
                        value={customerPhone}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        className="w-full rounded-2xl border border-line bg-canvas px-4 py-2.5 text-sm font-mono tabular-nums text-ink placeholder:font-sans placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    {matchedCustomer ? (
                      <p className="inline-flex items-center gap-1.5 text-pandan font-medium">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          {justJoinedName
                            ? `Selamat bergabung, ${matchedCustomer.nama}! Kartu stamp Anda sudah aktif.`
                            : `Member terdaftar · ${matchedCustomer.nama} (${matchedCustomer.stampSaatIni}/${pengaturan.targetStamp} · Siklus #${getActiveCycleNumber(matchedCustomer)}) · Otomatis diingat`}
                        </span>
                      </p>
                    ) : (
                      <p className="inline-flex items-center gap-1.5 text-ink font-medium">
                        <UserPlus
                          className="h-4 w-4 text-pandan shrink-0"
                          aria-hidden="true"
                        />
                        <span>Gabung member yuk untuk mengumpulkan stamp!</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {!matchedCustomer && (
                        <button
                          type="submit"
                          className="inline-flex min-h-[36px] items-center justify-center rounded-full bg-pandan px-4 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap"
                        >
                          Daftar Member
                        </button>
                      )}
                      {(hasTypedIdentity || Boolean(savedCustomerId)) && (
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-muted hover:border-sage hover:text-ink transition-colors whitespace-nowrap"
                        >
                          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                          <span>Ganti Akun / Pelanggan Lain</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {!matchedCustomer && !memberError && (
                    <p className="text-[11px] text-muted leading-relaxed">
                      Otomatis diingat di perangkat ini setelah diisi. Ingin pesan tanpa nomor
                      HP? Langsung buka menu—nomor HP bisa dilengkapi di kasir saat bayar.
                    </p>
                  )}

                  {memberError && (
                    <p role="alert" className="text-xs font-medium text-alert">
                      {memberError}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bagian 2: Pencarian, kategori & satu-satunya daftar menu (lapisan baca bersih di atas pola kafe) + Ajakan Ulasan Google */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-10 sm:space-y-14">
        <div className="rounded-3xl bg-[#fffdf9]/92 border border-line/80 p-4 sm:p-6 lg:p-7 shadow-soft backdrop-blur-[1px]">
          <MenuSection
            menuList={menuList}
            cart={cart}
            onUpdateQty={onUpdateQty}
            onUpdateNote={onUpdateNote}
            namaWarkop={pengaturan.namaWarkop}
            requestedCategory={requestedMenuCategory}
          />
        </div>
        {reviewUrl ? (
          <section
            id="ulasan-google"
            className="scroll-mt-24 rounded-3xl bg-surface p-3 sm:p-4 shadow-card grid grid-cols-1 md:grid-cols-12 items-stretch gap-5 sm:gap-7"
          >
            <div className="md:col-span-7 px-3 sm:px-5 py-4 sm:py-6 flex flex-col justify-center space-y-5">
              <div className="space-y-3 max-w-xl">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-0.5" aria-label="Rating bintang lima">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className="h-4 w-4 fill-[#FACC15] text-[#EAB308]"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-[0.16em] text-sage">
                    Ulasan Pelanggan
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink text-balance">
                  Suka ngopi di {pengaturan.namaWarkop}?
                </h2>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  Bagikan pengalaman Anda lewat ulasan singkat di Google. Masukan dari Anda
                  sangat berarti agar kami terus menjaga rasa dan kenyamanan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={reviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-pandan px-6 py-3 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
                >
                  <span>Tulis Ulasan di Google</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-pandan hover:text-pandan-hover underline underline-offset-4 transition-colors whitespace-nowrap"
                  >
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    <span>Lihat Lokasi di Maps</span>
                  </a>
                )}
              </div>

              <div className="pt-4 border-t border-line/80 space-y-1 text-xs text-muted leading-relaxed">
                <p>{pengaturan.alamatSingkat}</p>
                {pengaturan.jamBuka?.trim() && (
                  <div className="space-y-0.5">
                    {pengaturan.jamBuka
                      .split(/\s*(?:·|;|\n)\s*/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="md:col-span-5 aspect-[16/10] md:aspect-auto overflow-hidden rounded-2xl bg-subtle">
              {customReviewImgSrc && !customReviewImgFailed ? (
                <img
                  src={customReviewImgSrc}
                  alt={`Suasana dan sajian di ${pengaturan.namaWarkop}`}
                  referrerPolicy="no-referrer"
                  onError={() => setCustomReviewImgFailed(true)}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : heroImgFailed ? (
                <MenuImage
                  alt={`Suasana meja ${pengaturan.namaWarkop}`}
                  motif="kopi_panas"
                />
              ) : (
                <img
                  src={HERO_IMAGE_URL}
                  alt={`Sajian kopi dan roti bakar di ${pengaturan.namaWarkop}`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              )}
            </div>
          </section>
        ) : (
          <section className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs sm:text-sm text-muted">
            <div className="space-y-0.5 leading-relaxed">
              <p>{pengaturan.alamatSingkat}</p>
              {pengaturan.jamBuka?.trim() &&
                pengaturan.jamBuka
                  .split(/\s*(?:·|;|\n)\s*/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line) => <p key={line}>{line}</p>)}
            </div>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover whitespace-nowrap"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Buka Google Maps</span>
              </a>
            )}
          </section>
        )}
      </div>

      {/* Bar ringkasan keranjang melayang di bawah saat ada pesanan */}
      {cartSummary.totalItems > 0 && !cartOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
          <button
            type="button"
            onClick={onOpenCart}
            className="flex h-11 w-full items-center justify-between gap-3 rounded-full bg-pandan px-5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{cartSummary.totalItems} item</span>
            </span>
            <span className="font-sans font-bold tabular-nums truncate">
              {formatRupiah(cartSummary.totalPrice)} · Lihat Keranjang
            </span>
          </button>
        </div>
      )}

      {/* Drawer keranjang */}
      <CartDrawer
        open={cartOpen}
        onClose={onCloseCart}
        cart={cart}
        menuList={menuList}
        pengaturan={pengaturan}
        customerName={customerName}
        customerPhone={customerPhone}
        matchedCustomer={matchedCustomer}
        todayStampInfo={todayStampInfo}
        onChangeName={handleNameChange}
        onChangePhone={handlePhoneChange}
        onSwitchAccount={handleSwitchAccount}
        onUpdateQty={onUpdateQty}
        onUpdateNote={onUpdateNote}
        onRemoveItem={onRemoveItem}
        onSubmitOrder={({
          tipe,
          nomorMeja,
          catatanUmum,
          metodePembayaran,
          tipePengantaran,
          alamatPengiriman,
          linkMapsPengiriman,
          buktiBayarUrl,
        }) => {
          const validPhone = normalizedPhone.length >= 8 ? normalizedPhone : '';
          const order = onSubmitOrder({
            pelangganId: validPhone ? matchedCustomer?.id : undefined,
            namaPelanggan: customerName,
            nomorHp: validPhone,
            tipe,
            nomorMeja,
            catatanUmum,
            metodePembayaran,
            tipePengantaran,
            alamatPengiriman,
            linkMapsPengiriman,
            buktiBayarUrl,
          });
          if (order && validPhone && customerName.trim().length >= 2) {
            const linkedId = order.pelangganId ?? matchedCustomer?.id;
            const resolvedName = matchedCustomer?.nama ?? customerName.trim();
            if (linkedId) setSavedCustomerId(linkedId);
            saveRememberedCustomer({
              pelangganId: linkedId,
              nama: resolvedName,
              nomorHp: validPhone,
            });
            setIsIdentityLocked(true);
          }
          return order;
        }}
        onOpenMenu={() => onJumpToMenu('semua')}
        onViewStampCard={() => {
          window.setTimeout(() => {
            document.getElementById('kartu-stamp')?.scrollIntoView({ behavior: 'smooth' });
          }, 40);
        }}
        initialTable={initialTable}
        reviewUrl={reviewUrl}
      />
    </div>
  );
}
