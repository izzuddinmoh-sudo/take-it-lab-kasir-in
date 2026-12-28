import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Handshake,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  ConsignmentPaymentMethod,
  ConsignmentRecord,
} from '../lib/types';
import {
  formatDateTime,
  formatRupiah,
  formatThousandsInput,
  parseCurrencyInput,
  parseNumericInput,
  todayIsoDate,
} from '../lib/format';
import { compressImageFile, daysAgoIsoDate, isDateInRange } from '../lib/image';

interface ConsignmentViewProps {
  state: AppState;
  onSaveConsignment: (payload: {
    id?: string;
    consignorName: string;
    itemName: string;
    qtyInitial: number;
    unitCost: number;
    sellPrice: number;
    paymentMethod: ConsignmentPaymentMethod;
    receiptImage?: string;
    note: string;
  }) => void;
  onSettleConsignment: (payload: {
    id: string;
    qtySoldAdd: number;
    qtyReturnedAdd: number;
    payAmount: number;
    paymentMethod: ConsignmentPaymentMethod;
    recordFinance: boolean;
    includeInCashDrawer: boolean;
  }) => void;
  onDeleteConsignment: (id: string) => void;
}

const PAY_LABEL: Record<ConsignmentPaymentMethod, string> = {
  unpaid: 'Belum Lunas',
  cash: 'Tunai',
  transfer: 'Transfer',
  qris: 'QRIS',
};

