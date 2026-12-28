import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Minus, Plus, Search, UserPlus, X } from 'lucide-react';
import type { LogStamp, Pelanggan, PengaturanWarkop } from '../../types/warkop';
import {
  formatJam,
  formatPhoneDisplay,
  formatRupiah,
  formatWaktuRelatif,
  getActiveCycleNumber,
  getCompletedCyclesCount,
  getMinOrderForStamp,
  getRewardStatus,
  getTodayStampInfo,
  isHariIni,
  normalizePhoneDigits,
  searchCustomers,
} from '../../utils/loyalty';
import { StampProgressGrid } from '../shared/StampProgressGrid';

interface DirectStampPanelProps {
  pelangganList: Pelanggan[];
  logStamp: LogStamp[];
  pengaturan: PengaturanWarkop;
  selectedCustomerId: string | null;
  onSelectCustomerId: (id: string | null) => void;
  onAdjustStamp: (pelangganId: string, delta: 1 | -1, keterangan?: string) => boolean;
  onRedeemReward: (pelangganId: string, jenis: 'bonus' | 'utama') => boolean;
  onRegisterCustomer: (
    nama: string,
    nomorHp: string,
    beriStampPertama: boolean
  ) => Pelanggan | null;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  prefillRegister?: { token: number; query: string } | null;
}

