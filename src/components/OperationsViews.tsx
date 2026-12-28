import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Camera,
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Palette,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  AppState,
  CostMethod,
  OutletSettings,
  PaperWidth,
  PrintMethod,
  PrintStation,
  ReimbursementMethod,
  SidebarRoute,
  UserMode,
} from '../lib/types';
import {
  formatDateTime,
  formatRupiah,
  formatThousandsInput,
  parseCurrencyInput,
  parseNumericInput,
  todayIsoDate,
} from '../lib/format';
import {
  calculatePurchasePreview,
  getDefaultConversionFactor,
  getPurchaseUnitOptions,
} from '../lib/stock';
import { compressImageFile, daysAgoIsoDate, isDateInRange } from '../lib/image';
import { buildTestTicket } from '../lib/printer';
import { PWAInstallButton } from './PWAInstallButton';

interface OperationsViewsProps {
  route: Extract<SidebarRoute, 'purchases' | 'finance' | 'shift' | 'settings'>;
  state: AppState;
  mode: UserMode;
  pendingSyncCount: number;
  onAddPurchase: (payload: {
    supplierName: string;
    targetType: 'ingredient' | 'finished';
    targetId: string;
    qty: number;
    inputUnit?: string;
    conversionFactor?: number;
    unitPrice: number;
    costMethod?: CostMethod;
    receiptImage?: string;
    staffName?: string;
    note: string;
    recordFinance: boolean;
    includeInCashDrawer: boolean;
  }) => void;
  onAddFinanceEntry: (payload: {
    type: 'income' | 'expense';
    amount: number;
    category: string;
    note: string;
    receiptImage?: string;
    staffName?: string;
    includeInCashDrawer: boolean;
  }) => void;
  onOpenShift: (cashierName: string, openingCash: number) => void;
  onRequestCloseShift: (actualCash: number, note: string, diffReason?: string) => void;
  onMarkShiftReviewed: (shiftId: string) => void;
  onRecordShiftReimbursement: (payload: {
    shiftId: string;
    amount: number;
    method: ReimbursementMethod;
    note?: string;
    markReviewed?: boolean;
  }) => void;
  onUpdateSettings: (patch: Partial<OutletSettings>) => void;
  onRecordPrinterTest: (station: PrintStation) => void;
  onChangePin: (oldPin: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncOfflineQueue: () => Promise<number>;
  onClearDemoCodes: () => void;
  onRestoreDemoCodes: () => void;
  onResetOperationalData: (options: {
    resetIngredientStock: boolean;
    stockResetTarget: 'zero' | 'initial';
  }) => void;
}

const STATION_META: { id: PrintStation; title: string; desc: string }[] = [
  {
    id: 'customer',
    title: 'Printer Kasir / Customer',
    desc: 'Tercetak harga, diskon promo, pajak, total, bayar & kembali.',
  },
  {
    id: 'kitchen',
    title: 'Printer Dapur',
    desc: 'Tanpa harga. Hanya menu makanan, qty, catatan & meja.',
  },
  {
    id: 'bar',
    title: 'Printer Bar',
    desc: 'Tanpa harga. Khusus minuman, ukuran/es/gula & catatan.',
  },
];

const ACCENT_PRESETS = [
  { label: 'Pine', color: '#1B4332' },
  { label: 'Espresso', color: '#5C3A21' },
  { label: 'Navy', color: '#1E3A5F' },
  { label: 'Crimson', color: '#7F1D1D' },
  { label: 'Teal', color: '#0F766E' },
  { label: 'Slate', color: '#334155' },
];

const BG_PRESETS = [
  { label: 'Bersih', color: '#F6F7F5' },
  { label: 'Hangat', color: '#FAF8F5' },
  { label: 'Sejuk', color: '#F1F5F9' },
  { label: 'Putih', color: '#FFFFFF' },
];

const REIMB_METHOD_LABELS: Record<ReimbursementMethod, string> = {
  tunai: 'Tunai',
  transfer: 'Transfer',
  potong_gaji: 'Potong Gaji',
  lainnya: 'Lainnya',
};

export const OperationsViews: React.FC<OperationsViewsProps> = ({
  route,
  state,
  mode,
  pendingSyncCount,
  onAddPurchase,
  onAddFinanceEntry,
  onOpenShift,
  onRequestCloseShift,
  onMarkShiftReviewed,
  onRecordShiftReimbursement,
  onUpdateSettings,
  onRecordPrinterTest,
  onChangePin,
  onSyncOfflineQueue,
  onClearDemoCodes,
  onRestoreDemoCodes,
  onResetOperationalData,
}) => {
  const [toast, setToast] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  // Date range filters for histories
  const [purFrom, setPurFrom] = useState(daysAgoIsoDate(30));
  const [purTo, setPurTo] = useState(todayIsoDate());
  const [finFrom, setFinFrom] = useState(daysAgoIsoDate(30));
  const [finTo, setFinTo] = useState(todayIsoDate());

  // Purchases state
  const [supplierName, setSupplierName] = useState('');
  const [purType, setPurType] = useState<'ingredient' | 'finished'>('ingredient');
  const [purTargetId, setPurTargetId] = useState(state.ingredients[0]?.id || '');
  const [purQty, setPurQty] = useState('');
  const [purUnit, setPurUnit] = useState(state.ingredients[0]?.unit || 'g');
  const [purConv, setPurConv] = useState('1');
  const [purUnitPrice, setPurUnitPrice] = useState('');
  const [purCostMethod, setPurCostMethod] = useState<CostMethod>(state.settings.costMethod);
  const [purStaff, setPurStaff] = useState(state.settings.cashierName || '');
  const [purReceipt, setPurReceipt] = useState<string | undefined>(undefined);
  const [purNote, setPurNote] = useState('');
  const [purRecordFinance, setPurRecordFinance] = useState(true);
  const [purCashDrawer, setPurCashDrawer] = useState(false);

  // Finance state
  const [finType, setFinType] = useState<'income' | 'expense'>('expense');
  const [finAmount, setFinAmount] = useState('');
  const [finCategory, setFinCategory] = useState('Operasional');
  const [finStaff, setFinStaff] = useState(state.settings.cashierName || '');
  const [finReceipt, setFinReceipt] = useState<string | undefined>(undefined);
  const [finNote, setFinNote] = useState('');
  const [finCashDrawer, setFinCashDrawer] = useState(true);

  // Shift state
  const [openCashier, setOpenCashier] = useState(state.settings.cashierName || 'Kasir');
  const [openCashInput, setOpenCashInput] = useState('');
  const [closeCashInput, setCloseCashInput] = useState('');
  const [closeDiffReason, setCloseDiffReason] = useState('');
  const [closeNote, setCloseNote] = useState('');

  // Settings state
  const [outletName, setOutletName] = useState(state.settings.outletName);
  const [outletAddress, setOutletAddress] = useState(state.settings.outletAddress);
  const [outletPhone, setOutletPhone] = useState(state.settings.outletPhone);
  const [receiptFooter, setReceiptFooter] = useState(state.settings.receiptFooter);
  const [targetMarginInput, setTargetMarginInput] = useState('');
  const [shiftTolInput, setShiftTolInput] = useState('');
  const [taxNameInput, setTaxNameInput] = useState(state.settings.taxName || 'PB1');
  const [taxRateInput, setTaxRateInput] = useState('');

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Operational reset double-confirmation modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetIngredientStock, setResetIngredientStock] = useState(false);
  const [stockResetTarget, setStockResetTarget] = useState<'zero' | 'initial'>('zero');

  // Shift cashier reimbursement modal state (Owner only)
  const [reimbShiftId, setReimbShiftId] = useState<string | null>(null);
  const [reimbAmountInput, setReimbAmountInput] = useState('');
  const [reimbMethod, setReimbMethod] = useState<ReimbursementMethod>('tunai');
  const [reimbNote, setReimbNote] = useState('');
  const [reimbMarkReviewed, setReimbMarkReviewed] = useState(false);
  const activeReimbShift = useMemo(
    () => (reimbShiftId ? state.shifts.find((sh) => sh.id === reimbShiftId) || null : null),
    [reimbShiftId, state.shifts]
  );

  const activeShift = state.shifts.find((s) => s.status === 'open') || null;
  const activeStaffNames = state.staff.filter((s) => s.active).map((s) => s.name);

