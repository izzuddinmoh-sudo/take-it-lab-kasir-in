import { useEffect } from 'react';
import { QrCode, X } from 'lucide-react';
import type { Pesanan } from '../../types/warkop';
import { isSafeImageSrc } from '../../utils/image';
import { formatJam, formatRupiah, formatTanggalSingkat } from '../../utils/loyalty';

interface PaymentProofModalProps {
  order: Pesanan | null;
  onClose: () => void;
}

export function PaymentProofModal({ order, onClose }: PaymentProofModalProps) {
  useEffect(() => {
    if (!order) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order || !isSafeImageSrc(order.buktiBayarUrl)) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Bukti pembayaran ${order.kodePesanan}`}
    >
      <div
        className="fixed inset-0 bg-ink/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-surface shadow-float border border-line/80">
        <div className="flex items-start justify-between gap-3 border-b border-line/80 px-5 py-4">
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-pandan">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bukti Pembayaran QRIS</span>
            </div>
            <h3 className="text-base font-bold text-ink truncate">
              {order.kodePesanan} · {order.namaPelanggan}
            </h3>
            <p className="text-xs text-muted tabular-nums">
              Total:{' '}
              <span className="font-mono font-semibold text-pandan-deep">
                {formatRupiah(order.totalBayar)}
              </span>{' '}
              · {formatTanggalSingkat(order.dibuatPada)}, {formatJam(order.dibuatPada)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup bukti pembayaran"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas text-muted hover:bg-subtle hover:text-ink transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-canvas p-4 flex items-center justify-center">
          <div className="overflow-hidden rounded-2xl border border-line bg-white p-2 shadow-soft max-w-full">
            <img
              src={order.buktiBayarUrl}
              alt={`Bukti transfer QRIS untuk ${order.kodePesanan}`}
              referrerPolicy="no-referrer"
              className="max-h-[62dvh] w-auto max-w-full object-contain"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/80 px-5 py-3.5">
          <p className="text-xs text-muted leading-snug max-w-xs">
            Pastikan nominal transfer sesuai dengan total bayar sebelum memproses pesanan.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-full bg-pandan px-5 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
