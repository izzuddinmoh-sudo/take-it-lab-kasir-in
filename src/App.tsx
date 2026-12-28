import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  Settings,
  ShoppingBag,
  Stamp,
  WifiOff,
  X,
} from 'lucide-react';
import { CustomerView } from './components/customer/CustomerView';
import { KasirView } from './components/kasir/KasirView';
import { OwnerView, type OwnerSubTab } from './components/owner/OwnerView';
import { BrandLogo } from './components/shared/BrandLogo';
import { StaffPinGate } from './components/shared/StaffPinGate';
import { StaffSidebar } from './components/shared/StaffSidebar';
import { WhatsAppIcon } from './components/shared/WhatsAppIcon';
import { useWarkopStore } from './hooks/useWarkopStore';
import type {
  CartItem,
  KategoriMenu,
  MetodePembayaran,
  TipePengantaran,
  TipePesanan,
} from './types/warkop';
import {
  formatPhoneForWa,
  formatWaDisplay,
  getEffectiveMenuPrice,
  getOrderPaymentMethod,
  getOrderServingLabel,
  getSafeExternalUrl,
} from './utils/loyalty';
import {
  buildRoutePath,
  parseCurrentRoute,
  parseTableFromUrl,
  pushRoute,
  type AppRoute,
} from './utils/routing';
import { playNewOrderChime, unlockAudio } from './utils/sound';

const KASIR_SOUND_KEY = 'irama_kopi_kasir_sound_v1';
const ACTIVE_KASIR_KEY = 'irama_kopi_active_kasir_v1';

function InstagramIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[5px] bg-[linear-gradient(45deg,#F58529,#DD2A7B,#8134AF,#515BD4)] text-white shadow-xs ring-1 ring-white/25 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-[72%] w-[72%]"
      >
        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
      </svg>
    </span>
  );
}

function TikTokIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[5px] bg-[#010101] shadow-xs ring-1 ring-white/30 ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-[72%] w-[72%]">
        <g transform="translate(-0.9,-0.6)" fill="#25F4EE">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V8.94a6.33 6.33 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.23 6.34 6.34 0 0 0 9.49 21.57a6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.02-.07z" />
        </g>
        <g transform="translate(0.9,0.6)" fill="#FE2C55">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V8.94a6.33 6.33 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.23 6.34 6.34 0 0 0 9.49 21.57a6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.02-.07z" />
        </g>
        <path
          fill="#FFFFFF"
          d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V8.94a6.33 6.33 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.23 6.34 6.34 0 0 0 9.49 21.57a6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.02-.07z"
        />
      </svg>
    </span>
  );
}

