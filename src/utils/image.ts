const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB
const TARGET_WIDTH = 800;
const TARGET_RATIO = 4 / 3;
const SOFT_MAX_DATA_URL_LENGTH = 220_000; // ~165 KB JPEG agar hemat penyimpanan browser

export interface ProcessedProductPhoto {
  dataUrl: string;
  sizeKb: number;
}

function loadImageFromObjectUrl(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
    img.src = objectUrl;
  });
}

/**
 * Validasi dan kompres foto produk menu ke rasio 4:3 (JPEG) agar rapi di kartu menu
 * dan ringan disimpan secara lokal di browser.
 */
export async function compressProductPhoto(file: File): Promise<ProcessedProductPhoto> {
  const isRasterImage =
    file.type.startsWith('image/') && file.type !== 'image/svg+xml';

  if (!isRasterImage) {
    throw new Error('Format file harus berupa gambar JPG, PNG, atau WebP.');
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file terlalu besar. Pilih foto maksimal 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromObjectUrl(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    if (srcW < 40 || srcH < 40) {
      throw new Error('Resolusi foto terlalu kecil. Gunakan foto yang lebih jelas.');
    }

    // Potong tengah ke rasio 4:3 agar tampilan di kartu menu konsisten.
    const srcRatio = srcW / srcH;
    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;

    if (srcRatio > TARGET_RATIO) {
      cropW = Math.round(srcH * TARGET_RATIO);
      cropX = Math.round((srcW - cropW) / 2);
    } else if (srcRatio < TARGET_RATIO) {
      cropH = Math.round(srcW / TARGET_RATIO);
      cropY = Math.round((srcH - cropH) / 2);
    }

    const outW = Math.min(TARGET_WIDTH, cropW);
    const outH = Math.max(1, Math.round(outW / TARGET_RATIO));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar ini.');
    }

    // Isi latar abu sangat muda agar foto PNG transparan tetap rapi dan konsisten.
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > SOFT_MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.66);
    }

    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const QRIS_MAX_DIMENSION = 1000;
const QRIS_SOFT_PNG_LENGTH = 360_000; // ~270 KB PNG agar tetap tajam dan aman di Firestore

/**
 * Validasi dan perkecil gambar QRIS tanpa memotong rasio agar kode QR tetap tajam dan mudah dipindai.
 */
export async function compressQrisImage(file: File): Promise<ProcessedProductPhoto> {
  const isRasterImage =
    file.type.startsWith('image/') && file.type !== 'image/svg+xml';

  if (!isRasterImage) {
    throw new Error('Format file QRIS harus berupa gambar JPG, PNG, atau WebP.');
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file terlalu besar. Pilih gambar maksimal 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromObjectUrl(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    if (srcW < 80 || srcH < 80) {
      throw new Error('Resolusi gambar QRIS terlalu kecil. Gunakan gambar yang lebih jelas.');
    }

    const scale = Math.min(1, QRIS_MAX_DIMENSION / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar ini.');
    }

    // Latar putih bersih agar QRIS transparan tetap mudah dipindai kamera.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);

    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > QRIS_SOFT_PNG_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    }
    if (dataUrl.length > QRIS_SOFT_PNG_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }

    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const PROOF_MAX_DIMENSION = 1080;
const PROOF_FALLBACK_DIMENSION = 820;
const PROOF_SOFT_MAX_LENGTH = 260_000; // ~195 KB JPEG agar ringan dan aman di dokumen Firestore

/**
 * Kompres bukti transfer / screenshot QRIS ke JPEG ringan tanpa memotong rasio
 * sehingga nominal dan jam pembayaran tetap jelas dibaca kasir.
 */
export async function compressPaymentProof(file: File): Promise<ProcessedProductPhoto> {
  const isRasterImage =
    file.type.startsWith('image/') && file.type !== 'image/svg+xml';

  if (!isRasterImage) {
    throw new Error('Format bukti bayar harus berupa gambar JPG, PNG, atau WebP.');
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file terlalu besar. Pilih gambar maksimal 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromObjectUrl(objectUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    if (srcW < 60 || srcH < 60) {
      throw new Error('Resolusi gambar terlalu kecil. Gunakan screenshot yang lebih jelas.');
    }

    const renderAt = (maxDim: number) => {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const outW = Math.max(1, Math.round(srcW * scale));
      const outH = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Browser tidak mendukung pemrosesan gambar ini.');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);
      return canvas;
    };

    const canvas = renderAt(PROOF_MAX_DIMENSION);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    if (dataUrl.length > PROOF_SOFT_MAX_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.62);
    }
    if (dataUrl.length > PROOF_SOFT_MAX_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.48);
    }
    if (dataUrl.length > PROOF_SOFT_MAX_LENGTH + 60_000) {
      const smaller = renderAt(PROOF_FALLBACK_DIMENSION);
      dataUrl = smaller.toDataURL('image/jpeg', 0.56);
    }

    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    const sizeKb = Math.max(1, Math.round(approxBytes / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Pastikan sumber gambar hanya berasal dari jalur lokal aman, data URL raster, atau HTTP(S). */
export function isSafeImageSrc(src?: string): src is string {
  if (!src) return false;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  if (
    src.startsWith('data:image/jpeg;base64,') ||
    src.startsWith('data:image/png;base64,') ||
    src.startsWith('data:image/webp;base64,')
  ) {
    return true;
  }
  try {
    const parsed = new URL(src);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
