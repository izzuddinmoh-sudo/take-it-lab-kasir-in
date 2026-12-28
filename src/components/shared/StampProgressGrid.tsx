import { Check, Gift, Star } from 'lucide-react';
import { StampEmblem } from './StampEmblem';

export interface StampProgressGridProps {
  current: number;
  target: number;
  bonusAt?: number;
  bonusClaimed?: boolean;
  bonusLabel?: string;
  mainLabel?: string;
  variant?: 'card' | 'panel' | 'compact';
}

function getGridClass(target: number, variant: 'card' | 'panel' | 'compact'): string {
  if (variant === 'compact') {
    if (target <= 3) return 'grid-cols-3';
    if (target === 4) return 'grid-cols-4';
    return 'grid-cols-5';
  }
  if (target <= 3) return 'grid-cols-3';
  if (target === 4) return 'grid-cols-4';
  if (target === 5) return 'grid-cols-5';
  if (target <= 6) return 'grid-cols-3 sm:grid-cols-6';
  if (target <= 8) return 'grid-cols-4';
  if (target <= 10) return 'grid-cols-5';
  if (target <= 12) return 'grid-cols-4 sm:grid-cols-6';
  return 'grid-cols-5';
}

/**
 * Deretan slot progres stamp monokrom TAKE IT LAB:
 * slot terisi hitam pekat dengan logo putih kontras, slot kosong bergaris putus-putus abu terang.
 */
