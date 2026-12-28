import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileBarChart2,
  Lock,
  Search,
} from 'lucide-react';
import type {
  LogStamp,
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  SegmenPelanggan,
} from '../../types/warkop';
import {
  buildWeeklyVisitTrend,
  buildWhatsAppGreeting,
  classifyCustomerSegment,
  formatJam,
  formatPhoneDisplay,
  formatTanggalSingkat,
  formatWaktuRelatif,
  getActiveCycleNumber,
  getCompletedCyclesCount,
  getRewardStatus,
  SEGMENT_LIST,
  SEGMENT_MAP,
} from '../../utils/loyalty';
import { BrandLogo } from '../shared/BrandLogo';
import { StampProgressGrid } from '../shared/StampProgressGrid';
import { WhatsAppIcon } from '../shared/WhatsAppIcon';
import { OwnerBroadcastPanel } from './OwnerBroadcastPanel';
import { OwnerReportPanel } from './OwnerReportPanel';
import { OwnerSettingsPanel } from './OwnerSettingsPanel';
import { QrPosterPanel } from './QrPosterPanel';
import { WeeklyVisitChart } from './WeeklyVisitChart';

export type OwnerSubTab =
  | 'ringkasan'
  | 'laporan'
  | 'pelanggan'
  | 'broadcast'
  | 'qr'
  | 'pengaturan';

interface OwnerViewProps {
  pengaturan: PengaturanWarkop;
  pelangganList: Pelanggan[];
  menuList: MenuItem[];
  pesananList: Pesanan[];
  logStamp: LogStamp[];
  baselineKunjunganHarian: Record<number, number>;
  seedTimestamp: string;
  activeSubTab: OwnerSubTab;
  onChangeSubTab: (tab: OwnerSubTab) => void;
  onSaveSettings: (next: PengaturanWarkop) => boolean | void;
  onPatchSettings: (patch: Partial<PengaturanWarkop>) => boolean;
  onUpsertMenu: (item: Omit<MenuItem, 'id' | 'diperbaruiPada'> & { id?: string }) => boolean;
  onRestoreMenus: (items: MenuItem[]) => { updated: number; created: number; skipped: number };
  onToggleMenuAvailability: (menuId: string) => void;
  onDeleteMenu: (menuId: string) => void;
  onClearOperationalData: () => void;
  onLockOwner: () => void;
  hideDesktopSubTabs?: boolean;
}

const SEGMENT_PRIORITY: Record<SegmenPelanggan, number> = {
  hadiah_siap: 0,
  hampir_dapat: 1,
  lama_tidak_mampir: 2,
  mulai_jarang: 3,
  setia_aktif: 4,
};


