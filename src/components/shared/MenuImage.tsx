import { useState } from 'react';
import type { MotifMenu } from '../../types/warkop';
import { isSafeImageSrc } from '../../utils/image';
import { MenuArtwork } from './MenuArtwork';

interface MenuImageProps {
  src?: string;
  alt: string;
  motif: MotifMenu;
  className?: string;
}

export function MenuImage({ src, alt, motif, className = '' }: MenuImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!isSafeImageSrc(src) || failedSrc === src) {
    return <MenuArtwork motif={motif} label={alt} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={`h-full w-full object-cover ${className}`}
      loading="lazy"
    />
  );
}
