import { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Minus, Plus, Search, Star, X } from 'lucide-react';
import type { CartItem, KategoriMenu, MenuItem } from '../../types/warkop';
import {
  formatRupiah,
  getCategoryStyle,
  getEffectiveMenuPrice,
  isMenuPromoActive,
  KATEGORI_LABEL,
} from '../../utils/loyalty';
import { MenuImage } from '../shared/MenuImage';

interface MenuSectionProps {
  menuList: MenuItem[];
  cart: CartItem[];
  onUpdateQty: (menuId: string, delta: number) => void;
  onUpdateNote: (menuId: string, note: string) => void;
  namaWarkop: string;
  requestedCategory?: { category: 'semua' | KategoriMenu; seq: number };
}

const CATEGORIES: Array<'semua' | KategoriMenu> = ['semua', 'minuman', 'makanan', 'cemilan'];

/**
 * Satu-satunya daftar menu pelanggan yang tampil langsung mengalir vertikal di halaman Customer:
 * pencarian, chip kategori luwes, serta kartu menu responsif (kompak sejajar di HP, grid 2–3 kolom di tablet/desktop).
 */
export function MenuSection({
  menuList,
  cart,
  onUpdateQty,
  onUpdateNote,
  namaWarkop,
  requestedCategory,
}: MenuSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'semua' | KategoriMenu>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [openNoteMenuId, setOpenNoteMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (requestedCategory && requestedCategory.seq > 0) {
      setSelectedCategory(requestedCategory.category);
    }
  }, [requestedCategory]);

  const availableMenus = useMemo(
    () => menuList.filter((item) => item.tersedia),
    [menuList]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<'semua' | KategoriMenu, number> = {
      semua: availableMenus.length,
      minuman: 0,
      makanan: 0,
      cemilan: 0,
    };
    for (const item of availableMenus) {
      counts[item.kategori] += 1;
    }
    return counts;
  }, [availableMenus]);

  const visibleMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return availableMenus
      .filter((item) => selectedCategory === 'semua' || item.kategori === selectedCategory)
      .filter(
        (item) =>
          !q ||
          item.nama.toLowerCase().includes(q) ||
          item.deskripsi.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.favorit) - Number(a.favorit));
  }, [availableMenus, selectedCategory, searchQuery]);

  const getCartItem = (menuId: string) => cart.find((c) => c.menuId === menuId);

  return (
    <section
      id="daftar-menu"
      aria-labelledby="daftar-menu-heading"
      className="scroll-mt-20 space-y-5 sm:space-y-6"
    >
      {/* Judul bagian */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sage">
            Pilihan Sajian · {namaWarkop}
          </p>
          <h2
            id="daftar-menu-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-ink"
          >
            Daftar Menu
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-muted tabular-nums">
          {visibleMenu.length === availableMenus.length
            ? `${availableMenus.length} menu tersedia · tambah catatan setelah memilih`
            : `Menampilkan ${visibleMenu.length} dari ${availableMenus.length} menu`}
        </p>
      </div>

      {/* Pencarian & chip kategori menu */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:w-72 shrink-0">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-pandan"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kopi, makanan, atau camilan..."
            aria-label="Cari menu"
            className="w-full rounded-full border border-line bg-surface pl-11 pr-10 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-pandan focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink transition-colors"
              aria-label="Hapus pencarian menu"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 md:pb-0"
          role="tablist"
          aria-label="Filter kategori menu"
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            const catStyle = cat === 'semua' ? null : getCategoryStyle(cat);
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  isSelected
                    ? catStyle
                      ? catStyle.tabActiveClass
                      : 'bg-pandan text-ivory shadow-soft'
                    : 'bg-surface text-muted border border-line hover:border-sage hover:text-pandan'
                }`}
              >
                {catStyle && (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isSelected ? 'bg-white/90' : catStyle.dotClass
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{KATEGORI_LABEL[cat]}</span>
                <span
                  className={`text-[11px] font-sans font-semibold tabular-nums ${
                    isSelected ? 'text-white/80' : 'text-muted/75'
                  }`}
                >
                  {categoryCounts[cat]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Daftar / kartu menu tunggal */}
      {availableMenus.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-surface/90 py-14 px-6 text-center space-y-2">
          <h3 className="text-base font-bold text-ink">Belum ada menu tersedia</h3>
          <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">
            Daftar menu masih kosong. Owner dapat menambahkan menu asli beserta foto dan
            harga melalui menu <span className="font-semibold text-ink">Pengaturan</span>{' '}
            di Dasbor Owner.
          </p>
        </div>
      ) : visibleMenu.length === 0 ? (
        <div className="rounded-3xl border border-line/80 bg-surface py-12 px-6 text-center space-y-2.5">
          <h3 className="text-base font-bold text-ink">Menu tidak ditemukan</h3>
          <p className="text-sm text-muted">
            Coba kata kunci lain atau pilih kategori Semua untuk melihat seluruh sajian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('semua');
              setSearchQuery('');
            }}
            className="mt-2 inline-flex min-h-[38px] items-center rounded-full bg-pandan-soft px-4 py-2 text-xs font-semibold text-pandan hover:bg-pandan hover:text-ivory transition-colors"
          >
            Tampilkan semua menu
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5 lg:gap-6">
          {visibleMenu.map((item) => {
            const inCart = getCartItem(item.id);
            const qty = inCart?.jumlah ?? 0;
            const isNoteOpen = openNoteMenuId === item.id;
            const hasPromo = isMenuPromoActive(item);
            const effectivePrice = getEffectiveMenuPrice(item);
            const categoryStyle = getCategoryStyle(item.kategori);

            return (
              <article
                key={item.id}
                className={`group flex flex-col rounded-3xl border p-3 sm:p-3.5 transition-colors sm:transition-transform sm:duration-200 sm:hover:-translate-y-0.5 min-w-0 ${categoryStyle.cardClass}`}
              >
                <div className="flex flex-row sm:flex-col gap-3 sm:gap-0 flex-1 min-w-0">
                  <div className="h-[100px] w-[100px] sm:h-auto sm:w-full sm:aspect-[4/3] shrink-0 overflow-hidden rounded-2xl bg-subtle [&_img]:transition-transform [&_img]:duration-200 [&_img]:ease-out group-hover:[&_img]:scale-[1.03]">
                    <MenuImage src={item.imageUrl} alt={item.nama} motif={item.motif} />
                  </div>

                  <div className="flex flex-1 flex-col sm:px-1.5 sm:pt-3.5 sm:pb-1 min-w-0">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-muted/90">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 uppercase tracking-[0.08em] text-[9px] sm:text-[10px] font-bold ${categoryStyle.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${categoryStyle.dotClass}`}
                            aria-hidden="true"
                          />
                          <span>{KATEGORI_LABEL[item.kategori]}</span>
                        </span>
                        {item.favorit && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-ink font-semibold">
                            <Star
                              className="h-3.5 w-3.5 fill-[#FACC15] text-[#EAB308]"
                              aria-hidden="true"
                            />
                            <span>Favorit</span>
                          </span>
                        )}
                        {hasPromo && (
                          <span className="inline-flex items-center rounded bg-[#DC2626] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.1em] text-white">
                            Promo
                          </span>
                        )}
                      </div>

                      <h3 className="text-[15px] sm:text-[17px] lg:text-lg font-bold tracking-tight text-ink leading-snug line-clamp-2">
                        {item.nama}
                      </h3>

                      <p className="font-sans text-xs sm:text-[13px] font-normal text-muted/90 leading-relaxed line-clamp-2">
                        {item.deskripsi}
                      </p>
                    </div>

                    <div className="mt-auto pt-2.5 flex items-center justify-between gap-2">
                      <div className="flex flex-col leading-tight min-w-0">
                        {hasPromo && (
                          <span className="font-sans text-[11px] sm:text-xs font-medium text-neutral-500 line-through tabular-nums">
                            {formatRupiah(item.harga)}
                          </span>
                        )}
                        <span className="font-sans text-[15px] sm:text-base lg:text-[17px] font-bold tabular-nums tracking-tight text-ink">
                          {formatRupiah(effectivePrice)}
                        </span>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.id, 1)}
                          className="inline-flex min-h-[36px] sm:min-h-[40px] items-center gap-1 sm:gap-1.5 rounded-full bg-pandan-soft px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-pandan hover:bg-pandan hover:text-ivory transition-colors whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                          <span>Tambah</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-0.5 sm:gap-1 rounded-full bg-pandan p-0.5 sm:p-1 text-ivory shrink-0 shadow-soft">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full text-ivory hover:bg-ivory/15 transition-colors"
                            aria-label={`Kurangi ${item.nama}`}
                          >
                            <Minus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          </button>
                          <span className="w-6 text-center font-sans text-xs sm:text-sm font-bold tabular-nums text-ivory">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full text-ivory hover:bg-ivory/15 transition-colors"
                            aria-label={`Tambah ${item.nama}`}
                          >
                            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Catatan menu selebar penuh kartu agar nyaman diketik di layar HP */}
                {qty > 0 && (
                  <div className="mt-2.5 pt-2.5 sm:px-1.5 border-t border-line/70">
                    {isNoteOpen ? (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={inCart?.catatan ?? ''}
                          onChange={(e) => onUpdateNote(item.id, e.target.value)}
                          placeholder="Misal: kurang gula, tanpa es, pedas"
                          autoFocus
                          className="flex-1 min-w-0 rounded-xl border border-line bg-canvas px-3 py-1.5 font-sans text-xs text-ink placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setOpenNoteMenuId(null)}
                          className="text-xs font-semibold text-pandan hover:underline self-end sm:self-center whitespace-nowrap"
                        >
                          Simpan
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOpenNoteMenuId(item.id)}
                        className="flex items-center gap-1.5 font-sans text-xs text-muted/90 hover:text-pandan transition-colors w-full text-left truncate"
                      >
                        <MessageSquare
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {inCart?.catatan
                            ? `Catatan: ${inCart.catatan}`
                            : 'Tambah catatan (gula, es, pedas)'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
