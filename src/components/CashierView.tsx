import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Image as ImageIcon,
  ImageOff,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { MenuThumbnail } from './MenuThumbnail';
import type {
  AppState,
  CartItem,
  HeldBill,
  ItemModifiers,
  MenuItem,
  PrintStation,
  SalesChannel,
  Shift,
  Transaction,
} from '../lib/types';
import {
  SALES_CHANNELS,
  calculateAvailablePortions,
  channelLabel,
  formatDateTime,
  formatRupiah,
  formatTimeOnly,
  formatThousandsInput,
  parseCurrencyInput,
  resolveEffectivePrice,
  todayIsoDate,
} from '../lib/format';
import { daysAgoIsoDate, isDateInRange } from '../lib/image';
import { ModifierModal } from './ModifierModal';
import { CheckoutModal } from './CheckoutModal';

export type CashierTab = 'pos' | 'bills' | 'shift';

interface CashierViewProps {
  state: AppState;
  activeTab: CashierTab;
  onTabChange: (tab: CashierTab) => void;
  activeShift: Shift | null;
  channel: SalesChannel;
  onChannelChange: (channel: SalesChannel) => void;
  cart: CartItem[];
  tableLabel: string;
  discount: number;
  onTableLabelChange: (val: string) => void;
  onDiscountChange: (val: number) => void;
  onAddToCart: (item: MenuItem, modifiers?: ItemModifiers, qty?: number) => void;
  onUpdateCartQty: (cartKey: string, delta: number) => void;
  onReplaceCartItem: (oldKey: string, item: MenuItem, modifiers: ItemModifiers, qty: number) => void;
  onClearCart: () => void;
  onHoldBill: (label: string, note: string) => void;
  onRecallBill: (bill: HeldBill) => void;
  onDeleteBill: (billId: string) => void;
  onCheckout: (payload: {
    tableOrQueue: string;
    discount: number;
    paymentMethod: 'cash' | 'qris' | 'transfer';
    amountPaid: number;
    staffId?: string;
    staffName?: string;
    visitorCount: number;
  }) => void;
  onOpenPrintModal: (tx: Transaction, station?: PrintStation) => void;
  onRequestVoid: (tx: Transaction, reason: string) => void;
  onAddCashMovement: (payload: {
    type: 'in' | 'out';
    amount: number;
    category: string;
    note: string;
  }) => void;
  onOpenShift: (openingCash: number, cashierName: string) => void;
  onRequestCloseShift: (payload: {
    actualCash: number;
    expectedCash: number;
    note: string;
    diffReason?: string;
  }) => void;
  toast: (msg: string) => void;
}

