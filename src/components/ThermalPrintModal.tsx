import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Printer, Send, X } from 'lucide-react';
import type {
  MenuItem,
  OutletSettings,
  PaperWidth,
  PrintStation,
  Transaction,
} from '../lib/types';
import { buildAllStationTickets } from '../lib/printer';

interface ThermalPrintModalProps {
  open: boolean;
  transaction: Transaction | null;
  settings: OutletSettings;
  allItems: MenuItem[];
  onClose: () => void;
  initialStation?: PrintStation;
}

export function ThermalPrintModal({
  open,
  transaction,
  settings,
  allItems,
  onClose,
  initialStation = 'customer',
}: ThermalPrintModalProps) {
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(settings.defaultPaperWidth);
  const [activeStation, setActiveStation] = useState<PrintStation>(initialStation);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveStation(initialStation);
    const stationCfg = settings.printers?.[initialStation];
    setPaperWidth(stationCfg?.paperWidth || settings.defaultPaperWidth);
    setCopied(false);
    setNotice('');
  }, [open, initialStation, transaction?.id, settings.defaultPaperWidth, settings.printers]);

  const tickets = useMemo(() => {
    if (!transaction) return [];
    return buildAllStationTickets(transaction, settings, paperWidth, allItems);
  }, [transaction, settings, paperWidth, allItems]);

  if (!open || !transaction) return null;

  const currentTicket =
    tickets.find((t) => t.station === activeStation) || tickets[0];

  const handleSelectStation = (station: PrintStation) => {
    setActiveStation(station);
    const cfg = settings.printers?.[station];
    if (cfg?.paperWidth) {
      setPaperWidth(cfg.paperWidth);
    }
  };

  const handleCopyRawBT = async () => {
    if (!currentTicket || currentTicket.skipped) return;
    try {
      await navigator.clipboard.writeText(currentTicket.rawbtUrl);
      setCopied(true);
      setNotice('URL RawBT disalin ke clipboard.');
      window.setTimeout(() => {
        setCopied(false);
        setNotice('');
      }, 2200);
    } catch {
      setNotice('Gagal menyalin otomatis. Gunakan tombol Cetak RawBT atau Print Browser.');
    }
  };

  const handleBrowserPrint = () => {
    if (!currentTicket || currentTicket.skipped) return;
    window.print();
  };

  const handleRawBTPrint = () => {
    if (!currentTicket || currentTicket.skipped) return;
    const anchor = document.createElement('a');
    anchor.href = currentTicket.rawbtUrl;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setNotice(`Perintah RawBT dikirim untuk stasiun ${currentTicket.label}.`);
    window.setTimeout(() => setNotice(''), 2500);
  };

  const preferBrowser = currentTicket?.method === 'browser';

  const handlePrintAllStations = () => {
    const active = tickets.filter((t) => t.enabled && !t.skipped);
    if (active.length === 0) return;
    active.forEach((t, idx) => {
      window.setTimeout(() => {
        if (t.method === 'rawbt') {
          const anchor = document.createElement('a');
          anchor.href = t.rawbtUrl;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        }
      }, idx * 450);
    });
    setNotice(
      `Mengirim ke ${active.length} stasiun (${active.map((t) => t.label).join(', ')}).`
    );
    window.setTimeout(() => setNotice(''), 3000);
  };

  const activeCount = tickets.filter((t) => t.enabled && !t.skipped).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Routing Struk Thermal"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col rounded-t-2xl border border-[#E4E6E2] bg-white sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E4E6E2] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#141715]">
              Routing 3 Struk Thermal ({activeCount}/3 Aktif)
            </h2>
            <p className="mt-0.5 text-xs text-[#565E59] tabular-nums">
              {transaction.orderNo} · {transaction.tableOrQueue || 'Takeaway'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau struk"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Station selector & paper size */}
        <div className="space-y-3 border-b border-[#E4E6E2] px-5 py-3">
          <div className="flex items-center gap-1 rounded-xl bg-[#F2F4F1] p-1">
            {tickets.map((ticket) => {
              const active = ticket.station === activeStation;
              return (
                <button
                  key={ticket.station}
                  type="button"
                  onClick={() => handleSelectStation(ticket.station)}
                  className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#141715] shadow-xs'
                      : 'text-[#565E59] hover:text-[#141715]'
                  }`}
                >
                  <span>{ticket.station === 'customer' ? 'Kasir' : ticket.label}</span>
                  <span className="font-mono text-[10px] opacity-70">
                    {!ticket.enabled ? 'OFF' : ticket.skipped ? '—' : ticket.itemCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#565E59]">
              Kertas ({currentTicket.method === 'browser' ? 'Browser Print' : 'RawBT'})
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-[#F2F4F1] p-0.5">
              {(['58mm', '57x40mm'] as PaperWidth[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`h-8 rounded-md px-3 font-mono text-xs font-medium transition-colors cursor-pointer ${
                    paperWidth === w
                      ? 'bg-white text-[#141715] shadow-xs'
                      : 'text-[#565E59] hover:text-[#141715]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Receipt preview */}
        <div className="flex-1 overflow-y-auto bg-[#F6F7F5] p-5">
          {!currentTicket.enabled ? (
            <div className="rounded-xl border border-dashed border-[#D0D5CE] bg-white px-4 py-10 text-center">
              <p className="text-sm font-medium text-[#141715]">
                Printer {currentTicket.label} dinonaktifkan
              </p>
              <p className="mt-1 text-xs text-[#565E59]">
                Aktifkan kembali di menu Pengaturan bila ingin mencetak stasiun ini.
              </p>
            </div>
          ) : currentTicket.skipped ? (
            <div className="rounded-xl border border-dashed border-[#D0D5CE] bg-white px-4 py-10 text-center">
              <p className="text-sm font-medium text-[#141715]">
                Stasiun {currentTicket.label} dilewati
              </p>
              <p className="mt-1 text-xs text-[#565E59]">
                Tidak ada item untuk stasiun {currentTicket.label} pada transaksi ini.
              </p>
            </div>
          ) : (
            <div className="mx-auto w-fit max-w-full rounded-md border border-[#E0E3DD] bg-white p-4">
              <pre
                id="thermal-print-area"
                data-width={paperWidth}
                className="font-mono text-[11px] leading-[1.4] text-[#141715] whitespace-pre overflow-x-auto"
              >
                {currentTicket.text}
              </pre>
            </div>
          )}

          {!currentTicket.skipped && activeStation !== 'customer' && (
            <p className="mt-3 text-center text-[11px] text-[#565E59]">
              Struk {currentTicket.label} sengaja tidak menampilkan harga.
            </p>
          )}

          {notice && (
            <p className="mt-2.5 text-center text-xs font-medium text-accent">
              {notice}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2 border-t border-[#E4E6E2] bg-white px-5 py-4 pb-safe">
          {activeCount > 1 && (
            <button
              type="button"
              onClick={handlePrintAllStations}
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Cetak Semua {activeCount} Printer (Kasir, Dapur, Bar)
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={currentTicket.skipped}
              onClick={handleRawBTPrint}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
                preferBrowser || activeCount > 1
                  ? 'border border-[#D4D8D2] bg-white text-[#141715] hover:bg-[#F2F4F1]'
                  : 'bg-accent text-white'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              RawBT ({currentTicket.station === 'customer' ? 'Kasir' : currentTicket.label})
            </button>
            <button
              type="button"
              disabled={currentTicket.skipped}
              onClick={handleBrowserPrint}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
                preferBrowser && activeCount <= 1
                  ? 'bg-accent text-white'
                  : 'border border-[#D4D8D2] bg-white text-[#141715] hover:bg-[#F2F4F1]'
              }`}
            >
              <Printer className="h-3.5 w-3.5" />
              Print Browser
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={currentTicket.skipped}
              onClick={() => void handleCopyRawBT()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] px-3 text-xs font-medium text-[#3F4641] hover:bg-[#EBEEEA] disabled:opacity-40 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Tersalin' : 'Salin rawbt:'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[#E4E6E2] bg-white px-3 text-xs font-medium text-[#141715] hover:bg-[#F2F4F1] cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
