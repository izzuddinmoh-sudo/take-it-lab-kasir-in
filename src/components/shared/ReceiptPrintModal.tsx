import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bluetooth,
  BluetoothConnected,
  CheckCircle2,
  Printer,
  Unlink,
  X,
} from 'lucide-react';
import type {
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  ThermalPaperWidth,
} from '../../types/warkop';
import { formatRupiah } from '../../utils/loyalty';
import {
  buildEscPosBytes,
  buildReceiptData,
  connectBluetoothPrinter,
  isWebBluetoothSupported,
  PAPER_LINE_CHARS,
  triggerThermalBrowserPrint,
  type ConnectedBluetoothPrinter,
} from '../../utils/thermalPrint';
import { BRAND_LOGO_SRC } from './BrandLogo';

interface ReceiptPrintModalProps {
  order: Pesanan | null;
  pengaturan: PengaturanWarkop;
  customer?: Pelanggan | null;
  menuList?: MenuItem[];
  onClose: () => void;
}

export function ReceiptPrintModal({
  order,
  pengaturan,
  customer = null,
  menuList = [],
  onClose,
}: ReceiptPrintModalProps) {
  const defaultWidth: ThermalPaperWidth =
    pengaturan.paperWidth === '80mm' ? '80mm' : '58mm';
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(defaultWidth);
  const [printer, setPrinter] = useState<ConnectedBluetoothPrinter | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isPrintingBt, setIsPrintingBt] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const printerRef = useRef<ConnectedBluetoothPrinter | null>(null);

  useEffect(() => {
    setPaperWidth(defaultWidth);
  }, [defaultWidth, order?.id]);

  useEffect(() => {
    printerRef.current = printer;
  }, [printer]);

  useEffect(() => {
    return () => {
      try {
        printerRef.current?.disconnect();
      } catch {
        // Abaikan error saat membersihkan koneksi Bluetooth
      }
    };
  }, []);

  useEffect(() => {
    if (!order) {
      setNotice(null);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  const receipt = useMemo(() => {
    if (!order) return null;
    return buildReceiptData(order, pengaturan, customer, menuList);
  }, [order, pengaturan, customer, menuList]);

  if (!order || !receipt) return null;

  const lineChars = PAPER_LINE_CHARS[paperWidth];
  const dashedLine = '-'.repeat(lineChars);
  const isWide = paperWidth === '80mm';
  const btSupported = isWebBluetoothSupported();

  const handleConnectAndPrint = async () => {
    setNotice(null);
    if (!btSupported) {
      setNotice({
        tone: 'warn',
        text: 'Browser/perangkat ini belum mendukung Web Bluetooth ESC/POS (umumnya hanya tersedia di Chrome/Edge Android & desktop via HTTPS). Silakan gunakan tombol "Cetak / PDF" untuk mencetak lewat dialog browser.',
      });
      return;
    }

    if (printer) {
      setIsPrintingBt(true);
      try {
        const bytes = buildEscPosBytes(receipt, paperWidth);
        await printer.write(bytes);
        setNotice({
          tone: 'ok',
          text: `Nota berhasil dikirim ke ${printer.name} (${paperWidth}, ${lineChars} karakter/baris).`,
        });
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal mengirim data ke printer Bluetooth.';
        setNotice({
          tone: 'warn',
          text: `${msg} Anda tetap bisa memakai tombol "Cetak / PDF" sebagai alternatif.`,
        });
      } finally {
        setIsPrintingBt(false);
      }
      return;
    }

    setIsConnecting(true);
    try {
      const connected = await connectBluetoothPrinter();
      setPrinter(connected);
      setNotice({
        tone: 'ok',
        text: `Terhubung ke ${connected.name}. Klik "Cetak via Bluetooth" untuk mengirim nota (${paperWidth}).`,
      });
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : '';
      const isCancelled = /cancelled|canceled/i.test(rawMsg);
      setNotice({
        tone: 'warn',
        text: isCancelled
          ? 'Pemilihan printer Bluetooth dibatalkan. Anda juga dapat mencetak lewat tombol "Cetak / PDF".'
          : `${rawMsg || 'Tidak dapat terhubung ke printer Bluetooth.'}`,
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    try {
      printer?.disconnect();
    } catch {
      // Abaikan error disconnect
    }
    setPrinter(null);
    setNotice(null);
  };

  const modalContent = (
    <div
      id="thermal-receipt-print-portal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau nota ${order.kodePesanan}`}
    >
      <div
        className="no-print fixed inset-0 bg-ink/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-float">
        {/* Header modal (disembunyikan saat print) */}
        <div className="no-print flex items-start justify-between gap-3 border-b border-line/80 px-5 py-4">
          <div className="min-w-0 space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-pandan">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pratinjau Nota Thermal</span>
            </div>
            <h3 className="text-base font-bold text-ink truncate">
              {order.kodePesanan} · {order.namaPelanggan}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau nota"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas text-muted hover:bg-subtle hover:text-ink transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pilihan cepat ukuran kertas */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-canvas/80 px-5 py-2.5 text-xs">
          <span className="font-medium text-muted">
            Ukuran kertas ({lineChars} karakter/baris):
          </span>
          <div className="inline-flex items-center rounded-full border border-line bg-surface p-0.5">
            {(['58mm', '80mm'] as ThermalPaperWidth[]).map((w) => {
              const active = paperWidth === w;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  aria-pressed={active}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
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
        </div>

        {/* Area pratinjau struk monokrom (satu-satunya yang dicetak) */}
        <div className="flex-1 overflow-y-auto bg-subtle/60 p-4 sm:p-6 flex justify-center items-start">
          <article
            id="thermal-receipt-sheet"
            className={`w-full rounded-sm border border-neutral-300 bg-white font-receipt text-black shadow-soft transition-[max-width] duration-150 ${
              isWide
                ? 'max-w-[320px] px-4 py-4 text-[11px] leading-[1.4]'
                : 'max-w-[236px] px-3 py-3.5 text-[10px] leading-[1.35]'
            }`}
          >
            {/* Header struk (rata tengah) */}
            <header className="text-center space-y-0.5">
              <div className="flex justify-center pb-1">
                <img
                  src={BRAND_LOGO_SRC}
                  alt={`Logo ${receipt.namaWarkop}`}
                  className={`rounded-full object-contain bg-white border border-black grayscale contrast-150 brightness-95 p-[2px] ${
                    isWide ? 'h-12 w-12' : 'h-10 w-10'
                  }`}
                />
              </div>
              <p className={`font-bold tracking-wide text-black uppercase ${isWide ? 'text-[14px]' : 'text-[12px]'}`}>
                {receipt.namaWarkop}
              </p>
              <p className="font-semibold text-black">{receipt.tagline}</p>
              {receipt.alamat && (
                <p className="text-black break-words">{receipt.alamat}</p>
              )}
              <p className="text-black tabular-nums">WA: {receipt.whatsappDisplay}</p>
              <p className="text-black">{receipt.jamOperasional}</p>
            </header>

            <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
              {dashedLine}
            </p>

            {/* Info Transaksi */}
            <section className="space-y-0.5 text-black">
              <div className="flex justify-between gap-2">
                <span>No. Order</span>
                <span className="font-bold tabular-nums">{receipt.kodePesanan}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Waktu</span>
                <span className="tabular-nums text-right">{receipt.tanggalJam}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pelanggan</span>
                <span className="text-right font-semibold break-words">
                  {receipt.namaPelanggan}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Tipe</span>
                <span className="text-right break-words">{receipt.tipePesananLabel}</span>
              </div>
              {receipt.alamatPengiriman && (
                <p className="pt-0.5 break-words">
                  Alamat: {receipt.alamatPengiriman}
                </p>
              )}
            </section>

            <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
              {dashedLine}
            </p>

            {/* Daftar Item */}
            <section className="space-y-1.5 text-black">
              {receipt.items.map((item, idx) => (
                <div key={`${item.namaMenu}-${idx}`} className="space-y-0.5">
                  <p className="font-bold break-words">{item.namaMenu}</p>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span>
                      {item.jumlah} x {formatRupiah(item.hargaSatuan)}
                      {item.hargaNormal ? (
                        <>
                          {' '}
                          <span className="line-through font-normal">
                            {formatRupiah(item.hargaNormal)}
                          </span>
                        </>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-semibold">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>
                  {item.catatan && (
                    <p className="pl-2 text-black break-words">
                      Catatan: {item.catatan}
                    </p>
                  )}
                </div>
              ))}
            </section>

            {receipt.catatanUmum && (
              <>
                <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
                  {dashedLine}
                </p>
                <p className="text-black break-words">
                  Catatan: {receipt.catatanUmum}
                </p>
              </>
            )}

            <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
              {dashedLine}
            </p>

            {/* Ringkasan Pembayaran */}
            <section className="space-y-0.5 text-black tabular-nums">
              <div className="flex justify-between gap-2">
                <span>Subtotal</span>
                <span>{formatRupiah(receipt.subtotalProduk)}</span>
              </div>
              {receipt.ongkir > 0 && (
                <div className="flex justify-between gap-2">
                  <span>Ongkir Kurir</span>
                  <span>{formatRupiah(receipt.ongkir)}</span>
                </div>
              )}
              <div
                className={`flex items-baseline justify-between gap-2 pt-1 font-bold ${
                  isWide ? 'text-[14px]' : 'text-[12px]'
                }`}
              >
                <span>TOTAL</span>
                <span>{formatRupiah(receipt.totalBayar)}</span>
              </div>
              <div className="flex justify-between gap-2 pt-0.5">
                <span>Metode</span>
                <span className="font-semibold">{receipt.metodeBayarLabel}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Status</span>
                <span className="font-bold">{receipt.statusBayarLabel}</span>
              </div>
            </section>

            {/* Info Stamp (jika transaksi >= minimal stamp atau stamp sudah diberikan) */}
            {receipt.showStampInfo &&
              (receipt.stampSummaryText || receipt.stampProgressText) && (
                <>
                  <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
                    {dashedLine}
                  </p>
                  <section className="text-center space-y-0.5 text-black">
                    <p className="font-bold">INFO STAMP</p>
                    {receipt.stampSummaryText && <p>{receipt.stampSummaryText}</p>}
                    {receipt.stampProgressText && <p>{receipt.stampProgressText}</p>}
                  </section>
                </>
              )}

            <p className="my-1.5 overflow-hidden whitespace-nowrap text-center text-black select-none">
              {dashedLine}
            </p>

            {/* Footer struk (rata tengah) */}
            <footer className="text-center space-y-0.5 text-black">
              <p className="font-semibold">Terima kasih telah berkunjung!</p>
              <p className="break-words">
                IG {receipt.instagramHandle} | TikTok {receipt.tiktokHandle}
              </p>
              <p className="text-[9px] pt-0.5">© 2026 takeit</p>
            </footer>
          </article>
        </div>

        {/* Status Bluetooth / fallback */}
        {notice && (
          <div
            role="status"
            className={`no-print mx-5 mt-3 flex items-start justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              notice.tone === 'ok'
                ? 'border-sage-line bg-pandan-soft/70 text-ink'
                : 'border-gold-line bg-gold-soft/80 text-ink'
            }`}
          >
            <span className="inline-flex items-start gap-2">
              {notice.tone === 'ok' && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-pandan" aria-hidden="true" />
              )}
              <span>{notice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 text-muted hover:text-ink"
              aria-label="Tutup pemberitahuan printer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Tombol aksi printer */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-line/80 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConnectAndPrint}
              disabled={isConnecting || isPrintingBt}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                printer
                  ? 'border-sage-line bg-pandan-soft text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan'
                  : 'border-line bg-canvas text-ink hover:border-pandan hover:bg-pandan-soft/60'
              }`}
            >
              {printer ? (
                <BluetoothConnected className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Bluetooth className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isConnecting
                  ? 'Menghubungkan...'
                  : isPrintingBt
                  ? 'Mengirim...'
                  : printer
                  ? `Cetak via Bluetooth (${printer.name})`
                  : 'Hubungkan Printer Bluetooth'}
              </span>
            </button>
            {printer && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-canvas text-muted hover:border-alert hover:text-alert transition-colors"
                title="Putuskan printer Bluetooth"
                aria-label="Putuskan printer Bluetooth"
              >
                <Unlink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => triggerThermalBrowserPrint(paperWidth)}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-pandan px-5 py-2 text-xs font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Cetak / PDF ({paperWidth})</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
