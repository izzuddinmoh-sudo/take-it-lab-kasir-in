import { Fragment, useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  MapPin,
  Printer,
  QrCode,
  Search,
} from 'lucide-react';
import type {
  LogStamp,
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
} from '../../types/warkop';
import { isSafeImageSrc } from '../../utils/image';
import {
  formatJam,
  formatRupiah,
  formatTanggalSingkat,
  getOrderPaymentMethod,
  getOrderServingLabel,
  getSafeExternalUrl,
  NAMA_BULAN_ID,
  normalizePhoneDigits,
  toDateInputValue,
} from '../../utils/loyalty';
import { PaymentProofModal } from '../shared/PaymentProofModal';
import { ReceiptPrintModal } from '../shared/ReceiptPrintModal';

interface OwnerReportPanelProps {
  pengaturan: PengaturanWarkop;
  pesananList: Pesanan[];
  pelangganList?: Pelanggan[];
  menuList?: MenuItem[];
  logStamp: LogStamp[];
}

type PeriodMode = 'bulanan' | 'rentang';
type ReportStatusFilter = 'semua' | 'selesai' | 'dibatalkan';

const UNASSIGNED_CASHIER = '__tanpa_kasir__';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function parseLocalDayBoundary(dateStr: string, endOfDay: boolean): number | null {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const dt = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function ProportionBar({ ratio, isTop = false }: { ratio: number; isTop?: boolean }) {
  const pct = Math.min(100, Math.max(4, Math.round(ratio * 100)));
  return (
    <svg viewBox="0 0 100 6" className="h-1.5 w-full overflow-hidden rounded-full" aria-hidden="true">
      <rect width="100" height="6" rx="3" fill="#f4ebe0" />
      <rect width={pct} height="6" rx="3" fill={isTop ? '#ea580c' : '#c29b7d'} />
    </svg>
  );
}

export function OwnerReportPanel({
  pengaturan,
  pesananList,
  pelangganList = [],
  menuList = [],
  logStamp,
}: OwnerReportPanelProps) {
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<PeriodMode>('bulanan');
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [startDate, setStartDate] = useState<string>(() =>
    toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [endDate, setEndDate] = useState<string>(() => toDateInputValue(now));
  const [cashierFilter, setCashierFilter] = useState<string>('semua');
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [proofModalOrder, setProofModalOrder] = useState<Pesanan | null>(null);
  const [receiptModalOrder, setReceiptModalOrder] = useState<Pesanan | null>(null);

  const finalizedOrders = useMemo(
    () => pesananList.filter((o) => o.status === 'selesai' || o.status === 'dibatalkan'),
    [pesananList]
  );

  const pendingCount = useMemo(
    () => pesananList.filter((o) => o.status === 'menunggu').length,
    [pesananList]
  );

  const currentYear = now.getFullYear();

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1]);
    for (const o of finalizedOrders) {
      const y = new Date(o.diselesaikanPada || o.dibuatPada).getFullYear();
      if (Number.isFinite(y)) years.add(y);
    }
    for (const l of logStamp) {
      const y = new Date(l.dibuatPada).getFullYear();
      if (Number.isFinite(y)) years.add(y);
    }
    return [...years].sort((a, b) => b - a);
  }, [finalizedOrders, logStamp, currentYear]);

  const { cashierOptions, hasUnassigned } = useMemo(() => {
    const set = new Set<string>();
    let missing = false;
    for (const name of pengaturan.daftarKasir) {
      const trimmed = name.trim();
      if (trimmed) set.add(trimmed);
    }
    for (const o of finalizedOrders) {
      if (o.namaKasir?.trim()) set.add(o.namaKasir.trim());
      else missing = true;
    }
    for (const l of logStamp) {
      if (l.namaKasir?.trim()) set.add(l.namaKasir.trim());
      else missing = true;
    }
    return {
      cashierOptions: [...set].sort((a, b) => a.localeCompare(b, 'id')),
      hasUnassigned: missing,
    };
  }, [pengaturan.daftarKasir, finalizedOrders, logStamp]);

  const dateRange = useMemo(() => {
    if (periodMode === 'bulanan') {
      const start = new Date(selectedYear, selectedMonth, 1, 0, 0, 0, 0).getTime();
      const end = new Date(selectedYear, selectedMonth + 1, 0, 23, 59, 59, 999).getTime();
      const label = `${NAMA_BULAN_ID[selectedMonth]} ${selectedYear}`;
      const fileSlug = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
      return { start, end, label, fileSlug, invalid: false };
    }

    const s = parseLocalDayBoundary(startDate, false);
    const e = parseLocalDayBoundary(endDate, true);
    if (s === null || e === null) {
      return { start: 0, end: 0, label: 'Tanggal belum lengkap', fileSlug: 'custom', invalid: true };
    }
    if (s > e) {
      return {
        start: e,
        end: s,
        label: 'Tanggal awal melebihi tanggal akhir',
        fileSlug: `${startDate}_${endDate}`,
        invalid: true,
      };
    }
    const label =
      startDate === endDate
        ? formatTanggalSingkat(new Date(s).toISOString())
        : `${formatTanggalSingkat(new Date(s).toISOString())} – ${formatTanggalSingkat(
            new Date(e).toISOString()
          )}`;
    return { start: s, end: e, label, fileSlug: `${startDate}_${endDate}`, invalid: false };
  }, [periodMode, selectedMonth, selectedYear, startDate, endDate]);

  const matchesCashier = (namaKasir?: string) => {
    if (cashierFilter === 'semua') return true;
    const cleaned = namaKasir?.trim() || '';
    if (cashierFilter === UNASSIGNED_CASHIER) return cleaned === '';
    return cleaned === cashierFilter;
  };

  // Transaksi dalam periode (sebelum filter kasir, untuk tabel rekap per kasir)
  const ordersInPeriod = useMemo(() => {
    if (dateRange.invalid) return [];
    return finalizedOrders.filter((o) => {
      const ts = new Date(o.diselesaikanPada || o.dibuatPada).getTime();
      return ts >= dateRange.start && ts <= dateRange.end;
    });
  }, [finalizedOrders, dateRange]);

  const logsInPeriod = useMemo(() => {
    if (dateRange.invalid) return [];
    return logStamp.filter((l) => {
      const ts = new Date(l.dibuatPada).getTime();
      return ts >= dateRange.start && ts <= dateRange.end;
    });
  }, [logStamp, dateRange]);

  const ordersByCashierFilter = useMemo(
    () => ordersInPeriod.filter((o) => matchesCashier(o.namaKasir)),
    [ordersInPeriod, cashierFilter]
  );

  const logsByCashierFilter = useMemo(
    () =>
      logsInPeriod
        .filter((l) => matchesCashier(l.namaKasir))
        .sort((a, b) => new Date(b.dibuatPada).getTime() - new Date(a.dibuatPada).getTime()),
    [logsInPeriod, cashierFilter]
  );

  const kpi = useMemo(() => {
    let totalOmzet = 0;
    let totalSelesai = 0;
    let totalBatal = 0;
    let totalItem = 0;
    const menuIds = new Set<string>();

    for (const o of ordersByCashierFilter) {
      if (o.status === 'selesai') {
        totalSelesai += 1;
        totalOmzet += o.totalBayar;
        for (const item of o.items) {
          totalItem += item.jumlah;
          menuIds.add(item.menuId || item.namaMenu);
        }
      } else if (o.status === 'dibatalkan') {
        totalBatal += 1;
      }
    }

    let stampDiberikan = 0;
    let hadiahDitukar = 0;
    for (const l of logsByCashierFilter) {
      if (l.tipe === 'tambah_pesanan' || l.tipe === 'tambah_manual') {
        stampDiberikan += Math.max(0, l.perubahanStamp);
      } else if (l.tipe === 'tukar_bonus_tengah' || l.tipe === 'tukar_hadiah_utama') {
        hadiahDitukar += 1;
      }
    }

    const rataRata = totalSelesai > 0 ? Math.round(totalOmzet / totalSelesai) : 0;
    return {
      totalOmzet,
      totalSelesai,
      totalBatal,
      totalItem,
      jenisMenu: menuIds.size,
      stampDiberikan,
      hadiahDitukar,
      rataRata,
    };
  }, [ordersByCashierFilter, logsByCashierFilter]);

  const cashierRecap = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        selesai: number;
        batal: number;
        omzet: number;
        stamp: number;
      }
    >();

    const ensure = (raw?: string) => {
      const cleaned = raw?.trim() || '';
      const key = cleaned || UNASSIGNED_CASHIER;
      const existing = map.get(key);
      if (existing) return existing;
      const created = {
        key,
        label: cleaned || 'Belum tercatat',
        selesai: 0,
        batal: 0,
        omzet: 0,
        stamp: 0,
      };
      map.set(key, created);
      return created;
    };

    for (const o of ordersInPeriod) {
      const row = ensure(o.namaKasir);
      if (o.status === 'selesai') {
        row.selesai += 1;
        row.omzet += o.totalBayar;
      } else if (o.status === 'dibatalkan') {
        row.batal += 1;
      }
    }

    for (const l of logsInPeriod) {
      if (l.tipe === 'tambah_pesanan' || l.tipe === 'tambah_manual') {
        const row = ensure(l.namaKasir);
        row.stamp += Math.max(0, l.perubahanStamp);
      }
    }

    return [...map.values()].sort((a, b) => {
      if (b.omzet !== a.omzet) return b.omzet - a.omzet;
      return b.selesai - a.selesai;
    });
  }, [ordersInPeriod, logsInPeriod]);

  const topMenus = useMemo(() => {
    const map = new Map<string, { nama: string; qty: number; omzet: number }>();
    for (const o of ordersByCashierFilter) {
      if (o.status !== 'selesai') continue;
      for (const item of o.items) {
        const key = item.namaMenu.trim().toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.qty += item.jumlah;
          existing.omzet += item.hargaSatuan * item.jumlah;
        } else {
          map.set(key, {
            nama: item.namaMenu,
            qty: item.jumlah,
            omzet: item.hargaSatuan * item.jumlah,
          });
        }
      }
    }
    return [...map.values()]
      .sort((a, b) => (b.qty !== a.qty ? b.qty - a.qty : b.omzet - a.omzet))
      .slice(0, 6);
  }, [ordersByCashierFilter]);

  const maxTopMenuQty = topMenus.length > 0 ? topMenus[0].qty : 1;

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ordersByCashierFilter
      .filter((o) => statusFilter === 'semua' || o.status === statusFilter)
      .filter((o) => {
        if (!q) return true;
        return (
          o.kodePesanan.toLowerCase().includes(q) ||
          o.namaPelanggan.toLowerCase().includes(q) ||
          (o.namaKasir || '').toLowerCase().includes(q) ||
          o.items.some((it) => it.namaMenu.toLowerCase().includes(q))
        );
      })
      .sort(
        (a, b) =>
          new Date(b.diselesaikanPada || b.dibuatPada).getTime() -
          new Date(a.diselesaikanPada || a.dibuatPada).getTime()
      );
  }, [ordersByCashierFilter, statusFilter, searchQuery]);

  const visibleOmzet = useMemo(
    () =>
      visibleOrders
        .filter((o) => o.status === 'selesai')
        .reduce((sum, o) => sum + o.totalBayar, 0),
    [visibleOrders]
  );

  const applyPreset = (preset: 'hari_ini' | '7_hari' | '30_hari' | 'bulan_ini') => {
    const today = new Date();
    const end = toDateInputValue(today);
    let start = end;
    if (preset === '7_hari') {
      const d = new Date(today);
      d.setDate(d.getDate() - 6);
      start = toDateInputValue(d);
    } else if (preset === '30_hari') {
      const d = new Date(today);
      d.setDate(d.getDate() - 29);
      start = toDateInputValue(d);
    } else if (preset === 'bulan_ini') {
      start = toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
    }
    setPeriodMode('rentang');
    setStartDate(start);
    setEndDate(end);
  };

  const handleExportCsv = () => {
    const headers = [
      'Kode Pesanan',
      'Tanggal',
      'Jam',
      'Pelanggan',
      'Nomor HP',
      'Tipe',
      'Meja',
      'Metode Bayar',
      'Ongkir',
      'Alamat Pengiriman',
      'Link Google Maps',
      'Kasir',
      'Status',
      'Rincian Item',
      'Total Bayar',
      'Stamp Diberikan',
    ];
    const rows = visibleOrders.map((o) => {
      const ts = o.diselesaikanPada || o.dibuatPada;
      const rincian = o.items.map((it) => `${it.jumlah}x ${it.namaMenu}`).join('; ');
      const payment = getOrderPaymentMethod(o) === 'qris' ? 'QRIS' : 'Kasir';
      const tipeLabel =
        o.tipe === 'meja'
          ? 'Makan di Meja'
          : o.tipePengantaran === 'kurir'
          ? 'Take Away - Kurir TAKE IT LAB'
          : 'Take Away - Ambil Sendiri';
      return [
        o.kodePesanan,
        formatTanggalSingkat(ts),
        formatJam(ts),
        o.namaPelanggan,
        o.nomorHp,
        tipeLabel,
        o.tipe === 'meja' ? o.nomorMeja : '-',
        payment,
        o.ongkir ?? 0,
        o.alamatPengiriman ?? '',
        o.linkMapsPengiriman ?? '',
        o.namaKasir?.trim() || 'Belum tercatat',
        o.status === 'selesai' ? 'Lunas' : 'Dibatalkan',
        rincian,
        o.status === 'selesai' ? o.totalBayar : 0,
        o.stampDiberikan ? 'Ya' : 'Tidak',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeShop = pengaturan.namaWarkop
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `laporan-${safeShop || 'warkop'}-${dateRange.fileSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-8">
      {/* Panel filter periode & kasir */}
      <section className="rounded-3xl bg-surface p-5 sm:p-6 shadow-soft space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">
              Laporan Penjualan & Kasir
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Periode aktif: <span className="font-semibold text-ink">{dateRange.label}</span>
              {pendingCount > 0 && (
                <span>
                  {' '}
                  · {pendingCount} pesanan masih menunggu pembayaran belum masuk hitungan omzet
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={visibleOrders.length === 0 || dateRange.invalid}
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-sage-line bg-sage-soft/65 px-4 py-2 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap self-start lg:self-auto"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unduh CSV</span>
          </button>
        </div>

        <div className="pt-4 border-t border-line/80 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            {/* Switch mode periode */}
            <div>
              <div className="text-xs font-medium text-muted mb-1">Tipe Periode</div>
              <div
                className="inline-flex items-center gap-1 rounded-full bg-subtle p-1"
                role="tablist"
                aria-label="Pilih tipe periode laporan"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={periodMode === 'bulanan'}
                  onClick={() => setPeriodMode('bulanan')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    periodMode === 'bulanan'
                      ? 'bg-pandan text-ivory shadow-soft'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={periodMode === 'rentang'}
                  onClick={() => setPeriodMode('rentang')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    periodMode === 'rentang'
                      ? 'bg-pandan text-ivory shadow-soft'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Rentang Tanggal
                </button>
              </div>
            </div>

            {periodMode === 'bulanan' ? (
              <>
                <div>
                  <label
                    htmlFor="report-month"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Bulan
                  </label>
                  <select
                    id="report-month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                  >
                    {NAMA_BULAN_ID.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="report-year"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Tahun
                  </label>
                  <select
                    id="report-year"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="report-start"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Dari Tanggal
                  </label>
                  <input
                    id="report-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-1.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="report-end"
                    className="block text-xs font-medium text-muted mb-1"
                  >
                    Sampai Tanggal
                  </label>
                  <input
                    id="report-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-1.5 text-sm font-mono tabular-nums text-ink focus:border-pandan focus:bg-surface focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="report-cashier"
                className="block text-xs font-medium text-muted mb-1"
              >
                Kasir
              </label>
              <select
                id="report-cashier"
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
              >
                <option value="semua">Semua Kasir</option>
                {cashierOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                {hasUnassigned && (
                  <option value={UNASSIGNED_CASHIER}>Belum tercatat</option>
                )}
              </select>
            </div>
            <div>
              <label
                htmlFor="report-status"
                className="block text-xs font-medium text-muted mb-1"
              >
                Status
              </label>
              <select
                id="report-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ReportStatusFilter)}
                className="min-h-[38px] rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
              >
                <option value="semua">Semua Status</option>
                <option value="selesai">Lunas</option>
                <option value="dibatalkan">Dibatalkan</option>
              </select>
            </div>
          </div>
        </div>

        {/* Pintasan rentang cepat */}
        {periodMode === 'rentang' && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Calendar className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
            <span>Pintasan:</span>
            {(
              [
                { id: 'hari_ini', label: 'Hari Ini' },
                { id: '7_hari', label: '7 Hari Terakhir' },
                { id: '30_hari', label: '30 Hari Terakhir' },
                { id: 'bulan_ini', label: 'Bulan Ini' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="rounded-full border border-line bg-canvas px-3 py-1 font-medium text-ink hover:border-sage hover:text-pandan transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        {dateRange.invalid && (
          <p role="alert" className="text-xs font-medium text-alert">
            Pastikan tanggal awal tidak lebih besar dari tanggal akhir.
          </p>
        )}
      </section>

      {/* Strip KPI periode */}
      <section
        aria-label="Ringkasan laporan periode"
        className="grid grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-3xl bg-line/80 shadow-card"
      >
        <div className="bg-pandan p-5 sm:p-6 text-ivory min-w-0">
          <div className="text-xs text-ivory/80">Total Omzet</div>
          <div className="mt-1.5 font-mono text-xl sm:text-3xl font-semibold tabular-nums text-ivory truncate">
            {formatRupiah(kpi.totalOmzet)}
          </div>
          <div className="mt-1 text-xs text-neutral-300 tabular-nums">
            Rata-rata {formatRupiah(kpi.rataRata)} / transaksi
          </div>
        </div>
        <div className="bg-surface p-5 sm:p-6 min-w-0">
          <div className="text-xs text-muted">Transaksi Lunas</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
            {kpi.totalSelesai}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {kpi.totalBatal} dibatalkan
          </div>
        </div>
        <div className="bg-surface p-5 sm:p-6 min-w-0">
          <div className="text-xs text-muted">Item Terjual</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
            {kpi.totalItem}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            Dari {kpi.jenisMenu} jenis menu
          </div>
        </div>
        <div className="bg-[#f5f5f5] p-5 sm:p-6 min-w-0">
          <div className="text-xs text-pandan/85 font-medium">Stamp Diberikan</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-pandan">
            {kpi.stampDiberikan}
          </div>
          <div className="mt-1 text-xs text-muted tabular-nums">
            {kpi.hadiahDitukar} hadiah ditukar
          </div>
        </div>
      </section>

      {/* Rekap per Kasir & Menu Terlaris */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        <section className="xl:col-span-6 min-w-0 rounded-3xl bg-surface p-5 sm:p-6 shadow-soft space-y-4">
          <div className="flex items-end justify-between gap-2 pb-3 border-b border-line">
            <div>
              <h3 className="text-base font-semibold text-ink">Rekap Per Kasir</h3>
              <p className="text-xs text-muted mt-0.5">
                Klik nama kasir untuk menyaring rincian transaksi di bawah.
              </p>
            </div>
            {cashierFilter !== 'semua' && (
              <button
                type="button"
                onClick={() => setCashierFilter('semua')}
                className="text-xs font-medium text-pandan underline underline-offset-4 whitespace-nowrap"
              >
                Tampilkan semua
              </button>
            )}
          </div>

          {cashierRecap.length === 0 ? (
            <p className="text-xs text-muted py-4">
              Belum ada aktivitas kasir pada periode ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="py-2 pr-3 font-medium">Nama Kasir</th>
                    <th className="py-2 px-2 font-medium text-right">Lunas</th>
                    <th className="py-2 px-2 font-medium text-right">Batal</th>
                    <th className="py-2 px-2 font-medium text-right">Stamp</th>
                    <th className="py-2 pl-2 font-medium text-right">Omzet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {cashierRecap.map((row) => {
                    const isSelected = cashierFilter === row.key;
                    return (
                      <tr
                        key={row.key}
                        onClick={() =>
                          setCashierFilter((prev) => (prev === row.key ? 'semua' : row.key))
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-pandan-soft/75' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-semibold text-ink whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink">
                          {row.selesai}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-muted">
                          {row.batal}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-pandan">
                          +{row.stamp}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums text-ink whitespace-nowrap">
                          {formatRupiah(row.omzet)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="xl:col-span-6 min-w-0 rounded-3xl border border-line/80 bg-surface p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-line/80">
            <h3 className="text-base font-bold tracking-tight text-ink">Menu Terlaris</h3>
            <p className="text-xs text-muted mt-0.5">
              Berdasarkan jumlah porsi terjual dari transaksi lunas.
            </p>
          </div>

          {topMenus.length === 0 ? (
            <p className="text-xs text-muted py-4">
              Belum ada penjualan menu pada periode ini.
            </p>
          ) : (
            <ul className="space-y-3.5">
              {topMenus.map((m, idx) => (
                <li key={m.nama} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-ink truncate">{m.nama}</span>
                    <span className="font-mono text-xs tabular-nums text-muted shrink-0">
                      <strong className="font-semibold text-ink">{m.qty}×</strong> ·{' '}
                      {formatRupiah(m.omzet)}
                    </span>
                  </div>
                  <ProportionBar ratio={m.qty / Math.max(1, maxTopMenuQty)} isTop={idx === 0} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Tabel rincian transaksi */}
      <section className="rounded-3xl bg-surface p-5 sm:p-7 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-tight text-ink">Rincian Transaksi</h3>
            <p className="text-xs text-muted mt-0.5 tabular-nums">
              Menampilkan {visibleOrders.length} transaksi · {dateRange.label}
            </p>
          </div>
          <div className="relative shrink-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, pelanggan, kasir..."
              aria-label="Cari transaksi di laporan"
              className="w-full sm:w-64 rounded-full border border-line bg-canvas pl-10 pr-4 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        {visibleOrders.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 border-t border-line">
            <div className="text-sm font-semibold text-ink">
              Tidak ada transaksi pada filter ini
            </div>
            <p className="text-xs text-muted">
              Coba pilih bulan lain, perluas rentang tanggal, atau ubah filter kasir.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2.5 pr-4 font-medium">Kode & Waktu</th>
                  <th className="py-2.5 px-3 font-medium">Pelanggan</th>
                  <th className="py-2.5 px-3 font-medium">Kasir</th>
                  <th className="py-2.5 px-3 font-medium">Bayar</th>
                  <th className="py-2.5 px-3 font-medium">Menu</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleOrders.map((order) => {
                  const ts = order.diselesaikanPada || order.dibuatPada;
                  const isExpanded = expandedOrderId === order.id;
                  const paymentMethod = getOrderPaymentMethod(order);
                  const isKurirOrder =
                    order.tipe === 'bungkus' && order.tipePengantaran === 'kurir';
                  const courierMapsUrl =
                    getSafeExternalUrl(order.linkMapsPengiriman) ??
                    (isKurirOrder && order.alamatPengiriman
                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          order.alamatPengiriman
                        )}`
                      : null);
                  const summaryText = order.items
                    .map((it) => `${it.jumlah}× ${it.namaMenu}`)
                    .join(', ');
                  return (
                    <Fragment key={order.id}>
                      <tr className="hover:bg-canvas/70 align-top">
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-ink tabular-nums">
                            {order.kodePesanan}
                          </div>
                          <div className="text-xs text-muted font-mono tabular-nums mt-0.5">
                            {formatTanggalSingkat(ts)} · {formatJam(ts)}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-medium text-ink">{order.namaPelanggan}</div>
                          <div
                            className={`text-xs mt-0.5 ${
                              isKurirOrder ? 'text-pandan font-medium' : 'text-muted'
                            }`}
                          >
                            {getOrderServingLabel(order)}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={
                              order.namaKasir?.trim()
                                ? 'font-medium text-ink'
                                : 'text-xs text-muted'
                            }
                          >
                            {order.namaKasir?.trim() || 'Belum tercatat'}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                paymentMethod === 'qris'
                                  ? 'border-gold-line bg-gold-soft text-aren'
                                  : 'border-line bg-subtle text-ink'
                              }`}
                            >
                              {paymentMethod === 'qris' ? (
                                <QrCode className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Banknote className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{paymentMethod === 'qris' ? 'QRIS' : 'Kasir'}</span>
                            </span>
                            {isSafeImageSrc(order.buktiBayarUrl) && (
                              <button
                                type="button"
                                onClick={() => setProofModalOrder(order)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover whitespace-nowrap"
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                <span>Lihat Bukti Bayar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReceiptModalOrder(order)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink underline underline-offset-4 hover:text-pandan whitespace-nowrap"
                            >
                              <Printer className="h-3 w-3" aria-hidden="true" />
                              <span>Cetak Nota</span>
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[240px]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedOrderId(isExpanded ? null : order.id)
                            }
                            className="inline-flex items-start gap-1 text-left text-xs text-ink hover:text-pandan transition-colors"
                            aria-expanded={isExpanded}
                          >
                            <span className="line-clamp-2">{summaryText}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-xs font-semibold">
                          {order.status === 'selesai' ? (
                            <span className="text-pandan">Lunas</span>
                          ) : (
                            <span className="text-alert">Dibatalkan</span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              order.status === 'selesai'
                                ? 'font-semibold text-ink'
                                : 'text-muted line-through'
                            }
                          >
                            {formatRupiah(order.totalBayar)}
                          </span>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-canvas/80">
                          <td colSpan={7} className="px-4 py-3 text-xs">
                            <div className="space-y-1.5 max-w-xl">
                              <ul className="space-y-1">
                                {order.items.map((it, idx) => (
                                  <li
                                    key={`${it.menuId}-${idx}`}
                                    className="flex items-start justify-between gap-4"
                                  >
                                    <span className="text-ink">
                                      <strong className="font-mono tabular-nums">
                                        {it.jumlah}×
                                      </strong>{' '}
                                      {it.namaMenu}
                                      {it.catatan ? (
                                        <span className="text-muted"> — {it.catatan}</span>
                                      ) : null}
                                    </span>
                                    <span className="font-mono tabular-nums text-muted shrink-0">
                                      {formatRupiah(it.hargaSatuan * it.jumlah)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                              {(order.ongkir ?? 0) > 0 && (
                                <div className="flex items-center justify-between gap-4 pt-1 border-t border-line/70">
                                  <span className="text-muted">Ongkir Kurir TAKE IT LAB</span>
                                  <span className="font-mono tabular-nums text-ink">
                                    {formatRupiah(order.ongkir ?? 0)}
                                  </span>
                                </div>
                              )}
                              {isKurirOrder && (
                                <div className="pt-1 space-y-1">
                                  {order.alamatPengiriman && (
                                    <p className="text-muted">
                                      Alamat:{' '}
                                      <span className="text-ink">{order.alamatPengiriman}</span>
                                    </p>
                                  )}
                                  {courierMapsUrl && (
                                    <a
                                      href={courierMapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover"
                                    >
                                      <MapPin className="h-3 w-3" aria-hidden="true" />
                                      <span>Buka Google Maps</span>
                                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                                    </a>
                                  )}
                                </div>
                              )}
                              {order.catatanUmum && (
                                <p className="text-muted pt-1">
                                  Catatan: <span className="text-ink">{order.catatanUmum}</span>
                                </p>
                              )}
                              <p className="text-muted pt-1">
                                Stamp:{' '}
                                {order.stampDiberikan
                                  ? order.stampOverrideOwner
                                    ? '+1 stamp diberikan (override owner)'
                                    : '+1 stamp diberikan'
                                  : 'Tidak ada'}
                              </p>
                              <div className="pt-2">
                                <button
                                  type="button"
                                  onClick={() => setReceiptModalOrder(order)}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1 text-xs font-semibold text-ink hover:border-pandan hover:bg-pandan-soft hover:text-pandan transition-colors whitespace-nowrap"
                                >
                                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Cetak Nota</span>
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line bg-canvas/60 text-sm">
                  <td colSpan={6} className="py-3 pr-3 font-semibold text-ink">
                    Total Omzet Lunas (sesuai filter)
                  </td>
                  <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-pandan whitespace-nowrap">
                    {formatRupiah(visibleOmzet)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Aktivitas stamp & penukaran hadiah */}
      <section className="rounded-3xl border border-line/80 bg-surface p-5 sm:p-6 space-y-4">
        <div className="pb-3 border-b border-line/80">
          <h3 className="text-base font-bold tracking-tight text-ink">
            Aktivitas Stamp & Penukaran Hadiah
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Termasuk stamp langsung di kasir, koreksi stamp, dan penukaran bonus pada periode{' '}
            {dateRange.label}.
          </p>
        </div>

        {logsByCashierFilter.length === 0 ? (
          <p className="text-xs text-muted py-2">
            Belum ada catatan aktivitas stamp pada periode ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">Waktu</th>
                  <th className="py-2 px-3 font-medium">Pelanggan</th>
                  <th className="py-2 px-3 font-medium">Aktivitas</th>
                  <th className="py-2 px-3 font-medium">Kasir</th>
                  <th className="py-2 pl-3 font-medium text-right">Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logsByCashierFilter.map((log) => {
                  const deltaText =
                    log.tipe === 'siklus_selesai'
                      ? 'Siklus'
                      : log.tipe === 'tukar_bonus_tengah'
                      ? 'Bonus'
                      : log.tipe === 'tukar_hadiah_utama' && log.perubahanStamp === 0
                      ? 'Klaim'
                      : log.perubahanStamp > 0
                      ? `+${log.perubahanStamp}`
                      : `${log.perubahanStamp}`;
                  const deltaColor =
                    log.tipe === 'siklus_selesai'
                      ? 'text-ink'
                      : log.tipe === 'tukar_hadiah_utama' && log.perubahanStamp === 0
                      ? 'text-ink'
                      : log.perubahanStamp > 0
                      ? 'text-pandan'
                      : log.tipe === 'tukar_bonus_tengah' ||
                        log.tipe === 'tukar_hadiah_utama'
                      ? 'text-aren'
                      : 'text-alert';
                  return (
                    <tr key={log.id} className="hover:bg-canvas/70">
                      <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-muted whitespace-nowrap">
                        {formatTanggalSingkat(log.dibuatPada)} · {formatJam(log.dibuatPada)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-ink whitespace-nowrap">
                        {log.namaPelanggan}
                      </td>
                      <td className="py-2.5 px-3 text-muted">{log.keterangan}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={log.namaKasir?.trim() ? 'text-ink' : 'text-muted'}>
                          {log.namaKasir?.trim() || 'Belum tercatat'}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${deltaColor}`}
                      >
                        {deltaText}{' '}
                        <span className="font-normal text-muted text-xs">
                          (saldo {log.stampSesudah})
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PaymentProofModal order={proofModalOrder} onClose={() => setProofModalOrder(null)} />
      <ReceiptPrintModal
        order={receiptModalOrder}
        pengaturan={pengaturan}
        customer={
          receiptModalOrder
            ? pelangganList.find(
                (p) =>
                  (receiptModalOrder.pelangganId && p.id === receiptModalOrder.pelangganId) ||
                  (receiptModalOrder.nomorHp &&
                    normalizePhoneDigits(p.nomorHp) ===
                      normalizePhoneDigits(receiptModalOrder.nomorHp))
              ) ?? null
            : null
        }
        menuList={menuList}
        onClose={() => setReceiptModalOrder(null)}
      />
    </div>
  );
}
