import React, { useEffect, useState } from 'react';
import { getCategoryAvatarTone, getMenuInitials, sanitizeImageUrl } from '../lib/image';

interface MenuThumbnailProps {
  name: string;
  category: string;
  stockType?: string;
  imageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; text: string }> = {
  sm: { box: 'w-10 h-10 rounded-lg', text: 'text-[12px]' },
  md: { box: 'w-11 h-11 rounded-xl', text: 'text-[13px]' },
  lg: { box: 'w-20 h-20 rounded-xl', text: 'text-[22px]' },
};

export const MenuThumbnail: React.FC<MenuThumbnailProps> = ({
  name,
  category,
  stockType,
  imageUrl,
  size = 'md',
  className = '',
}) => {
  const safeUrl = imageUrl ? sanitizeImageUrl(imageUrl) : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const sz = SIZE_CLASSES[size];
  const tone = getCategoryAvatarTone(category, stockType);

  if (safeUrl && !imgFailed) {
    return (
      <div
        className={`${sz.box} aspect-square shrink-0 overflow-hidden border border-[#E4E6E2] bg-[#F6F7F5] ${className}`}
      >
        <img
          src={safeUrl}
          alt={name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sz.box} aspect-square shrink-0 border flex items-center justify-center font-bold tracking-tight select-none ${tone} ${sz.text} ${className}`}
      aria-label={name}
    >
      {getMenuInitials(name)}
    </div>
  );
};