export const ConsignmentView: React.FC<ConsignmentViewProps> = ({
  state,
  onSaveConsignment,
  onSettleConsignment,
  onDeleteConsignment,
}) => {
  const [dateFrom, setDateFrom] = useState(daysAgoIsoDate(30));
  const [dateTo, setDateTo] = useState(todayIsoDate());
  const [showAdd, setShowAdd] = useState(false);

  const [consignorName, setConsignorName] = useState('');
  const [itemName, setItemName] = useState('');
  const [qtyInitial, setQtyInitial] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ConsignmentPaymentMethod>('unpaid');
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [note, setNote] = useState('');

  const [settleTarget, setSettleTarget] = useState<ConsignmentRecord | null>(null);
  const [qtySoldAdd, setQtySoldAdd] = useState('');
  const [qtyReturnedAdd, setQtyReturnedAdd] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<ConsignmentPaymentMethod>('cash');
  const [recordFinance, setRecordFinance] = useState(true);
  const [cashDrawer, setCashDrawer] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const activeShift = state.shifts.find((s) => s.status === 'open') || null;
  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const filtered = useMemo(
    () => state.consignments.filter((c) => isDateInRange(c.createdAt, dateFrom, dateTo)),
    [state.consignments, dateFrom, dateTo]
  );

  const totalDebt = filtered.reduce((sum, c) => {
    const due = c.qtySold * c.unitCost;
    return sum + Math.max(0, due - c.paidAmount);
  }, 0);
  const totalMargin = filtered.reduce(
    (sum, c) => sum + c.qtySold * (c.sellPrice - c.unitCost),
    0
  );

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setReceiptImage(dataUrl);
    } catch {
      flash('Gagal memproses foto nota.');
    }
  };

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-5xl mx-auto pb-16">
      {toast && (
        <div className="fixed top-4 right-4 z-[80] bg-accent text-white px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-[#141715]">Titip Barang (Konsinyasi)</h1>
          <p className="text-[13px] text-[#565E59]">
            Catat barang titipan, penjualan, retur, dan metode pembayaran setor ke penitip.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setConsignorName('');
            setItemName('');
            setQtyInitial('');
            setUnitCost('');
            setSellPrice('');
            setPaymentMethod('unpaid');
            setReceiptImage(undefined);
            setNote('');
            setShowAdd(true);
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-accent text-white text-[13px] font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Titip Barang Baru</span>
        </button>
      </div>

      {/* Summary & Date Range */}
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-[#E4E6E2] p-4">
          <div className="text-[12px] text-[#565E59]">Belum Disetor ke Penitip</div>
          <div className="text-[18px] font-bold text-[#991B1B] tabular-nums mt-1">
            {formatRupiah(totalDebt)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E4E6E2] p-4">
          <div className="text-[12px] text-[#565E59]">Margin Toko (Terjual)</div>
          <div className="text-[18px] font-bold text-[#166534] tabular-nums mt-1">
            {formatRupiah(totalMargin)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E4E6E2] p-3 flex items-center gap-2 text-[12px]">
          <div className="flex-1">
            <label className="block text-[#565E59] mb-1">Dari</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-9 px-2 rounded-lg border border-[#D4D8D1]"
            />
          </div>
          <div className="flex-1">
            <label className="block text-[#565E59] mb-1">Sampai</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-9 px-2 rounded-lg border border-[#D4D8D1]"
            />
          </div>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px] text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                <th className="py-3 px-4">Penitip / Barang</th>
                <th className="py-3 px-3 text-right">Titip / Jual / Sisa</th>
                <th className="py-3 px-3 text-right">Setor / Jual</th>
                <th className="py-3 px-3">Pembayaran</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E6E2]/80">
              {filtered.map((c) => {
                const remaining = Math.max(0, c.qtyInitial - c.qtySold - c.qtyReturned);
                const dueTotal = c.qtySold * c.unitCost;
                const unpaid = Math.max(0, dueTotal - c.paidAmount);
                return (
                  <tr key={c.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#141715] flex items-center gap-1.5">
                        <Handshake className="w-3.5 h-3.5 text-accent shrink-0" />
                        <span>{c.itemName}</span>
                      </div>
                      <div className="text-[11px] text-[#565E59] mt-0.5">
                        {c.consignorName} · {formatDateTime(c.createdAt)}
                        {c.note ? ` · ${c.note}` : ''}
                      </div>
                      {c.receiptImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(c.receiptImage || null)}
                          className="mt-1 text-[11px] font-semibold text-accent underline"
                        >
                          Lihat Foto Nota
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div className="font-semibold">
                        {c.qtyInitial} / <span className="text-[#166534]">{c.qtySold}</span> /{' '}
                        <span className="text-accent">{remaining}</span>
                      </div>
                      {c.qtyReturned > 0 && (
                        <div className="text-[11px] text-[#565E59]">Retur: {c.qtyReturned}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div>Setor: {formatRupiah(c.unitCost)}</div>
                      <div className="text-[11px] text-[#565E59]">
                        Jual: {formatRupiah(c.sellPrice)}
                      </div>
                    </td>
                    <td className="py-3 px-3 tabular-nums">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          unpaid > 0
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#DCFCE7] text-[#166534]'
                        }`}
                      >
                        {PAY_LABEL[c.paymentMethod]}
                      </span>
                      <div className="text-[11px] text-[#565E59] mt-1">
                        Dibayar: {formatRupiah(c.paidAmount)}
                        {unpaid > 0 && (
                          <span className="text-[#991B1B] font-semibold">
                            {' '}· Kurang {formatRupiah(unpaid)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSettleTarget(c);
                            setQtySoldAdd('');
                            setQtyReturnedAdd('');
                            setPayAmount('');
                            setPayMethod(c.paymentMethod === 'unpaid' ? 'cash' : c.paymentMethod);
                            setRecordFinance(true);
                            setCashDrawer(false);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-accent text-white text-[12px] font-semibold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Setor / Jual</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteConsignment(c.id);
                            flash('Data titipan dihapus.');
                          }}
                          className="w-8 h-8 rounded-lg border border-[#FECACA] text-[#991B1B] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#565E59]">
                    Tidak ada data titip barang pada rentang tanggal ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Consignment Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!consignorName.trim() || !itemName.trim()) return;
              const qty = parseNumericInput(qtyInitial);
              const cost = parseCurrencyInput(unitCost);
              const sell = parseCurrencyInput(sellPrice);
              if (qty <= 0 || cost <= 0 || sell <= 0) return;
              onSaveConsignment({
                consignorName: consignorName.trim(),
                itemName: itemName.trim(),
                qtyInitial: qty,
                unitCost: cost,
                sellPrice: sell,
                paymentMethod,
                receiptImage,
                note: note.trim(),
              });
              setShowAdd(false);
              flash('Barang titipan berhasil ditambahkan.');
            }}
            className="bg-white w-full sm:max-w-md max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">Titip Barang Baru</h3>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <div>
                <label className="block font-semibold mb-1">Nama Penitip / Supplier</label>
                <input
                  required
                  value={consignorName}
                  onChange={(e) => setConsignorName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nama Barang</label>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Qty Titip</label>
                  <input
                    required
                    type="number"
                    inputMode="numeric"
                    value={qtyInitial}
                    onChange={(e) => setQtyInitial(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Harga Setor</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={unitCost}
                    onChange={(e) => setUnitCost(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Harga Jual</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Metode Pembayaran Setor</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as ConsignmentPaymentMethod)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value="unpaid">Belum Lunas (Setor Belakangan)</option>
                  <option value="cash">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Foto Nota Titipan (opsional)</label>
                <label className="flex items-center justify-center gap-2 h-11 rounded-xl border border-dashed border-[#CBD0C8] bg-[#F6F7F5] cursor-pointer text-[12px] font-semibold text-[#141715]">
                  <Camera className="w-4 h-4 text-accent" />
                  <span>{receiptImage ? 'Ganti Foto Nota' : 'Upload Foto Nota'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleUploadReceipt} />
                </label>
                {receiptImage && (
                  <img src={receiptImage} alt="Nota" className="mt-2 h-24 rounded-lg object-cover border" />
                )}
              </div>
              <div>
                <label className="block font-semibold mb-1">Catatan</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Jadwal ambil/setor"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-accent text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Settle Modal */}
      {settleTarget && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSettleConsignment({
                id: settleTarget.id,
                qtySoldAdd: parseNumericInput(qtySoldAdd),
                qtyReturnedAdd: parseNumericInput(qtyReturnedAdd),
                payAmount: parseCurrencyInput(payAmount),
                paymentMethod: payMethod,
                recordFinance,
                includeInCashDrawer: recordFinance && cashDrawer && Boolean(activeShift),
              });
              setSettleTarget(null);
              flash('Setoran & penjualan titipan diperbarui.');
            }}
            className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
          >
            <h3 className="font-bold text-[15px]">Update & Setor · {settleTarget.itemName}</h3>
            <div className="text-[12px] text-[#565E59] tabular-nums">
              Sisa etalase: {Math.max(0, settleTarget.qtyInitial - settleTarget.qtySold - settleTarget.qtyReturned)} · Sudah dibayar: {formatRupiah(settleTarget.paidAmount)}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Tambah Terjual</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={qtySoldAdd}
                  onChange={(e) => setQtySoldAdd(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tambah Retur</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={qtyReturnedAdd}
                  onChange={(e) => setQtyReturnedAdd(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Nominal Setor (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={payAmount}
                  onChange={(e) => setPayAmount(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Metode Bayar</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as ConsignmentPaymentMethod)}
                  className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value="cash">Tunai</option>
                  <option value="transfer">Transfer</option>
                  <option value="qris">QRIS</option>
                  <option value="unpaid">Belum Lunas</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5 text-[12px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordFinance}
                  onChange={(e) => setRecordFinance(e.target.checked)}
                  className="w-4 h-4 accent-[#1B4332]"
                />
                <span>Catat setoran ke Pengeluaran Keuangan</span>
              </label>
              {recordFinance && activeShift && payMethod === 'cash' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cashDrawer}
                    onChange={(e) => setCashDrawer(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span>Potong Cash Drawer shift aktif</span>
                </label>
              )}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-accent text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox Image */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage}
            alt="Foto Nota"
            className="max-h-[88vh] max-w-full rounded-xl bg-white shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