export default function App() {
  const {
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
  } = useWarkopStore();

  const [activeRoute, setActiveRoute] = useState<AppRoute>(
    () => parseCurrentRoute().route
  );
  const [ownerSubTab, setOwnerSubTab] = useState<OwnerSubTab>('ringkasan');
  const [kasirUnlocked, setKasirUnlocked] = useState(false);
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [activeCashierName, setActiveCashierName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_KASIR_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuRequest, setMenuRequest] = useState<{
    category: 'semua' | KategoriMenu;
    seq: number;
  }>({ category: 'semua', seq: 0 });
  const [focusStampSignal, setFocusStampSignal] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(KASIR_SOUND_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [newOrderBanner, setNewOrderBanner] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(() =>
    Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded)
  );

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Rapikan tautan lama (?mode=kasir, ?mode=owner, /staf) ke rute /kasir atau /owner saat dimuat.
  useEffect(() => {
    const initial = parseCurrentRoute();
    if (initial.needsCanonicalReplace) {
      pushRoute(initial.route, { replace: true });
    }
  }, []);

  const activeRouteRef = useRef<AppRoute>(activeRoute);
  activeRouteRef.current = activeRoute;

  // Sinkronkan rute dengan tombol Back/Forward browser dan kunci ulang akses staf saat berpindah rute.
  useEffect(() => {
    const onPopState = () => {
      const next = parseCurrentRoute().route;
      if (activeRouteRef.current !== next) {
        setKasirUnlocked(false);
        setOwnerUnlocked(false);
        setNewOrderBanner(null);
        setActiveRoute(next);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Perbarui judul tab browser sesuai rute aktif dan nama warkop.
  useEffect(() => {
    const brand = state.pengaturan.namaWarkop;
    if (activeRoute === 'kasir') {
      document.title = `${brand} — Layar Kasir`;
    } else if (activeRoute === 'owner') {
      document.title = `${brand} — Dasbor Owner`;
    } else {
      document.title = `${brand} — Pesan Menu & Kartu Stamp`;
    }
  }, [activeRoute, state.pengaturan.namaWarkop]);

  const initialTable = useMemo(() => {
    if (activeRoute !== 'customer') return undefined;
    return parseTableFromUrl(state.pengaturan.jumlahMeja);
  }, [activeRoute, state.pengaturan.jumlahMeja]);

  const handleChangeCashierName = useCallback((name: string) => {
    const cleaned = name.trim();
    setActiveCashierName(cleaned);
    try {
      if (cleaned) {
        window.localStorage.setItem(ACTIVE_KASIR_KEY, cleaned);
      } else {
        window.localStorage.removeItem(ACTIVE_KASIR_KEY);
      }
    } catch {
      // Abaikan jika localStorage dibatasi.
    }
  }, []);

  // Simpan ID pesanan menunggu yang sudah diketahui agar data awal tidak langsung berbunyi.
  const seenPendingIdsRef = useRef<Set<string>>(
    new Set(state.pesanan.filter((o) => o.status === 'menunggu').map((o) => o.id))
  );
  const wasOrdersHydratedRef = useRef(false);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(KASIR_SOUND_KEY, String(next));
      } catch {
        // Abaikan jika localStorage dibatasi.
      }
      if (!next) setAudioBlocked(false);
      return next;
    });
  }, []);

  const handleAudioUnlocked = useCallback(() => {
    setAudioBlocked(false);
  }, []);

  // Bunyikan notifikasi hanya saat berada di /kasir yang sudah terbuka lewat PIN,
  // setelah snapshot awal Firestore termuat.
  useEffect(() => {
    const currentPending = state.pesanan.filter((o) => o.status === 'menunggu');

    if (!isOrdersHydrated) {
      for (const o of currentPending) {
        seenPendingIdsRef.current.add(o.id);
      }
      return;
    }

    if (!wasOrdersHydratedRef.current) {
      wasOrdersHydratedRef.current = true;
      for (const o of currentPending) {
        seenPendingIdsRef.current.add(o.id);
      }
      return;
    }

    if (activeRoute !== 'kasir' || !kasirUnlocked) {
      for (const o of currentPending) {
        seenPendingIdsRef.current.add(o.id);
      }
      return;
    }

    const newlyArrived = currentPending.filter(
      (o) => !seenPendingIdsRef.current.has(o.id)
    );

    if (newlyArrived.length === 0) return;

    for (const o of newlyArrived) {
      seenPendingIdsRef.current.add(o.id);
    }

    const latest = newlyArrived[0];
    const lokasi = getOrderServingLabel(latest);
    const bayar = getOrderPaymentMethod(latest) === 'qris' ? 'QRIS' : 'Kasir';
    setNewOrderBanner(
      newlyArrived.length === 1
        ? `Pesanan baru masuk: ${latest.kodePesanan} · ${latest.namaPelanggan} (${lokasi} · ${bayar})`
        : `${newlyArrived.length} pesanan baru masuk ke antrean.`
    );

    if (soundEnabled) {
      playNewOrderChime().then((played) => {
        if (!played) setAudioBlocked(true);
      });
    }
  }, [activeRoute, kasirUnlocked, state.pesanan, soundEnabled, isOrdersHydrated]);

  const navigateTo = useCallback(
    (nextRoute: AppRoute, options?: { replace?: boolean }) => {
      if (nextRoute === activeRoute) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setKasirUnlocked(false);
      setOwnerUnlocked(false);
      setNewOrderBanner(null);
      setCartOpen(false);
      pushRoute(nextRoute, options);
      setActiveRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeRoute]
  );

  const handleLockStaff = useCallback(() => {
    setKasirUnlocked(false);
    setOwnerUnlocked(false);
    setNewOrderBanner(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUnlockKasir = useCallback(() => {
    for (const o of state.pesanan) {
      if (o.status === 'menunggu') {
        seenPendingIdsRef.current.add(o.id);
      }
    }
    if (soundEnabled) {
      unlockAudio().then((ok) => {
        if (ok) setAudioBlocked(false);
      });
    }
    setKasirUnlocked(true);
  }, [soundEnabled, state.pesanan]);

  const handleJumpToMenu = useCallback((category: 'semua' | KategoriMenu = 'semua') => {
    setCartOpen(false);
    setMenuRequest((prev) => ({ category, seq: prev.seq + 1 }));
    window.setTimeout(() => {
      document.getElementById('daftar-menu')?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }, []);

  const handleKasirJump = useCallback((target: 'antrean' | 'cari' | 'stamp') => {
    if (target === 'stamp') {
      setFocusStampSignal((s) => s + 1);
      window.setTimeout(() => {
        document.getElementById('stamp-langsung')?.scrollIntoView({ behavior: 'smooth' });
      }, 30);
      return;
    }
    const id = target === 'antrean' ? 'antrean-pesanan' : 'cari-pelanggan-kasir';
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth' });
    if (target === 'cari') {
      window.setTimeout(() => {
        const input = el?.querySelector<HTMLInputElement>('input[type="search"]');
        input?.focus();
      }, 220);
    }
  }, []);

  const pendingOrderCount = useMemo(
    () => state.pesanan.filter((o) => o.status === 'menunggu').length,
    [state.pesanan]
  );

  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.jumlah, 0),
    [cart]
  );

  const handleUpdateQty = (menuId: string, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuId === menuId);
      if (!existing) {
        if (delta <= 0) return prev;
        return [...prev, { menuId, jumlah: delta, catatan: '' }];
      }
      const nextQty = existing.jumlah + delta;
      if (nextQty <= 0) {
        return prev.filter((c) => c.menuId !== menuId);
      }
      return prev.map((c) => (c.menuId === menuId ? { ...c, jumlah: nextQty } : c));
    });
  };

  const handleUpdateNote = (menuId: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.menuId === menuId ? { ...c, catatan: note } : c))
    );
  };

  const handleRemoveItem = (menuId: string) => {
    setCart((prev) => prev.filter((c) => c.menuId !== menuId));
  };

  const handleSubmitOrder = (payload: {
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
  }) => {
    const items = cart
      .map((ci) => {
        const menu = state.menu.find((m) => m.id === ci.menuId);
        if (!menu || !menu.tersedia) return null;
        return {
          menuId: menu.id,
          namaMenu: menu.nama,
          hargaSatuan: getEffectiveMenuPrice(menu),
          jumlah: ci.jumlah,
          catatan: ci.catatan.trim(),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (items.length === 0) return null;

    const order = createOrder({
      pelangganId: payload.pelangganId,
      namaPelanggan: payload.namaPelanggan,
      nomorHp: payload.nomorHp,
      tipe: payload.tipe,
      nomorMeja: payload.nomorMeja,
      items,
      catatanUmum: payload.catatanUmum,
      metodePembayaran: payload.metodePembayaran,
      tipePengantaran: payload.tipePengantaran,
      alamatPengiriman: payload.alamatPengiriman,
      linkMapsPengiriman: payload.linkMapsPengiriman,
      buktiBayarUrl: payload.buktiBayarUrl,
    });
    if (order) {
      setCart([]);
    }
    return order;
  };

  const isStaffRoute = activeRoute === 'kasir' || activeRoute === 'owner';
  const showStaffSidebar =
    (activeRoute === 'kasir' && kasirUnlocked) ||
    (activeRoute === 'owner' && ownerUnlocked);
  const reviewUrl = getSafeExternalUrl(
    state.pengaturan.linkReviewGoogle || state.pengaturan.linkMaps
  );
  const instagramUrl = getSafeExternalUrl(state.pengaturan.linkInstagram);
  const tiktokUrl = getSafeExternalUrl(state.pengaturan.linkTiktok);
  const waNumberRaw = state.pengaturan.nomorWhatsApp?.trim() || '081553725589';
  const waDisplay = formatWaDisplay(waNumberRaw);
  const waHref = `https://wa.me/${formatPhoneForWa(waNumberRaw) || '6281553725589'}`;

  return (
    <div className="relative isolate min-h-dvh flex flex-col bg-canvas text-ink overflow-x-clip">
      {/* Latar pola garis kafe hangat & berjarak lega di seluruh halaman */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 h-[100lvh] w-full overflow-hidden bg-canvas"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-cafe-pattern" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#fffdf9]/35 via-transparent to-[#faf7f2]/45" />
      </div>

      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Header bersih: halaman utama hanya menampilkan Logo + nama di kiri dan Keranjang di kanan */}
      <header className="sticky top-0 z-40 h-16 border-b border-line/80 bg-surface/95 backdrop-blur-md">
        <div
          className={`flex h-full items-center justify-between gap-3 sm:gap-6 px-4 sm:px-6 lg:px-8 ${
            showStaffSidebar ? 'w-full' : 'mx-auto max-w-6xl'
          }`}
        >
          {/* Logo & wordmark nama warkop */}
          <button
            type="button"
            onClick={() => navigateTo('customer')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-ink hover:text-pandan transition-colors whitespace-nowrap shrink-0 text-left"
          >
            <BrandLogo size="sm" alt={`Logo ${state.pengaturan.namaWarkop}`} />
            <span className="truncate max-w-[160px] sm:max-w-[240px]">
              {state.pengaturan.namaWarkop}
            </span>
          </button>

          {/* Label mode ringkas khusus rute staf pada layar lebar */}
          {isStaffRoute && (
            <span className="hidden md:inline text-xs font-semibold uppercase tracking-[0.2em] text-muted whitespace-nowrap">
              {activeRoute === 'kasir' ? 'Mode Kasir' : 'Dasbor Owner'}
            </span>
          )}

          {/* Aksi utama kanan */}
          <div className="flex items-center gap-2 shrink-0">
            {activeRoute === 'customer' && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-pandan px-4 text-xs sm:text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap shrink-0 tabular-nums"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>
                  {cartItemCount > 0 ? `Keranjang (${cartItemCount})` : 'Keranjang'}
                </span>
              </button>
            )}
            {activeRoute === 'kasir' && kasirUnlocked && (
              <>
                <button
                  type="button"
                  onClick={() => setFocusStampSignal((s) => s + 1)}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-pandan px-4 text-xs sm:text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap shrink-0"
                >
                  <Stamp className="h-4 w-4" aria-hidden="true" />
                  <span>Stamp Langsung</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockStaff}
                  aria-label="Kunci layar kasir"
                  className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-canvas text-muted hover:text-ink transition-colors shrink-0"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
            {activeRoute === 'owner' && ownerUnlocked && (
              <button
                type="button"
                onClick={() =>
                  setOwnerSubTab((prev) =>
                    prev === 'pengaturan' ? 'ringkasan' : 'pengaturan'
                  )
                }
                className="inline-flex h-10 items-center gap-2 rounded-full bg-pandan px-4 text-xs sm:text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap shrink-0"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>
                  {ownerSubTab === 'pengaturan' ? 'Ke Ringkasan' : 'Pengaturan'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Area kerja: panel samping kiri khusus layar lebar saat Kasir atau Owner sudah terbuka */}
      <div className={showStaffSidebar ? 'flex flex-1 min-w-0' : 'flex-1 min-w-0 flex flex-col'}>
        {showStaffSidebar && (activeRoute === 'kasir' || activeRoute === 'owner') && (
          <StaffSidebar
            role={activeRoute}
            namaWarkop={state.pengaturan.namaWarkop}
            activeCashierName={activeCashierName}
            pendingOrderCount={pendingOrderCount}
            customerCount={state.pelanggan.length}
            ownerSubTab={ownerSubTab}
            onChangeOwnerSubTab={(tab) => {
              setOwnerSubTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSwitchRole={(role) => navigateTo(role)}
            onKasirJump={handleKasirJump}
            onLockStaff={handleLockStaff}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Konten utama */}
          <main className="flex-1 min-w-0">
            {syncNotice && (
              <div
                role="status"
                aria-live="polite"
                className={`border-b text-ink ${
                  syncNotice.kind === 'offline'
                    ? 'bg-gold-soft border-gold-line'
                    : 'bg-alert-soft border-alert/25'
                }`}
              >
                <div
                  className={`mx-auto flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 lg:px-8 py-2.5 text-xs sm:text-sm ${
                    showStaffSidebar ? 'w-full' : 'max-w-6xl'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                    {syncNotice.kind === 'offline' ? (
                      <WifiOff
                        className="h-4 w-4 shrink-0 text-aren mt-0.5 sm:mt-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-alert mt-0.5 sm:mt-0"
                        aria-hidden="true"
                      />
                    )}
                    <p className="leading-snug text-ink">
                      {syncNotice.message}
                      {pendingCount > 0 && (
                        <span className="ml-1 font-medium text-muted tabular-nums">
                          ({pendingCount} perubahan belum terkirim)
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    {syncNotice.kind !== 'payload' && (
                      <button
                        type="button"
                        onClick={() => void retrySync()}
                        disabled={isRetrying}
                        className="inline-flex items-center gap-1.5 rounded-full border border-pandan/25 bg-surface px-3 py-1.5 text-xs font-semibold text-pandan hover:bg-pandan-soft disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isRetrying ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{isRetrying ? 'Menyinkronkan...' : 'Coba Lagi'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={dismissSyncNotice}
                      aria-label="Tutup pemberitahuan sinkronisasi"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-surface/80 hover:text-ink transition-colors"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeRoute === 'customer' && (
              <CustomerView
                pengaturan={state.pengaturan}
                menuList={state.menu}
                pelangganList={state.pelanggan}
                logStamp={state.logStamp}
                cart={cart}
                cartOpen={cartOpen}
                onJumpToMenu={handleJumpToMenu}
                requestedMenuCategory={menuRequest}
                onOpenCart={() => setCartOpen(true)}
                onCloseCart={() => setCartOpen(false)}
                onUpdateQty={handleUpdateQty}
                onUpdateNote={handleUpdateNote}
                onRemoveItem={handleRemoveItem}
                onSubmitOrder={handleSubmitOrder}
                onRegisterCustomer={(nama, nomorHp) =>
                  registerWalkInCustomer(nama, nomorHp, false)
                }
                initialTable={initialTable}
              />
            )}

            {activeRoute === 'kasir' && !kasirUnlocked && (
              <StaffPinGate
                key="gate-kasir"
                role="kasir"
                namaWarkop={state.pengaturan.namaWarkop}
                expectedPin={state.pengaturan.pinKasir}
                onUnlock={handleUnlockKasir}
                onSwitchRole={(role) => navigateTo(role)}
                onBackToCustomer={() => navigateTo('customer')}
              />
            )}

            {activeRoute === 'kasir' && kasirUnlocked && (
              <KasirView
                pengaturan={state.pengaturan}
                pesananList={state.pesanan}
                pelangganList={state.pelanggan}
                menuList={state.menu}
                logStamp={state.logStamp}
                activeCashierName={activeCashierName}
                onChangeCashierName={handleChangeCashierName}
                onAttachCustomerToOrder={attachCustomerToOrder}
                onConfirmOrder={confirmOrderAndAddStamp}
                onCancelOrder={cancelOrder}
                onAdjustStamp={adjustCustomerStamp}
                onRedeemReward={redeemReward}
                onRegisterCustomer={registerWalkInCustomer}
                focusStampSignal={focusStampSignal}
                soundEnabled={soundEnabled}
                onToggleSound={handleToggleSound}
                audioBlocked={audioBlocked}
                onAudioUnlocked={handleAudioUnlocked}
                newOrderBanner={newOrderBanner}
                onDismissNewOrderBanner={() => setNewOrderBanner(null)}
              />
            )}

            {activeRoute === 'owner' && !ownerUnlocked && (
              <StaffPinGate
                key="gate-owner"
                role="owner"
                namaWarkop={state.pengaturan.namaWarkop}
                expectedPin={state.pengaturan.pinOwner}
                onUnlock={() => setOwnerUnlocked(true)}
                onSwitchRole={(role) => navigateTo(role)}
                onBackToCustomer={() => navigateTo('customer')}
              />
            )}

            {activeRoute === 'owner' && ownerUnlocked && (
              <OwnerView
                pengaturan={state.pengaturan}
                pelangganList={state.pelanggan}
                menuList={state.menu}
                pesananList={state.pesanan}
                logStamp={state.logStamp}
                baselineKunjunganHarian={state.baselineKunjunganHarian}
                seedTimestamp={state.seedTimestamp}
                activeSubTab={ownerSubTab}
                onChangeSubTab={setOwnerSubTab}
                onSaveSettings={updateSettings}
                onPatchSettings={updateSettingsPatch}
                onUpsertMenu={upsertMenuItem}
                onRestoreMenus={restoreMenuItems}
                onToggleMenuAvailability={(menuId) => {
                  toggleMenuAvailability(menuId);
                  setCart((prev) => prev.filter((c) => c.menuId !== menuId));
                }}
                onDeleteMenu={(menuId) => {
                  deleteMenuItem(menuId);
                  setCart((prev) => prev.filter((c) => c.menuId !== menuId));
                }}
                onClearOperationalData={() => {
                  clearOperationalData();
                  seenPendingIdsRef.current = new Set();
                  setNewOrderBanner(null);
                  setCart([]);
                }}
                onLockOwner={handleLockStaff}
                hideDesktopSubTabs={showStaffSidebar}
              />
            )}
          </main>

          {/* Footer cokelat terakota hangat dengan pola kafe tipis */}
          <footer className="relative overflow-hidden bg-[#431407] text-[#FFFDF9]/95 border-t border-[#7C2D12]">
            <div
              className="pointer-events-none absolute inset-0 bg-cafe-pattern-dark"
              aria-hidden="true"
            />
            <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 pb-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start sm:items-center gap-3.5">
                  <BrandLogo
                    size="md"
                    ringTone="dark"
                    alt={`Logo ${state.pengaturan.namaWarkop}`}
                  />
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-display text-base font-bold tracking-tight text-white">
                        {state.pengaturan.namaWarkop}
                      </span>
                      {state.pengaturan.tagline?.trim() && (
                        <span className="text-[11px] uppercase tracking-[0.18em] text-neutral-400">
                          {state.pengaturan.tagline}
                        </span>
                      )}
                    </div>
                    <p className="max-w-md text-neutral-300 leading-relaxed">
                      {state.pengaturan.alamatSingkat}
                      {getSafeExternalUrl(state.pengaturan.linkMaps) && (
                        <>
                          {' '}
                          <a
                            href={getSafeExternalUrl(state.pengaturan.linkMaps) ?? '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-1 inline-flex items-center gap-1 align-baseline font-medium text-white underline underline-offset-4 hover:text-neutral-300 transition-colors whitespace-nowrap"
                          >
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Google Maps</span>
                          </a>
                        </>
                      )}
                    </p>
                    {state.pengaturan.jamBuka?.trim() && (
                      <div className="flex items-start gap-1.5 text-neutral-400 leading-snug">
                        <Clock className="mt-0.5 h-3 w-3 shrink-0 text-neutral-400" aria-hidden="true" />
                        <div className="space-y-0.5">
                          {state.pengaturan.jamBuka
                            .split(/\s*(?:·|;|\n)\s*/)
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line) => (
                              <p key={line}>{line}</p>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col md:items-end gap-2.5 text-xs">
                  {activeRoute === 'customer' ? (
                    <>
                      <div className="flex flex-wrap items-center md:justify-end gap-2">
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/25 bg-[#FFFDF9]/15 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#FFFDF9]/25 hover:border-white/50 transition-colors whitespace-nowrap tabular-nums"
                        >
                          <WhatsAppIcon className="h-5 w-5" />
                          <span>{waDisplay} (WA Only)</span>
                        </a>
                        {instagramUrl ? (
                          <a
                            href={instagramUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Instagram ${state.pengaturan.namaWarkop}`}
                            className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/25 bg-[#FFFDF9]/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#FFFDF9]/25 hover:border-white/50 transition-colors whitespace-nowrap"
                          >
                            <InstagramIcon className="h-5 w-5" />
                            <span>Instagram</span>
                          </a>
                        ) : (
                          <span
                            title="Tautan Instagram dapat diatur di Pengaturan Owner"
                            aria-label="Instagram (belum ditautkan)"
                            className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-amber-200/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100/50 cursor-default whitespace-nowrap"
                          >
                            <InstagramIcon className="h-5 w-5 opacity-55" />
                            <span>Instagram</span>
                          </span>
                        )}
                        {tiktokUrl ? (
                          <a
                            href={tiktokUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`TikTok ${state.pengaturan.namaWarkop}`}
                            className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/25 bg-[#FFFDF9]/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#FFFDF9]/25 hover:border-white/50 transition-colors whitespace-nowrap"
                          >
                            <TikTokIcon className="h-5 w-5" />
                            <span>TikTok</span>
                          </a>
                        ) : (
                          <span
                            title="Tautan TikTok dapat diatur di Pengaturan Owner"
                            aria-label="TikTok (belum ditautkan)"
                            className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-amber-200/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100/50 cursor-default whitespace-nowrap"
                          >
                            <TikTokIcon className="h-5 w-5 opacity-55" />
                            <span>TikTok</span>
                          </span>
                        )}
                      </div>
                      {reviewUrl && (
                        <a
                          href={reviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-neutral-200 hover:text-white underline underline-offset-4 whitespace-nowrap transition-colors self-start md:self-end"
                        >
                          Tulis Ulasan Google
                        </a>
                      )}
                    </>
                  ) : activeRoute === 'kasir' && kasirUnlocked ? (
                    <span className="text-ivory/75 whitespace-nowrap">
                      {activeCashierName ? `Kasir: ${activeCashierName}` : 'Layar Kasir'}
                    </span>
                  ) : activeRoute === 'owner' && ownerUnlocked ? (
                    <span className="text-ivory/75 whitespace-nowrap">Dasbor Owner</span>
                  ) : (
                    <span className="text-ivory/60 whitespace-nowrap">Area Staf</span>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-3.5 border-t border-ivory/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-ivory/50">
                <span>© {new Date().getFullYear()} takeit</span>
                {activeRoute === 'customer' && (
                  <a
                    href={buildRoutePath('kasir')}
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('kasir');
                    }}
                    className="inline-flex items-center gap-1 text-ivory/45 hover:text-ivory/80 transition-colors whitespace-nowrap"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>Akses Staf</span>
                  </a>
                )}
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
