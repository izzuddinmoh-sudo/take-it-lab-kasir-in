import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, Star } from 'lucide-react';
import type { PengaturanWarkop } from '../../types/warkop';
import { getSafeExternalUrl } from '../../utils/loyalty';
import { getCustomerBaseUrl } from '../../utils/routing';
import { BRAND_LOGO_SRC, BrandLogo } from '../shared/BrandLogo';

interface QrPosterPanelProps {
  pengaturan: PengaturanWarkop;
  onOpenSettings: () => void;
}

type QrMode = 'all_in_one' | 'review_only';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function QrPosterPanel({ pengaturan, onOpenSettings }: QrPosterPanelProps) {
  const defaultBaseUrl = useMemo(() => getCustomerBaseUrl(), []);

  const [qrMode, setQrMode] = useState<QrMode>('all_in_one');
  const [baseUrl, setBaseUrl] = useState(defaultBaseUrl);
  const [selectedTable, setSelectedTable] = useState<string>('umum');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const reviewUrl = getSafeExternalUrl(
    pengaturan.linkReviewGoogle || pengaturan.linkMaps
  );

  const targetUrl = useMemo(() => {
    if (qrMode === 'review_only') {
      return reviewUrl ?? '';
    }
    const cleanBase = baseUrl.trim().replace(/\/$/, '');
    if (!cleanBase) return '';
    try {
      const parsed = new URL(cleanBase);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      if (selectedTable !== 'umum') {
        parsed.searchParams.set('meja', selectedTable);
      }
      return parsed.toString();
    } catch {
      return '';
    }
  }, [qrMode, reviewUrl, baseUrl, selectedTable]);

  useEffect(() => {
    let cancelled = false;
    if (!targetUrl) {
      setQrDataUrl('');
      setQrError(
        qrMode === 'review_only'
          ? 'Link review Google belum diisi di Pengaturan.'
          : 'Masukkan alamat web aplikasi yang valid (diawali https://).'
      );
      return;
    }

    setQrError('');
    QRCode.toDataURL(targetUrl, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#2c1a12',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrError('Gagal membuat QR code. Periksa kembali tautannya.');
      });

    return () => {
      cancelled = true;
    };
  }, [targetUrl, qrMode]);

  const tableOptions = useMemo(
    () =>
      Array.from({ length: Math.max(1, pengaturan.jumlahMeja) }, (_, i) =>
        String(i + 1).padStart(2, '0')
      ),
    [pengaturan.jumlahMeja]
  );

  const handleCopyUrl = async () => {
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard.
    }
  };

  const triggerDownload = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadQrOnly = () => {
    if (!qrDataUrl) return;
    const suffix =
      qrMode === 'review_only'
        ? 'review-google'
        : selectedTable === 'umum'
        ? 'menu-umum'
        : `meja-${selectedTable}`;
    triggerDownload(qrDataUrl, `qr-take-it-lab-${suffix}.png`);
  };

  const handleDownloadPoster = async () => {
    if (!qrDataUrl) return;
    setDownloading(true);
    try {
      const width = 900;
      const height = 1280;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Latar putih bersih monokrom
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Pita atas cokelat terakota hangat khas TAKE IT LAB
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(0, 0, width, 308);

      // Garis tipis emas hangat di bawah pita atas
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 304, width, 4);

      // Logo lingkaran TAKE IT LAB dengan rasio proporsional (object-contain)
      try {
        const logoImg = await loadImage(BRAND_LOGO_SRC);
        const logoSize = 148;
        const cx = width / 2;
        const cy = 42 + logoSize / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = '#D4965B';
        ctx.fill();
        ctx.clip();

        const maxDraw = logoSize * 0.9;
        const imgW = logoImg.naturalWidth || logoImg.width || 1;
        const imgH = logoImg.naturalHeight || logoImg.height || 1;
        const scale = Math.min(maxDraw / imgW, maxDraw / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,253,249,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
        ctx.stroke();
      } catch {
        // Tetap lanjut jika logo gagal dimuat.
      }

      // Nama brand & tagline
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 44px "Archivo", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(pengaturan.namaWarkop, width / 2, 240);

      ctx.fillStyle = '#d4d4d4';
      ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        (pengaturan.tagline || 'CAFE & SPACE').toUpperCase(),
        width / 2,
        276
      );

      // Judul kartu / nomor meja
      ctx.fillStyle = '#2c1a12';
      ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
      const heading =
        qrMode === 'review_only'
          ? 'Tulis Ulasan di Google'
          : selectedTable === 'umum'
          ? 'Scan untuk Mulai'
          : `Meja ${selectedTable}`;
      ctx.fillText(heading, width / 2, 378);

      ctx.fillStyle = '#525252';
      ctx.font = '400 23px "Plus Jakarta Sans", system-ui, sans-serif';
      const subheading =
        qrMode === 'review_only'
          ? 'Arahkan kamera HP Anda ke kode di bawah'
          : 'Pesan menu, cek stamp, dan tulis ulasan Google';
      ctx.fillText(subheading, width / 2, 418);

      // Bingkai tipis & gambar QR
      const qrImg = await loadImage(qrDataUrl);
      const qrBox = 520;
      const qx = (width - qrBox) / 2;
      const qy = 468;

      ctx.strokeStyle = '#e5e5e5';
      ctx.lineWidth = 3;
      ctx.strokeRect(qx - 18, qy - 18, qrBox + 36, qrBox + 36);
      ctx.drawImage(qrImg, qx, qy, qrBox, qrBox);

      // Baris panduan bawah
      ctx.strokeStyle = '#e5e5e5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(110, 1068);
      ctx.lineTo(width - 110, 1068);
      ctx.stroke();

      ctx.fillStyle = '#7c2d12';
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        qrMode === 'review_only'
          ? '★ ★ ★ ★ ★  Terima kasih atas dukungannya'
          : 'Menu Online   ·   Kartu Stamp   ·   ★ Ulasan Google',
        width / 2,
        1114
      );

      ctx.fillStyle = '#525252';
      ctx.font = '400 18px "Plus Jakarta Sans", system-ui, sans-serif';
      const maxAddrWidth = width - 140;
      const addrWords = pengaturan.alamatSingkat.trim().split(/\s+/).filter(Boolean);
      const addrLines: string[] = [];
      let currentLine = '';
      for (const word of addrWords) {
        const candidate = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxAddrWidth || !currentLine) {
          currentLine = candidate;
        } else {
          addrLines.push(currentLine);
          currentLine = word;
          if (addrLines.length === 2) break;
        }
      }
      if (currentLine && addrLines.length < 2) {
        addrLines.push(currentLine);
      } else if (addrLines.length === 2 && currentLine) {
        let last = addrLines[1];
        while (last.length > 3 && ctx.measureText(`${last}...`).width > maxAddrWidth) {
          last = last.slice(0, -1).trimEnd();
        }
        addrLines[1] = `${last}...`;
      }
      const addrStartY = addrLines.length === 1 ? 1164 : 1152;
      addrLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, addrStartY + idx * 26, maxAddrWidth);
      });

      const hoursText = (pengaturan.jamBuka || '').trim();
      if (hoursText) {
        ctx.fillStyle = '#2c1a12';
        ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
        const hoursY = addrStartY + addrLines.length * 26 + 18;
        ctx.fillText(hoursText, width / 2, hoursY, maxAddrWidth);
      }

      // Border luar halus agar rapi saat dipotong
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, width - 4, height - 4);

      const suffix =
        qrMode === 'review_only'
          ? 'poster-review-google'
          : selectedTable === 'umum'
          ? 'poster-menu-umum'
          : `poster-meja-${selectedTable}`;
      triggerDownload(canvas.toDataURL('image/png'), `take-it-lab-${suffix}.png`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Kiri: Pengaturan QR */}
      <section className="lg:col-span-7 rounded-3xl bg-surface p-6 sm:p-7 shadow-soft space-y-6">
        <div className="space-y-1">
          <h2 className="text-lg font-bold tracking-tight text-ink">
            QR Code Meja & Ulasan Google
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            Cetak kartu QR untuk ditempel di meja atau kasir. Saat pelanggan memindai QR
            All-in-One, mereka langsung bisa pesan menu, cek stamp, sekaligus memberi
            ulasan Google.
          </p>
        </div>

        {/* Pilihan jenis QR */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted">Jenis QR yang dibuat</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 rounded-full bg-subtle p-1">
            <button
              type="button"
              onClick={() => setQrMode('all_in_one')}
              className={`rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                qrMode === 'all_in_one'
                  ? 'bg-pandan text-ivory shadow-soft'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Menu, Stamp & Review
            </button>
            <button
              type="button"
              onClick={() => setQrMode('review_only')}
              className={`rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                qrMode === 'review_only'
                  ? 'bg-pandan text-ivory shadow-soft'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Khusus Review Google
            </button>
          </div>
        </div>

        {qrMode === 'all_in_one' ? (
          <div className="space-y-4">
            <div>
              <label htmlFor="qr-base-url" className="block text-xs font-medium text-muted mb-1">
                Alamat web aplikasi (saat sudah dibagikan)
              </label>
              <input
                id="qr-base-url"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-xs sm:text-sm font-mono text-ink focus:border-pandan focus:bg-surface focus:outline-none"
              />
              <p className="text-[11px] text-muted mt-1">
                Otomatis terisi alamat saat ini. Ganti jika nanti memakai link aplikasi yang sudah dipublikasikan.
              </p>
            </div>

            <div>
              <label htmlFor="qr-table" className="block text-xs font-medium text-muted mb-1">
                Nomor Meja
              </label>
              <select
                id="qr-table"
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
                className="w-full sm:w-64 rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-pandan focus:bg-surface focus:outline-none"
              >
                <option value="umum">Umum (pelanggan pilih sendiri)</option>
                {tableOptions.map((num) => (
                  <option key={num} value={num}>
                    Meja {num} (otomatis terpilih)
                  </option>
                ))}
              </select>
            </div>

            <p className="text-xs text-muted leading-relaxed pt-1">
              Halaman utama kini otomatis khusus pelanggan—saat QR di-scan, pengunjung
              langsung melihat menu, kartu stamp, dan tombol ulasan Google tanpa tab staf.
            </p>
          </div>
        ) : (
          <div className="space-y-3 rounded-lg border border-line bg-canvas p-4 text-xs">
            <div className="font-semibold text-ink">Tujuan tautan Review Google</div>
            <div className="font-mono text-muted break-all">
              {reviewUrl || 'Belum diatur'}
            </div>
            <p className="text-muted leading-relaxed">
              Ingin pelanggan langsung masuk ke kotak bintang 5? Salin tautan{' '}
              <strong className="text-ink">Minta ulasan</strong> dari Google Profil Bisnis
              Anda (format <span className="font-mono">https://g.page/r/.../review</span>) lalu
              tempel di Pengaturan.
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-semibold text-pandan underline underline-offset-4 hover:text-pandan-hover"
            >
              Ubah Link Review Google di Pengaturan
            </button>
          </div>
        )}

        {/* Tautan aktif & tombol aksi */}
        <div className="pt-4 border-t border-line space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-muted">Tautan di dalam QR</span>
            {targetUrl && (
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-pandan hover:underline whitespace-nowrap"
              >
                <span>Buka tautan</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="rounded-2xl border border-line/80 bg-canvas px-3.5 py-2.5 text-xs font-mono text-ink break-all">
            {targetUrl || '-'}
          </div>

          {qrError && (
            <p className="text-xs font-medium text-alert" role="alert">
              {qrError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!qrDataUrl || downloading}
              onClick={handleDownloadPoster}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-pandan px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors shadow-soft whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{downloading ? 'Menyiapkan...' : 'Download Kartu Siap Cetak'}</span>
            </button>
            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={handleDownloadQrOnly}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2.5 text-xs sm:text-sm font-medium text-ink hover:bg-subtle disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>QR Saja</span>
            </button>
            <button
              type="button"
              disabled={!targetUrl}
              onClick={handleCopyUrl}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2.5 text-xs sm:text-sm font-medium text-ink hover:bg-subtle disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-pandan" aria-hidden="true" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Salin Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Kanan: Pratinjau kartu meja siap cetak */}
      <section className="lg:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[340px] overflow-hidden rounded-3xl bg-surface shadow-card text-center">
          <div className="bg-gradient-to-br from-[#7C2D12] to-[#431407] px-6 py-7 text-ivory space-y-2 border-b-2 border-[#F59E0B]">
            <div className="flex justify-center">
              <BrandLogo
                size="lg"
                alt={`Logo ${pengaturan.namaWarkop}`}
                ringTone="ivory"
              />
            </div>
            <div className="font-display text-xl font-bold tracking-tight pt-1">
              {pengaturan.namaWarkop}
            </div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-300">
              {pengaturan.tagline || 'Cafe & Space'}
            </div>
          </div>

          <div className="px-6 py-6 space-y-4">
            <div className="space-y-1">
              <div className="font-display text-lg font-bold text-ink">
                {qrMode === 'review_only'
                  ? 'Tulis Ulasan di Google'
                  : selectedTable === 'umum'
                  ? 'Scan untuk Mulai'
                  : `Meja ${selectedTable}`}
              </div>
              <p className="text-xs text-muted">
                {qrMode === 'review_only'
                  ? 'Arahkan kamera HP Anda ke kode di bawah'
                  : 'Pesan menu, cek stamp, dan tulis ulasan Google'}
              </p>
            </div>

            <div className="mx-auto flex aspect-square w-52 items-center justify-center rounded-2xl border border-line bg-white p-2.5">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code ${pengaturan.namaWarkop}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <QrCode className="h-12 w-12 text-muted/40" aria-hidden="true" />
              )}
            </div>

            <div className="pt-4 border-t border-line space-y-1.5">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-pandan">
                {qrMode === 'review_only' ? (
                  <>
                    <Star
                      className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]"
                      aria-hidden="true"
                    />
                    <span>Terima kasih atas dukungan Anda</span>
                  </>
                ) : (
                  <span>Menu Online · Kartu Stamp · Ulasan Google</span>
                )}
              </div>
              <p className="text-[11px] text-muted leading-snug">
                {pengaturan.alamatSingkat}
              </p>
              {pengaturan.jamBuka?.trim() && (
                <p className="text-[11px] font-semibold text-ink leading-snug">
                  {pengaturan.jamBuka}
                </p>
              )}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted text-center">
          Pratinjau kartu meja ukuran potret (900 × 1280 px).
        </p>
      </section>
    </div>
  );
}