export function DirectStampPanel({
  pelangganList,
  logStamp,
  pengaturan,
  selectedCustomerId,
  onSelectCustomerId,
  onAdjustStamp,
  onRedeemReward,
  onRegisterCustomer,
  searchInputRef,
  prefillRegister,
}: DirectStampPanelProps) {
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [giveFirstStamp, setGiveFirstStamp] = useState(true);
  const [formError, setFormError] = useState('');
  const [confirmRedeem, setConfirmRedeem] = useState<'bonus' | 'utama' | null>(null);

  useEffect(() => {
    if (!prefillRegister) return;
    const raw = prefillRegister.query.trim();
    const digits = raw.replace(/\D/g, '');
    const isMostlyDigits = digits.length >= 4 && digits.length >= raw.length * 0.6;
    setShowNewForm(true);
    setFormError('');
    setConfirmRedeem(null);
    setNewName(isMostlyDigits ? '' : raw);
    setNewPhone(isMostlyDigits ? digits : '');
  }, [prefillRegister]);

  const selectedCustomer = useMemo(
    () => pelangganList.find((p) => p.id === selectedCustomerId),
    [pelangganList, selectedCustomerId]
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(query);
    if (!q && qDigits.length === 0) {
      // Tampilkan 4 pelanggan yang paling dekat/siap klaim agar kasir cepat mengetes.
      return [...pelangganList]
        .sort((a, b) => {
          const ra = getRewardStatus(a, pengaturan).adaHadiahSiap ? 1 : 0;
          const rb = getRewardStatus(b, pengaturan).adaHadiahSiap ? 1 : 0;
          if (ra !== rb) return rb - ra;
          return (
            new Date(b.terakhirBerkunjung).getTime() -
            new Date(a.terakhirBerkunjung).getTime()
          );
        })
        .slice(0, 5);
    }

    return searchCustomers(pelangganList, query, 6);
  }, [pelangganList, query, pengaturan]);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!newName.trim()) {
      setFormError('Nama pelanggan wajib diisi.');
      return;
    }
    if (newPhone.replace(/\D/g, '').length < 8) {
      setFormError('Masukkan nomor HP / WhatsApp yang valid.');
      return;
    }
    const created = onRegisterCustomer(newName, newPhone, giveFirstStamp);
    if (!created) return;
    onSelectCustomerId(created.id);
    setNewName('');
    setNewPhone('');
    setShowNewForm(false);
    setQuery('');
  };

  const reward = selectedCustomer
    ? getRewardStatus(selectedCustomer, pengaturan)
    : null;
  const activeCycle = selectedCustomer ? getActiveCycleNumber(selectedCustomer) : 1;
  const completedCycles = selectedCustomer ? getCompletedCyclesCount(selectedCustomer) : 0;
  const minOrderForStamp = getMinOrderForStamp(pengaturan);
  const selectedTodayStamp = useMemo(
    () => getTodayStampInfo(selectedCustomer, logStamp),
    [selectedCustomer, logStamp]
  );
  const recentLogs = logStamp.filter((l) => isHariIni(l.dibuatPada)).slice(0, 8);

  return (
    <aside id="stamp-langsung" className="space-y-5 scroll-mt-24">
      <div className="rounded-3xl bg-surface p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">Stamp Langsung</h2>
            <p className="text-xs text-muted mt-0.5">
              Untuk pesanan langsung di kasir atau penukaran hadiah
              {minOrderForStamp > 0 ? ` · Min. ${formatRupiah(minOrderForStamp)} = 1 stamp` : ''}
              {' · Maks. 1×/hari.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowNewForm((prev) => !prev);
              setFormError('');
              setConfirmRedeem(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
          >
            {showNewForm ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Daftar Baru</span>
              </>
            )}
          </button>
        </div>

        {showNewForm ? (
          <form onSubmit={handleRegister} className="space-y-3 pt-1">
            <div>
              <label
                htmlFor="walkin-name"
                className="block text-xs font-medium text-muted mb-1"
              >
                Nama Pelanggan
              </label>
              <input
                id="walkin-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama lengkap atau panggilan"
                className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="walkin-phone"
                className="block text-xs font-medium text-muted mb-1"
              >
                Nomor HP / WA
              </label>
              <input
                id="walkin-phone"
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm font-mono tabular-nums text-ink placeholder:font-sans focus:border-pandan focus:bg-surface focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-ink pt-0.5 cursor-pointer">
              <input
                type="checkbox"
                checked={giveFirstStamp}
                onChange={(e) => setGiveFirstStamp(e.target.checked)}
                className="h-4 w-4 rounded accent-pandan"
              />
              <span>
                Langsung berikan +1 stamp pertama
                {minOrderForStamp > 0
                  ? ` (jika belanja ≥ ${formatRupiah(minOrderForStamp)})`
                  : ''}
              </span>
            </label>
            {formError && (
              <p className="text-xs font-medium text-alert" role="alert">
                {formError}
              </p>
            )}
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-full bg-pandan px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
            >
              Simpan Pelanggan
            </button>
          </form>
        ) : (
          <>
            {/* Pencarian pelanggan */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setConfirmRedeem(null);
                }}
                placeholder="Cari nama atau nomor HP..."
                aria-label="Cari pelanggan untuk stamp langsung"
                className="w-full rounded-full border border-line bg-canvas pl-10 pr-4 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Daftar pilihan pelanggan */}
            {!selectedCustomer || query.trim().length > 0 ? (
              <div className="space-y-1">
                <div className="text-xs text-muted pb-1">
                  {query.trim() ? 'Hasil pencarian' : 'Pilihan cepat'}
                </div>
                {searchResults.length === 0 ? (
                  <p className="text-xs text-muted py-3">
                    {pelangganList.length === 0
                      ? 'Belum ada member terdaftar. Klik tombol Daftar Baru di atas untuk menambahkan pelanggan pertama.'
                      : 'Pelanggan tidak ditemukan. Klik tombol Daftar Baru di atas untuk mencatatnya.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-line border-t border-b border-line">
                    {searchResults.map((p) => {
                      const rs = getRewardStatus(p, pengaturan);
                      const alreadyStampToday = getTodayStampInfo(p, logStamp).alreadyEarnedToday;
                      const isSelected = p.id === selectedCustomerId;
                      return (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCustomerId(p.id);
                              setQuery('');
                              setConfirmRedeem(null);
                            }}
                            className={`flex w-full items-center justify-between gap-3 py-2.5 px-2 text-left transition-colors ${
                              isSelected ? 'bg-pandan-soft' : 'hover:bg-canvas'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-ink truncate">
                                {p.nama}
                              </div>
                              <div className="text-xs text-muted font-mono tabular-nums truncate">
                                {formatPhoneDisplay(p.nomorHp)}
                                {alreadyStampToday && (
                                  <span className="font-sans text-muted font-medium">
                                    {' '}
                                    · Sudah stamp
                                  </span>
                                )}
                                {rs.adaHadiahSiap && (
                                  <span className="font-sans text-pandan font-medium">
                                    {' '}
                                    · {rs.jenisHadiahSiap === 'utama' ? 'Hadiah siap' : 'Bonus siap'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="font-mono text-sm font-semibold tabular-nums text-ink shrink-0">
                              {p.stampSaatIni}/{pengaturan.targetStamp}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}

            {/* Panel aksi pelanggan terpilih */}
            {selectedCustomer && reward && (
              <div className="pt-4 border-t border-line space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-semibold text-ink">
                      {selectedCustomer.nama}
                    </div>
                    <div className="text-xs text-muted font-mono tabular-nums mt-0.5">
                      {formatPhoneDisplay(selectedCustomer.nomorHp)} ·{' '}
                      <span className="font-sans">
                        Terakhir {formatWaktuRelatif(selectedCustomer.terakhirBerkunjung).toLowerCase()}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-ink/80 mt-1 tabular-nums">
                      Siklus #{activeCycle} · Total {selectedCustomer.totalStampSeumurHidup} stamp seumur hidup
                      {completedCycles > 0 ? ` · ${completedCycles} siklus selesai` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCustomerId(null);
                      setConfirmRedeem(null);
                    }}
                    className="text-xs text-muted underline underline-offset-4 hover:text-ink whitespace-nowrap shrink-0"
                  >
                    Ganti
                  </button>
                </div>

                {/* Mini visual kotak stamp */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted">Saldo stamp (Siklus #{activeCycle})</span>
                    <span className="font-mono text-xl font-semibold tabular-nums text-ink">
                      {selectedCustomer.stampSaatIni} / {pengaturan.targetStamp}
                    </span>
                  </div>
                  <StampProgressGrid
                    current={selectedCustomer.stampSaatIni}
                    target={pengaturan.targetStamp}
                    bonusAt={pengaturan.bonusTengahAt}
                    bonusClaimed={selectedCustomer.bonusTengahDiklaimSiklusIni}
                    bonusLabel={pengaturan.namaBonusTengah}
                    mainLabel={pengaturan.namaHadiahUtama}
                    variant="panel"
                  />
                </div>

                {/* Penanda otomatis jika hadiah siap */}
                {reward.adaHadiahSiap && (
                  <div className="rounded-2xl border border-gold-line bg-gold-soft px-4 py-2.5 text-xs text-ink leading-relaxed">
                    {reward.hadiahUtamaTersedia > 0 ? (
                      <>
                        <span className="font-semibold text-ink">
                          Hadiah utama siap diklaim ({reward.hadiahUtamaTersedia}×):{' '}
                        </span>
                        {reward.namaHadiahSiap} (kartu sudah diulang ke Siklus #{activeCycle})
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-ink">
                          {reward.hadiahUtamaSiap
                            ? 'Hadiah utama siap diklaim: '
                            : 'Bonus tengah siap diklaim: '}
                        </span>
                        {reward.namaHadiahSiap}
                      </>
                    )}
                  </div>
                )}

                {/* Catatan & tombol tambah/kurang stamp */}
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Catatan opsional (misal: pesan di kasir)"
                    className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                  />
                  {selectedTodayStamp.alreadyEarnedToday && (
                    <div className="flex items-start gap-2 rounded-2xl border border-gold-line bg-gold-soft px-3.5 py-2.5 text-xs text-ink leading-relaxed">
                      <CheckCircle2 className="h-4 w-4 text-aren shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong className="font-semibold">Sudah dapat 1 stamp hari ini</strong>
                        {selectedTodayStamp.lastStampAt
                          ? ` (${formatJam(selectedTodayStamp.lastStampAt)})`
                          : ''}
                        . Batas stamp berlaku maksimal 1× per hari. Gunakan tombol{' '}
                        <strong className="font-semibold">-1</strong> jika ingin mengoreksi salah
                        input.
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-muted">
                    Syarat:{' '}
                    {minOrderForStamp > 0
                      ? `min. belanja produk ${formatRupiah(minOrderForStamp)} (di luar ongkir) · `
                      : ''}
                    maks. 1 stamp/hari.
                  </p>
                  {!selectedTodayStamp.alreadyEarnedToday &&
                    selectedCustomer.stampSaatIni + 1 >= pengaturan.targetStamp && (
                      <p className="text-[11px] font-medium text-ink tabular-nums">
                        Stamp berikutnya menyelesaikan Siklus #{activeCycle} dan otomatis mengulang kartu ke 0/{pengaturan.targetStamp}.
                      </p>
                    )}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={selectedTodayStamp.alreadyEarnedToday}
                      title={
                        selectedTodayStamp.alreadyEarnedToday
                          ? 'Pelanggan sudah menerima 1 stamp hari ini (maksimal 1×/hari).'
                          : undefined
                      }
                      onClick={() => {
                        if (onAdjustStamp(selectedCustomer.id, 1, note)) {
                          setNote('');
                          setConfirmRedeem(null);
                        }
                      }}
                      className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-pandan px-4 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors shadow-soft whitespace-nowrap"
                    >
                      {selectedTodayStamp.alreadyEarnedToday ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Sudah Stamp (1×/hari)</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Tambah +1 Stamp</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={selectedCustomer.stampSaatIni <= 0}
                      onClick={() => {
                        if (onAdjustStamp(selectedCustomer.id, -1, note)) {
                          setNote('');
                          setConfirmRedeem(null);
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 py-2.5 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                      <span>1</span>
                    </button>
                  </div>
                </div>

                {/* Tombol tukar bonus tengah & hadiah utama */}
                <div className="space-y-2 pt-3 border-t border-line">
                  <div className="text-xs font-medium text-muted">Penukaran hadiah</div>

                  {pengaturan.bonusTengahAt > 0 &&
                    pengaturan.bonusTengahAt < pengaturan.targetStamp && (
                      <div>
                        {confirmRedeem === 'bonus' ? (
                          <div className="flex items-center justify-between gap-2 rounded-2xl border border-gold-line bg-gold-soft p-3">
                            <span className="text-xs font-medium text-ink">
                              Serahkan bonus tengah?
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmRedeem(null)}
                                className="rounded-full px-2.5 py-1.5 text-xs font-medium text-muted hover:text-ink"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (onRedeemReward(selectedCustomer.id, 'bonus')) {
                                    setConfirmRedeem(null);
                                  }
                                }}
                                className="rounded-full bg-aren px-3.5 py-1.5 text-xs font-semibold text-ivory hover:opacity-90"
                              >
                                Ya, Tukar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!reward.bonusTengahSiap}
                            onClick={() => setConfirmRedeem('bonus')}
                            className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                              reward.bonusTengahSiap
                                ? 'border-gold bg-gold-soft text-ink hover:bg-gold/20 font-semibold'
                                : 'border-line bg-canvas text-muted opacity-65 cursor-not-allowed'
                            }`}
                          >
                            <span className="truncate">
                              Tukar Bonus Tengah (stamp ke-{pengaturan.bonusTengahAt})
                            </span>
                            <span className="shrink-0 font-mono">
                              {selectedCustomer.bonusTengahDiklaimSiklusIni
                                ? 'Sudah diklaim'
                                : reward.bonusTengahSiap
                                ? 'Siap'
                                : 'Belum'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                  <div>
                    {confirmRedeem === 'utama' ? (
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-sage-line bg-pandan-soft p-3">
                        <span className="text-xs font-medium text-ink">
                          {reward.hadiahUtamaTersedia > 0
                            ? `Serahkan 1 hadiah utama? (kartu tetap di ${selectedCustomer.stampSaatIni}/${pengaturan.targetStamp})`
                            : `Tukar -${pengaturan.targetStamp} stamp?`}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRedeem(null)}
                            className="rounded-full px-2.5 py-1.5 text-xs font-medium text-muted hover:text-ink"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (onRedeemReward(selectedCustomer.id, 'utama')) {
                                setConfirmRedeem(null);
                              }
                            }}
                            className="rounded-full bg-pandan px-3.5 py-1.5 text-xs font-semibold text-ivory hover:bg-pandan-hover"
                          >
                            Ya, Tukar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!reward.hadiahUtamaSiap}
                        onClick={() => setConfirmRedeem('utama')}
                        className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                          reward.hadiahUtamaSiap
                            ? 'border-pandan bg-pandan-soft text-pandan hover:bg-sage-soft font-semibold'
                            : 'border-line bg-canvas text-muted opacity-65 cursor-not-allowed'
                        }`}
                      >
                        <span className="truncate">
                          {reward.hadiahUtamaTersedia > 0
                            ? `Klaim Hadiah Utama (${reward.hadiahUtamaTersedia} tersedia)`
                            : `Tukar Hadiah Utama (-${pengaturan.targetStamp} stamp)`}
                        </span>
                        <span className="shrink-0 font-mono">
                          {reward.hadiahUtamaSiap
                            ? 'Siap'
                            : `Kurang ${reward.sisaKeHadiahUtama}`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Riwayat stamp hari ini */}
      <div className="rounded-3xl border border-line/80 bg-surface p-5 sm:p-6 space-y-3">
        <h3 className="text-sm font-bold tracking-tight text-ink">
          Aktivitas Stamp Hari Ini
        </h3>
        {recentLogs.length === 0 ? (
          <p className="text-xs text-muted py-2">Belum ada aktivitas stamp hari ini.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recentLogs.map((log) => {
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
                  : log.tipe === 'tukar_bonus_tengah' || log.tipe === 'tukar_hadiah_utama'
                  ? 'text-aren'
                  : 'text-alert';
              return (
                <li key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      {log.namaPelanggan}
                    </div>
                    <div className="text-xs text-muted truncate mt-0.5">
                      {log.keterangan}
                    </div>
                    <div className="text-[11px] text-muted/80 font-mono tabular-nums mt-0.5">
                      {formatJam(log.dibuatPada)}
                      {log.namaKasir ? (
                        <span className="font-sans"> · Kasir: {log.namaKasir}</span>
                      ) : null}{' '}
                      · saldo {log.stampSesudah}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${deltaColor}`}
                  >
                    {deltaText}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
