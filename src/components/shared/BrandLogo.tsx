export const BRAND_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-20_at_18.18.55_6712f3a6.jpeg';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  alt?: string;
  withRing?: boolean;
  ringTone?: 'line' | 'ivory' | 'gold' | 'dark';
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-20 w-20',
};

const RING_CLASSES: Record<NonNullable<BrandLogoProps['ringTone']>, string> = {
  line: 'ring-1 ring-[#7C2D12]/20',
  ivory: 'ring-2 ring-[#FFFDF9]/55 shadow-soft',
  gold: 'ring-2 ring-[#F59E0B]/75',
  dark: 'ring-1 ring-[#431407]/45',
};

/**
 * Menampilkan logo lingkaran TAKE IT LAB (latar karamel #D4965B & tinta hitam)
 * secara utuh dan proporsional tanpa memotong tipografi tepi.
 */
export function BrandLogo({
  size = 'sm',
  alt = 'Logo TAKE IT LAB',
  withRing = false,
  ringTone,
}: BrandLogoProps) {
  const resolvedRing = ringTone ?? (withRing ? 'ivory' : 'line');
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#D4965B] ${SIZE_CLASSES[size]} ${RING_CLASSES[resolvedRing]}`}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt={alt}
        draggable={false}
        className="h-full w-full select-none object-contain object-center p-[5%]"
      />
    </span>
  );
}
