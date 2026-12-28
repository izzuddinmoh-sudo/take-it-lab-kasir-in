/**
 * Compress uploaded image files (receipt photos / outlet logo) into compact JPEG/PNG
 * data URLs so they stay fast and safe inside IndexedDB / localStorage.
 */
export function compressImageFile(
  file: File,
  options: { maxDim?: number; quality?: number; preserveAlpha?: boolean; preferWebp?: boolean } = {}
): Promise<string> {
  const maxDim = options.maxDim ?? 900;
  const quality = options.quality ?? 0.72;
  const preserveAlpha = Boolean(options.preserveAlpha);
  const preferWebp = Boolean(options.preferWebp);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        if (!preserveAlpha) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        if (preserveAlpha) {
          resolve(canvas.toDataURL('image/png', quality));
          return;
        }
        if (preferWebp) {
          const webpUrl = canvas.toDataURL('image/webp', quality);
          if (webpUrl.startsWith('data:image/webp')) {
            resolve(webpUrl);
            return;
          }
        }
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Compress menu photo for client storage (max 480px width/height, WebP/JPEG ~0.75).
 */
export function compressMenuPhoto(file: File): Promise<string> {
  return compressImageFile(file, {
    maxDim: 480,
    quality: 0.75,
    preserveAlpha: false,
    preferWebp: true,
  });
}

/**
 * Validate optional menu photo URL so only safe http(s) or image data URLs are allowed.
 */
export function sanitizeImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function getMenuInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'MN';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

const FALLBACK_TONES = [
  'bg-[#EBF3EE] text-[#1B4332] border-[#D1E3D8]',
  'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]',
  'bg-[#FCE7F3] text-[#9D174D] border-[#FBCFE8]',
  'bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]',
];

export function getCategoryAvatarTone(category: string, stockType?: string): string {
  if (stockType === 'bundle') {
    return 'bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]';
  }
  const slug = (category || '').toLowerCase();
  if (slug.includes('air')) return 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]';
  if (slug.includes('eskop') || slug.includes('kopi')) {
    return 'bg-[#F5EFE6] text-[#5C3A21] border-[#E6D5C3]';
  }
  if (slug.includes('food') || slug.includes('makan')) {
    return 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]';
  }
  if (slug.includes('hot')) return 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]';
  if (slug.includes('ice')) return 'bg-[#E0F7FA] text-[#006064] border-[#B2EBF2]';
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) | 0;
  }
  return FALLBACK_TONES[Math.abs(hash) % FALLBACK_TONES.length];
}

export function isDateInRange(isoOrDate: string, startDate: string, endDate: string): boolean {
  if (!isoOrDate) return true;
  const datePart = isoOrDate.slice(0, 10);
  if (startDate && datePart < startDate) return false;
  if (endDate && datePart > endDate) return false;
  return true;
}

export function daysAgoIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
