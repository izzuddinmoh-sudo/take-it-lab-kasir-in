import { CheckCircle2, Gift, RotateCw, Stamp, Star } from 'lucide-react';
import type { Pelanggan, PengaturanWarkop } from '../../types/warkop';
import {
  formatJam,
  formatPhoneDisplay,
  formatRupiah,
  getActiveCycleNumber,
  getCompletedCyclesCount,
  getMinOrderForStamp,
  getRewardStatus,
  type TodayStampInfo,
} from '../../utils/loyalty';
import { BrandLogo } from '../shared/BrandLogo';
import { StampProgressGrid } from '../shared/StampProgressGrid';

interface StampCardProps {
  pelanggan?: Pelanggan;
  pengaturan: PengaturanWarkop;
  todayStampInfo?: TodayStampInfo;
  hasTypedIdentity: boolean;
  typedName: string;
}

export function StampCard({
  pelanggan,
  pengaturan,
  todayStampInfo,
  hasTypedIdentity,
  typedName,
}: StampCardProps) {
  const { targetStamp, bonusTengahAt, namaBonusTengah, namaHadiahUtama, namaWarkop, tagline } =
    pengaturan;
  const minOrderForStamp = getMinOrderForStamp(pengaturan);
  const currentStamp = pelanggan ? pelanggan.stampSaatIni : 0;
  const activeCycle = pelanggan ? getActiveCycleNumber(pelanggan) : 1;
  const completedCycles = pelanggan ? getCompletedCyclesCount(pelanggan) : 0;
  const reward = pelanggan ? getRewardStatus(pelanggan, pengaturan) : null;

  let headlineStatus =
    'Masukkan nama dan nomor WA untuk cek saldo stamp atau gabung member.';
  let isHighlightStatus = false;

  if (pelanggan && reward) {
    if (reward.hadiahUtamaTersedia > 0) {
      headlineStatus = `Selamat! ${
        reward.hadiahUtamaTersedia > 1 ? `${reward.hadiahUtamaTersedia} hadiah` : 'Hadiah'
      } utama siap diklaim di kasir: ${namaHadiahUtama}. Putaran baru (Siklus #${activeCycle}) sudah dimulai.`;
      isHighlightStatus = true;
    } else if (reward.hadiahUtamaSiap) {
      headlineStatus = `Selamat! Hadiah utama siap diklaim di kasir: ${namaHadiahUtama}.`;
      isHighlightStatus = true;
    } else if (reward.bonusTengahSiap) {
      headlineStatus = `Bonus tengah siap diklaim di kasir: ${namaBonusTengah}.`;
      isHighlightStatus = true;
    } else {
      headlineStatus = `Kurang ${reward.sisaKeTargetBerikutnya} stamp lagi untuk dapat ${reward.targetBerikutnyaLabel}.`;
    }
  } else if (hasTypedIdentity) {
    headlineStatus =
      'Belum terdaftar sebagai member. Klik Daftar Member atau langsung pesan untuk mulai mengumpulkan stamp.';
  }

  return (
    <section
      aria-label="Kartu Stamp Pelanggan"
      className="relative overflow-hidden rounded-3xl bg-[#5C210C] text-white p-4 sm:p-6 shadow-forest border border-[#F59E0B]/70 ring-1 ring-[#F59E0B]/30"
    >
      {/* Pola garis kafe hangat pada kartu stamp */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#7C2D12] via-[#5C210C] to-[#431407]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-cafe-pattern-dark"
        aria-hidden="true"
      />

      <div className="relative z-10 space-y-5">
        {/* Bagian atas kartu: identitas brand, siklus aktif & saldo stamp */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" alt={`Logo ${namaWarkop}`} ringTone="ivory" />
            <div className="min-w-0 leading-snug">
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FDE68A]">
                {pelanggan ? `Kartu Stamp · Siklus #${activeCycle}` : 'Kartu Stamp'}
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                {pelanggan
                  ? pelanggan.nama
                  : hasTypedIdentity && typedName.trim()
                  ? typedName.trim()
                  : `Sahabat ${namaWarkop}`}
              </h2>
              <div className="text-xs text-amber-100/85 truncate tabular-nums">
                {pelanggan
                  ? `${formatPhoneDisplay(pelanggan.nomorHp)} · Total ${pelanggan.totalStampSeumurHidup} stamp`
                  : hasTypedIdentity
                  ? 'Calon member baru'
                  : tagline?.trim() || namaWarkop}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="flex items-baseline justify-end gap-1">
              <span className="font-display text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-[#FACC15]">
                {currentStamp}
              </span>
              <span className="font-sans text-sm sm:text-base font-medium text-amber-100/75 tabular-nums">
                /{targetStamp}
              </span>
            </div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-[#FDE68A]">
              {reward?.hadiahUtamaSiap
                ? reward.jumlahHadiahUtamaSiap > 1
                  ? `${reward.jumlahHadiahUtamaSiap} Siap klaim`
                  : 'Siap klaim'
                : isHighlightStatus
                ? 'Bonus siap'
                : pelanggan
                ? `Siklus #${activeCycle}`
                : 'Stamp'}
            </div>
          </div>
        </div>

        {/* Status singkat */}
        <p
          className={`text-xs sm:text-sm leading-relaxed ${
            isHighlightStatus ? 'text-[#FEF08A] font-semibold' : 'text-amber-50/90'
          }`}
        >
          {headlineStatus}
        </p>

        {/* Deretan slot stempel monokrom TAKE IT LAB */}
        <StampProgressGrid
          current={currentStamp}
          target={targetStamp}
          bonusAt={bonusTengahAt}
          bonusClaimed={pelanggan?.bonusTengahDiklaimSiklusIni}
          bonusLabel={namaBonusTengah}
          mainLabel={namaHadiahUtama}
          variant="card"
        />

        {pelanggan && currentStamp > targetStamp && (
          <p className="text-xs text-amber-100/90 tabular-nums">
            Ada {currentStamp - targetStamp} stamp lebih yang otomatis tersimpan ke siklus
            berikutnya.
          </p>
        )}

        {/* Ringkasan aturan minimal transaksi, siklus & hadiah */}
        <div className="pt-3.5 border-t border-amber-200/20 space-y-2.5 text-xs text-amber-50/90">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/50 bg-[#EA580C]/35 px-3 py-1 text-[11px] font-semibold text-white">
              <Stamp className="h-3.5 w-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {minOrderForStamp > 0
                  ? `Min. transaksi ${formatRupiah(minOrderForStamp)} = 1 Stamp · Maks. 1×/hari`
                  : 'Maks. 1 Stamp per hari'}
              </span>
            </div>
            {pelanggan && todayStampInfo?.alreadyEarnedToday && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FACC15]/45 bg-[#FACC15]/20 px-3 py-1 text-[11px] font-medium text-[#FEF08A] tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                <span>
                  Sudah dapat stamp hari ini
                  {todayStampInfo.lastStampAt ? ` (${formatJam(todayStampInfo.lastStampAt)})` : ''}
                  {' · berlaku lagi besok'}
                </span>
              </div>
            )}
            <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-100/75 tabular-nums">
              <RotateCw className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {pelanggan && completedCycles > 0
                  ? `${completedCycles} siklus selesai · kartu otomatis mengulang`
                  : 'Penuh otomatis mengulang siklus baru'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            {bonusTengahAt > 0 && bonusTengahAt < targetStamp && (
              <div className="inline-flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 text-[#EAB308] fill-[#FACC15] shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-[#FDE68A]">Stamp {bonusTengahAt}:</span>{' '}
                  {namaBonusTengah}
                </span>
              </div>
            )}
            <div className="inline-flex items-center gap-1.5">
              <Gift className="h-3.5 w-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold text-[#FDE68A]">Stamp {targetStamp}:</span>{' '}
                {namaHadiahUtama}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
