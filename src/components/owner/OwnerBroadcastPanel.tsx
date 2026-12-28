import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Copy, Megaphone, Plus, X } from 'lucide-react';
import type { PengaturanWarkop } from '../../types/warkop';
import { formatBroadcastMessage, formatJam, formatTanggalSingkat } from '../../utils/loyalty';

interface OwnerBroadcastPanelProps {
  pengaturan: PengaturanWarkop;
  onSaveSettings: (next: PengaturanWarkop) => boolean | void;
}

const SAMPLE_NAMES = ['Dita', 'Raka', 'Sari'] as const;

export function OwnerBroadcastPanel({
  pengaturan,
  onSaveSettings,
}: OwnerBroadcastPanelProps) {
  const initialTemplate = pengaturan.broadcastTemplate;
  const [judulPromo, setJudulPromo] = useState(initialTemplate?.judulPromo ?? '');
  const [isiPesan, setIsiPesan] = useState(initialTemplate?.isiPesan ?? '');
  const [tampilkanBanner, setTampilkanBanner] = useState(
    Boolean(initialTemplate?.tampilkanBanner)
  );
  const [sampleName, setSampleName] = useState<string>(SAMPLE_NAMES[0]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const tpl = pengaturan.broadcastTemplate;
    if (!tpl) return;
    setJudulPromo(tpl.judulPromo ?? '');
    setIsiPesan(tpl.isiPesan ?? '');
    setTampilkanBanner(Boolean(tpl.tampilkanBanner));
  }, [
    pengaturan.broadcastTemplate?.judulPromo,
    pengaturan.broadcastTemplate?.isiPesan,
    pengaturan.broadcastTemplate?.tampilkanBanner,
    pengaturan.broadcastTemplate?.diperbaruiPada,
  ]);

  const handleInsertPlaceholder = () => {
    const token = '{nama}';
    const el = textareaRef.current;
    if (!el) {
      setIsiPesan((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
      setSaved(false);
      return;
    }
    const start = el.selectionStart ?? isiPesan.length;
    const end = el.selectionEnd ?? isiPesan.length;
    const nextValue = isiPesan.slice(0, start) + token + isiPesan.slice(end);
    setIsiPesan(nextValue);
    setSaved(false);
    const nextCursor = start + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);

    const cleanedTitle = judulPromo.trim();
    const cleanedBody = isiPesan.trim();

    if (tampilkanBanner && !cleanedTitle && !cleanedBody) {
      setError('Isi judul promo atau isi pesan terlebih dahulu sebelum mengaktifkan banner.');
      return;
    }

    const result = onSaveSettings({
      ...pengaturan,
      broadcastTemplate: {
        judulPromo: cleanedTitle,
        isiPesan: cleanedBody,
        tampilkanBanner,
        diperbaruiPada: new Date().toISOString(),
      },
    });

    if (result === false) {
      setError('Gagal menyimpan template broadcast. Coba kurangi panjang teks lalu simpan lagi.');
      return;
    }
    setSaved(true);
  };

  const handleCopyTemplate = async () => {
    const parts = [judulPromo.trim(), isiPesan.trim()].filter(Boolean);
    const textToCopy = parts.join('\n\n');
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan jika browser membatasi akses clipboard.
    }
  };

  const trimmedTitle = judulPromo.trim();
  const trimmedBody = isiPesan.trim();
  const previewMessage = trimmedBody
    ? formatBroadcastMessage(trimmedBody, sampleName)
    : `Halo ${sampleName}, ketik isi pesan di sebelah kiri untuk melihat pratinjau sapaan.`;
  const updatedAt = pengaturan.broadcastTemplate?.diperbaruiPada;
  const canCopy = Boolean(trimmedTitle || trimmedBody);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
      {/* Form editor template */}
      <form
        onSubmit={handleSave}
        className="xl:col-span-7 min-w-0 rounded-3xl bg-surface p-6 sm:p-7 shadow-card space-y-6"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-pandan">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sapaan &amp; Promo</span>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Editor Template Broadcast
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            Susun teks sapaan promo untuk disalin secara manual ke WhatsApp atau ditampilkan
            sebagai banner hangat di halaman pelanggan. Tidak mengirim pesan massal otomatis.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="broadcast-judul"
              className="block text-xs font-medium text-muted mb-1"
            >
              Judul Promo
            </label>
            <input
              id="broadcast-judul"
              type="text"
              maxLength={120}
              value={judulPromo}
              onChange={(e) => {
                setJudulPromo(e.target.value);
                setSaved(false);
              }}
              placeholder="Contoh: Promo Spesial Akhir Pekan"
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="broadcast-isi" className="text-xs font-medium text-muted">
                Isi Pesan (gunakan <span className="font-mono text-ink">{'{nama}'}</span> untuk
                sapaan otomatis)
              </label>
              <button
                type="button"
                onClick={handleInsertPlaceholder}
                className="inline-flex items-center gap-1 rounded-full border border-sage-line bg-pandan-soft px-3 py-1 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan transition-colors whitespace-nowrap"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Sisipkan {'{nama}'}</span>
              </button>
            </div>
            <textarea
              ref={textareaRef}
              id="broadcast-isi"
              rows={5}
              maxLength={600}
              value={isiPesan}
              onChange={(e) => {
                setIsiPesan(e.target.value);
                setSaved(false);
              }}
              placeholder="Halo {nama}, mampir ke TAKE IT LAB yuk! Ada promo spesial hari ini..."
              className="w-full rounded-2xl border border-line bg-canvas px-3.5 py-3 text-sm text-ink leading-relaxed placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none resize-y"
            />
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>Placeholder disisipkan tepat di posisi kursor.</span>
              <span className="font-mono tabular-nums">{isiPesan.length}/600</span>
            </div>
          </div>

          {/* Toggle banner halaman pelanggan */}
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-line/90 bg-canvas p-4">
            <div className="space-y-0.5 min-w-0">
              <div id="broadcast-banner-label" className="text-sm font-semibold text-ink">
                Tampilkan sebagai Banner di Halaman Pelanggan
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Jika aktif, banner promo muncul di bagian atas halaman pelanggan dengan{' '}
                <span className="font-mono text-ink">{'{nama}'}</span> otomatis disesuaikan nama
                pelanggan (atau &ldquo;Sahabat {pengaturan.namaWarkop}&rdquo; untuk pengunjung baru).
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={tampilkanBanner}
              aria-labelledby="broadcast-banner-label"
              onClick={() => {
                setTampilkanBanner((prev) => !prev);
                setSaved(false);
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors mt-0.5 ${
                tampilkanBanner
                  ? 'border-pandan bg-pandan'
                  : 'border-line bg-subtle'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-5 w-5 rounded-full bg-surface shadow-soft transition-transform ${
                  tampilkanBanner ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-alert">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/80">
          <div className="min-w-0">
            {saved ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pandan">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Template broadcast berhasil disimpan.</span>
              </span>
            ) : updatedAt ? (
              <span className="text-xs text-muted tabular-nums">
                Terakhir disimpan {formatTanggalSingkat(updatedAt)} · {formatJam(updatedAt)}
              </span>
            ) : null}
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-full bg-pandan px-6 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft whitespace-nowrap"
          >
            Simpan Template
          </button>
        </div>
      </form>

      {/* Kolom kanan: Pratinjau langsung & salin teks */}
      <aside className="xl:col-span-5 min-w-0 space-y-5">
        <section className="rounded-3xl bg-surface p-5 sm:p-6 shadow-soft space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold tracking-tight text-ink">Pratinjau Sapaan</h3>
              <p className="text-xs text-muted mt-0.5">
                Contoh tampilan nama saat placeholder diganti.
              </p>
            </div>
            <div className="flex items-center gap-1.5" role="group" aria-label="Pilih contoh nama">
              {SAMPLE_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSampleName(name)}
                  aria-pressed={sampleName === name}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    sampleName === name
                      ? 'bg-pandan text-ivory'
                      : 'border border-line bg-canvas text-muted hover:text-ink hover:border-sage'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-sage-line bg-sage-soft/55 p-4 space-y-1.5">
            {trimmedTitle && (
              <div className="text-xs font-bold text-pandan-deep">{trimmedTitle}</div>
            )}
            <p className="text-sm text-ink leading-relaxed whitespace-pre-line break-words">
              {previewMessage}
            </p>
          </div>

          <button
            type="button"
            disabled={!canCopy}
            onClick={() => void handleCopyTemplate()}
            className="w-full inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-sage-line bg-surface px-4 py-2 text-xs sm:text-sm font-semibold text-pandan hover:bg-pandan hover:text-ivory hover:border-pandan disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Teks Template Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Salin Teks Template</span>
              </>
            )}
          </button>
        </section>

        {/* Pratinjau mini banner halaman pelanggan */}
        <section className="rounded-3xl border border-line/80 bg-surface p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight text-ink">
              Pratinjau Banner Pelanggan
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                tampilkanBanner
                  ? 'bg-pandan-soft text-pandan'
                  : 'bg-subtle text-muted'
              }`}
            >
              {tampilkanBanner ? 'Aktif' : 'Banner nonaktif'}
            </span>
          </div>

          <div
            className={`rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-xs transition-opacity ${
              tampilkanBanner ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Megaphone
                  className="h-4 w-4 text-aren shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-0.5">
                  {trimmedTitle && (
                    <div className="font-bold text-ink truncate">{trimmedTitle}</div>
                  )}
                  <p className="text-ink/85 leading-relaxed whitespace-pre-line break-words">
                    {previewMessage}
                  </p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          {!tampilkanBanner && (
            <p className="text-[11px] text-muted leading-relaxed">
              Banner tidak tampil di halaman pelanggan selama sakelar di kiri dimatikan.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