export function StampProgressGrid({
  current,
  target,
  bonusAt = 0,
  bonusClaimed = false,
  bonusLabel,
  mainLabel,
  variant = 'card',
}: StampProgressGridProps) {
  const safeTarget = Math.max(1, target);
  const safeCurrent = Math.max(0, current);
  const displayedFilled = Math.min(safeCurrent, safeTarget);
  const hasBonus = bonusAt > 0 && bonusAt < safeTarget;
  const slots = Array.from({ length: safeTarget }, (_, idx) => idx + 1);

  const isCompact = variant === 'compact';
  const isCard = variant === 'card';

  const trayClass = isCard
    ? 'rounded-2xl bg-[#FFFDF9] p-3 sm:p-4 ring-1 ring-[#F59E0B]/35'
    : variant === 'panel'
    ? 'rounded-2xl bg-[#FFFDF9] border border-[#E7D8C9] p-2.5 sm:p-3'
    : 'w-full sm:max-w-[340px] xl:max-w-[168px] rounded-2xl xl:rounded-xl bg-[#FFFDF9] border border-[#E7D8C9] p-2.5 xl:p-1.5';

  const gridGapClass = isCard
    ? 'gap-x-1.5 gap-y-2.5 sm:gap-x-3 sm:gap-y-3'
    : variant === 'panel'
    ? 'gap-x-1.5 gap-y-2'
    : 'gap-2 xl:gap-1';

  const maxSlotClass = isCard
    ? 'max-w-[78px]'
    : variant === 'panel'
    ? 'max-w-[58px]'
    : 'max-w-[50px] xl:max-w-[28px]';

  return (
    <div
      role="list"
      aria-label={`Progres stamp ${safeCurrent} dari ${safeTarget}`}
      className={trayClass}
    >
      <div
        className={`grid ${getGridClass(safeTarget, variant)} ${gridGapClass} ${
          isCompact ? 'items-center' : 'items-start'
        }`}
      >
        {slots.map((num) => {
          const isFilled = num <= displayedFilled;
          const isMidBonus = hasBonus && num === bonusAt;
          const isMainReward = num === safeTarget;
          const midAlreadyClaimed = isMidBonus && bonusClaimed;

          const roleTitle = isMainReward
            ? mainLabel
              ? `Hadiah utama: ${mainLabel}`
              : 'Hadiah utama'
            : isMidBonus
            ? bonusLabel
              ? `Bonus tengah: ${bonusLabel}`
              : 'Bonus tengah'
            : '';

          const statusText = isFilled
            ? midAlreadyClaimed
              ? 'Sudah diklaim'
              : 'Terisi'
            : 'Kosong';

          const accessibleLabel = [`Stamp ${num}`, roleTitle, statusText]
            .filter(Boolean)
            .join(' · ');

          return (
            <div
              key={num}
              role="listitem"
              aria-label={accessibleLabel}
              title={accessibleLabel}
              className="flex flex-col items-center min-w-0"
            >
              {/* Wadah medali bulat */}
              <div className={`relative mx-auto aspect-square w-full ${maxSlotClass}`}>
                {isFilled ? (
                  isMainReward ? (
                    <>
                      <div
                        className={`h-full w-full rounded-full bg-[#FACC15] shadow-soft ${
                          isCompact
                            ? 'p-[1.5px] ring-1 ring-[#EA580C]'
                            : 'p-[2px] ring-2 ring-[#EA580C]'
                        }`}
                      >
                        <div className="h-full w-full rounded-full bg-[#FFFDF9] p-[1px]">
                          <StampEmblem />
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`absolute flex items-center justify-center rounded-full bg-[#EA580C] text-white shadow-sm ${
                          isCompact
                            ? '-top-0.5 -right-0.5 h-4 w-4 ring-[1.5px] ring-white xl:h-3 xl:w-3 xl:ring-1'
                            : isCard
                            ? '-top-0.5 -right-0.5 h-[18px] w-[18px] sm:h-[22px] sm:w-[22px] ring-2 ring-white'
                            : '-top-0.5 -right-0.5 h-4 w-4 ring-2 ring-white'
                        }`}
                      >
                        <Gift
                          className={
                            isCompact
                              ? 'h-2.5 w-2.5 xl:h-2 xl:w-2'
                              : isCard
                              ? 'h-2.5 w-2.5 sm:h-3 sm:w-3'
                              : 'h-2.5 w-2.5'
                          }
                        />
                      </span>
                    </>
                  ) : isMidBonus ? (
                    <>
                      <div
                        className={`h-full w-full rounded-full shadow-soft ${
                          midAlreadyClaimed
                            ? isCompact
                              ? 'bg-[#B08968] p-[1.5px]'
                              : 'bg-[#B08968] p-[2px] ring-1 ring-[#E7D8C9]'
                            : isCompact
                            ? 'bg-[#F59E0B] p-[1.5px] ring-1 ring-[#FACC15]'
                            : 'bg-[#F59E0B] p-[2px] ring-2 ring-[#FDE68A]'
                        }`}
                      >
                        <div className="h-full w-full rounded-full bg-[#FFFDF9] p-[1px]">
                          <StampEmblem />
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`absolute flex items-center justify-center rounded-full shadow-sm ${
                          midAlreadyClaimed
                            ? 'bg-[#9A5B3A] text-white'
                            : 'bg-[#FACC15] text-[#7C2D12] ring-1 ring-[#EA580C]'
                        } ${
                          isCompact
                            ? '-top-0.5 -right-0.5 h-4 w-4 xl:h-3 xl:w-3'
                            : isCard
                            ? '-top-0.5 -right-0.5 h-[18px] w-[18px] sm:h-[21px] sm:w-[21px]'
                            : '-top-0.5 -right-0.5 h-4 w-4'
                        }`}
                      >
                        {midAlreadyClaimed ? (
                          <Check
                            className={
                              isCompact
                                ? 'h-2.5 w-2.5 xl:h-2 xl:w-2 stroke-[3]'
                                : 'h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[2.8]'
                            }
                          />
                        ) : (
                          <Star
                            className={`fill-[#7C2D12] ${
                              isCompact
                                ? 'h-2.5 w-2.5 xl:h-2 xl:w-2'
                                : isCard
                                ? 'h-2.5 w-2.5 sm:h-3 sm:w-3'
                                : 'h-2.5 w-2.5'
                            }`}
                          />
                        )}
                      </span>
                    </>
                  ) : (
                    <StampEmblem />
                  )
                ) : isMainReward ? (
                  <div
                    className={`flex h-full w-full flex-col items-center justify-center rounded-full border-dashed border-[#EA580C] bg-[#FFF1E6] text-[#C2410C] ${
                      isCompact
                        ? 'border-[1.5px] xl:border'
                        : 'border-2 ring-2 ring-[#FDE68A]/70'
                    }`}
                  >
                    <Gift
                      className={
                        isCompact
                          ? 'h-3.5 w-3.5 xl:h-2.5 xl:w-2.5'
                          : isCard
                          ? 'h-4 w-4 sm:h-[18px] sm:w-[18px]'
                          : 'h-3.5 w-3.5'
                      }
                      aria-hidden="true"
                    />
                    <span
                      className={`mt-0.5 font-mono font-bold leading-none tabular-nums ${
                        isCompact ? 'text-[9px] xl:hidden' : 'text-[10px] sm:text-xs'
                      }`}
                    >
                      {num}
                    </span>
                  </div>
                ) : isMidBonus ? (
                  <div
                    className={`flex h-full w-full flex-col items-center justify-center rounded-full border-dashed border-[#D97706] bg-[#FEF9C3] text-[#92400E] ${
                      isCompact ? 'border-[1.5px] xl:border' : 'border-2'
                    }`}
                  >
                    <Star
                      className={
                        isCompact
                          ? 'h-3.5 w-3.5 xl:h-2.5 xl:w-2.5 fill-[#FACC15] text-[#D97706]'
                          : isCard
                          ? 'h-3.5 w-3.5 sm:h-4 sm:w-4 fill-[#FACC15] text-[#D97706]'
                          : 'h-3 w-3 fill-[#FACC15] text-[#D97706]'
                      }
                      aria-hidden="true"
                    />
                    <span
                      className={`mt-0.5 font-mono font-bold leading-none tabular-nums ${
                        isCompact ? 'text-[9px] xl:hidden' : 'text-[10px] sm:text-xs'
                      }`}
                    >
                      {num}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center rounded-full border-dashed border-[#D6BFA9] bg-[#FAF6F0] font-mono font-semibold tabular-nums text-[#8A6A56] ${
                      isCompact
                        ? 'border-[1.5px] text-xs xl:border xl:text-[9px]'
                        : isCard
                        ? 'border-[1.5px] text-sm sm:text-base'
                        : 'border-[1.5px] text-xs'
                    }`}
                  >
                    {num}
                  </div>
                )}
              </div>

              {/* Label ringkas di bawah slot (untuk varian card & panel) */}
              {!isCompact && (
                <span
                  aria-hidden={!isMainReward && !isMidBonus && !isFilled ? true : undefined}
                  className={`mt-1 leading-tight whitespace-nowrap ${
                    isCard ? 'text-[10px] sm:text-[11px]' : 'text-[10px]'
                  } ${
                    isMainReward
                      ? 'font-bold text-[#C2410C]'
                      : isMidBonus
                      ? midAlreadyClaimed
                        ? 'font-semibold text-[#8A6A56]'
                        : 'font-bold text-[#B45309]'
                      : isFilled
                      ? 'font-mono font-semibold tabular-nums text-[#9A3412]'
                      : 'select-none text-transparent'
                  }`}
                >
                  {isMainReward
                    ? isFilled
                      ? 'Siap'
                      : 'Hadiah'
                    : isMidBonus
                    ? midAlreadyClaimed
                      ? 'Diklaim'
                      : isFilled
                      ? 'Siap'
                      : 'Bonus'
                    : isFilled
                    ? num
                    : '\u00A0'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
