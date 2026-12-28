import { useState } from 'react';
import { BRAND_LOGO_SRC } from './BrandLogo';

export const STAMP_EMBLEM_SRC = BRAND_LOGO_SRC;
export const STAMP_SCALLOPED_SRC = BRAND_LOGO_SRC;
export const STAMP_SMOOTH_SRC = BRAND_LOGO_SRC;

export type StampEmblemShape = 'scalloped' | 'smooth';

/** Dipertahankan untuk kompatibilitas impor lama. */
export function getAlternatingStampShape(slotNumber: number): StampEmblemShape {
  return slotNumber % 2 === 1 ? 'scalloped' : 'smooth';
}

interface StampEmblemProps {
  className?: string;
  shape?: StampEmblemShape;
  backdropClass?: string;
  alt?: string;
}

/**
 * Menampilkan slot stempel terisi dengan logo lingkaran baru TAKE IT LAB
 * (latar karamel #D4965B, teks hitam tajam, ring emas tipis).
 */
export function StampEmblem({
  className = 'h-full w-full',
  alt = '',
}: StampEmblemProps) {
  const [failed, setFailed] = useState(false);
  const isDecorative = alt === '';

  if (failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#D4965B] text-[#111111] font-display font-bold tracking-tight ring-1 ring-inset ring-[#F59E0B]/80 select-none ${className}`}
        aria-hidden={isDecorative || undefined}
        role={isDecorative ? undefined : 'img'}
        aria-label={isDecorative ? undefined : alt}
      >
        <span className="text-[10px] leading-none">TIL</span>
      </span>
    );
  }

  return (
    <span
      className={`relative isolate inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#D4965B] ring-1 ring-inset ring-[#F59E0B]/75 ${className}`}
      aria-hidden={isDecorative || undefined}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt={alt}
        draggable={false}
        decoding="async"
        onError={() => setFailed(true)}
        className="pointer-events-none h-full w-full select-none object-contain object-center p-[6%]"
      />
    </span>
  );
}
