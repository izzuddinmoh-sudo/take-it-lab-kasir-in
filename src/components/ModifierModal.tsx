import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ItemModifiers, MenuItem } from '../lib/types';
import { formatRupiah } from '../lib/format';

interface ModifierModalProps {
  open: boolean;
  item: MenuItem | null;
  initialModifiers?: ItemModifiers;
  initialQty?: number;
  confirmLabel?: string;
  onConfirm: (modifiers: ItemModifiers, qty: number) => void;
  onClose: () => void;
}

export function ModifierModal({
  open,
  item,
  initialModifiers,
  initialQty = 1,
  confirmLabel = 'Tambah ke Pesanan',
  onConfirm,
  onClose,
}: ModifierModalProps) {
  const [size, setSize] = useState<'Reg' | 'Lrg'>('Reg');
  const [ice, setIce] = useState<'Normal' | 'Less' | 'No Ice'>('Normal');
  const [sugar, setSugar] = useState<'Normal' | 'Less' | 'No Sugar'>('Normal');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open || !item) return;
    setSize(initialModifiers?.size || 'Reg');
    setIce(initialModifiers?.ice || (item.category === 'hot' ? 'No Ice' : 'Normal'));
    setSugar(initialModifiers?.sugar || 'Normal');
    setNote(initialModifiers?.note || '');
    setQty(Math.max(1, initialQty));
  }, [open, item, initialModifiers, initialQty]);

  if (!open || !item) return null;

  const isDrinkMod = Boolean(item.has_drink_modifiers);
  const isHot = item.category === 'hot';

  const handleSave = () => {
    const modifiers: ItemModifiers = isDrinkMod
      ? {
          size,
          ice: isHot ? undefined : ice,
          sugar,
          note: note.trim() || undefined,
        }
      : {
          note: note.trim() || undefined,
        };
    onConfirm(modifiers, qty);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-t-2xl border border-[#E4E6E2] bg-white p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#141715]">{item.name}</h2>
            <p className="mt-0.5 text-xs text-[#565E59] tabular-nums">
              {formatRupiah(item.sell_price)} · Stasiun {item.station === 'bar' ? 'Bar' : 'Dapur'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {isDrinkMod && (
            <>
              <div>
                <p className="mb-1.5 text-xs font-medium text-[#565E59]">Ukuran</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Reg', 'Lrg'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSize(opt)}
                      className={`h-11 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        size === opt
                          ? 'border-[#1B4332] bg-[#EBF3EE] text-[#1B4332]'
                          : 'border-[#E4E6E2] bg-white text-[#3F4641] hover:bg-[#F6F7F5]'
                      }`}
                    >
                      {opt === 'Reg' ? 'Regular' : 'Large'}
                    </button>
                  ))}
                </div>
              </div>

              {!isHot && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#565E59]">Es</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Normal', 'Less', 'No Ice'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setIce(opt)}
                        className={`h-11 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          ice === opt
                            ? 'border-[#1B4332] bg-[#EBF3EE] text-[#1B4332]'
                            : 'border-[#E4E6E2] bg-white text-[#3F4641] hover:bg-[#F6F7F5]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-medium text-[#565E59]">Gula</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Normal', 'Less', 'No Sugar'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSugar(opt)}
                      className={`h-11 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                        sugar === opt
                          ? 'border-[#1B4332] bg-[#EBF3EE] text-[#1B4332]'
                          : 'border-[#E4E6E2] bg-white text-[#3F4641] hover:bg-[#F6F7F5]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="mod-note"
              className="mb-1.5 block text-xs font-medium text-[#565E59]"
            >
              Catatan {item.station === 'bar' ? 'Bar' : 'Dapur'}
            </label>
            <input
              id="mod-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                item.station === 'bar'
                  ? 'Contoh: pisah es, extra shot'
                  : 'Contoh: sambal pisah, hangatkan'
              }
              className="h-11 w-full rounded-xl border border-[#D8DCD6] bg-white px-3 text-sm text-[#141715] outline-none focus:border-[#1B4332]"
            />
          </div>

          <div className="flex items-center justify-between border-t border-[#E4E6E2] pt-3">
            <span className="text-xs font-medium text-[#565E59]">Jumlah</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8DCD6] bg-white text-base font-medium text-[#141715] cursor-pointer"
              >
                -
              </button>
              <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8DCD6] bg-white text-base font-medium text-[#141715] cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="mt-5 h-12 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white transition-colors hover:bg-[#153527] cursor-pointer"
        >
          {confirmLabel} · {formatRupiah(item.sell_price * qty)}
        </button>
      </div>
    </div>
  );
}