  const shiftStats = useMemo(() => {
    if (!activeShift) {
      return { cashSales: 0, cashVoided: 0, cashIn: 0, cashOut: 0, expectedCash: 0 };
    }
    const cashSales = state.transactions
      .filter(
        (t) =>
          t.shiftId === activeShift.id &&
          t.paymentMethod === 'cash' &&
          t.status === 'completed'
      )
      .reduce((sum, t) => sum + t.total, 0);
    const cashVoided = state.transactions
      .filter(
        (t) =>
          t.shiftId === activeShift.id &&
          t.paymentMethod === 'cash' &&
          t.status === 'voided'
      )
      .reduce((sum, t) => sum + t.total, 0);
    const cashIn = state.cashMovements
      .filter((m) => m.shiftId === activeShift.id && m.type === 'in')
      .reduce((sum, m) => sum + m.amount, 0);
    const cashOut = state.cashMovements
      .filter((m) => m.shiftId === activeShift.id && m.type === 'out')
      .reduce((sum, m) => sum + m.amount, 0);
    return {
      cashSales,
      cashVoided,
      cashIn,
      cashOut,
      expectedCash: activeShift.openingCash + cashSales + cashIn - cashOut,
    };
  }, [activeShift, state.transactions, state.cashMovements]);

  const finishedItems = state.items.filter((i) => i.stock_type === 'finished');
  const purTargetList = purType === 'ingredient' ? state.ingredients : finishedItems;
  const selectedPurTarget = purTargetList.find((x) => x.id === purTargetId) || purTargetList[0];

  const filteredPurchases = useMemo(
    () => state.supplierPurchases.filter((p) => isDateInRange(p.createdAt, purFrom, purTo)),
    [state.supplierPurchases, purFrom, purTo]
  );

  const filteredFinance = useMemo(
    () => state.financeEntries.filter((f) => isDateInRange(f.createdAt, finFrom, finTo)),
    [state.financeEntries, finFrom, finTo]
  );

