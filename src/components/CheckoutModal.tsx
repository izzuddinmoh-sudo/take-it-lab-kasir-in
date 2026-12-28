import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CartItem, MenuItem, PaymentMethod, SalesChannel, StaffMember } from '../lib/types';
import {
  calculateCartTax,
  channelLabel,
  formatRupiah,
  formatThousandsInput,
  parseCurrencyInput,
  parseNumericInput,
} from '../lib/format';

interface CheckoutModalProps {
  open: boolean;
  channel: SalesChannel;
  cart: CartItem[];
  allItems: MenuItem[];
  subtotal: number;
  initialDiscount: number;
  initialTable: string;
  taxEnabled: boolean;
  taxName: string;
  taxRatePct: number;
  taxInclusive: boolean;
  staffList: StaffMember[];
  defaultStaffId?: string;
  onConfirm: (payload: {
    tableOrQueue: string;
    discount: number;
    paymentMethod: PaymentMethod;
    amountPaid: number;
    staffId?: string;
    staffName?: string;
    visitorCount: number;
  }) => void;
  onClose: () => void;
}

export function CheckoutModal({
  open,
  channel,
  cart,
  allItems,
  subtotal,
  initialDiscount,
  initialTable,
  taxEnabled,
  taxName,
  taxRatePct,
  taxInclusive,
  staffList,
  defaultStaffId,
  onConfirm,
  onClose,
}: CheckoutModalProps) {
  const [tableOrQueue, setTableOrQueue] = useState(initialTable);
  const [discountStr, setDiscountStr] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paidStr, setPaidStr] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState(defaultStaffId || '');
  const [visitorStr, setVisitorStr] = useState('');

  const discount = Math.min(subtotal, parseCurrencyInput(discountStr));
  const taxSummary = calculateCartTax(cart, discount, allItems, {
    taxEnabled,
    taxName,
    taxRatePct,
    taxInclusive,
  });
  const taxAmount = taxSummary.taxAmount;
  const total = taxSummary.total;

  useEffect(() => {
    if (!open) return;
    setTableOrQueue(initialTable);
    setDiscountStr(initialDiscount > 0 ? formatThousandsInput(String(initialDiscount)) : '');
    setMethod(channel === 'offline' ? 'cash' : 'qris');
    setPaidStr('');
    setVisitorStr('');
    setSelectedStaffId(defaultStaffId || staffList.find((s) => s.active)?.id || '');
  }, [open, subtotal, initialDiscount, initialTable, channel, defaultStaffId, staffList]);

  if (!open) return null;

  const parsedPaid = parseCurrencyInput(paidStr);
  const amountPaid = method === 'cash' ? parsedPaid : total;
  const change = method === 'cash' ? Math.max(0, amountPaid - total) : 0;
  const canSubmit = total >= 0 && (method !== 'cash' || amountPaid >= total);
  const selectedStaff = staffList.find((s) => s.id === selectedStaffId);

  const quickCashValues = [
    { label: 'Uang Pas', value: total },
    { label: '20rb', value: 20000 },
    { label: '50rb', value: 50000 },
    { label: '100rb', value: 100000 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-t-2xl border border-[#E4E6E2] bg-white p-5 pb-safe sm:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141715]">Pembayaran</h2>
            <p className="mt-0.5 text-xs text-[#565E59]">
              Channel {channelLabel(channel)} · 3 Struk: Kasir, Dapur, Bar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pembayaran"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="checkout-table"
                className="mb-1 block text-xs font-medium text-[#565E59]"
              >
                {channel === 'offline' ? 'Meja / Antrean' : 'Kode Order Online'}
              </label>
              <input
                id="checkout-table"
                type="text"
                value={tableOrQueue}
                onChange={(e) => setTableOrQueue(e.target.value)}
                placeholder={channel === 'offline' ? 'Takeaway' : 'GF-102'}
                className="h-10 w-full rounded-xl border border-[#D8DCD6] bg-white px-3 text-sm text-[#141715] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="checkout-discount"
                className="mb-1 block text-xs font-medium text-[#565E59]"
              >
                Diskon (Rp)
              </label>
              <input
                id="checkout-discount"
                type="text"
                inputMode="numeric"
                value={discountStr}
                placeholder="0"
                onChange={(e) => setDiscountStr(formatThousandsInput(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#D8DCD6] bg-white px-3 font-mono text-sm tabular-nums text-[#141715] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="checkout-staff"
                className="mb-1 block text-xs font-medium text-[#565E59]"
              >
                Petugas (Komisi)
              </label>
              <select
                id="checkout-staff"
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#D8DCD6] bg-white px-2 text-xs text-[#141715]"
              >
                {staffList
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.commissionPct}%)
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="checkout-visitor"
                className="mb-1 block text-xs font-medium text-[#565E59]"
              >
                Jml Pengunjung
              </label>
              <input
                id="checkout-visitor"
                type="number"
                min={1}
                inputMode="numeric"
                value={visitorStr}
                placeholder="1"
                onChange={(e) => setVisitorStr(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#D8DCD6] bg-white px-3 font-mono text-sm tabular-nums text-[#141715] outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] px-4 py-3 text-xs">
            <div className="flex items-center justify-between text-[#565E59]">
              <span>Subtotal ({channelLabel(channel)})</span>
              <span className="font-mono tabular-nums">{formatRupiah(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="mt-1 flex items-center justify-between text-[#991B1B]">
                <span>Diskon</span>
                <span className="font-mono tabular-nums">-{formatRupiah(discount)}</span>
              </div>
            )}
            {taxEnabled && taxRatePct > 0 && (taxAmount > 0 || taxSummary.hasExempt) && (
              <div className="mt-1 flex items-center justify-between text-[#92400E]">
                <span>{taxSummary.summaryLabel}</span>
                <span className="font-mono tabular-nums">
                  {taxAmount === 0
                    ? 'Rp 0'
                    : taxSummary.hasInclusive && !taxSummary.hasExclusive
                      ? formatRupiah(taxAmount)
                      : `+${formatRupiah(taxAmount)}`}
                </span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-[#E4E6E2] pt-2 text-base font-bold text-[#141715]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatRupiah(total)}</span>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#565E59]">Metode Bayar</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'cash', label: 'Tunai' },
                  { id: 'qris', label: 'QRIS' },
                  { id: 'transfer', label: 'Transfer' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    method === m.id
                      ? 'border-accent bg-[#EBF3EE] text-accent'
                      : 'border-[#E4E6E2] bg-white text-[#3F4641] hover:bg-[#F6F7F5]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {method === 'cash' && (
            <div>
              <label
                htmlFor="checkout-paid"
                className="mb-1 block text-xs font-medium text-[#565E59]"
              >
                Uang Diterima (Rp)
              </label>
              <input
                id="checkout-paid"
                type="text"
                inputMode="numeric"
                value={paidStr}
                placeholder="0"
                onChange={(e) => setPaidStr(formatThousandsInput(e.target.value))}
                className="h-11 w-full rounded-xl border border-[#D8DCD6] bg-white px-3 font-mono text-base font-semibold tabular-nums text-[#141715] outline-none"
              />
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {quickCashValues.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setPaidStr(formatThousandsInput(String(q.value)))}
                    className="h-9 rounded-lg border border-[#E4E6E2] bg-[#F6F7F5] text-xs font-medium text-[#141715] hover:bg-[#EBEEEA] cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-sm">
                <span className="text-[#565E59]">Kembalian</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    amountPaid < total ? 'text-[#991B1B]' : 'text-[#166534]'
                  }`}
                >
                  {amountPaid < total
                    ? 'Kurang ' + formatRupiah(total - amountPaid)
                    : formatRupiah(change)}
                </span>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={() =>
            onConfirm({
              tableOrQueue:
                tableOrQueue.trim() ||
                (channel === 'offline' ? 'Takeaway' : channelLabel(channel)),
              discount,
              paymentMethod: method,
              amountPaid,
              staffId: selectedStaff?.id,
              staffName: selectedStaff?.name,
              visitorCount: Math.max(1, Math.floor(parseNumericInput(visitorStr)) || 1),
            })
          }
          className="mt-5 h-12 w-full rounded-xl bg-accent text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          Selesaikan & Cetak 3 Struk
        </button>
      </div>
    </div>
  );
}