export function OwnerView({
  pengaturan,
  pelangganList,
  menuList,
  pesananList,
  logStamp,
  baselineKunjunganHarian,
  seedTimestamp,
  activeSubTab,
  onChangeSubTab,
  onSaveSettings,
  onPatchSettings,
  onUpsertMenu,
  onRestoreMenus,
  onToggleMenuAvailability,
  onDeleteMenu,
  onClearOperationalData,
  onLockOwner,
  hideDesktopSubTabs = false,
}: OwnerViewProps) {
  const [segmentFilter, setSegmentFilter] = useState<'semua' | SegmenPelanggan>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const enrichedCustomers = useMemo(() => {
    return pelangganList.map((p) => {
      const segmen = classifyCustomerSegment(p, pengaturan);
      const reward = getRewardStatus(p, pengaturan);
      const wa = buildWhatsAppGreeting(p, pengaturan);
      return { pelanggan: p, segmen, reward, wa };
    });
  }, [pelangganList, pengaturan]);

  const segmentCounts = useMemo(() => {
    const map: Record<SegmenPelanggan, number> = {
      hadiah_siap: 0,
      hampir_dapat: 0,
      setia_aktif: 0,
      mulai_jarang: 0,
      lama_tidak_mampir: 0,
    };
    for (const item of enrichedCustomers) {
      map[item.segmen] += 1;
    }
    return map;
  }, [enrichedCustomers]);

  const weeklyTrend = useMemo(
    () => buildWeeklyVisitTrend(baselineKunjunganHarian, logStamp, seedTimestamp),
    [baselineKunjunganHarian, logStamp, seedTimestamp]
  );

  const totalVisits4Weeks = useMemo(
    () => weeklyTrend.reduce((sum, d) => sum + d.total, 0),
    [weeklyTrend]
  );

  const priorityOutreach = useMemo(() => {
    return [...enrichedCustomers]
      .sort((a, b) => {
        const pa = SEGMENT_PRIORITY[a.segmen];
        const pb = SEGMENT_PRIORITY[b.segmen];
        if (pa !== pb) return pa - pb;
        return b.pelanggan.stampSaatIni - a.pelanggan.stampSaatIni;
      })
      .slice(0, 4);
  }, [enrichedCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCustomers
      .filter((item) => segmentFilter === 'semua' || item.segmen === segmentFilter)
      .filter(
        (item) =>
          !q ||
          item.pelanggan.nama.toLowerCase().includes(q) ||
          item.pelanggan.nomorHp.includes(q)
      )
      .sort((a, b) => {
        const pa = SEGMENT_PRIORITY[a.segmen];
        const pb = SEGMENT_PRIORITY[b.segmen];
        if (pa !== pb) return pa - pb;
        return b.pelanggan.stampSaatIni - a.pelanggan.stampSaatIni;
      });
  }, [enrichedCustomers, segmentFilter, searchQuery]);

  const handleCopyMessage = async (customerId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(customerId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === customerId ? null : prev));
      }, 2000);
    } catch {
      // Fallback diam jika browser memblokir akses clipboard.
    }
  };

  const openSegmentInList = (seg: SegmenPelanggan) => {
    setSegmentFilter(seg);
    onChangeSubTab('pelanggan');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header & sub-navigasi Owner */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0">
              <BrandLogo size="sm" alt={`Logo ${pengaturan.namaWarkop}`} />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sage">
                {pengaturan.namaWarkop}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                Dasbor Owner
              </h1>
              <p className="text-sm text-muted">
                Pantau laporan penjualan, kinerja kasir, pelanggan, dan pengaturan kedai.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLockOwner}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-sage hover:text-pandan transition-colors shadow-soft whitespace-nowrap self-start sm:self-auto ${
              hideDesktopSubTabs ? 'md:hidden' : ''
            }`}
          >
            <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>Kunci & Keluar</span>
          </button>
        </div>

        <div
          className={`flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 ${
            hideDesktopSubTabs ? 'md:hidden' : ''
          }`}
          role="tablist"
          aria-label="Bagian dasbor owner"
        >
          {(
            [
              { id: 'ringkasan', label: 'Ringkasan' },
              { id: 'laporan', label: 'Laporan' },
              { id: 'pelanggan', label: `Pelanggan (${pelangganList.length})` },
              { id: 'broadcast', label: 'Template Broadcast' },
              { id: 'qr', label: 'QR Meja' },
              { id: 'pengaturan', label: 'Pengaturan' },
            ] as const
          ).map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeSubTab(tab.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  isActive
                    ? 'bg-pandan text-ivory shadow-soft'
                    : 'bg-surface text-muted border border-line hover:border-sage hover:text-pandan'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: RINGKASAN */}
      {activeSubTab === 'ringkasan' && (
        <div className="space-y-8">
          {/* 4-kolom strip KPI dengan sorotan sage & emas hangat */}
          <section
            aria-label="Ringkasan pelanggan dan kunjungan"
            className="grid grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-3xl bg-line/80 shadow-card"
          >
            <div className="bg-surface p-5 sm:p-6 min-w-0">
              <div className="text-xs text-muted">Total Pelanggan</div>
              <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
                {pelangganList.length}
              </div>
              <div className="mt-1 text-xs text-muted">Terdaftar via nomor WA</div>
            </div>
            <button
              type="button"
              onClick={() => openSegmentInList('hadiah_siap')}
              className="bg-[#f5f5f5] p-5 sm:p-6 text-left hover:bg-sage-soft transition-colors min-w-0"
            >
              <div className="text-xs text-pandan/85 font-medium">Hadiah Siap Diklaim</div>
              <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-pandan">
                {segmentCounts.hadiah_siap}
              </div>
              <div className="mt-1 text-xs text-pandan font-semibold">Lihat daftar</div>
            </button>
            <button
              type="button"
              onClick={() => openSegmentInList('hampir_dapat')}
              className="bg-[#fafafa] p-5 sm:p-6 text-left hover:bg-gold-soft transition-colors min-w-0"
            >
              <div className="text-xs text-aren/90 font-medium">Hampir Dapat Hadiah</div>
              <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-aren">
                {segmentCounts.hampir_dapat}
              </div>
              <div className="mt-1 text-xs text-aren font-semibold">Sisa 1–2 stamp lagi</div>
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab('laporan')}
              className="bg-surface p-5 sm:p-6 text-left hover:bg-canvas transition-colors min-w-0"
            >
              <div className="text-xs text-muted">Kunjungan (4 Minggu)</div>
              <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
                {totalVisits4Weeks}
              </div>
              <div className="mt-1 inline-flex items-center gap-1 text-xs text-pandan font-semibold">
                <FileBarChart2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Buka laporan lengkap</span>
              </div>
            </button>
          </section>

          {/* Grafik tren & kelompok pelanggan */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-stretch">
            <div className="xl:col-span-7 min-w-0">
              <WeeklyVisitChart data={weeklyTrend} />
            </div>

            <section className="xl:col-span-5 min-w-0 rounded-3xl border border-line/80 bg-surface p-5 sm:p-6 flex flex-col">
              <div className="pb-3 border-b border-line/80">
                <h2 className="text-lg font-bold tracking-tight text-ink">
                  Kelompok Pelanggan
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Otomatis dikelompokkan dari stamp dan terakhir mampir.
                </p>
              </div>
              <ul className="divide-y divide-line/70 flex-1">
                {SEGMENT_LIST.map((seg) => (
                  <li key={seg.id}>
                    <button
                      type="button"
                      onClick={() => openSegmentInList(seg.id)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-canvas px-2 -mx-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <div className={`text-sm ${seg.textClass}`}>{seg.label}</div>
                        <div className="text-xs text-muted truncate mt-0.5">
                          {seg.deskripsiSingkat}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-base font-semibold tabular-nums text-ink">
                          {segmentCounts[seg.id]}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Prioritas Sapa di WA */}
          <section className="rounded-3xl bg-surface p-5 sm:p-7 shadow-soft space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-ink">
                  Prioritas Sapa di WhatsApp
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Pesan otomatis sudah disesuaikan dengan nama dan status stamp pelanggan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSegmentFilter('semua');
                  onChangeSubTab('pelanggan');
                }}
                className="text-xs font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Lihat semua pelanggan
              </button>
            </div>

            {priorityOutreach.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-canvas/70 px-4 py-8 text-center space-y-1">
                <div className="text-sm font-semibold text-ink">
                  Belum ada pelanggan yang perlu disapa
                </div>
                <p className="text-xs text-muted max-w-md mx-auto">
                  Daftar prioritas akan otomatis muncul di sini setelah ada pelanggan yang
                  terdaftar atau menyelesaikan transaksi.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {priorityOutreach.map(({ pelanggan, segmen, wa }) => (
                  <li
                    key={pelanggan.id}
                    className="py-4 first:pt-2 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-semibold text-ink">{pelanggan.nama}</span>
                        <span aria-hidden="true" className="text-muted">
                          ·
                        </span>
                        <span className={`text-xs ${SEGMENT_MAP[segmen].textClass}`}>
                          {SEGMENT_MAP[segmen].label}
                        </span>
                        <span aria-hidden="true" className="text-muted">
                          ·
                        </span>
                        <span className="font-mono text-xs tabular-nums text-muted">
                          {pelanggan.stampSaatIni}/{pengaturan.targetStamp} stamp · Siklus #{getActiveCycleNumber(pelanggan)}
                        </span>
                      </div>
                      <p className="text-xs text-muted leading-relaxed line-clamp-2">
                        “{wa.message}”
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(pelanggan.id, wa.message)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-subtle transition-colors whitespace-nowrap"
                      >
                        {copiedId === pelanggan.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-pandan" aria-hidden="true" />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                      <a
                        href={wa.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#128C7E] px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-[#25D366]/60 hover:bg-[#0B6B5F] transition-colors whitespace-nowrap shadow-xs"
                      >
                        <WhatsAppIcon className="h-4 w-4" />
                        <span>Sapa di WA</span>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: LAPORAN LENGKAP */}
      {activeSubTab === 'laporan' && (
        <OwnerReportPanel
          pengaturan={pengaturan}
          pesananList={pesananList}
          pelangganList={pelangganList}
          menuList={menuList}
          logStamp={logStamp}
        />
      )}

      {/* TAB 3: DAFTAR PELANGGAN */}
      {activeSubTab === 'pelanggan' && (
        <section className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filter segmen berbentuk chip luwes */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSegmentFilter('semua')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  segmentFilter === 'semua'
                    ? 'bg-pandan text-ivory shadow-soft'
                    : 'bg-surface text-muted border border-line hover:border-sage hover:text-pandan'
                }`}
              >
                Semua ({pelangganList.length})
              </button>
              {SEGMENT_LIST.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSegmentFilter(seg.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    segmentFilter === seg.id
                      ? 'bg-pandan text-ivory shadow-soft'
                      : 'bg-surface text-muted border border-line hover:border-sage hover:text-pandan'
                  }`}
                >
                  {seg.label} ({segmentCounts[seg.id]})
                </button>
              ))}
            </div>

            {/* Pencarian */}
            <div className="relative shrink-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau nomor HP..."
                aria-label="Cari pelanggan"
                className="w-full lg:w-64 rounded-full border border-line bg-surface pl-10 pr-4 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none"
              />
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="rounded-3xl bg-surface py-14 px-6 text-center shadow-soft space-y-2">
              <div className="text-base font-semibold text-ink">
                {pelangganList.length === 0
                  ? 'Belum ada pelanggan terdaftar'
                  : 'Tidak ada pelanggan di kelompok ini'}
              </div>
              <p className="text-sm text-muted max-w-md mx-auto">
                {pelangganList.length === 0
                  ? 'Data pelanggan akan otomatis muncul di sini saat mereka memesan menu atau didaftarkan kasir.'
                  : 'Coba ubah filter kelompok atau kata kunci pencarian.'}
              </p>
              {pelangganList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSegmentFilter('semua');
                    setSearchQuery('');
                  }}
                  className="mt-2 inline-flex rounded-full bg-pandan-soft px-4 py-2 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory transition-colors"
                >
                  Tampilkan semua pelanggan
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3 xl:space-y-0 xl:rounded-3xl xl:bg-surface xl:shadow-card xl:divide-y xl:divide-line/80 xl:overflow-hidden">
              {/* Header kolom desktop */}
              <div className="hidden xl:grid xl:grid-cols-12 gap-4 px-6 py-3.5 text-xs font-medium text-muted bg-canvas">
                <div className="col-span-3">Pelanggan</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-2">Progres Stamp</div>
                <div className="col-span-2">Terakhir Mampir</div>
                <div className="col-span-3 text-right">Sapaan WhatsApp</div>
              </div>

              {filteredCustomers.map(({ pelanggan, segmen, reward, wa }) => {
                const isExpanded = expandedCustomerId === pelanggan.id;
                const activeCycle = getActiveCycleNumber(pelanggan);
                const completedCycles = getCompletedCyclesCount(pelanggan);
                const customerLogs = isExpanded
                  ? logStamp.filter((l) => l.pelangganId === pelanggan.id).slice(0, 5)
                  : [];

                return (
                  <article
                    key={pelanggan.id}
                    className="rounded-2xl border border-line/80 bg-surface p-4 space-y-3.5 xl:rounded-none xl:border-0 xl:px-6 xl:py-4 xl:space-y-3 xl:hover:bg-canvas/50 transition-colors"
                  >
                    <div className="space-y-3 xl:space-y-0 xl:grid xl:grid-cols-12 xl:gap-4 xl:items-center">
                      {/* Nama & status sejajar di HP/tablet, terpisah menjadi 2 kolom di desktop lebar */}
                      <div className="flex items-start justify-between gap-3 xl:contents">
                        <div className="min-w-0 xl:col-span-3">
                          <h3 className="font-sans text-[15px] xl:text-sm font-bold text-ink truncate">
                            {pelanggan.nama}
                          </h3>
                          <div className="text-xs font-mono tabular-nums text-muted mt-0.5 truncate">
                            {formatPhoneDisplay(pelanggan.nomorHp)}
                          </div>
                        </div>

                        <div className="shrink-0 text-right xl:text-left xl:col-span-2">
                          <div className={`text-xs ${SEGMENT_MAP[segmen].textClass}`}>
                            {SEGMENT_MAP[segmen].label}
                          </div>
                          {reward.adaHadiahSiap && (
                            <div className="text-[11px] text-ink font-semibold mt-0.5 tabular-nums">
                              {reward.hadiahUtamaTersedia > 0
                                ? `Hadiah utama siap (${reward.hadiahUtamaTersedia}×)`
                                : reward.jenisHadiahSiap === 'utama'
                                ? 'Hadiah utama siap'
                                : 'Bonus tengah siap'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Progres stamp: lebar penuh & proporsional di HP, ringkas di tabel desktop */}
                      <div className="xl:col-span-2 space-y-2 xl:space-y-1.5 min-w-0">
                        <div className="flex items-baseline justify-between gap-2 xl:block">
                          <span className="text-xs font-medium text-muted xl:hidden">
                            Progres Stamp · Siklus #{activeCycle}
                          </span>
                          <div className="font-sans text-sm font-bold tabular-nums text-pandan">
                            {pelanggan.stampSaatIni} / {pengaturan.targetStamp}
                            <span className="font-normal text-muted xl:hidden"> stamp</span>
                          </div>
                          <div className="hidden xl:block text-[11px] text-muted tabular-nums">
                            Siklus #{activeCycle} · Total {pelanggan.totalStampSeumurHidup} stamp
                          </div>
                        </div>
                        <StampProgressGrid
                          current={pelanggan.stampSaatIni}
                          target={pengaturan.targetStamp}
                          bonusAt={pengaturan.bonusTengahAt}
                          bonusClaimed={pelanggan.bonusTengahDiklaimSiklusIni}
                          bonusLabel={pengaturan.namaBonusTengah}
                          mainLabel={pengaturan.namaHadiahUtama}
                          variant="compact"
                        />
                      </div>

                      {/* Kunjungan terakhir */}
                      <div className="xl:col-span-2 flex items-center justify-between gap-2 pt-2 border-t border-line/60 text-xs text-muted xl:block xl:pt-0 xl:border-0">
                        <div className="text-ink font-medium">
                          <span className="font-normal text-muted xl:hidden">
                            Terakhir mampir ·{' '}
                          </span>
                          {formatWaktuRelatif(pelanggan.terakhirBerkunjung)}
                        </div>
                        <div className="tabular-nums xl:mt-0.5 shrink-0">
                          {pelanggan.totalKunjungan} kunjungan
                        </div>
                      </div>

                      {/* Tombol aksi: rapi 1 baris penuh di HP, rata kanan di desktop */}
                      <div className="xl:col-span-3 flex items-center xl:justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCustomerId(isExpanded ? null : pelanggan.id)
                          }
                          className="inline-flex min-h-[40px] xl:min-h-[36px] items-center gap-1 rounded-full border border-line bg-canvas px-3.5 xl:px-3 py-1.5 text-xs font-medium text-muted hover:text-ink hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
                          aria-expanded={isExpanded}
                        >
                          <span>Detail</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(pelanggan.id, wa.message)}
                          className="inline-flex h-10 w-10 xl:h-9 xl:w-9 items-center justify-center rounded-full border border-line bg-canvas text-muted hover:text-ink hover:bg-subtle transition-colors shrink-0"
                          aria-label={`Salin pesan WhatsApp untuk ${pelanggan.nama}`}
                          title="Salin pesan WA"
                        >
                          {copiedId === pelanggan.id ? (
                            <Check className="h-3.5 w-3.5 text-pandan" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <a
                          href={wa.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 xl:flex-initial min-h-[40px] xl:min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[#128C7E] px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-[#25D366]/60 hover:bg-[#0B6B5F] transition-colors whitespace-nowrap shadow-xs"
                        >
                          <WhatsAppIcon className="h-4 w-4" />
                          <span>Sapa di WA</span>
                        </a>
                      </div>
                    </div>

                    {/* Panel detail: pratinjau pesan WA & riwayat stamp */}
                    {isExpanded && (
                      <div className="pt-3.5 border-t border-line/80 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-3 min-w-0">
                          <div className="space-y-1.5">
                            <div className="font-semibold text-ink tabular-nums">
                              Ringkasan kartu stamp · Siklus #{activeCycle} ({pelanggan.stampSaatIni}/
                              {pengaturan.targetStamp})
                              {reward.hadiahUtamaTersedia > 0
                                ? ` · ${reward.hadiahUtamaTersedia} hadiah belum diklaim`
                                : ''}
                            </div>
                            <div className="w-full sm:max-w-sm">
                              <StampProgressGrid
                                current={pelanggan.stampSaatIni}
                                target={pengaturan.targetStamp}
                                bonusAt={pengaturan.bonusTengahAt}
                                bonusClaimed={pelanggan.bonusTengahDiklaimSiklusIni}
                                bonusLabel={pengaturan.namaBonusTengah}
                                mainLabel={pengaturan.namaHadiahUtama}
                                variant="panel"
                              />
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <div className="font-semibold text-ink">
                              Isi pesan otomatis WhatsApp
                            </div>
                            <p className="text-muted leading-relaxed bg-canvas border border-line/80 rounded-2xl p-3.5 break-words">
                              {wa.message}
                            </p>
                          </div>
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div className="font-semibold text-ink tabular-nums">
                            Riwayat stamp & klaim (total {pelanggan.totalStampSeumurHidup} stamp
                            {completedCycles > 0 ? ` · ${completedCycles} siklus selesai` : ''})
                          </div>
                          {customerLogs.length === 0 ? (
                            <p className="text-muted py-1">
                              Belum ada catatan riwayat terbaru.
                            </p>
                          ) : (
                            <ul className="divide-y divide-line border-t border-line">
                              {customerLogs.map((log) => (
                                <li
                                  key={log.id}
                                  className="py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3"
                                >
                                  <span className="text-muted leading-snug sm:truncate">
                                    {log.keterangan}
                                    {log.namaKasir ? ` · Kasir: ${log.namaKasir}` : ''}
                                  </span>
                                  <span className="font-mono text-[11px] tabular-nums text-ink shrink-0">
                                    {formatTanggalSingkat(log.dibuatPada)} ·{' '}
                                    {formatJam(log.dibuatPada)} · saldo {log.stampSesudah}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: TEMPLATE BROADCAST */}
      {activeSubTab === 'broadcast' && (
        <OwnerBroadcastPanel pengaturan={pengaturan} onSaveSettings={onSaveSettings} />
      )}

      {/* TAB 5: QR MEJA */}
      {activeSubTab === 'qr' && (
        <QrPosterPanel
          pengaturan={pengaturan}
          onOpenSettings={() => onChangeSubTab('pengaturan')}
        />
      )}

      {/* TAB 4: PENGATURAN */}
      {activeSubTab === 'pengaturan' && (
        <OwnerSettingsPanel
          pengaturan={pengaturan}
          menuList={menuList}
          onSaveSettings={onSaveSettings}
          onPatchSettings={onPatchSettings}
          onUpsertMenu={onUpsertMenu}
          onRestoreMenus={onRestoreMenus}
          onToggleMenuAvailability={onToggleMenuAvailability}
          onDeleteMenu={onDeleteMenu}
          onClearOperationalData={onClearOperationalData}
        />
      )}
    </div>
  );
}