  const totalIncome = filteredFinance
    .filter((e) => e.type === 'income')
    .reduce((s, e) => s + e.amount, 0);
  const totalExpense = filteredFinance
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + e.amount, 0);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    cb: (dataUrl: string) => void,
    preserveAlpha = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, {
        maxDim: preserveAlpha ? 320 : 900,
        quality: preserveAlpha ? 0.85 : 0.72,
        preserveAlpha,
      });
      cb(url);
    } catch {
      flash('Gagal memproses file gambar.');
    }
  };

  const handleTestPrint = (station: PrintStation) => {
    const ticket = buildTestTicket(station, state.settings);
    onRecordPrinterTest(station);
    if (ticket.method === 'rawbt') {
      const a = document.createElement('a');
      a.href = ticket.rawbtUrl;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      flash(`Test print RawBT dikirim ke ${ticket.label}.`);
    } else {
      flash(`Printer ${ticket.label} siap (metode Browser Print).`);
    }
  };

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-5xl mx-auto pb-16">
      {toast && (
        <div className="fixed top-4 right-4 z-[80] bg-accent text-white px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* ================ PEMBELIAN SUPPLIER ================ */}
      {route === 'purchases' && (
        <>
          <div>
            <h1 className="text-[20px] font-bold text-[#141715]">Pembelian Supplier</h1>
            <p className="text-[13px] text-[#565E59]">
              Bandingkan harga lama dan harga baru; HPP otomatis menyesuaikan ({state.settings.costMethod === 'latest' ? 'Harga Baru' : 'Moving Average'}).
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedPurTarget) return;
              const qty = parseNumericInput(purQty);
              const unitPrice = parseCurrencyInput(purUnitPrice);
              if (!supplierName.trim() || qty <= 0 || unitPrice <= 0) return;
              const activePurUnit = purUnit || selectedPurTarget.unit;
              const convFactor =
                parseNumericInput(purConv) ||
                getDefaultConversionFactor(activePurUnit, selectedPurTarget.unit);
              onAddPurchase({
                supplierName: supplierName.trim(),
                targetType: purType,
                targetId: selectedPurTarget.id,
                qty,
                inputUnit: activePurUnit,
                conversionFactor: convFactor,
                unitPrice,
                costMethod: purCostMethod,
                receiptImage: purReceipt,
                staffName: purStaff.trim() || state.settings.cashierName,
                note: purNote.trim(),
                recordFinance: purRecordFinance,
                includeInCashDrawer: purRecordFinance && purCashDrawer,
              });
              setSupplierName('');
              setPurQty('');
              setPurUnitPrice('');
              setPurConv('1');
              setPurReceipt(undefined);
              setPurNote('');
              flash('Pembelian supplier & struk tercatat, HPP diperbarui.');
            }}
            className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-4 text-[13px]"
          >
            <div className="flex items-center gap-2 font-bold text-[15px]">
              <Truck className="w-4 h-4 text-accent" />
              <span>Catat Pembelian Baru</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Nama Supplier</label>
                <input
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="misal: Roastery Nusantara"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Petugas Pembelian</label>
                <input
                  list="staff-list-pur"
                  value={purStaff}
                  onChange={(e) => setPurStaff(e.target.value)}
                  placeholder="Pilih / ketik nama"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
                <datalist id="staff-list-pur">
                  {activeStaffNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold mb-1">Tipe Item</label>
                <div className="flex rounded-xl border border-[#E4E6E2] p-0.5 bg-[#F6F7F5]">
                  <button
                    type="button"
                    onClick={() => {
                      setPurType('ingredient');
                      const first = state.ingredients[0];
                      setPurTargetId(first?.id || '');
                      setPurUnit(first?.unit || 'g');
                      setPurConv('1');
                    }}
                    className={`flex-1 py-2 text-[12px] font-semibold rounded-lg ${
                      purType === 'ingredient' ? 'bg-white shadow-xs text-[#141715]' : 'text-[#565E59]'
                    }`}
                  >
                    Bahan Baku
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPurType('finished');
                      const first = finishedItems[0];
                      setPurTargetId(first?.id || '');
                      setPurUnit(first?.unit || 'pcs');
                      setPurConv('1');
                    }}
                    className={`flex-1 py-2 text-[12px] font-semibold rounded-lg ${
                      purType === 'finished' ? 'bg-white shadow-xs text-[#141715]' : 'text-[#565E59]'
                    }`}
                  >
                    Barang Jadi
                  </button>
                </div>
              </div>
            </div>

            {selectedPurTarget && (() => {
              const activePurUnit = purUnit || selectedPurTarget.unit;
              const unitOptions = getPurchaseUnitOptions(selectedPurTarget.unit);
              const convFactor =
                parseNumericInput(purConv) ||
                getDefaultConversionFactor(activePurUnit, selectedPurTarget.unit);
              const qn = parseNumericInput(purQty);
              const un = parseCurrencyInput(purUnitPrice);
              const oldUnitCost =
                selectedPurTarget.latest_cost_per_unit ?? selectedPurTarget.avg_cost_per_unit;
              const preview = calculatePurchasePreview({
                oldStock: selectedPurTarget.stock,
                oldAvgCost: selectedPurTarget.avg_cost_per_unit,
                oldUnitCost,
                inputQty: qn,
                inputUnitPrice: un,
                conversionFactor: convFactor,
                costMethod: purCostMethod,
              });
              const showConv =
                activePurUnit.toLowerCase() !== selectedPurTarget.unit.toLowerCase() ||
                convFactor !== 1;

              return (
                <>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <div className="sm:col-span-2 lg:col-span-2">
                      <label className="block font-semibold mb-1">Pilih Item</label>
                      <select
                        value={selectedPurTarget.id}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setPurTargetId(nextId);
                          const found = purTargetList.find((x) => x.id === nextId);
                          if (found) {
                            setPurUnit(found.unit);
                            setPurConv('1');
                          }
                        }}
                        className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] bg-white"
                      >
                        {purTargetList.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} ({it.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        Harga Lama (/{selectedPurTarget.unit})
                      </label>
                      <input
                        readOnly
                        tabIndex={-1}
                        value={formatThousandsInput(String(Math.round(oldUnitCost)))}
                        className="w-full h-10 px-3 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] text-[#565E59] tabular-nums cursor-default"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        Harga Baru (/{activePurUnit})
                      </label>
                      <input
                        required
                        type="text"
                        inputMode="numeric"
                        value={purUnitPrice}
                        onChange={(e) => setPurUnitPrice(formatThousandsInput(e.target.value))}
                        placeholder="0"
                        className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Jumlah & Satuan</label>
                      <div className="flex gap-1.5">
                        <input
                          required
                          type="number"
                          step="any"
                          inputMode="decimal"
                          value={purQty}
                          onChange={(e) => setPurQty(e.target.value)}
                          placeholder="0"
                          className="w-full min-w-0 h-10 px-2.5 rounded-xl border border-[#D4D8D1] tabular-nums"
                        />
                        <select
                          value={activePurUnit}
                          onChange={(e) => {
                            const nextU = e.target.value;
                            setPurUnit(nextU);
                            setPurConv(
                              String(getDefaultConversionFactor(nextU, selectedPurTarget.unit))
                            );
                          }}
                          className="h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white font-medium shrink-0"
                        >
                          {unitOptions.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Metode Hitung HPP</label>
                      <select
                        value={purCostMethod}
                        onChange={(e) => setPurCostMethod(e.target.value as CostMethod)}
                        className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] bg-white text-[12px] font-medium"
                      >
                        <option value="latest">Pakai Harga Baru</option>
                        <option value="average">Moving Average</option>
                      </select>
                    </div>
                  </div>

                  {showConv && (
                    <div className="p-2.5 rounded-xl bg-[#FAFBFA] border border-[#E4E6E2] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="text-[#565E59]">
                        Faktor konversi kemasan (opsional): <strong>1 {activePurUnit}</strong> =
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="any"
                          inputMode="decimal"
                          value={purConv}
                          onChange={(e) => setPurConv(e.target.value)}
                          className="w-24 h-8 px-2 text-right rounded-lg border border-[#D4D8D1] bg-white font-semibold tabular-nums"
                        />
                        <span className="font-semibold text-[#141715]">
                          {selectedPurTarget.unit}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <div>
                      <span className="text-[#565E59] text-[12px]">Total Pembelian: </span>
                      <strong className="text-[16px] text-accent">
                        {formatRupiah(preview.totalCost)}
                      </strong>
                      {showConv && qn > 0 && (
                        <div className="text-[11px] text-[#565E59]">
                          Masuk stok: +{Number(preview.baseQtyAdded.toFixed(3))}{' '}
                          {selectedPurTarget.unit} ({formatRupiah(preview.unitCostPerBase)}/
                          {selectedPurTarget.unit})
                        </div>
                      )}
                    </div>
                    <div className="text-[12px] text-[#565E59] flex flex-wrap gap-3">
                      <span>
                        Harga Lama → Baru/{selectedPurTarget.unit}:{' '}
                        <span className="line-through text-[#7A827D] mr-1">
                          {formatRupiah(oldUnitCost)}
                        </span>
                        <strong className="text-[#141715]">
                          {un > 0 ? formatRupiah(preview.unitCostPerBase) : '-'}
                        </strong>
                      </span>
                      <span>
                        Pratinjau HPP Baru (
                        {purCostMethod === 'latest' ? 'Harga Baru' : 'Moving Avg'}):{' '}
                        <strong className="text-[#141715]">
                          {formatRupiah(preview.nextEffectiveHpp)}/{selectedPurTarget.unit}
                        </strong>
                        {qn > 0 && un > 0 && preview.diffHpp !== 0 && (
                          <span
                            className={`ml-1 font-semibold ${
                              preview.diffHpp > 0 ? 'text-[#991B1B]' : 'text-[#166534]'
                            }`}
                          >
                            ({preview.diffHpp > 0 ? '+' : ''}
                            {formatRupiah(preview.diffHpp)})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="grid sm:grid-cols-2 gap-3 items-center">
              <input
                value={purNote}
                onChange={(e) => setPurNote(e.target.value)}
                placeholder="Catatan / nomor nota (opsional)"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
              <label className="flex items-center justify-center gap-2 h-10 px-3 rounded-xl border border-dashed border-[#CBD0C8] bg-[#F6F7F5] cursor-pointer text-[12px] font-semibold">
                <Camera className="w-4 h-4 text-accent" />
                <span>{purReceipt ? 'Foto Struk Terlampir (Ganti)' : 'Upload Struk / Nota'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e, setPurReceipt)}
                />
              </label>
            </div>

            {purReceipt && (
              <div className="flex items-center gap-3">
                <img
                  src={purReceipt}
                  alt="Preview struk"
                  onClick={() => setPreviewImage(purReceipt)}
                  className="h-16 w-16 rounded-lg object-cover border cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setPurReceipt(undefined)}
                  className="text-[12px] font-semibold text-[#991B1B] flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus foto
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-3 text-[12px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={purRecordFinance}
                  onChange={(e) => setPurRecordFinance(e.target.checked)}
                  className="w-4 h-4 accent-[#1B4332]"
                />
                <span>Catat ke Keuangan (Pengeluaran)</span>
              </label>
              {purRecordFinance && activeShift && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={purCashDrawer}
                    onChange={(e) => setPurCashDrawer(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>Potong Cash Drawer</span>
                </label>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-accent text-white font-bold"
            >
              Simpan Pembelian Supplier
            </button>
          </form>

          {/* Riwayat Pembelian + Filter Tanggal */}
          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E6E2] flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[14px]">
                Riwayat Pembelian ({filteredPurchases.length})
              </span>
              <div className="flex items-center gap-2 text-[12px]">
                <input
                  type="date"
                  value={purFrom}
                  onChange={(e) => setPurFrom(e.target.value)}
                  className="h-8 px-2 rounded-lg border border-[#D4D8D1]"
                />
                <span>s/d</span>
                <input
                  type="date"
                  value={purTo}
                  onChange={(e) => setPurTo(e.target.value)}
                  className="h-8 px-2 rounded-lg border border-[#D4D8D1]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px] text-[13px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-2.5 px-4">Waktu / Petugas</th>
                    <th className="py-2.5 px-3">Supplier / Nota</th>
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-3 text-right">Lama → Baru</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80">
                  {filteredPurchases.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 tabular-nums">
                        <div className="text-[#565E59]">{formatDateTime(p.createdAt)}</div>
                        <div className="text-[11px] text-[#848C86]">{p.staffName || p.actor}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{p.supplierName}</div>
                        {p.receiptImage && (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(p.receiptImage || null)}
                            className="text-[11px] font-semibold text-accent underline"
                          >
                            Lihat Struk
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {p.targetName}
                        <div className="text-[11px] text-[#565E59] tabular-nums">
                          {p.inputUnit &&
                          p.inputQty &&
                          p.inputUnit.toLowerCase() !== p.unit.toLowerCase()
                            ? `${p.inputQty} ${p.inputUnit} → ${Number(p.qty.toFixed(3))} ${p.unit}`
                            : `${Number(p.qty.toFixed(3))} ${p.unit}`}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-[12px]">
                        {p.oldUnitPrice && p.oldUnitPrice !== p.unitPrice ? (
                          <>
                            <span className="line-through text-[#7A827D] mr-1">
                              {formatRupiah(p.oldUnitPrice)}
                            </span>
                            <span className="font-bold">{formatRupiah(p.unitPrice)}</span>
                          </>
                        ) : (
                          formatRupiah(p.unitPrice)
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-bold text-[#141715]">
                        {formatRupiah(p.totalCost)}
                      </td>
                    </tr>
                  ))}
                  {filteredPurchases.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#565E59]">
                        Tidak ada catatan pembelian pada rentang tanggal ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ KEUANGAN ================ */}
      {route === 'finance' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Keuangan & Cash Drawer</h1>
              <p className="text-[13px] text-[#565E59]">
                Upload bukti nota untuk setiap pengeluaran atau pemasukan.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[12px] bg-white p-2 rounded-xl border border-[#E4E6E2]">
              <input
                type="date"
                value={finFrom}
                onChange={(e) => setFinFrom(e.target.value)}
                className="h-8 px-2 rounded-lg border border-[#D4D8D1]"
              />
              <span>s/d</span>
              <input
                type="date"
                value={finTo}
                onChange={(e) => setFinTo(e.target.value)}
                className="h-8 px-2 rounded-lg border border-[#D4D8D1]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-[#E4E6E2] p-4">
              <div className="text-[12px] text-[#565E59]">Total Pemasukan</div>
              <div className="text-[18px] font-bold text-[#166534] tabular-nums mt-1">
                {formatRupiah(totalIncome)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E4E6E2] p-4">
              <div className="text-[12px] text-[#565E59]">Total Pengeluaran</div>
              <div className="text-[18px] font-bold text-[#991B1B] tabular-nums mt-1">
                {formatRupiah(totalExpense)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#E4E6E2] p-4 col-span-2 sm:col-span-1">
              <div className="text-[12px] text-[#565E59]">Selisih Kas Operasional</div>
              <div className="text-[18px] font-bold text-[#141715] tabular-nums mt-1">
                {formatRupiah(totalIncome - totalExpense)}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const amount = parseCurrencyInput(finAmount);
              if (amount <= 0) return;
              onAddFinanceEntry({
                type: finType,
                amount,
                category: finCategory.trim() || 'Operasional',
                note: finNote.trim(),
                receiptImage: finReceipt,
                staffName: finStaff.trim() || state.settings.cashierName,
                includeInCashDrawer: Boolean(activeShift && finCashDrawer),
              });
              setFinAmount('');
              setFinNote('');
              setFinReceipt(undefined);
              flash('Transaksi keuangan & nota tersimpan.');
            }}
            className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
          >
            <div className="flex rounded-xl border border-[#E4E6E2] p-0.5 bg-[#F6F7F5] max-w-xs">
              <button
                type="button"
                onClick={() => setFinType('income')}
                className={`flex-1 py-2 text-[12px] font-semibold rounded-lg flex items-center justify-center gap-1.5 ${
                  finType === 'income' ? 'bg-white text-[#166534] shadow-xs' : 'text-[#565E59]'
                }`}
              >
                <ArrowDownCircle className="w-3.5 h-3.5" />
                <span>Pemasukan</span>
              </button>
              <button
                type="button"
                onClick={() => setFinType('expense')}
                className={`flex-1 py-2 text-[12px] font-semibold rounded-lg flex items-center justify-center gap-1.5 ${
                  finType === 'expense' ? 'bg-white text-[#991B1B] shadow-xs' : 'text-[#565E59]'
                }`}
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>Pengeluaran</span>
              </button>
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold mb-1">Nominal (Rp)</label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={finAmount}
                  onChange={(e) => setFinAmount(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Kategori</label>
                <input
                  value={finCategory}
                  onChange={(e) => setFinCategory(e.target.value)}
                  placeholder="Listrik / Es Batu"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Petugas</label>
                <input
                  list="staff-list-fin"
                  value={finStaff}
                  onChange={(e) => setFinStaff(e.target.value)}
                  placeholder="Nama petugas"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
                <datalist id="staff-list-fin">
                  {activeStaffNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold mb-1">Keterangan</label>
                <input
                  value={finNote}
                  onChange={(e) => setFinNote(e.target.value)}
                  placeholder="Detail singkat"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer text-[13px] font-medium">
                  <input
                    type="checkbox"
                    checked={finCashDrawer}
                    disabled={!activeShift}
                    onChange={(e) => setFinCashDrawer(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>
                    Masukkan ke Cash Drawer{' '}
                    {!activeShift && <span className="text-[#991B1B]">(Shift tutup)</span>}
                  </span>
                </label>

                <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-dashed border-[#CBD0C8] bg-[#F6F7F5] cursor-pointer text-[12px] font-semibold">
                  <Camera className="w-4 h-4 text-accent" />
                  <span>{finReceipt ? 'Struk Terlampir' : 'Upload Nota'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, setFinReceipt)}
                  />
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-accent text-white font-bold"
              >
                Simpan Mutasi
              </button>
            </div>
            {finReceipt && (
              <div className="flex items-center gap-2">
                <img
                  src={finReceipt}
                  alt="Nota"
                  onClick={() => setPreviewImage(finReceipt)}
                  className="h-14 w-14 rounded-lg object-cover border cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setFinReceipt(undefined)}
                  className="text-[11px] text-[#991B1B] font-semibold"
                >
                  Hapus foto
                </button>
              </div>
            )}
          </form>

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E6E2] font-bold text-[14px]">
              Mutasi Keuangan ({filteredFinance.length})
            </div>
            <div className="divide-y divide-[#E4E6E2]">
              {filteredFinance.map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#141715]">
                      {entry.category}{' '}
                      {entry.includeInCashDrawer && (
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#EEF0EC] text-accent ml-1">
                          Cash Drawer
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#565E59] truncate">
                      {entry.note || '-'} · {entry.staffName || entry.actor} ·{' '}
                      {formatDateTime(entry.createdAt)}
                    </div>
                    {entry.receiptImage && (
                      <button
                        type="button"
                        onClick={() => setPreviewImage(entry.receiptImage || null)}
                        className="text-[11px] font-semibold text-accent underline mt-0.5"
                      >
                        Lihat Foto Nota
                      </button>
                    )}
                  </div>
                  <div
                    className={`font-bold tabular-nums shrink-0 ${
                      entry.type === 'income' ? 'text-[#166534]' : 'text-[#991B1B]'
                    }`}
                  >
                    {entry.type === 'income' ? '+' : '-'}
                    {formatRupiah(entry.amount)}
                  </div>
                </div>
              ))}
              {filteredFinance.length === 0 && (
                <div className="py-8 text-center text-[#565E59] text-[13px]">
                  Belum ada catatan pada rentang tanggal ini.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ================ SHIFT ================ */}
      {route === 'shift' && (() => {
        const pendingReviewShifts = state.shifts.filter(
          (s) => s.status === 'closed' && s.needsReview
        );
        return (
        <>
          <div>
            <h1 className="text-[20px] font-bold text-[#141715]">Manajemen Shift & Rekonsiliasi</h1>
            <p className="text-[13px] text-[#565E59]">
              Tutup shift dengan selisih kas tidak diblokir PIN Owner; wajib isi alasan selisih dan otomatis ditandai untuk review Owner.
            </p>
          </div>

          {pendingReviewShifts.length > 0 && (
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#991B1B]">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {pendingReviewShifts.length} shift ditutup dengan selisih kas (SELISIH / PERLU REVIEW).
                </span>
              </div>
              {mode !== 'owner' && (
                <span className="text-[11px]">Menunggu review oleh Owner.</span>
              )}
            </div>
          )}

          {!activeShift ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!openCashier.trim()) return;
                onOpenShift(openCashier.trim(), parseCurrencyInput(openCashInput));
                setOpenCashInput('');
                flash('Shift baru dibuka.');
              }}
              className="bg-white rounded-2xl border border-[#E4E6E2] p-5 max-w-md space-y-3 text-[13px]"
            >
              <h3 className="font-bold text-[16px]">Buka Shift Baru</h3>
              <div>
                <label className="block font-semibold mb-1">Nama Kasir / Petugas</label>
                <input
                  required
                  list="staff-shift-list"
                  value={openCashier}
                  onChange={(e) => setOpenCashier(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
                <datalist id="staff-shift-list">
                  {activeStaffNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-semibold mb-1">Modal Kas Awal (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={openCashInput}
                  onChange={(e) => setOpenCashInput(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[42px] rounded-xl bg-accent text-white font-bold"
              >
                Buka Shift
              </button>
            </form>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-2.5 text-[13px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[15px]">Shift Aktif</span>
                  <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#166534] text-[11px] font-bold">
                    BERJALAN
                  </span>
                </div>
                <div className="text-[12px] text-[#565E59]">
                  Kasir: <strong className="text-[#141715]">{activeShift.cashierName}</strong> · Mulai{' '}
                  {formatDateTime(activeShift.openedAt)}
                </div>
                <div className="border-t border-[#E4E6E2] pt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#565E59]">Modal Awal</span>
                    <span className="font-semibold">{formatRupiah(activeShift.openingCash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#565E59]">Penjualan Tunai</span>
                    <span className="font-semibold text-[#166534]">
                      +{formatRupiah(shiftStats.cashSales)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#565E59]">Kas Masuk (Cash Drawer)</span>
                    <span className="font-semibold text-[#166534]">
                      +{formatRupiah(shiftStats.cashIn)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#565E59]">Kas Keluar (Cash Drawer)</span>
                    <span className="font-semibold text-[#991B1B]">
                      -{formatRupiah(shiftStats.cashOut)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#E4E6E2] text-[15px]">
                    <span className="font-bold">Saldo Seharusnya</span>
                    <span className="font-bold text-accent">
                      {formatRupiah(shiftStats.expectedCash)}
                    </span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (closeCashInput.trim() === '') return;
                  const actual = parseCurrencyInput(closeCashInput);
                  const diff = actual - shiftStats.expectedCash;
                  if (diff !== 0 && !closeDiffReason.trim()) return;
                  onRequestCloseShift(
                    actual,
                    closeNote.trim(),
                    diff !== 0 ? closeDiffReason.trim() : undefined
                  );
                  setCloseCashInput('');
                  setCloseDiffReason('');
                  setCloseNote('');
                }}
                className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
              >
                <h3 className="font-bold text-[15px]">Tutup Shift & Hitung Kas</h3>
                <div>
                  <label className="block font-semibold mb-1">Uang Fisik di Laci (Rp)</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={closeCashInput}
                    onChange={(e) => setCloseCashInput(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl border border-[#D4D8D1] font-bold tabular-nums text-[15px]"
                  />
                </div>
                {closeCashInput.trim() !== '' && (() => {
                  const diff = parseCurrencyInput(closeCashInput) - shiftStats.expectedCash;
                  const hasDiff = diff !== 0;
                  return (
                    <>
                      <div
                        className={`p-3 rounded-xl border text-[12px] tabular-nums ${
                          hasDiff
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                            : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                        }`}
                      >
                        <div className="font-bold">
                          Selisih: {diff > 0 ? '+' : ''}
                          {formatRupiah(diff)}
                        </div>
                        {hasDiff ? (
                          <div className="mt-0.5 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Wajib isi alasan selisih. Status shift akan ditandai SELISIH / PERLU REVIEW untuk Owner.
                            </span>
                          </div>
                        ) : (
                          <div className="mt-0.5">Kas sesuai.</div>
                        )}
                      </div>
                      {hasDiff && (
                        <div>
                          <label className="block font-semibold mb-1 text-[#991B1B]">
                            Alasan Selisih Kas (Wajib)
                          </label>
                          <textarea
                            required
                            rows={2}
                            value={closeDiffReason}
                            onChange={(e) => setCloseDiffReason(e.target.value)}
                            placeholder="Contoh: salah kembalian, uang receh belum masuk, atau biaya tak tercatat"
                            className="w-full p-2.5 rounded-xl border border-[#FCA5A5] bg-white text-[13px] outline-none"
                          />
                        </div>
                      )}
                    </>
                  );
                })()}
                <input
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="Catatan penutupan (opsional)"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
                <button
                  type="submit"
                  disabled={
                    closeCashInput.trim() === '' ||
                    (parseCurrencyInput(closeCashInput) - shiftStats.expectedCash !== 0 &&
                      !closeDiffReason.trim())
                  }
                  className="w-full min-h-[42px] rounded-xl bg-accent text-white font-bold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  Tutup Shift
                </button>
              </form>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E6E2] font-bold text-[14px]">
              Riwayat Shift
            </div>
            <div className="divide-y divide-[#E4E6E2] text-[13px]">
              {state.shifts.map((s) => {
                const diffVal = s.cashDiff || 0;
                const hasVariance = s.status === 'closed' && diffVal !== 0;
                const reimbList = s.reimbursements || [];
                const totalReplaced = reimbList.reduce((sum, r) => sum + r.amount, 0);
                const absDiff = Math.abs(diffVal);
                const remainingDiff = Math.max(0, absDiff - totalReplaced);
                const methodSummary =
                  reimbList.length > 0
                    ? Array.from(new Set(reimbList.map((r) => REIMB_METHOD_LABELS[r.method]))).join(', ')
                    : '-';
                const statusBadge =
                  s.status === 'open'
                    ? { label: 'AKTIF', cls: 'bg-[#DCFCE7] text-[#166534]' }
                    : s.needsReview
                      ? { label: 'SELISIH / PERLU REVIEW', cls: 'bg-[#FEE2E2] text-[#991B1B]' }
                      : diffVal !== 0
                        ? { label: 'SUDAH DIREVIEW', cls: 'bg-[#EEF0EC] text-[#1B4332]' }
                        : { label: 'OK', cls: 'bg-[#DCFCE7] text-[#166534]' };
                return (
                  <div key={s.id} className="px-4 py-3 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold flex items-center gap-2 flex-wrap">
                          <span>{s.cashierName}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>
                        <div className="text-[12px] text-[#565E59] tabular-nums">
                          Buka {formatDateTime(s.openedAt)}
                          {s.closedAt ? ` · Tutup ${formatDateTime(s.closedAt)}` : ''}
                        </div>
                        {s.diffReason && (
                          <div className="text-[12px] text-[#991B1B] mt-0.5">
                            Alasan selisih: {s.diffReason}
                          </div>
                        )}
                        {s.reviewedAt && (
                          <div className="text-[11px] text-[#565E59]">
                            Direview {s.reviewedBy || 'Owner'} · {formatDateTime(s.reviewedAt)}
                          </div>
                        )}
                      </div>
                      <div className="text-right tabular-nums flex flex-col items-end gap-1.5">
                        <div className="text-[12px] text-[#565E59]">
                          Modal {formatRupiah(s.openingCash)}
                        </div>
                        {s.status === 'closed' && (
                          <div
                            className={`font-bold text-[12px] ${
                              diffVal === 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                            }`}
                          >
                            Selisih {diffVal > 0 ? '+' : ''}
                            {formatRupiah(diffVal)}
                          </div>
                        )}
                        {mode === 'owner' && s.status === 'closed' && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {hasVariance && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReimbShiftId(s.id);
                                  setReimbAmountInput('');
                                  setReimbMethod('tunai');
                                  setReimbNote('');
                                  setReimbMarkReviewed(false);
                                }}
                                className="h-8 px-2.5 rounded-lg border border-accent bg-white text-accent text-[11px] font-semibold hover:bg-[#EBF3EE] cursor-pointer"
                              >
                                Catat Penggantian Kasir
                              </button>
                            )}
                            {s.needsReview && (
                              <button
                                type="button"
                                onClick={() => {
                                  onMarkShiftReviewed(s.id);
                                  flash('Shift ditandai sudah direview.');
                                }}
                                className="h-8 px-2.5 rounded-lg bg-accent text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Tandai Sudah Direview
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {hasVariance && (
                      <div className="rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] px-3 py-2.5 grid grid-cols-3 gap-2 text-[12px] tabular-nums">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#565E59]">
                            Nominal Diganti
                          </div>
                          <div className="font-bold text-[#141715] mt-0.5">
                            {formatRupiah(totalReplaced)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#565E59]">
                            Metode
                          </div>
                          <div className="font-semibold text-[#141715] mt-0.5 truncate">
                            {methodSummary}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#565E59]">
                            Sisa Selisih
                          </div>
                          <div
                            className={`font-bold mt-0.5 ${
                              remainingDiff === 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                            }`}
                          >
                            {remainingDiff === 0 ? 'Rp0 (Lunas)' : formatRupiah(remainingDiff)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {state.shifts.length === 0 && (
                <div className="px-4 py-8 text-center text-[#565E59] text-[13px]">
                  Belum ada riwayat shift.
                </div>
              )}
            </div>
          </div>
        </>
        );
      })()}

      {/* ================ PENGATURAN ================ */}
      {route === 'settings' && (
        <>
          <div>
            <h1 className="text-[20px] font-bold text-[#141715]">Pengaturan Sistem</h1>
            <p className="text-[13px] text-[#565E59]">
              Logo & tema warna, pajak, metode HPP harga baru, koneksi 3 printer thermal, PIN Owner & audit log.
            </p>
          </div>

          {/* 3 Thermal Printers */}
          <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <Printer className="w-4 h-4 text-accent" />
                <span>Koneksi 3 Printer Thermal (Kasir, Dapur, Bar)</span>
              </div>
              <span className="text-[12px] font-semibold text-[#166534] bg-[#DCFCE7] px-2.5 py-1 rounded-lg tabular-nums">
                {Object.values(state.settings.printers).filter((p) => p.enabled).length} / 3 Aktif
              </span>
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              {STATION_META.map(({ id, title, desc }) => {
                const cfg = state.settings.printers[id];
                const updateStation = (patch: Partial<typeof cfg>) => {
                  onUpdateSettings({
                    printers: {
                      ...state.settings.printers,
                      [id]: { ...cfg, ...patch },
                    },
                  });
                };
                return (
                  <div
                    key={id}
                    className={`rounded-xl border p-3.5 space-y-2.5 text-[12px] ${
                      cfg.enabled ? 'border-[#E4E6E2] bg-[#FAFBFA]' : 'border-[#E4E6E2] bg-[#F1F2F0] opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[13px] text-[#141715]">{title}</span>
                      <button
                        type="button"
                        onClick={() => updateStation({ enabled: !cfg.enabled, connected: !cfg.enabled })}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                          cfg.enabled
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : 'bg-[#E4E6E2] text-[#565E59]'
                        }`}
                      >
                        {cfg.enabled ? 'TERKONEKSI' : 'OFF'}
                      </button>
                    </div>
                    <p className="text-[#565E59] leading-snug">{desc}</p>
                    <div className="space-y-1.5 pt-1">
                      <select
                        value={cfg.paperWidth}
                        onChange={(e) =>
                          updateStation({ paperWidth: e.target.value as PaperWidth })
                        }
                        className="w-full h-9 px-2 rounded-lg border border-[#D4D8D1] bg-white"
                      >
                        <option value="58mm">Kertas 58mm (32 col)</option>
                        <option value="57x40mm">Kertas 57x40mm (28 col)</option>
                      </select>
                      <select
                        value={cfg.method}
                        onChange={(e) =>
                          updateStation({
                            method: e.target.value as PrintMethod,
                            connectionLabel:
                              e.target.value === 'rawbt'
                                ? `${title} · Bluetooth RawBT`
                                : `${title} · USB / LAN Browser`,
                          })
                        }
                        className="w-full h-9 px-2 rounded-lg border border-[#D4D8D1] bg-white"
                      >
                        <option value="rawbt">Bluetooth RawBT (rawbt:)</option>
                        <option value="browser">USB / LAN (Browser Print)</option>
                      </select>
                      <button
                        type="button"
                        disabled={!cfg.enabled}
                        onClick={() => handleTestPrint(id)}
                        className="w-full min-h-[36px] rounded-lg border border-accent text-accent font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Test Print</span>
                      </button>
                      {cfg.lastTestedAt && (
                        <div className="text-[10px] text-[#565E59] text-center tabular-nums">
                          Terakhir diuji: {formatDateTime(cfg.lastTestedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Logo, Theme Color & Background */}
          <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-4 text-[13px]">
            <div className="flex items-center gap-2 font-bold text-[15px]">
              <Palette className="w-4 h-4 text-accent" />
              <span>Logo Outlet, Warna & Background</span>
            </div>

            <div className="grid md:grid-cols-3 gap-4 items-start">
              {/* Logo */}
              <div className="space-y-2">
                <div className="font-semibold">Logo Toko</div>
                <div className="flex items-center gap-3">
                  {state.settings.logoDataUrl ? (
                    <img
                      src={state.settings.logoDataUrl}
                      alt="Logo"
                      className="w-16 h-16 rounded-xl object-cover border border-[#E4E6E2] bg-white"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-lg">
                      TL
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#D4D8D1] bg-[#F6F7F5] text-[12px] font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleFileUpload(
                            e,
                            (url) => {
                              onUpdateSettings({ logoDataUrl: url });
                              flash('Logo outlet diperbarui.');
                            },
                            true
                          )
                        }
                      />
                    </label>
                    {state.settings.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ logoDataUrl: undefined })}
                        className="block text-[11px] font-semibold text-[#991B1B]"
                      >
                        Hapus logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Accent color */}
              <div className="space-y-2">
                <div className="font-semibold">Warna Aksen Utama</div>
                <div className="flex flex-wrap gap-1.5">
                  {ACCENT_PRESETS.map((p) => (
                    <button
                      key={p.color}
                      type="button"
                      onClick={() => onUpdateSettings({ themeAccent: p.color })}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                        state.settings.themeAccent === p.color
                          ? 'border-[#141715] bg-[#F6F7F5]'
                          : 'border-[#E4E6E2]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p.label}</span>
                    </button>
                  ))}
                  <input
                    type="color"
                    value={state.settings.themeAccent}
                    onChange={(e) => onUpdateSettings({ themeAccent: e.target.value })}
                    className="w-9 h-8 rounded border border-[#D4D8D1] cursor-pointer"
                    title="Pilih warna bebas"
                  />
                </div>
              </div>

              {/* Background */}
              <div className="space-y-2">
                <div className="font-semibold">Warna Background</div>
                <div className="flex flex-wrap gap-1.5">
                  {BG_PRESETS.map((p) => (
                    <button
                      key={p.color}
                      type="button"
                      onClick={() => onUpdateSettings({ themeBg: p.color })}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                        state.settings.themeBg === p.color
                          ? 'border-[#141715] bg-white'
                          : 'border-[#E4E6E2]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p.label}</span>
                    </button>
                  ))}
                  <input
                    type="color"
                    value={state.settings.themeBg}
                    onChange={(e) => onUpdateSettings({ themeBg: e.target.value })}
                    className="w-9 h-8 rounded border border-[#D4D8D1] cursor-pointer"
                    title="Pilih warna background bebas"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Outlet, HPP Method & Tax Rules */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateSettings({
                outletName: outletName.trim() || 'Take It Lab',
                outletAddress: outletAddress.trim(),
                outletPhone: outletPhone.trim(),
                receiptFooter: receiptFooter.trim(),
                taxName: taxNameInput.trim() || 'PB1',
                taxRatePct:
                  taxRateInput.trim() !== ''
                    ? Math.min(50, parseNumericInput(taxRateInput))
                    : state.settings.taxRatePct,
                targetMarginPct:
                  targetMarginInput.trim() !== ''
                    ? Math.min(95, Math.max(5, parseNumericInput(targetMarginInput)))
                    : state.settings.targetMarginPct,
                shiftDiffTolerance:
                  shiftTolInput.trim() !== ''
                    ? parseCurrencyInput(shiftTolInput)
                    : state.settings.shiftDiffTolerance,
              });
              setTargetMarginInput('');
              setShiftTolInput('');
              setTaxRateInput('');
              flash('Pengaturan outlet, HPP & pajak tersimpan.');
            }}
            className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-4 text-[13px]"
          >
            <h3 className="font-bold text-[15px]">Profil Outlet, Metode HPP & Pajak</h3>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Nama Outlet</label>
                <input
                  value={outletName}
                  onChange={(e) => setOutletName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">No. Telepon</label>
                <input
                  value={outletPhone}
                  onChange={(e) => setOutletPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Alamat Outlet</label>
              <input
                value={outletAddress}
                onChange={(e) => setOutletAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Footer Struk Customer</label>
              <input
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4E6E2]">
              <div>
                <label className="block font-semibold mb-1">Penyesuaian HPP Saat Restok</label>
                <select
                  value={state.settings.costMethod}
                  onChange={(e) =>
                    onUpdateSettings({ costMethod: e.target.value as CostMethod })
                  }
                  className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value="latest">Sesuaikan dengan Harga Baru (Terbaru)</option>
                  <option value="average">Moving Average (Rata-rata Lama & Baru)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Auto-Lock Owner</label>
                <select
                  value={state.settings.ownerAutoLockMinutes}
                  onChange={(e) =>
                    onUpdateSettings({ ownerAutoLockMinutes: Number(e.target.value) })
                  }
                  className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value={5}>5 menit</option>
                  <option value={15}>15 menit</option>
                  <option value={30}>30 menit</option>
                  <option value={0}>Nonaktif</option>
                </select>
              </div>
            </div>

            {/* Pajak */}
            <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold">Pajak Penjualan (PB1 / PPN)</span>
                <label className="flex items-center gap-2 cursor-pointer text-[12px] font-semibold">
                  <input
                    type="checkbox"
                    checked={state.settings.taxEnabled}
                    onChange={(e) => onUpdateSettings({ taxEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>{state.settings.taxEnabled ? 'Aktif' : 'Nonaktif'}</span>
                </label>
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[12px] font-semibold mb-1">Nama Pajak</label>
                  <input
                    value={taxNameInput}
                    onChange={(e) => setTaxNameInput(e.target.value)}
                    placeholder="PB1 / PPN"
                    className="w-full h-9 px-3 rounded-lg border border-[#D4D8D1] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1">Tarif (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={taxRateInput}
                    onChange={(e) => setTaxRateInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-9 px-3 rounded-lg border border-[#D4D8D1] bg-white tabular-nums"
                  />
                  <span className="text-[11px] text-[#565E59]">
                    Saat ini: {state.settings.taxRatePct}%
                  </span>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1">Perhitungan</label>
                  <select
                    value={state.settings.taxInclusive ? 'inclusive' : 'exclusive'}
                    onChange={(e) =>
                      onUpdateSettings({ taxInclusive: e.target.value === 'inclusive' })
                    }
                    className="w-full h-9 px-2 rounded-lg border border-[#D4D8D1] bg-white"
                  >
                    <option value="exclusive">Eksklusif (+pajak)</option>
                    <option value="inclusive">Inklusif (termasuk)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Target Margin Default (%)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={targetMarginInput}
                  onChange={(e) => setTargetMarginInput(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
                <span className="text-[11px] text-[#565E59]">
                  Saat ini: {state.settings.targetMarginPct}%
                </span>
              </div>
              <div>
                <label className="block font-semibold mb-1">Toleransi Selisih Kas (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={shiftTolInput}
                  onChange={(e) => setShiftTolInput(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
                <span className="text-[11px] text-[#565E59]">
                  Saat ini: {formatRupiah(state.settings.shiftDiffTolerance)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-xl bg-accent text-white font-bold"
            >
              Simpan Pengaturan
            </button>
          </form>

          {/* PIN Security & Offline Sync */}
          <div className="grid md:grid-cols-2 gap-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPinMsg(null);
                if (newPin !== confirmPin) {
                  setPinMsg({ ok: false, text: 'Konfirmasi PIN baru tidak cocok.' });
                  return;
                }
                const res = await onChangePin(oldPin, newPin);
                if (res.ok) {
                  setOldPin('');
                  setNewPin('');
                  setConfirmPin('');
                  setPinMsg({ ok: true, text: 'PIN Owner diperbarui (SHA-256 + salt).' });
                } else {
                  setPinMsg({ ok: false, text: res.error || 'Gagal mengganti PIN.' });
                }
              }}
              className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
            >
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <KeyRound className="w-4 h-4 text-accent" />
                <span>Ganti PIN Owner</span>
              </div>
              {pinMsg && (
                <div
                  className={`px-3 py-2 rounded-xl text-[12px] font-medium ${
                    pinMsg.ok ? 'bg-[#F0FDF4] text-[#166534]' : 'bg-[#FEF2F2] text-[#991B1B]'
                  }`}
                >
                  {pinMsg.text}
                </div>
              )}
              <input
                type="password"
                inputMode="numeric"
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value)}
                placeholder="PIN Lama"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
              <input
                type="password"
                inputMode="numeric"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="PIN Baru (4–8 digit)"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
              <input
                type="password"
                inputMode="numeric"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Ulangi PIN Baru"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
              <button
                type="submit"
                className="w-full min-h-[40px] rounded-xl bg-accent text-white font-bold"
              >
                Perbarui PIN
              </button>
            </form>

            <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px] flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-[15px]">
                  <ShieldCheck className="w-4 h-4 text-accent" />
                  <span>Antrean Offline & Instalasi PWA</span>
                </div>
                <p className="text-[12px] text-[#565E59]">
                  Tenant: <strong>{state.settings.tenantId}</strong> · Role:{' '}
                  <strong>{mode === 'owner' ? 'Owner' : 'Kasir'}</strong>
                </p>
                <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] flex items-center justify-between">
                  <span className="text-[12px] text-[#565E59]">Antrean belum sinkron</span>
                  <span className="font-bold tabular-nums">{pendingSyncCount} data</span>
                </div>
              </div>
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={async () => {
                    setSyncing(true);
                    const count = await onSyncOfflineQueue();
                    setSyncing(false);
                    flash(
                      count > 0
                        ? `${count} mutasi offline disinkronkan.`
                        : 'Semua data sudah tersinkron.'
                    );
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-accent text-accent font-semibold flex items-center justify-center gap-2"
                >
                  {syncing ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Sinkronkan Antrean Offline</span>
                </button>
                <PWAInstallButton />
              </div>
            </div>
          </div>

          {/* Mode Demo & Kode Staf Awal */}
          <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 flex flex-wrap items-center justify-between gap-4 text-[13px]">
            <div className="space-y-1 max-w-xl">
              <div className="flex items-center gap-2 font-bold text-[15px]">
                <span>Mode Demo & Kode Staf Awal</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                    state.settings.demoModeEnabled !== false
                      ? 'bg-[#EBF3EE] text-accent'
                      : 'bg-[#EEF0EC] text-[#565E59]'
                  }`}
                >
                  {state.settings.demoModeEnabled !== false ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-[12px] text-[#565E59]">
                Kode demo (hash SHA-256) memudahkan presentasi klien. Saat mulai operasional nyata, hapus kode demo lalu atur kode unik tiap staf di menu <strong>Staf & Akses</strong>.
              </p>
              <p className="text-[11px] text-[#7A827D] tabular-nums">
                Staf yang masih memakai kode demo:{' '}
                <strong>{state.staff.filter((s) => s.isDemoCode && s.accessCodeHash).length}</strong> akun
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClearDemoCodes();
                  flash('Kode demo dihapus dan Mode Demo dinonaktifkan.');
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] font-semibold text-[12px]"
              >
                Hapus Kode Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreDemoCodes();
                  flash('Mode Demo diaktifkan (hash demo diisi ke akun bawaan tanpa kode kustom).');
                }}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#D4D8D1] bg-[#F6F7F5] text-[#141715] font-semibold text-[12px]"
              >
                Aktifkan Mode Demo
              </button>
            </div>
          </div>

          {/* Data & Backup — Bersihkan Data Transaksi Dummy / Reset Operasional (Owner Only) */}
          <div className="bg-white rounded-2xl border border-[#E4E6E2] p-5 space-y-4 text-[13px]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold text-[15px] text-[#141715]">
                  <Database className="w-4 h-4 text-accent" />
                  <span>Data & Backup</span>
                </div>
                <p className="text-[12px] text-[#565E59]">
                  Cadangkan data lokal atau bersihkan transaksi dummy sebelum serah terima operasional klien (khusus Mode Owner).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    const blob = new Blob([JSON.stringify(state, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `backup_${state.settings.tenantId}_${todayIsoDate()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    flash('File backup JSON berhasil diunduh.');
                  } catch {
                    flash('Gagal mengunduh file backup JSON.');
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#D4D8D1] bg-[#F6F7F5] text-[#141715] font-semibold text-[12px] inline-flex items-center gap-1.5 hover:bg-[#EEF0EC] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Backup JSON</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2]">
                <div className="text-[#565E59]">Transaksi</div>
                <div className="text-[17px] font-bold tabular-nums mt-0.5">
                  {state.transactions.length}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2]">
                <div className="text-[#565E59]">Riwayat Shift</div>
                <div className="text-[17px] font-bold tabular-nums mt-0.5">
                  {state.shifts.length}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2]">
                <div className="text-[#565E59]">Log Mutasi / Opname</div>
                <div className="text-[17px] font-bold tabular-nums mt-0.5">
                  {state.stockLogs.length}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2]">
                <div className="text-[#565E59]">Antrean Sync Lokal</div>
                <div className="text-[17px] font-bold tabular-nums mt-0.5">
                  {pendingSyncCount}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="flex items-center gap-1.5 font-bold text-[14px] text-[#991B1B]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Bersihkan Data Transaksi Dummy / Reset Operasional</span>
                </div>
                <p className="text-[12px] text-[#7F1D1D] leading-relaxed">
                  Menghapus transaksi penjualan, riwayat shift & catatan selisih, penggantian kasir, mutasi kas/keuangan, pembelian supplier dummy, hold bill, log mutasi/opname, serta antrean sync lokal.{' '}
                  <strong>Master (Barang/Jasa, Resep, Kategori, Bundling, Promo, Staf & Akses) tetap aman.</strong>
                </p>
              </div>
              <button
                type="button"
                disabled={mode !== 'owner'}
                onClick={() => {
                  setResetConfirmText('');
                  setResetIngredientStock(false);
                  setStockResetTarget('zero');
                  setResetModalOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-[12px] inline-flex items-center gap-2 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Transaksi & Riwayat Shift</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E6E2] font-bold text-[14px]">
              Audit Log Keamanan & Aktivitas ({state.auditLogs.length})
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E6E2] text-[12px]">
              {state.auditLogs.slice(0, 60).map((log) => (
                <div key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <span className="font-bold text-[#141715]">{log.action}</span>{' '}
                    <span className="text-[#565E59]">· {log.actor}</span>
                    <div className="text-[#565E59] mt-0.5">{log.detail}</div>
                  </div>
                  <span className="text-[#848C86] tabular-nums shrink-0">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Double Confirmation Modal: Reset Operational Data */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setResetModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E4E6E2] shadow-2xl p-5 space-y-4 text-[13px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[16px] font-bold text-[#141715]">
                  Konfirmasi Hapus Data Operasional
                </h3>
                <p className="text-[12px] text-[#565E59] mt-0.5">
                  Tindakan ini permanen. Setelah ini Anda juga akan diminta memasukkan PIN Owner untuk verifikasi akhir.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 text-[12px]">
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 space-y-1">
                <div className="font-bold text-[#991B1B]">Akan Dihapus:</div>
                <ul className="text-[#7F1D1D] space-y-0.5 list-disc list-inside">
                  <li>{state.transactions.length} transaksi penjualan</li>
                  <li>{state.shifts.length} riwayat & selisih shift</li>
                  <li>{state.financeEntries.length} catatan kas / keuangan</li>
                  <li>{state.supplierPurchases.length} pembelian supplier</li>
                  <li>{state.stockLogs.length} log mutasi & opname</li>
                  <li>{state.heldBills.length} hold bill & {pendingSyncCount} antrean sync</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] p-3 space-y-1">
                <div className="font-bold text-[#166534]">Tetap Aman:</div>
                <ul className="text-[#14532D] space-y-0.5 list-disc list-inside">
                  <li>Barang/Jasa ({state.items.length})</li>
                  <li>Kategori ({state.categories.length}) & Promo ({state.promos.length})</li>
                  <li>Resep & Bundling</li>
                  <li>Staf & Akses ({state.staff.length})</li>
                  <li>Pengaturan outlet & 3 printer</li>
                  <li>1 audit log RESET_TRANSAKSI_DUMMY</li>
                </ul>
              </div>
            </div>

            {/* Optional ingredient stock reset */}
            <div className="rounded-xl border border-[#E4E6E2] bg-[#FAFBFA] p-3 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetIngredientStock}
                  onChange={(e) => setResetIngredientStock(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#DC2626]"
                />
                <span className="text-[12px]">
                  <strong className="text-[#141715]">Opsional: Reset stok bahan baku</strong>
                  <span className="block text-[#565E59]">
                    Biarkan tidak dicentang jika ingin mempertahankan jumlah stok bahan baku saat ini.
                  </span>
                </span>
              </label>

              {resetIngredientStock && (
                <div className="flex flex-wrap gap-2 pl-6">
                  <label className="flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer px-3 py-1.5 rounded-lg border border-[#D4D8D1] bg-white">
                    <input
                      type="radio"
                      name="stockResetTarget"
                      checked={stockResetTarget === 'zero'}
                      onChange={() => setStockResetTarget('zero')}
                      className="accent-[#DC2626]"
                    />
                    <span>Reset ke 0</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer px-3 py-1.5 rounded-lg border border-[#D4D8D1] bg-white">
                    <input
                      type="radio"
                      name="stockResetTarget"
                      checked={stockResetTarget === 'initial'}
                      onChange={() => setStockResetTarget('initial')}
                      className="accent-[#DC2626]"
                    />
                    <span>Reset ke stok awal</span>
                  </label>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[#141715]">
                Ketik <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] font-mono">HAPUS</span> untuk mengonfirmasi:
              </label>
              <input
                type="text"
                autoFocus
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder="Ketik HAPUS"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] font-mono text-[13px] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#D4D8D1] bg-white text-[#141715] font-semibold text-[12px] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetConfirmText.trim() !== 'HAPUS' || mode !== 'owner'}
                onClick={() => {
                  if (resetConfirmText.trim() !== 'HAPUS' || mode !== 'owner') return;
                  const opts = { resetIngredientStock, stockResetTarget };
                  setResetModalOpen(false);
                  setResetConfirmText('');
                  onResetOperationalData(opts);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-[12px] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Verifikasi Owner & Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cashier Reimbursement Modal (Owner Only) */}
      {activeReimbShift && mode === 'owner' && (() => {
        const absDiff = Math.abs(activeReimbShift.cashDiff || 0);
        const existingList = activeReimbShift.reimbursements || [];
        const alreadyReplaced = existingList.reduce((sum, r) => sum + r.amount, 0);
        const remainingBefore = Math.max(0, absDiff - alreadyReplaced);
        const inputNominal = parseCurrencyInput(reimbAmountInput);
        const remainingAfter = Math.max(0, remainingBefore - inputNominal);
        return (
          <div
            className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
            onClick={() => setReimbShiftId(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inputNominal <= 0) return;
                onRecordShiftReimbursement({
                  shiftId: activeReimbShift.id,
                  amount: inputNominal,
                  method: reimbMethod,
                  note: reimbNote,
                  markReviewed: reimbMarkReviewed,
                });
                setReimbShiftId(null);
                setReimbAmountInput('');
                setReimbNote('');
                setReimbMarkReviewed(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl border border-[#E4E6E2] shadow-2xl p-5 space-y-4 text-[13px]"
            >
              <div>
                <h3 className="text-[16px] font-bold text-[#141715]">
                  Catat Penggantian Kasir
                </h3>
                <p className="text-[12px] text-[#565E59] mt-0.5">
                  {activeReimbShift.cashierName} · Tutup {formatDateTime(activeReimbShift.closedAt || activeReimbShift.openedAt)}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] text-[12px] tabular-nums">
                <div>
                  <div className="text-[#565E59]">Selisih</div>
                  <div className="font-bold text-[#991B1B] mt-0.5">{formatRupiah(absDiff)}</div>
                </div>
                <div>
                  <div className="text-[#565E59]">Diganti</div>
                  <div className="font-bold text-[#141715] mt-0.5">{formatRupiah(alreadyReplaced)}</div>
                </div>
                <div className="text-right">
                  <div className="text-[#565E59]">Sisa</div>
                  <div className={`font-bold mt-0.5 ${remainingBefore === 0 ? 'text-[#166534]' : 'text-[#991B1B]'}`}>
                    {formatRupiah(remainingBefore)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold">Nominal Diganti (Rp)</label>
                  {remainingBefore > 0 && (
                    <button
                      type="button"
                      onClick={() => setReimbAmountInput(formatThousandsInput(String(remainingBefore)))}
                      className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                    >
                      Isi penuh sisa
                    </button>
                  )}
                </div>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={reimbAmountInput}
                  onChange={(e) => setReimbAmountInput(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-11 px-3 rounded-xl border border-[#D4D8D1] font-bold tabular-nums text-[15px]"
                />
                {inputNominal > 0 && (
                  <div className="text-[11px] text-[#565E59] mt-1 tabular-nums">
                    Sisa selisih setelah dicatat:{' '}
                    <strong className={remainingAfter === 0 ? 'text-[#166534]' : 'text-[#991B1B]'}>
                      {remainingAfter === 0 ? 'Rp0 (Lunas)' : formatRupiah(remainingAfter)}
                    </strong>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1">Metode Penggantian</label>
                <select
                  value={reimbMethod}
                  onChange={(e) => setReimbMethod(e.target.value as ReimbursementMethod)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer</option>
                  <option value="potong_gaji">Potong Gaji</option>
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan (opsional)</label>
                <input
                  type="text"
                  value={reimbNote}
                  onChange={(e) => setReimbNote(e.target.value)}
                  placeholder="Contoh: diganti cash saat tutup toko / potong gaji bulan ini"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>

              {activeReimbShift.needsReview && (
                <label className="flex items-center gap-2 text-[12px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reimbMarkReviewed}
                    onChange={(e) => setReimbMarkReviewed(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>Sekaligus tandai shift ini sudah direview</span>
                </label>
              )}

              {existingList.length > 0 && (
                <div className="border-t border-[#E4E6E2] pt-2.5 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    Riwayat Penggantian ({existingList.length})
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                    {existingList.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2 bg-[#F6F7F5] rounded-lg px-2.5 py-1.5">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">{REIMB_METHOD_LABELS[r.method]}</span>
                          {r.note ? ` · ${r.note}` : ''}
                          <span className="text-[#7A827D] ml-1">({formatDateTime(r.recordedAt)})</span>
                        </div>
                        <span className="font-bold tabular-nums shrink-0">{formatRupiah(r.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReimbShiftId(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#D4D8D1] bg-white text-[#141715] font-semibold text-[12px] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={inputNominal <= 0}
                  className="min-h-[40px] px-4 rounded-xl bg-accent text-white font-bold text-[12px] disabled:opacity-40 cursor-pointer"
                >
                  Simpan Penggantian
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Lightbox Image */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="Bukti Nota"
            className="max-h-[88vh] max-w-full rounded-xl bg-white shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
