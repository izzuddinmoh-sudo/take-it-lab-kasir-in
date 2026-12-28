import React, { useRef, useState } from 'react';
import { Camera, Link2, Trash2, Upload } from 'lucide-react';
import { compressMenuPhoto, sanitizeImageUrl } from '../lib/image';
import { MenuThumbnail } from './MenuThumbnail';

interface MenuPhotoFieldProps {
  name: string;
  category: string;
  stockType?: string;
  value: string;
  onChange: (nextUrl: string) => void;
}

function estimateDataUrlKb(url: string): number | null {
  if (!url.startsWith('data:')) return null;
  const idx = url.indexOf(',');
  if (idx < 0) return null;
  const b64Len = url.length - idx - 1;
  return Math.max(1, Math.round((b64Len * 3) / 4 / 1024));
}

export const MenuPhotoField: React.FC<MenuPhotoFieldProps> = ({
  name,
  category,
  stockType,
  value,
  onChange,
}) => {
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setErrorMsg('');
    setCompressing(true);
    try {
      const compressed = await compressMenuPhoto(file);
      onChange(compressed);
      setUrlOpen(false);
      setUrlDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setCompressing(false);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setErrorMsg('Masukkan URL gambar yang valid.');
      return;
    }
    const safe = sanitizeImageUrl(trimmed);
    if (!safe) {
      setErrorMsg('URL harus diawali https:// atau http://.');
      return;
    }
    setErrorMsg('');
    onChange(safe);
    setUrlDraft('');
    setUrlOpen(false);
  };

  const kbSize = estimateDataUrlKb(value);

  return (
    <div className="rounded-xl border border-[#E4E6E2] bg-[#FAFBFA] p-3 space-y-2.5">
      <div className="flex items-start gap-3">
        <MenuThumbnail
          name={name || 'Menu'}
          category={category}
          stockType={stockType}
          imageUrl={value}
          size="lg"
        />

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <div className="text-[12px] font-bold text-[#141715]">Foto Menu (Opsional)</div>
            <p className="text-[11px] text-[#565E59]">
              Otomatis dikompres maks. 480px (WebP/JPEG ~75%) agar ringan.
              {kbSize !== null ? ` Ukuran: ~${kbSize} KB.` : ''}
            </p>
          </div>

          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="hidden"
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFile}
            className="hidden"
          />

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={compressing}
              onClick={() => galleryRef.current?.click()}
              className="min-h-[34px] px-2.5 rounded-lg border border-[#D4D8D1] bg-white text-[12px] font-semibold text-[#141715] flex items-center gap-1.5 hover:bg-[#F2F4F1] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-accent" />
              <span>{compressing ? 'Memproses...' : value ? 'Ganti Foto' : 'Galeri'}</span>
            </button>

            <button
              type="button"
              disabled={compressing}
              onClick={() => cameraRef.current?.click()}
              className="min-h-[34px] px-2.5 rounded-lg border border-[#D4D8D1] bg-white text-[12px] font-semibold text-[#141715] flex items-center gap-1.5 hover:bg-[#F2F4F1] disabled:opacity-50 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-accent" />
              <span>Kamera</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUrlOpen((prev) => !prev);
                setErrorMsg('');
              }}
              className="min-h-[34px] px-2.5 rounded-lg border border-[#D4D8D1] bg-white text-[12px] font-semibold text-[#565E59] flex items-center gap-1 hover:bg-[#F2F4F1] cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>URL</span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setErrorMsg('');
                }}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[12px] font-semibold text-[#991B1B] flex items-center gap-1 hover:bg-[#FEE2E2] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {urlOpen && (
        <div className="flex gap-1.5">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://contoh.com/foto-menu.jpg"
            className="flex-1 h-9 px-3 rounded-lg border border-[#D4D8D1] bg-white text-[12px] text-[#141715] outline-none"
          />
          <button
            type="button"
            onClick={handleApplyUrl}
            className="h-9 px-3 rounded-lg bg-accent text-white text-[12px] font-semibold shrink-0 cursor-pointer"
          >
            Pakai
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="text-[11px] font-medium text-[#991B1B]">{errorMsg}</div>
      )}
    </div>
  );
};