export function CashierView({
  state,
  activeTab,
  onTabChange,
  activeShift,
  channel,
  onChannelChange,
  cart,
  tableLabel,
  discount,
  onTableLabelChange,
  onDiscountChange,
  onAddToCart,
  onUpdateCartQty,
  onReplaceCartItem,
  onClearCart,
  onHoldBill,
  onRecallBill,
  onDeleteBill,
  onCheckout,
  onOpenPrintModal,
  onRequestVoid,
  onAddCashMovement,
  onOpenShift,
  onRequestCloseShift,
  toast,
}: CashierViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const categoryOptions = useMemo(
    () => ['Semua', ...state.categories.map((c) => c.slug)],
    [state.categories]
  );
  const [query, setQuery] = useState('');
  const [showMenuPhotos, setShowMenuPhotos] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('takeitlab_show_menu_photos_v1');
      if (saved === '0') return false;
      return true;
    } catch {
      return true;
    }
  });
  const toggleMenuPhotos = () => {
    setShowMenuPhotos((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('takeitlab_show_menu_photos_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [modModalItem, setModModalItem] = useState<{
    item: MenuItem;
    cartKey?: string;
    modifiers?: ItemModifiers;
    qty?: number;
  } | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [holdLabelInput, setHoldLabelInput] = useState('');
  const [holdNoteInput, setHoldNoteInput] = useState('');
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [billsSubTab, setBillsSubTab] = useState<'held' | 'history'>('held');
  const [histFrom, setHistFrom] = useState(daysAgoIsoDate(30));
  const [histTo, setHistTo] = useState(todayIsoDate());

  // Cash movement form — numeric inputs start EMPTY (no "0" default)
  const [cmType, setCmType] = useState<'in' | 'out'>('in');
  const [cmAmount, setCmAmount] = useState('');
  const [cmCategory, setCmCategory] = useState('Modal Tambahan');
  const [cmNote, setCmNote] = useState('');

  // Shift forms — numeric inputs start EMPTY (no "0" default)
  const [openCashStr, setOpenCashStr] = useState('');
  const [openCashierName, setOpenCashierName] = useState(state.settings.cashierName);
  const [actualCashStr, setActualCashStr] = useState('');
  const [closeDiffReason, setCloseDiffReason] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const searchRef = useRef<HTMLInputElement>(null);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.items.filter((item) => {
      if (selectedCategory !== 'Semua' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q)
      );
    });
  }, [state.items, selectedCategory, query]);

  const itemQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((c) => {
      map.set(c.itemId, (map.get(c.itemId) || 0) + c.qty);
    });
    return map;
  }, [cart]);

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.qty, 0), [cart]);
  const subtotal = useMemo(
    () => cart.reduce((s, c) => s + c.qty * c.sell_price, 0),
    [cart]
  );
  const grandTotal = Math.max(0, subtotal - discount);

  // Shift cash reconciliation (STRICT: no HPP/margin computed or shown here)
  const shiftStats = useMemo(() => {
    if (!activeShift) {
      return { cashSales: 0, nonCashSales: 0, cashIn: 0, cashOut: 0, cashRefunds: 0, expectedCash: 0 };
    }
    const shiftTxs = state.transactions.filter((tx) => tx.shiftId === activeShift.id);
    const cashSales = shiftTxs
      .filter((t) => t.paymentMethod === 'cash')
      .reduce((s, t) => s + t.total, 0);
    const cashRefunds = shiftTxs
      .filter((t) => t.paymentMethod === 'cash' && t.status === 'voided')
      .reduce((s, t) => s + t.total, 0);
    const nonCashSales = shiftTxs
      .filter((t) => t.paymentMethod !== 'cash' && t.status === 'completed')
      .reduce((s, t) => s + t.total, 0);

    const shiftMoves = state.cashMovements.filter((m) => m.shiftId === activeShift.id);
    const cashIn = shiftMoves
      .filter((m) => m.type === 'in')
      .reduce((s, m) => s + m.amount, 0);
    const cashOut = shiftMoves
      .filter((m) => m.type === 'out')
      .reduce((s, m) => s + m.amount, 0);

    const expectedCash =
      activeShift.openingCash + cashSales + cashIn - cashOut - cashRefunds;

    return { cashSales, nonCashSales, cashIn, cashOut, cashRefunds, expectedCash };
  }, [activeShift, state.transactions, state.cashMovements]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const raw = query.trim().toLowerCase();
    if (!raw) return;
    const exact = state.items.find(
      (i) => i.barcode.toLowerCase() === raw || i.sku.toLowerCase() === raw
    );
    if (exact) {
      const avail = calculateAvailablePortions(exact, state.ingredients, state.items);
      if (avail <= 0) {
        toast(`${exact.name} sedang habis.`);
        return;
      }
      onAddToCart(exact);
      setQuery('');
      toast(`+1 ${exact.name}`);
    }
  };

  const handleQuickBarcodeFocus = () => {
    searchRef.current?.focus();
    toast('Arahkan scanner barcode ke kolom cari lalu Enter.');
  };

  const renderCartBody = (isMobileSheet: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#E4E6E2] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#141715]">
            Pesanan ({cartCount})
          </h2>
          <p className="text-xs text-[#565E59]">
            {channelLabel(channel)} · {tableLabel || (channel === 'offline' ? 'Takeaway' : 'Order Online')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              aria-label="Kosongkan keranjang"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] hover:text-[#991B1B] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          {isMobileSheet && (
            <button
              type="button"
              onClick={() => setCartSheetOpen(false)}
              aria-label="Tutup keranjang"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Table / Queue input + Channel switcher (mobile sheet only; desktop uses main selector) */}
      <div className="space-y-2 border-b border-[#E4E6E2] px-4 py-2.5">
        {isMobileSheet && (
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#F2F4F1] p-0.5">
            {SALES_CHANNELS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => onChannelChange(ch.id)}
                className={`h-8 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  channel === ch.id
                    ? 'bg-white text-[#1B4332] shadow-xs'
                    : 'text-[#565E59] hover:text-[#141715]'
                }`}
              >
                {ch.short}
              </button>
            ))}
          </div>
        )}
        <input
          type="text"
          value={tableLabel}
          onChange={(e) => onTableLabelChange(e.target.value)}
          placeholder={channel === 'offline' ? 'Meja / Antrean (mis. Meja 04)' : 'Kode order online (mis. GF-102)'}
          className="h-10 w-full rounded-lg border border-[#D8DCD6] bg-[#F6F7F5] px-3 text-xs font-medium text-[#141715] outline-none focus:border-[#1B4332] focus:bg-white"
        />
      </div>

      {/* Cart items */}
      <div className="flex-1 overflow-y-auto px-4">
        {cart.length === 0 ? (
          <div className="py-12 text-center">
            <ShoppingBag className="mx-auto h-7 w-7 text-[#9CA39E]" />
            <p className="mt-2 text-xs font-medium text-[#565E59]">
              Belum ada item dipilih
            </p>
            <p className="mt-0.5 text-[11px] text-[#7A827D]">
              Ketuk menu di daftar untuk tambah cepat.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#EBEEE9]">
            {cart.map((c) => {
              const modText = [
                c.modifiers.size,
                c.modifiers.ice,
                c.modifiers.sugar,
                c.modifiers.note,
              ]
                .filter(Boolean)
                .join(' · ');
              const sourceItem = state.items.find((i) => i.id === c.itemId);
              return (
                <li key={c.cartKey} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#141715]">
                        {c.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#565E59] tabular-nums">
                        {c.promo_discount_pct && c.original_price > c.sell_price ? (
                          <>
                            <span className="line-through mr-1 opacity-70">
                              {formatRupiah(c.original_price)}
                            </span>
                            <span className="font-semibold text-[#1B4332]">
                              {formatRupiah(c.sell_price)} (-{c.promo_discount_pct}%)
                            </span>
                          </>
                        ) : (
                          formatRupiah(c.sell_price)
                        )}
                        {modText ? ` · ${modText}` : ''}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-xs font-semibold text-[#141715] tabular-nums">
                      {formatRupiah(c.sell_price * c.qty)}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        sourceItem &&
                        setModModalItem({
                          item: {
                            ...sourceItem,
                            sell_price: resolveEffectivePrice(
                              sourceItem,
                              channel,
                              state.promos
                            ).finalPrice,
                          },
                          cartKey: c.cartKey,
                          modifiers: c.modifiers,
                          qty: c.qty,
                        })
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#565E59] hover:bg-[#F2F4F1] hover:text-[#141715] cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Ubah / Catatan
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(c.cartKey, -1)}
                        aria-label={`Kurangi ${c.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8DCD6] bg-white text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                        {c.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(c.cartKey, 1)}
                        aria-label={`Tambah ${c.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8DCD6] bg-white text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Cart footer */}
      <div className="border-t border-[#E4E6E2] bg-white px-4 py-3 pb-safe">
        <div className="flex items-center justify-between text-xs text-[#565E59]">
          <span>Subtotal ({channelLabel(channel)})</span>
          <span className="font-mono tabular-nums">{formatRupiah(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="mt-1 flex items-center justify-between text-xs text-[#991B1B]">
            <span>Diskon</span>
            <span className="font-mono tabular-nums">-{formatRupiah(discount)}</span>
          </div>
        )}
        <div className="mt-1.5 flex items-center justify-between text-base font-bold text-[#141715]">
          <span>Total</span>
          <span className="font-mono tabular-nums">{formatRupiah(grandTotal)}</span>
        </div>

        <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              setHoldLabelInput(tableLabel || `Bill #${state.heldBills.length + 1}`);
              setHoldNoteInput('');
              setHoldModalOpen(true);
            }}
            className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-[#D4D8D2] bg-white px-3.5 text-xs font-semibold text-[#141715] hover:bg-[#F2F4F1] disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <PauseCircle className="h-4 w-4" />
            Hold
          </button>
          <button
            type="button"
            disabled={cart.length === 0 || !activeShift}
            onClick={() => {
              if (!activeShift) {
                toast('Buka shift terlebih dahulu sebelum transaksi.');
                return;
              }
              setCartSheetOpen(false);
              setCheckoutOpen(true);
            }}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#153527] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
          >
            {activeShift ? 'Bayar' : 'Buka Shift Dulu'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1440px]">
      {/* Sub-navigation strip inside POS workspace (Hold Bill & Riwayat) */}
      <div className="flex items-center justify-between border-b border-[#E4E6E2] bg-white px-4 py-2 lg:px-6">
        <div className="flex items-center gap-1 rounded-lg bg-[#F2F4F1] p-1">
          {(
            [
              { id: 'pos', label: 'Kasir Cepat' },
              { id: 'bills', label: `Bill & Riwayat (${state.heldBills.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`h-9 rounded-md px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'bg-white text-[#141715] shadow-xs'
                  : 'text-[#565E59] hover:text-[#141715]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2.5">
          {activeTab === 'pos' && (
            <button
              type="button"
              onClick={toggleMenuPhotos}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                showMenuPhotos
                  ? 'border-[#D1E3D8] bg-[#EBF3EE] text-[#1B4332]'
                  : 'border-[#E4E6E2] bg-[#F6F7F5] text-[#565E59]'
              }`}
              title="Tampilkan atau sembunyikan foto menu"
            >
              {showMenuPhotos ? (
                <ImageIcon className="w-3.5 h-3.5" />
              ) : (
                <ImageOff className="w-3.5 h-3.5" />
              )}
              <span>Foto Menu: {showMenuPhotos ? 'ON' : 'OFF'}</span>
            </button>
          )}
          <p className="hidden md:block text-xs text-[#565E59] tabular-nums">
            {activeShift
              ? `Shift aktif · ${activeShift.cashierName} · Mulai ${formatTimeOnly(activeShift.openedAt)}`
              : 'Shift belum dibuka'}
          </p>
        </div>
      </div>

      {/* TAB 1: POS FAST LIST */}
      {activeTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-0 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 pb-36 lg:border-r lg:border-[#E4E6E2] lg:pb-8">
            <div className="border-b border-[#E4E6E2] bg-white px-4 pt-3 pb-2.5 lg:px-6">
              {!activeShift && (
                <div className="mb-2.5 flex items-center justify-between rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                  <span>Shift belum dibuka. Buka shift untuk mulai transaksi.</span>
                  <button
                    type="button"
                    onClick={() => onTabChange('shift')}
                    className="ml-2 shrink-0 font-semibold underline cursor-pointer"
                  >
                    Buka Shift
                  </button>
                </div>
              )}

              {/* Sales Channel selector (Offline / GrabFood / GoFood / ShopeeFood) */}
              <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl bg-[#F2F4F1] p-1">
                {SALES_CHANNELS.map((ch) => {
                  const active = channel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onChannelChange(ch.id)}
                      className={`h-9 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-[#1B4332] shadow-xs'
                          : 'text-[#565E59] hover:text-[#141715]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              {/* Search + Barcode */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7A827D]" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Cari menu, SKU, atau scan barcode..."
                    className="h-11 w-full rounded-xl border border-[#D8DCD6] bg-[#F6F7F5] pr-3 pl-9 text-sm text-[#141715] outline-none transition-colors focus:border-[#1B4332] focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleQuickBarcodeFocus}
                  aria-label="Fokus scanner barcode"
                  title="Scan Barcode"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D8DCD6] bg-white text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                >
                  <ScanBarcode className="h-5 w-5" />
                </button>
              </div>

              {/* Categories */}
              <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {categoryOptions.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-9 shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1B4332] text-white'
                          : 'bg-[#F2F4F1] text-[#3F4641] hover:bg-[#E5E8E3]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fast List (Kasir Pintar style — zero bloat, NO HPP or margin) */}
            <div className="bg-white lg:mx-6 lg:mt-4 lg:overflow-hidden lg:rounded-xl lg:border lg:border-[#E4E6E2]">
              {filteredItems.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-[#141715]">Menu tidak ditemukan</p>
                  <p className="mt-1 text-xs text-[#565E59]">
                    Coba kata kunci atau kategori lain.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#EBEEE9]">
                  {filteredItems.map((item) => {
                    const available = calculateAvailablePortions(
                      item,
                      state.ingredients,
                      state.items
                    );
                    const outOfStock = available <= 0;
                    const inCart = itemQtyMap.get(item.id) || 0;
                    const eff = resolveEffectivePrice(item, channel, state.promos);
                    const hasPromo = Boolean(eff.promo && eff.finalPrice < eff.basePrice);
                    return (
                      <li
                        key={item.id}
                        className={`flex items-center gap-2 px-4 py-2.5 transition-colors ${
                          inCart > 0 ? 'bg-[#F3F8F5]' : 'hover:bg-[#FAFBFA]'
                        } ${outOfStock ? 'opacity-55' : ''}`}
                      >
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => {
                            onAddToCart(item);
                            toast(`+1 ${item.name}`);
                          }}
                          className="flex min-h-[46px] min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed cursor-pointer"
                        >
                          {showMenuPhotos ? (
                            <MenuThumbnail
                              name={item.name}
                              category={item.category}
                              stockType={item.stock_type}
                              imageUrl={item.imageUrl}
                              size="md"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF0EC] font-mono text-[10px] font-semibold text-[#3F4641]">
                              {item.stock_type === 'bundle'
                                ? 'BND'
                                : item.category.slice(0, 3).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#141715]">
                              {item.name}
                              {hasPromo && (
                                <span className="ml-1.5 inline-block rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-bold text-[#991B1B]">
                                  -{eff.discountPct}%
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#565E59] tabular-nums">
                              {item.sku} · {item.stock_type === 'bundle' ? 'Paket' : item.station === 'bar' ? 'Bar' : 'Dapur'} ·{' '}
                              {outOfStock
                                ? 'Habis'
                                : `Sisa ${available} ${item.unit}`}
                              {item.stock_type === 'recipe' && item.batch_stock > 0
                                ? ` (${item.batch_stock} siap)`
                                : ''}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            {hasPromo && (
                              <p className="font-mono text-[11px] text-[#7A827D] line-through tabular-nums">
                                {formatRupiah(eff.basePrice)}
                              </p>
                            )}
                            <p className="font-mono text-sm font-semibold text-[#141715] tabular-nums">
                              {formatRupiah(eff.finalPrice)}
                            </p>
                            {channel !== 'offline' ? (
                              <p className="mt-0.5 text-[10px] text-[#565E59] tabular-nums">
                                {inCart > 0 ? `${inCart} di order` : channelLabel(channel)}
                              </p>
                            ) : (
                              inCart > 0 && (
                                <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#1B4332] tabular-nums">
                                  {inCart} di order
                                </p>
                              )
                            )}
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() =>
                            setModModalItem({
                              item: { ...item, sell_price: eff.finalPrice },
                              qty: 1,
                            })
                          }
                          aria-label={`Atur varian ${item.name}`}
                          title="Varian & Catatan"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E4E6E2] bg-white text-[#565E59] hover:bg-[#F2F4F1] hover:text-[#141715] disabled:opacity-40 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Right: Desktop persistent cart */}
          <aside className="hidden bg-white lg:sticky lg:top-[53px] lg:flex lg:h-[calc(100vh-105px)] lg:flex-col">
            {renderCartBody(false)}
          </aside>

          {/* Mobile floating cart CTA */}
          {cart.length > 0 && (
            <div className="fixed right-3 bottom-4 left-3 z-30 lg:hidden">
              <button
                type="button"
                onClick={() => setCartSheetOpen(true)}
                className="flex h-12 w-full items-center justify-between rounded-xl bg-[#1B4332] px-4 text-white shadow-lg shadow-[#1B4332]/20 active:scale-[0.99] transition-transform cursor-pointer"
              >
                <span className="text-xs font-semibold tabular-nums">
                  {cartCount} item · {channelLabel(channel)}
                </span>
                <span className="font-mono text-sm font-bold tabular-nums">
                  {formatRupiah(grandTotal)}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HELD BILLS & TRANSACTION HISTORY */}
      {activeTab === 'bills' && (
        <div className="mx-auto max-w-4xl px-4 pt-4 pb-24 lg:px-6 lg:pb-10">
          <div className="flex items-center gap-1 rounded-xl bg-[#E9ECE7] p-1">
            <button
              type="button"
              onClick={() => setBillsSubTab('held')}
              className={`h-10 flex-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                billsSubTab === 'held'
                  ? 'bg-white text-[#141715] shadow-xs'
                  : 'text-[#565E59] hover:text-[#141715]'
              }`}
            >
              Hold Bill ({state.heldBills.length})
            </button>
            <button
              type="button"
              onClick={() => setBillsSubTab('history')}
              className={`h-10 flex-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                billsSubTab === 'history'
                  ? 'bg-white text-[#141715] shadow-xs'
                  : 'text-[#565E59] hover:text-[#141715]'
              }`}
            >
              Riwayat Transaksi ({state.transactions.length})
            </button>
          </div>

          {billsSubTab === 'held' ? (
            <div className="mt-4 overflow-hidden rounded-xl border border-[#E4E6E2] bg-white">
              {state.heldBills.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <Clock className="mx-auto h-7 w-7 text-[#9CA39E]" />
                  <p className="mt-2 text-sm font-medium text-[#141715]">
                    Tidak ada pending order
                  </p>
                  <p className="mt-0.5 text-xs text-[#565E59]">
                    Gunakan tombol Hold di keranjang untuk menahan pesanan sementara.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#EBEEE9]">
                  {state.heldBills.map((bill) => {
                    const total = Math.max(
                      0,
                      bill.items.reduce((s, i) => s + i.qty * i.sell_price, 0) - bill.discount
                    );
                    const qtyTotal = bill.items.reduce((s, i) => s + i.qty, 0);
                    return (
                      <li key={bill.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141715]">
                              {bill.label}
                            </p>
                            <p className="mt-0.5 text-xs text-[#565E59] tabular-nums">
                              {channelLabel(bill.channel)} · {qtyTotal} item ·{' '}
                              {formatDateTime(bill.createdAt)} · {bill.createdBy}
                            </p>
                            {bill.note && (
                              <p className="mt-1 text-xs text-[#3F4641]">{bill.note}</p>
                            )}
                          </div>
                          <p className="shrink-0 font-mono text-sm font-bold text-[#141715] tabular-nums">
                            {formatRupiah(total)}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onRecallBill(bill);
                              onTabChange('pos');
                            }}
                            className="h-10 flex-1 rounded-lg bg-[#1B4332] text-xs font-semibold text-white hover:bg-[#153527] cursor-pointer"
                          >
                            Lanjutkan Order
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBill(bill.id)}
                            aria-label={`Hapus hold bill ${bill.label}`}
                            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E6E2] text-[#565E59] hover:bg-[#FEF2F2] hover:text-[#991B1B] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E4E6E2] bg-white px-3 py-2.5 text-xs">
                <span className="font-semibold text-[#565E59]">Filter Tanggal:</span>
                <input
                  type="date"
                  value={histFrom}
                  onChange={(e) => setHistFrom(e.target.value)}
                  className="h-9 rounded-lg border border-[#D8DCD6] px-2.5 text-xs outline-none"
                />
                <span className="text-[#565E59]">s/d</span>
                <input
                  type="date"
                  value={histTo}
                  onChange={(e) => setHistTo(e.target.value)}
                  className="h-9 rounded-lg border border-[#D8DCD6] px-2.5 text-xs outline-none"
                />
              </div>
              <div className="overflow-hidden rounded-xl border border-[#E4E6E2] bg-white">
                {(() => {
                  const filteredTxs = state.transactions.filter((tx) =>
                    isDateInRange(tx.createdAt, histFrom, histTo)
                  );
                  if (filteredTxs.length === 0) {
                    return (
                      <div className="px-4 py-12 text-center text-xs text-[#565E59]">
                        Tidak ada transaksi pada rentang tanggal ini.
                      </div>
                    );
                  }
                  return (
                <ul className="divide-y divide-[#EBEEE9]">
                  {filteredTxs.map((tx) => {
                    const hasKitchen = tx.items.some(
                      (i) =>
                        i.station === 'kitchen' ||
                        (i.stock_type === 'bundle' && (i.bundle_deductions?.length || 0) > 0)
                    );
                    const hasBar = tx.items.some(
                      (i) =>
                        i.station === 'bar' ||
                        (i.stock_type === 'bundle' && (i.bundle_deductions?.length || 0) > 0)
                    );
                    return (
                      <li key={tx.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141715] tabular-nums">
                              {tx.orderNo} · {tx.tableOrQueue}
                            </p>
                            <p className="mt-0.5 text-xs text-[#565E59] tabular-nums">
                              {channelLabel(tx.channel)} · {formatDateTime(tx.createdAt)} ·{' '}
                              {tx.paymentMethod.toUpperCase()} ·{' '}
                              {tx.status === 'voided' ? 'Void / Refund' : 'Selesai'}
                              {tx.staffName ? ` · Petugas: ${tx.staffName}` : ''}
                            </p>
                            {tx.voidReason && (
                              <p className="mt-1 text-xs font-medium text-[#991B1B]">
                                Alasan void: {tx.voidReason}
                              </p>
                            )}
                          </div>
                          <p
                            className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                              tx.status === 'voided'
                                ? 'text-[#991B1B] line-through'
                                : 'text-[#141715]'
                            }`}
                          >
                            {formatRupiah(tx.total)}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenPrintModal(tx, 'customer')}
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D8DCD6] bg-white px-2.5 text-[11px] font-medium text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Kasir
                          </button>
                          {hasKitchen && (
                            <button
                              type="button"
                              onClick={() => onOpenPrintModal(tx, 'kitchen')}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D8DCD6] bg-white px-2.5 text-[11px] font-medium text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Dapur
                            </button>
                          )}
                          {hasBar && (
                            <button
                              type="button"
                              onClick={() => onOpenPrintModal(tx, 'bar')}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D8DCD6] bg-white px-2.5 text-[11px] font-medium text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Bar
                            </button>
                          )}
                          {tx.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(tx);
                                setVoidReason('');
                              }}
                              className="ml-auto inline-flex h-9 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Void
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CASH DRAWER & SHIFT */}
      {activeTab === 'shift' && (
        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 px-4 pt-4 pb-24 lg:grid-cols-2 lg:px-6 lg:pb-10">
          <section className="rounded-xl border border-[#E4E6E2] bg-white p-4">
            <h2 className="text-base font-semibold text-[#141715]">
              {activeShift ? 'Rekonsiliasi & Tutup Shift' : 'Buka Shift Baru'}
            </h2>
            {!activeShift ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="open-cashier"
                    className="mb-1 block text-xs font-medium text-[#565E59]"
                  >
                    Nama Kasir
                  </label>
                  <input
                    id="open-cashier"
                    type="text"
                    list="cashier-staff-options"
                    value={openCashierName}
                    onChange={(e) => setOpenCashierName(e.target.value)}
                    placeholder="Nama kasir"
                    className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 text-sm outline-none focus:border-[#1B4332]"
                  />
                  <datalist id="cashier-staff-options">
                    {state.staff
                      .filter((s) => s.active)
                      .map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                  </datalist>
                </div>
                <div>
                  <label
                    htmlFor="open-cash"
                    className="mb-1 block text-xs font-medium text-[#565E59]"
                  >
                    Modal Awal Laci Kas (Rp)
                  </label>
                  <input
                    id="open-cash"
                    type="text"
                    inputMode="numeric"
                    value={openCashStr}
                    placeholder="0"
                    onChange={(e) => setOpenCashStr(formatThousandsInput(e.target.value))}
                    className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 font-mono text-sm tabular-nums outline-none focus:border-[#1B4332]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenShift(
                      parseCurrencyInput(openCashStr),
                      openCashierName.trim() || state.settings.cashierName
                    );
                    setOpenCashStr('');
                  }}
                  className="h-12 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white hover:bg-[#153527] cursor-pointer"
                >
                  Buka Shift
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-xs text-[#565E59] tabular-nums">
                  Kasir {activeShift.cashierName} · Dibuka {formatDateTime(activeShift.openedAt)}
                </p>

                <dl className="divide-y divide-[#EBEEE9] rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] px-3.5 text-xs">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#565E59]">Modal awal</dt>
                    <dd className="font-mono font-medium tabular-nums">
                      {formatRupiah(activeShift.openingCash)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#565E59]">Penjualan tunai</dt>
                    <dd className="font-mono font-medium tabular-nums">
                      +{formatRupiah(shiftStats.cashSales)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#565E59]">Kas masuk</dt>
                    <dd className="font-mono font-medium text-[#166534] tabular-nums">
                      +{formatRupiah(shiftStats.cashIn)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#565E59]">Kas keluar</dt>
                    <dd className="font-mono font-medium text-[#991B1B] tabular-nums">
                      -{formatRupiah(shiftStats.cashOut)}
                    </dd>
                  </div>
                  {shiftStats.cashRefunds > 0 && (
                    <div className="flex justify-between py-2.5">
                      <dt className="text-[#565E59]">Void/refund tunai</dt>
                      <dd className="font-mono font-medium text-[#991B1B] tabular-nums">
                        -{formatRupiah(shiftStats.cashRefunds)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between py-2.5 text-sm font-bold text-[#141715]">
                    <dt>Ekspektasi Kas Laci</dt>
                    <dd className="font-mono tabular-nums">
                      {formatRupiah(shiftStats.expectedCash)}
                    </dd>
                  </div>
                </dl>

                <p className="text-[11px] text-[#565E59] tabular-nums">
                  Non-tunai (QRIS/Transfer) shift ini: {formatRupiah(shiftStats.nonCashSales)}
                </p>

                <div>
                  <label
                    htmlFor="actual-cash"
                    className="mb-1 block text-xs font-medium text-[#565E59]"
                  >
                    Kas Fisik Aktual (Rp)
                  </label>
                  <input
                    id="actual-cash"
                    type="text"
                    inputMode="numeric"
                    value={actualCashStr}
                    onChange={(e) => setActualCashStr(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 font-mono text-sm font-semibold tabular-nums outline-none focus:border-[#1B4332]"
                  />
                </div>

                {actualCashStr !== '' && (() => {
                  const diff = parseCurrencyInput(actualCashStr) - shiftStats.expectedCash;
                  return (
                    <>
                      <div className="flex items-center justify-between rounded-lg bg-[#F6F7F5] px-3 py-2 text-xs">
                        <span className="text-[#565E59]">Selisih Kas</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            diff === 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                          }`}
                        >
                          {formatRupiah(diff)}
                        </span>
                      </div>
                      {diff !== 0 && (
                        <div>
                          <label
                            htmlFor="close-diff-reason"
                            className="mb-1 block text-xs font-semibold text-[#991B1B]"
                          >
                            Alasan Selisih Kas (Wajib)
                          </label>
                          <textarea
                            id="close-diff-reason"
                            rows={2}
                            value={closeDiffReason}
                            onChange={(e) => setCloseDiffReason(e.target.value)}
                            placeholder="Jelaskan alasan selisih untuk review Owner"
                            className="w-full rounded-xl border border-[#FCA5A5] bg-white p-2.5 text-xs outline-none"
                          />
                          <p className="mt-1 text-[11px] text-[#991B1B]">
                            Shift akan ditandai SELISIH / PERLU REVIEW untuk Owner.
                          </p>
                        </div>
                      )}
                    </>
                  );
                })()}

                <input
                  type="text"
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="Catatan tutup shift (opsional)"
                  className="h-10 w-full rounded-xl border border-[#D8DCD6] px-3 text-xs outline-none focus:border-[#1B4332]"
                />

                <button
                  type="button"
                  disabled={
                    actualCashStr === '' ||
                    (parseCurrencyInput(actualCashStr) - shiftStats.expectedCash !== 0 &&
                      !closeDiffReason.trim())
                  }
                  onClick={() => {
                    const actual = parseCurrencyInput(actualCashStr);
                    const diff = actual - shiftStats.expectedCash;
                    onRequestCloseShift({
                      actualCash: actual,
                      expectedCash: shiftStats.expectedCash,
                      note: closeNote.trim(),
                      diffReason: diff !== 0 ? closeDiffReason.trim() : undefined,
                    });
                    setActualCashStr('');
                    setCloseDiffReason('');
                    setCloseNote('');
                  }}
                  className="h-12 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white hover:bg-[#153527] disabled:opacity-45 cursor-pointer"
                >
                  Tutup Shift
                </button>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#E4E6E2] bg-white p-4">
            <h2 className="text-base font-semibold text-[#141715]">
              Kas Masuk / Keluar (Laci)
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F2F4F1] p-1">
              <button
                type="button"
                onClick={() => {
                  setCmType('in');
                  setCmCategory('Modal Tambahan');
                }}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  cmType === 'in'
                    ? 'bg-white text-[#166534] shadow-xs'
                    : 'text-[#565E59]'
                }`}
              >
                <ArrowDownLeft className="h-3.5 w-3.5" />
                Kas Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setCmType('out');
                  setCmCategory('Belanja Operasional');
                }}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  cmType === 'out'
                    ? 'bg-white text-[#991B1B] shadow-xs'
                    : 'text-[#565E59]'
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Kas Keluar
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={cmAmount}
                onChange={(e) => setCmAmount(formatThousandsInput(e.target.value))}
                placeholder="Nominal (Rp) — 0"
                className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 font-mono text-sm tabular-nums outline-none focus:border-[#1B4332]"
              />
              <input
                type="text"
                value={cmCategory}
                onChange={(e) => setCmCategory(e.target.value)}
                placeholder="Kategori (mis. Belanja Es Batu)"
                className="h-10 w-full rounded-xl border border-[#D8DCD6] px-3 text-xs outline-none focus:border-[#1B4332]"
              />
              <input
                type="text"
                value={cmNote}
                onChange={(e) => setCmNote(e.target.value)}
                placeholder="Keterangan singkat"
                className="h-10 w-full rounded-xl border border-[#D8DCD6] px-3 text-xs outline-none focus:border-[#1B4332]"
              />
              <button
                type="button"
                disabled={!activeShift || parseCurrencyInput(cmAmount) <= 0}
                onClick={() => {
                  onAddCashMovement({
                    type: cmType,
                    amount: parseCurrencyInput(cmAmount),
                    category: cmCategory.trim() || (cmType === 'in' ? 'Kas Masuk' : 'Kas Keluar'),
                    note: cmNote.trim(),
                  });
                  setCmAmount('');
                  setCmNote('');
                }}
                className="h-11 w-full rounded-xl bg-[#1B4332] text-xs font-semibold text-white hover:bg-[#153527] disabled:opacity-45 cursor-pointer"
              >
                Catat ke Laci Kas
              </button>
            </div>

            <div className="mt-5 border-t border-[#E4E6E2] pt-3">
              <h3 className="text-xs font-semibold text-[#565E59]">Riwayat Kas Shift Ini</h3>
              {state.cashMovements.filter((m) => !activeShift || m.shiftId === activeShift.id)
                .length === 0 ? (
                <p className="mt-3 text-xs text-[#7A827D]">Belum ada mutasi kas.</p>
              ) : (
                <ul className="mt-2 divide-y divide-[#EBEEE9]">
                  {state.cashMovements
                    .filter((m) => !activeShift || m.shiftId === activeShift.id)
                    .map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#141715]">
                            {m.category}
                            {m.note ? ` · ${m.note}` : ''}
                          </p>
                          <p className="text-[11px] text-[#7A827D] tabular-nums">
                            {formatTimeOnly(m.createdAt)} · {m.actor}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono font-semibold tabular-nums ${
                            m.type === 'in' ? 'text-[#166534]' : 'text-[#991B1B]'
                          }`}
                        >
                          {m.type === 'in' ? '+' : '-'}
                          {formatRupiah(m.amount)}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Mobile Cart Bottom Sheet */}
      {cartSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[88vh] w-full flex-col rounded-t-2xl bg-white">
            <div className="mx-auto my-2 h-1.5 w-10 rounded-full bg-[#D0D5CE]" />
            {renderCartBody(true)}
          </div>
        </div>
      )}

      {/* Modifier Modal */}
      <ModifierModal
        open={Boolean(modModalItem)}
        item={modModalItem?.item || null}
        initialModifiers={modModalItem?.modifiers}
        initialQty={modModalItem?.qty || 1}
        confirmLabel={modModalItem?.cartKey ? 'Simpan Perubahan' : 'Tambah ke Pesanan'}
        onClose={() => setModModalItem(null)}
        onConfirm={(modifiers, qty) => {
          if (!modModalItem) return;
          if (modModalItem.cartKey) {
            onReplaceCartItem(modModalItem.cartKey, modModalItem.item, modifiers, qty);
          } else {
            onAddToCart(modModalItem.item, modifiers, qty);
            toast(`+${qty} ${modModalItem.item.name}`);
          }
          setModModalItem(null);
        }}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        open={checkoutOpen}
        channel={channel}
        cart={cart}
        allItems={state.items}
        subtotal={subtotal}
        initialDiscount={discount}
        initialTable={tableLabel}
        taxEnabled={state.settings.taxEnabled}
        taxName={state.settings.taxName}
        taxRatePct={state.settings.taxRatePct}
        taxInclusive={state.settings.taxInclusive}
        staffList={state.staff}
        defaultStaffId={
          state.staff.find(
            (s) => s.name === (activeShift?.cashierName || state.settings.cashierName)
          )?.id
        }
        onClose={() => setCheckoutOpen(false)}
        onConfirm={(payload) => {
          onDiscountChange(payload.discount);
          onTableLabelChange(payload.tableOrQueue);
          onCheckout(payload);
          setCheckoutOpen(false);
        }}
      />

      {/* Hold Bill Modal */}
      {holdModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-t-2xl bg-white p-5 pb-safe sm:rounded-2xl">
            <h3 className="text-base font-semibold text-[#141715]">Tahan Bill (Pending Order)</h3>
            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                value={holdLabelInput}
                onChange={(e) => setHoldLabelInput(e.target.value)}
                placeholder="Nama meja / antrean"
                className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 text-sm outline-none focus:border-[#1B4332]"
              />
              <input
                type="text"
                value={holdNoteInput}
                onChange={(e) => setHoldNoteInput(e.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="h-11 w-full rounded-xl border border-[#D8DCD6] px-3 text-sm outline-none focus:border-[#1B4332]"
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setHoldModalOpen(false)}
                className="h-11 rounded-xl border border-[#D8DCD6] text-xs font-semibold text-[#141715] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onHoldBill(
                    holdLabelInput.trim() || `Bill #${state.heldBills.length + 1}`,
                    holdNoteInput.trim()
                  );
                  setHoldModalOpen(false);
                }}
                className="h-11 rounded-xl bg-[#1B4332] text-xs font-semibold text-white cursor-pointer"
              >
                Simpan Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void / Refund reason modal -> always escalates to Owner PIN */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-t-2xl bg-white p-5 pb-safe sm:rounded-2xl">
            <h3 className="text-base font-semibold text-[#141715]">
              Void / Refund {voidTarget.orderNo}
            </h3>
            <p className="mt-1 text-xs text-[#565E59] tabular-nums">
              Total {formatRupiah(voidTarget.total)} · Stok akan dikembalikan otomatis setelah PIN Owner terverifikasi.
            </p>
            <input
              type="text"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Alasan void (wajib, mis. salah input)"
              className="mt-3 h-11 w-full rounded-xl border border-[#D8DCD6] px-3 text-sm outline-none focus:border-[#991B1B]"
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="h-11 rounded-xl border border-[#D8DCD6] text-xs font-semibold text-[#141715] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!voidReason.trim()}
                onClick={() => {
                  const target = voidTarget;
                  const reason = voidReason.trim();
                  setVoidTarget(null);
                  setVoidReason('');
                  onRequestVoid(target, reason);
                }}
                className="h-11 rounded-xl bg-[#991B1B] text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
              >
                Lanjut PIN Owner
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
