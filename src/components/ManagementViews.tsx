import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  FlaskConical,
  Layers,
  PackagePlus,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  BundleComponent,
  CategoryRecord,
  CostMethod,
  Ingredient,
  MenuItem,
  PromoRecord,
  RecipeComponent,
  SalesChannel,
  SidebarRoute,
  TaxMode,
} from '../lib/types';
import {
  SALES_CHANNELS,
  calculateAvailablePortions,
  calculateBundleNormalPrice,
  calculateEstimatedBuyerPrice,
  calculateItemHpp,
  calculateRawPortions,
  calculateRecommendedPrice,
  classifyAnyMenuItem,
  classifyStock,
  formatRupiah,
  formatThousandsInput,
  getChannelPrice,
  getStockRowStyle,
  parseCurrencyInput,
  parseNumericInput,
  resolveItemTaxMode,
  sortByStockPriority,
  sortMenuItemsByPriority,
  taxModeLabel,
  todayIsoDate,
} from '../lib/format';
import {
  calculatePurchasePreview,
  getDefaultConversionFactor,
  getPurchaseUnitOptions,
} from '../lib/stock';
import { MenuPhotoField } from './MenuPhotoField';
import { MenuThumbnail } from './MenuThumbnail';

export interface ManagementHandlers {
  onOpenPriceEditor: (itemId: string) => void;
  onAddIngredient: (payload: {
    name: string;
    unit: string;
    stock: number;
    min_stock: number;
    avg_cost_per_unit: number;
  }) => void;
  onRestockIngredient: (
    ingredientId: string,
    addQty: number,
    unitCost: number,
    note?: string,
    costMethod?: CostMethod,
    inputUnit?: string,
    conversionFactor?: number
  ) => void;
  onUpdateIngredientMinStock: (ingredientId: string, minStock: number) => void;
  onDeleteIngredient: (ingredientId: string) => void;
  onSaveFinishedItem: (payload: {
    id?: string;
    name: string;
    sku: string;
    barcode: string;
    category: string;
    station: 'kitchen' | 'bar';
    unit: string;
    sell_price: number;
    taxMode?: TaxMode;
    stock: number;
    min_stock: number;
    avg_cost_per_unit: number;
    has_drink_modifiers?: boolean;
    imageUrl?: string;
  }) => void;
  onRestockFinishedItem: (
    itemId: string,
    addQty: number,
    unitCost: number,
    note?: string,
    costMethod?: CostMethod,
    inputUnit?: string,
    conversionFactor?: number
  ) => void;
  onUpdateItemMinStock: (itemId: string, minStock: number) => void;
  onDeleteItem: (itemId: string) => void;
  onSaveCategory: (payload: { id?: string; name: string; slug: string }) => void;
  onDeleteCategory: (id: string) => void;
  onSaveRecipeItem: (payload: {
    id?: string;
    name: string;
    category: string;
    station: 'kitchen' | 'bar';
    unit: string;
    sell_price: number;
    has_drink_modifiers: boolean;
    recipe: RecipeComponent[];
    imageUrl?: string;
  }) => void;
  onProduceBatch: (itemId: string, qty: number, note?: string) => { ok: boolean; error?: string };
  onSaveBundleItem: (payload: {
    id?: string;
    name: string;
    category: string;
    station: 'kitchen' | 'bar';
    pricingMode: 'fixed' | 'discount_pct';
    fixedPrice: number;
    discountPct: number;
    bundle_items: BundleComponent[];
    imageUrl?: string;
  }) => void;
  onSavePromo: (payload: Omit<PromoRecord, 'id' | 'createdAt'> & { id?: string }) => void;
  onTogglePromo: (id: string) => void;
  onDeletePromo: (id: string) => void;
  onSubmitOpname: (
    entries: {
      targetType: 'ingredient' | 'finished';
      targetId: string;
      physicalStock: number;
      note: string;
    }[]
  ) => void;
}

interface ManagementViewsProps {
  route: Extract<
    SidebarRoute,
    | 'mgmt_items'
    | 'mgmt_categories'
    | 'mgmt_stock'
    | 'mgmt_opname'
    | 'mgmt_recipes'
    | 'mgmt_bundles'
    | 'mgmt_promos'
  >;
  state: AppState;
  handlers: ManagementHandlers;
}

const channelBadgeText = (item: MenuItem, ch: 'grabfood' | 'gofood' | 'shopeefood') => {
  const rule = item.channel_pricing?.[ch];
  if (!rule) return '+0%';
  return rule.mode === 'manual' ? 'Manual' : `+${rule.markupPct}%`;
};

export const ManagementViews: React.FC<ManagementViewsProps> = ({ route, state, handlers }) => {
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  // Item modal state (finished goods)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemBarcode, setItemBarcode] = useState('');
  const [itemCategory, setItemCategory] = useState(state.categories[0]?.slug || 'air');
  const [itemStation, setItemStation] = useState<'kitchen' | 'bar'>('bar');
  const [itemUnit, setItemUnit] = useState('pcs');
  const [itemPrice, setItemPrice] = useState('');
  const [itemStock, setItemStock] = useState('');
  const [itemMinStock, setItemMinStock] = useState('');
  const [itemCost, setItemCost] = useState('');
  const [itemTaxMode, setItemTaxMode] = useState<TaxMode>('exempt');
  const [itemImageUrl, setItemImageUrl] = useState('');

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryRecord | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');

  // Ingredient Add & Restock modal
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('g');
  const [ingStock, setIngStock] = useState('');
  const [ingMinStock, setIngMinStock] = useState('');
  const [ingCost, setIngCost] = useState('');

  const [restockTarget, setRestockTarget] = useState<{
    type: 'ingredient' | 'finished';
    id: string;
    name: string;
    unit: string;
    oldQty: number;
    oldAvgCost: number;
    oldUnitCost: number;
  } | null>(null);
  const [restockQty, setRestockQty] = useState('');
  const [restockUnit, setRestockUnit] = useState('');
  const [restockConv, setRestockConv] = useState('1');
  const [restockUnitPrice, setRestockUnitPrice] = useState('');
  const [restockCostMethod, setRestockCostMethod] = useState<CostMethod>(state.settings.costMethod);
  const [restockNote, setRestockNote] = useState('');

  // Edit min stock inline modal
  const [minStockTarget, setMinStockTarget] = useState<{
    type: 'ingredient' | 'finished';
    id: string;
    name: string;
    current: number;
    unit: string;
  } | null>(null);
  const [minStockInput, setMinStockInput] = useState('');

  // Recipe modal & Produce batch modal
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<MenuItem | null>(null);
  const [recName, setRecName] = useState('');
  const [recCategory, setRecCategory] = useState(state.categories[0]?.slug || 'eskop');
  const [recStation, setRecStation] = useState<'kitchen' | 'bar'>('bar');
  const [recUnit, setRecUnit] = useState('cup');
  const [recPrice, setRecPrice] = useState('');
  const [recDrinkMod, setRecDrinkMod] = useState(true);
  const [recLines, setRecLines] = useState<{ ingredientId: string; qty: string }[]>([]);
  const [recImageUrl, setRecImageUrl] = useState('');

  const [produceTarget, setProduceTarget] = useState<MenuItem | null>(null);
  const [produceQty, setProduceQty] = useState('');
  const [produceNote, setProduceNote] = useState('');
  const [produceError, setProduceError] = useState('');

  // Bundle modal
  const [bundleModalOpen, setBundleModalOpen] = useState(false);
  const [editingBundle, setEditingBundle] = useState<MenuItem | null>(null);
  const [bndName, setBndName] = useState('');
  const [bndCategory, setBndCategory] = useState(state.categories[0]?.slug || 'food');
  const [bndStation, setBndStation] = useState<'kitchen' | 'bar'>('kitchen');
  const [bndMode, setBndMode] = useState<'fixed' | 'discount_pct'>('fixed');
  const [bndFixedPrice, setBndFixedPrice] = useState('');
  const [bndDiscountPct, setBndDiscountPct] = useState('');
  const [bndLines, setBndLines] = useState<{ itemId: string; qty: string }[]>([]);
  const [bndImageUrl, setBndImageUrl] = useState('');

  // Promo modal
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromoRecord | null>(null);
  const [prmName, setPrmName] = useState('');
  const [prmCode, setPrmCode] = useState('');
  const [prmPct, setPrmPct] = useState('');
  const [prmTarget, setPrmTarget] = useState<string>('all');
  const [prmChannels, setPrmChannels] = useState<SalesChannel[]>(['offline']);
  const [prmStart, setPrmStart] = useState(todayIsoDate());
  const [prmEnd, setPrmEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });

  // Opname inputs state: key `${type}:${id}` -> string
  const [opnameValues, setOpnameValues] = useState<Record<string, string>>({});
  const [opnameNote, setOpnameNote] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'item' | 'ingredient' | 'category' | 'promo';
    id: string;
    label: string;
    warning?: string;
  } | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const q = search.trim().toLowerCase();

  const sortedAllItems = useMemo(() => {
    const list = q
      ? state.items.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.sku.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q)
        )
      : state.items;
    return sortMenuItemsByPriority(list, state.items, state.ingredients);
  }, [state.items, state.ingredients, q]);

  const sortedIngredients = useMemo(() => {
    const list = q
      ? state.ingredients.filter(
          (i) => i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
        )
      : state.ingredients;
    return sortByStockPriority(list);
  }, [state.ingredients, q]);

  const recipeItems = useMemo(
    () => sortedAllItems.filter((i) => i.stock_type === 'recipe'),
    [sortedAllItems]
  );

  const bundleItems = useMemo(
    () => sortedAllItems.filter((i) => i.stock_type === 'bundle'),
    [sortedAllItems]
  );

  const nonBundleItems = useMemo(
    () => state.items.filter((i) => i.stock_type !== 'bundle'),
    [state.items]
  );

  const openFinishedModal = (item?: MenuItem) => {
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setItemSku(item.sku);
      setItemBarcode(item.barcode);
      setItemCategory(item.category);
      setItemStation(item.station);
      setItemUnit(item.unit);
      setItemPrice('');
      setItemStock('');
      setItemMinStock('');
      setItemCost('');
      setItemTaxMode(resolveItemTaxMode(item, state.settings));
      setItemImageUrl(item.imageUrl || '');
    } else {
      setEditingItem(null);
      setItemName('');
      setItemSku('');
      setItemBarcode('');
      setItemCategory(state.categories[0]?.slug || 'air');
      setItemStation('bar');
      setItemUnit('pcs');
      setItemPrice('');
      setItemStock('');
      setItemMinStock('');
      setItemCost('');
      setItemTaxMode(resolveItemTaxMode(undefined, state.settings));
      setItemImageUrl('');
    }
    setItemModalOpen(true);
  };

  const openRecipeModal = (item?: MenuItem) => {
    if (item) {
      setEditingRecipe(item);
      setRecName(item.name);
      setRecCategory(item.category);
      setRecStation(item.station);
      setRecUnit(item.unit);
      setRecPrice('');
      setRecDrinkMod(Boolean(item.has_drink_modifiers));
      setRecLines(item.recipe.map((r) => ({ ingredientId: r.ingredientId, qty: String(r.qty) })));
      setRecImageUrl(item.imageUrl || '');
    } else {
      setEditingRecipe(null);
      setRecName('');
      setRecCategory(state.categories.find((c) => c.slug === 'eskop')?.slug || state.categories[0]?.slug || 'eskop');
      setRecStation('bar');
      setRecUnit('cup');
      setRecPrice('');
      setRecDrinkMod(true);
      setRecLines(
        state.ingredients[0] ? [{ ingredientId: state.ingredients[0].id, qty: '' }] : []
      );
      setRecImageUrl('');
    }
    setRecipeModalOpen(true);
  };

  const openBundleModal = (item?: MenuItem) => {
    if (item) {
      setEditingBundle(item);
      setBndName(item.name);
      setBndCategory(item.category);
      setBndStation(item.station);
      setBndMode(item.bundle_pricing_mode || 'fixed');
      setBndFixedPrice('');
      setBndDiscountPct('');
      setBndLines((item.bundle_items || []).map((b) => ({ itemId: b.itemId, qty: String(b.qty) })));
      setBndImageUrl(item.imageUrl || '');
    } else {
      setEditingBundle(null);
      setBndName('');
      setBndCategory(state.categories.find((c) => c.slug === 'food')?.slug || state.categories[0]?.slug || 'food');
      setBndStation('kitchen');
      setBndMode('discount_pct');
      setBndFixedPrice('');
      setBndDiscountPct('');
      setBndLines(nonBundleItems[0] ? [{ itemId: nonBundleItems[0].id, qty: '1' }] : []);
      setBndImageUrl('');
    }
    setBundleModalOpen(true);
  };

  const openPromoModal = (promo?: PromoRecord) => {
    if (promo) {
      setEditingPromo(promo);
      setPrmName(promo.name);
      setPrmCode(promo.code);
      setPrmPct('');
      setPrmTarget(promo.targetItemId);
      setPrmChannels([...promo.channels]);
      setPrmStart(promo.startDate);
      setPrmEnd(promo.endDate);
    } else {
      setEditingPromo(null);
      setPrmName('');
      setPrmCode('');
      setPrmPct('');
      setPrmTarget('all');
      setPrmChannels(['offline']);
      setPrmStart(todayIsoDate());
      const d = new Date();
      d.setDate(d.getDate() + 14);
      setPrmEnd(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`
      );
    }
    setPromoModalOpen(true);
  };

  // Live HPP preview for Recipe modal
  const recPreviewHpp = recLines.reduce((sum, l) => {
    const ing = state.ingredients.find((i) => i.id === l.ingredientId);
    return sum + (ing ? ing.avg_cost_per_unit * parseNumericInput(l.qty) : 0);
  }, 0);

  // Live preview for Bundle modal
  const bndNormalTotal = bndLines.reduce((sum, l) => {
    const child = state.items.find((i) => i.id === l.itemId);
    return sum + (child ? child.sell_price * parseNumericInput(l.qty) : 0);
  }, 0);
  const bndHppTotal = bndLines.reduce((sum, l) => {
    const child = state.items.find((i) => i.id === l.itemId);
    if (!child) return sum;
    return sum + calculateItemHpp(child, state.items, state.ingredients) * parseNumericInput(l.qty);
  }, 0);

  const renderSearchBar = (placeholder: string, rightNode?: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 text-[#565E59] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={placeholder}
          className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#E4E6E2] text-[13px] text-[#141715] focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
        />
      </div>
      {rightNode}
    </div>
  );

  // Warning helper for promo below HPP
  const getPromoWarnings = (p: {
    discountPct: number;
    targetItemId: string;
    channels: SalesChannel[];
  }): string[] => {
    const warnings: string[] = [];
    const targets =
      p.targetItemId === 'all'
        ? state.items
        : state.items.filter((i) => i.id === p.targetItemId);
    for (const item of targets) {
      const hpp = calculateItemHpp(item, state.items, state.ingredients);
      for (const ch of p.channels) {
        const chPrice = getChannelPrice(item, ch);
        const promoPrice = Math.round(chPrice * (1 - p.discountPct / 100));
        if (promoPrice < hpp) {
          warnings.push(`${item.name} (${ch}): ${formatRupiah(promoPrice)} < HPP ${formatRupiah(hpp)}`);
        }
      }
    }
    return warnings;
  };

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-6xl mx-auto pb-16">
      {toast && (
        <div className="fixed top-4 right-4 z-[80] bg-[#1B4332] text-white px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* ================ BARANG / JASA ================ */}
      {route === 'mgmt_items' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Barang & Jasa</h1>
              <p className="text-[13px] text-[#565E59]">
                Semua item diurutkan dengan stok kritis/merah di paling atas. Klik Harga untuk editor 4 channel.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openFinishedModal()}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#143326]"
              >
                <Plus className="w-4 h-4" />
                <span>Barang Jadi</span>
              </button>
              <button
                type="button"
                onClick={() => openRecipeModal()}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#1B4332] text-[#1B4332] bg-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#F0FDF4]"
              >
                <FlaskConical className="w-4 h-4" />
                <span>Menu Racikan</span>
              </button>
              <button
                type="button"
                onClick={() => openBundleModal()}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#D4D8D1] text-[#141715] bg-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#F6F7F5]"
              >
                <Layers className="w-4 h-4" />
                <span>Bundling</span>
              </button>
            </div>
          </div>

          {renderSearchBar('Cari nama barang, SKU, atau kategori...')}

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-3 px-4">Item / Tipe</th>
                    <th className="py-3 px-3">Stok</th>
                    <th className="py-3 px-3 text-right">HPP</th>
                    <th className="py-3 px-3 text-right">Harga Offline</th>
                    <th className="py-3 px-3">Channel Online</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80 text-[13px]">
                  {sortedAllItems.map((item) => {
                    const rowMeta = classifyAnyMenuItem(item, state.items, state.ingredients);
                    const hpp = calculateItemHpp(item, state.items, state.ingredients);
                    const avail = calculateAvailablePortions(item, state.ingredients, state.items);
                    const recPrice = calculateRecommendedPrice(hpp, state.settings.targetMarginPct);
                    const typeLabel =
                      item.stock_type === 'finished'
                        ? 'Barang Jadi'
                        : item.stock_type === 'recipe'
                          ? 'Racikan'
                          : 'Bundling';
                    const marginPct =
                      item.sell_price > 0 ? ((item.sell_price - hpp) / item.sell_price) * 100 : 0;

                    return (
                      <tr key={item.id} className={`${rowMeta.rowClass} transition-colors`}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <MenuThumbnail
                              name={item.name}
                              category={item.category}
                              stockType={item.stock_type}
                              imageUrl={item.imageUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#141715] truncate">{item.name}</div>
                              <div className="text-[11px] text-[#565E59] flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-semibold text-[#141715]">{typeLabel}</span>
                                <span>·</span>
                                <span>{item.category}</span>
                                <span>·</span>
                                <span>{item.station === 'bar' ? 'Bar' : 'Dapur'}</span>
                                <span className={`font-bold ${rowMeta.textClass}`}>· {rowMeta.label}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          <div className={`font-bold ${rowMeta.textClass}`}>
                            {avail} {item.unit}
                          </div>
                          {item.stock_type === 'finished' && (
                            <div className="text-[11px] text-[#565E59]">Min {item.min_stock}</div>
                          )}
                          {item.stock_type === 'recipe' && item.batch_stock > 0 && (
                            <div className="text-[11px] text-[#565E59]">
                              Batch {item.batch_stock} · Bahan {calculateRawPortions(item, state.ingredients)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#141715] font-medium">
                          {formatRupiah(hpp)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <div className="font-bold text-[#141715]">{formatRupiah(item.sell_price)}</div>
                          <div className="text-[11px] text-[#565E59]">
                            Margin {marginPct.toFixed(0)}% · Rek {formatRupiah(recPrice)}
                          </div>
                          <div className="text-[10px] text-[#7A827D]">
                            Pajak: {taxModeLabel(resolveItemTaxMode(item, state.settings))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1 text-[11px] tabular-nums">
                            <span className="px-1.5 py-0.5 rounded bg-white/80 border border-[#D4D8D1] text-[#141715] font-medium">
                              Grab {channelBadgeText(item, 'grabfood')}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/80 border border-[#D4D8D1] text-[#141715] font-medium">
                              Go {channelBadgeText(item, 'gofood')}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/80 border border-[#D4D8D1] text-[#141715] font-medium">
                              Spf {channelBadgeText(item, 'shopeefood')}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            <button
                              type="button"
                              onClick={() => handlers.onOpenPriceEditor(item.id)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#1B4332] text-white text-[12px] font-semibold hover:bg-[#143326]"
                            >
                              Harga
                            </button>
                            {item.stock_type === 'finished' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRestockTarget({
                                    type: 'finished',
                                    id: item.id,
                                    name: item.name,
                                    unit: item.unit,
                                    oldQty: item.stock,
                                    oldAvgCost: item.avg_cost_per_unit,
                                    oldUnitCost: item.latest_cost_per_unit ?? item.avg_cost_per_unit,
                                  });
                                  setRestockQty('');
                                  setRestockUnit(item.unit);
                                  setRestockConv('1');
                                  setRestockUnitPrice('');
                                  setRestockCostMethod(state.settings.costMethod);
                                  setRestockNote('');
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#D4D8D1] text-[#141715] text-[12px] font-semibold hover:bg-[#F6F7F5]"
                              >
                                Restok
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (item.stock_type === 'finished') openFinishedModal(item);
                                else if (item.stock_type === 'recipe') openRecipeModal(item);
                                else openBundleModal(item);
                              }}
                              className="w-8 h-8 rounded-lg bg-white border border-[#D4D8D1] text-[#141715] flex items-center justify-center hover:bg-[#F6F7F5]"
                              title="Edit"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({ kind: 'item', id: item.id, label: item.name })
                              }
                              className="w-8 h-8 rounded-lg bg-white border border-[#FECACA] text-[#991B1B] flex items-center justify-center hover:bg-[#FEF2F2]"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {sortedAllItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#565E59]">
                        Tidak ada barang yang sesuai pencarian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ KATEGORI ================ */}
      {route === 'mgmt_categories' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Kategori Menu</h1>
              <p className="text-[13px] text-[#565E59]">
                Atur kategori yang tampil langsung di Mode Kasir dan filter barang.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatName('');
                setCatSlug('');
                setCatModalOpen(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kategori</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {state.categories.map((cat) => {
              const count = state.items.filter((i) => i.category === cat.slug).length;
              return (
                <div
                  key={cat.id}
                  className="bg-white rounded-2xl border border-[#E4E6E2] p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] flex items-center justify-center text-[#1B4332] shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[15px] text-[#141715] truncate">{cat.name}</div>
                      <div className="text-[12px] text-[#565E59] tabular-nums">
                        Slug: {cat.slug} · {count} item
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(cat);
                        setCatName(cat.name);
                        setCatSlug(cat.slug);
                        setCatModalOpen(true);
                      }}
                      className="w-9 h-9 rounded-lg border border-[#E4E6E2] flex items-center justify-center text-[#141715] hover:bg-[#F6F7F5]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({ kind: 'category', id: cat.id, label: cat.name })
                      }
                      className="w-9 h-9 rounded-lg border border-[#FECACA] flex items-center justify-center text-[#991B1B] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ================ STOK BAHAN BAKU ================ */}
      {route === 'mgmt_stock' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Stok Bahan Baku</h1>
              <p className="text-[13px] text-[#565E59]">
                Merah kritis/habis di atas, kuning menipis di tengah, hijau aman di bawah. Moving average dihitung otomatis saat restok.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIngName('');
                setIngUnit('g');
                setIngStock('');
                setIngMinStock('');
                setIngCost('');
                setIngModalOpen(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <PackagePlus className="w-4 h-4" />
              <span>Tambah Bahan</span>
            </button>
          </div>

          {renderSearchBar('Cari nama atau SKU bahan baku...')}

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-3 px-4">Bahan Baku</th>
                    <th className="py-3 px-3 text-right">Stok</th>
                    <th className="py-3 px-3 text-right">Min. Stok</th>
                    <th className="py-3 px-3 text-right">Harga Lama → Baru</th>
                    <th className="py-3 px-3 text-right">HPP Aktif ({state.settings.costMethod === 'latest' ? 'Baru' : 'Avg'})</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80 text-[13px]">
                  {sortedIngredients.map((ing) => {
                    const meta = getStockRowStyle(
                      classifyStock(ing.stock, ing.min_stock),
                      ing.stock <= 0
                    );
                    const oldCost = ing.prev_cost_per_unit ?? ing.avg_cost_per_unit;
                    const newCost = ing.latest_cost_per_unit ?? ing.avg_cost_per_unit;
                    const changed = oldCost !== newCost;
                    return (
                      <tr key={ing.id} className={`${meta.rowClass} transition-colors`}>
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#141715]">{ing.name}</div>
                          <div className="text-[11px] text-[#565E59] flex items-center gap-2 mt-0.5">
                            <span>{ing.sku}</span>
                            <span className={`font-bold ${meta.textClass}`}>· {meta.label}</span>
                          </div>
                        </td>
                        <td className={`py-3 px-3 text-right tabular-nums font-bold ${meta.textClass}`}>
                          {ing.stock.toLocaleString('id-ID')} {ing.unit}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#141715]">
                          {ing.min_stock.toLocaleString('id-ID')} {ing.unit}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[12px]">
                          {changed ? (
                            <>
                              <span className="text-[#7A827D] line-through mr-1">
                                {formatRupiah(oldCost)}
                              </span>
                              <span className="font-bold text-[#141715]">
                                {formatRupiah(newCost)}
                              </span>
                            </>
                          ) : (
                            <span className="text-[#141715]">{formatRupiah(newCost)}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#141715]">
                          {formatRupiah(ing.avg_cost_per_unit)}/{ing.unit}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRestockTarget({
                                  type: 'ingredient',
                                  id: ing.id,
                                  name: ing.name,
                                  unit: ing.unit,
                                  oldQty: ing.stock,
                                  oldAvgCost: ing.avg_cost_per_unit,
                                  oldUnitCost: ing.latest_cost_per_unit ?? ing.avg_cost_per_unit,
                                });
                                setRestockQty('');
                                setRestockUnit(ing.unit);
                                setRestockConv('1');
                                setRestockUnitPrice('');
                                setRestockCostMethod(state.settings.costMethod);
                                setRestockNote('');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#1B4332] text-white text-[12px] font-semibold"
                            >
                              Restok
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMinStockTarget({
                                  type: 'ingredient',
                                  id: ing.id,
                                  name: ing.name,
                                  current: ing.min_stock,
                                  unit: ing.unit,
                                });
                                setMinStockInput('');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#D4D8D1] text-[#141715] text-[12px] font-semibold"
                            >
                              Min
                            </button>
                            <button
                              type="button"
                              title="Hapus Bahan"
                              aria-label={`Hapus ${ing.name}`}
                              onClick={() => {
                                const usedIn = state.items
                                  .filter(
                                    (it) =>
                                      it.stock_type === 'recipe' &&
                                      it.recipe.some((r) => r.ingredientId === ing.id)
                                  )
                                  .map((it) => it.name);
                                setConfirmDelete({
                                  kind: 'ingredient',
                                  id: ing.id,
                                  label: ing.name,
                                  warning:
                                    usedIn.length > 0
                                      ? `Bahan ini masih terpakai di ${usedIn.length} resep (${usedIn.join(', ')}). Menghapusnya dapat memengaruhi kalkulasi HPP resep terkait.`
                                      : undefined,
                                });
                              }}
                              className="w-8 h-8 rounded-lg bg-white border border-[#FECACA] flex items-center justify-center text-[#991B1B]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ STOK OPNAME ================ */}
      {route === 'mgmt_opname' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Stok Opname</h1>
              <p className="text-[13px] text-[#565E59]">
                Isi stok fisik aktual untuk bahan baku atau barang jadi yang ingin dikoreksi. Kosongkan baris yang tidak diubah.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={opnameNote}
              onChange={(e) => setOpnameNote(e.target.value)}
              placeholder="Catatan opname (misal: Opname penutupan minggu ini)"
              className="flex-1 min-w-[220px] h-10 px-3 rounded-xl bg-white border border-[#E4E6E2] text-[13px]"
            />
            <button
              type="button"
              onClick={() => {
                const entries: {
                  targetType: 'ingredient' | 'finished';
                  targetId: string;
                  physicalStock: number;
                  note: string;
                }[] = [];
                Object.entries(opnameValues).forEach(([key, raw]) => {
                  if (raw.trim() === '') return;
                  const val = Math.max(0, Number(raw));
                  if (!Number.isFinite(val)) return;
                  const [type, id] = key.split(':');
                  if (type === 'ingredient' || type === 'finished') {
                    entries.push({
                      targetType: type,
                      targetId: id,
                      physicalStock: val,
                      note: opnameNote.trim() || 'Koreksi stok opname',
                    });
                  }
                });
                if (entries.length === 0) {
                  flash('Isi minimal satu kolom stok fisik.');
                  return;
                }
                handlers.onSubmitOpname(entries);
                setOpnameValues({});
                setOpnameNote('');
                flash(`${entries.length} penyesuaian stok opname tersimpan.`);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] text-white text-[13px] font-bold hover:bg-[#143326]"
            >
              Simpan Opname
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-3 px-4">Item / Tipe</th>
                    <th className="py-3 px-3 text-right">Stok Sistem</th>
                    <th className="py-3 px-3 text-right w-40">Stok Fisik</th>
                    <th className="py-3 px-4 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80 text-[13px]">
                  {sortByStockPriority(state.ingredients).map((ing) => {
                    const key = `ingredient:${ing.id}`;
                    const raw = opnameValues[key] ?? '';
                    const hasVal = raw.trim() !== '';
                    const diff = hasVal ? Number(raw) - ing.stock : 0;
                    const meta = getStockRowStyle(
                      classifyStock(ing.stock, ing.min_stock),
                      ing.stock <= 0
                    );
                    return (
                      <tr key={key} className={meta.rowClass}>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-[#141715]">{ing.name}</div>
                          <div className="text-[11px] text-[#565E59]">Bahan Baku · {ing.sku}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                          {ing.stock} {ing.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            value={raw}
                            onChange={(e) =>
                              setOpnameValues((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            placeholder="0"
                            className="w-28 h-9 px-2.5 text-right rounded-lg bg-white border border-[#D4D8D1] text-[13px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right tabular-nums font-bold ${
                            !hasVal
                              ? 'text-[#848C86]'
                              : diff < 0
                                ? 'text-[#991B1B]'
                                : diff > 0
                                  ? 'text-[#166534]'
                                  : 'text-[#565E59]'
                          }`}
                        >
                          {!hasVal ? '-' : `${diff > 0 ? '+' : ''}${diff} ${ing.unit}`}
                        </td>
                      </tr>
                    );
                  })}
                  {sortByStockPriority(
                    state.items.filter((i) => i.stock_type === 'finished')
                  ).map((item) => {
                    const key = `finished:${item.id}`;
                    const raw = opnameValues[key] ?? '';
                    const hasVal = raw.trim() !== '';
                    const diff = hasVal ? Number(raw) - item.stock : 0;
                    const meta = getStockRowStyle(
                      classifyStock(item.stock, item.min_stock),
                      item.stock <= 0
                    );
                    return (
                      <tr key={key} className={meta.rowClass}>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-[#141715]">{item.name}</div>
                          <div className="text-[11px] text-[#565E59]">Barang Jadi · {item.sku}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                          {item.stock} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={raw}
                            onChange={(e) =>
                              setOpnameValues((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            placeholder="0"
                            className="w-28 h-9 px-2.5 text-right rounded-lg bg-white border border-[#D4D8D1] text-[13px] font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right tabular-nums font-bold ${
                            !hasVal
                              ? 'text-[#848C86]'
                              : diff < 0
                                ? 'text-[#991B1B]'
                                : diff > 0
                                  ? 'text-[#166534]'
                                  : 'text-[#565E59]'
                          }`}
                        >
                          {!hasVal ? '-' : `${diff > 0 ? '+' : ''}${diff} ${item.unit}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ RESEP ================ */}
      {route === 'mgmt_recipes' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Resep & Produksi</h1>
              <p className="text-[13px] text-[#565E59]">
                Catat produksi batch untuk menambah stok siap jual sekaligus memotong bahan baku otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openRecipeModal()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Menu Racikan</span>
            </button>
          </div>

          {renderSearchBar('Cari menu racikan...')}

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-3 px-4">Menu Racikan & Komposisi</th>
                    <th className="py-3 px-3 text-right">Batch / Bisa Dibuat</th>
                    <th className="py-3 px-3 text-right">HPP Resep</th>
                    <th className="py-3 px-3 text-right">Offline / Margin</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80 text-[13px]">
                  {recipeItems.map((item) => {
                    const meta = classifyAnyMenuItem(item, state.items, state.ingredients);
                    const hpp = calculateItemHpp(item, state.items, state.ingredients);
                    const rawPortions = calculateRawPortions(item, state.ingredients);
                    const marginPct =
                      item.sell_price > 0 ? ((item.sell_price - hpp) / item.sell_price) * 100 : 0;
                    const ingSummary = item.recipe
                      .map((r) => {
                        const ing = state.ingredients.find((i) => i.id === r.ingredientId);
                        return ing ? `${ing.name} ${r.qty}${ing.unit}` : '';
                      })
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <tr key={item.id} className={meta.rowClass}>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="flex items-center gap-3">
                            <MenuThumbnail
                              name={item.name}
                              category={item.category}
                              stockType={item.stock_type}
                              imageUrl={item.imageUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#141715] truncate">{item.name}</div>
                              <div className="text-[11px] text-[#565E59] truncate mt-0.5">{ingSummary}</div>
                              <div className={`text-[11px] font-bold mt-0.5 ${meta.textClass}`}>
                                Status: {meta.label} · {item.category}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <div className={`font-bold ${meta.textClass}`}>
                            {item.batch_stock + rawPortions} {item.unit}
                          </div>
                          <div className="text-[11px] text-[#565E59]">
                            Batch {item.batch_stock} · Bahan {rawPortions}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium">
                          {formatRupiah(hpp)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <div className="font-bold text-[#141715]">{formatRupiah(item.sell_price)}</div>
                          <div className="text-[11px] text-[#565E59]">Margin {marginPct.toFixed(0)}%</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setProduceTarget(item);
                                setProduceQty('');
                                setProduceNote('');
                                setProduceError('');
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#1B4332] text-white text-[12px] font-semibold"
                            >
                              Produksi
                            </button>
                            <button
                              type="button"
                              onClick={() => handlers.onOpenPriceEditor(item.id)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#D4D8D1] text-[#141715] text-[12px] font-semibold"
                            >
                              Harga
                            </button>
                            <button
                              type="button"
                              onClick={() => openRecipeModal(item)}
                              title="Edit Resep"
                              className="w-8 h-8 rounded-lg bg-white border border-[#D4D8D1] flex items-center justify-center text-[#141715]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus Resep"
                              aria-label={`Hapus ${item.name}`}
                              onClick={() => {
                                const usedBundles = state.items
                                  .filter(
                                    (b) =>
                                      b.stock_type === 'bundle' &&
                                      (b.bundle_items || []).some((c) => c.itemId === item.id)
                                  )
                                  .map((b) => b.name);
                                setConfirmDelete({
                                  kind: 'item',
                                  id: item.id,
                                  label: item.name,
                                  warning:
                                    usedBundles.length > 0
                                      ? `Resep ini masih terpakai di paket bundling (${usedBundles.join(', ')}).`
                                      : undefined,
                                });
                              }}
                              className="w-8 h-8 rounded-lg bg-white border border-[#FECACA] flex items-center justify-center text-[#991B1B]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ BUNDLING ================ */}
      {route === 'mgmt_bundles' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Bundling Menu</h1>
              <p className="text-[13px] text-[#565E59]">
                HPP bundling adalah total HPP item penyusun (tidak mengubah HPP master). Stok penyusun otomatis terpotong saat terjual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openBundleModal()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Bundling Menu</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E6E2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b border-[#E4E6E2] bg-[#FAFBFA] text-[11px] font-bold uppercase tracking-wider text-[#565E59]">
                    <th className="py-3 px-4">Paket & Isi</th>
                    <th className="py-3 px-3 text-right">Kuota Paket</th>
                    <th className="py-3 px-3 text-right">Normal Eceran</th>
                    <th className="py-3 px-3 text-right">HPP Paket</th>
                    <th className="py-3 px-3 text-right">Harga Paket</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6E2]/80 text-[13px]">
                  {bundleItems.map((item) => {
                    const meta = classifyAnyMenuItem(item, state.items, state.ingredients);
                    const avail = calculateAvailablePortions(item, state.ingredients, state.items);
                    const normalTotal = calculateBundleNormalPrice(item, state.items, 'offline');
                    const hpp = calculateItemHpp(item, state.items, state.ingredients);
                    const desc = (item.bundle_items || [])
                      .map((b) => {
                        const child = state.items.find((i) => i.id === b.itemId);
                        return child ? `${b.qty}x ${child.name}` : '';
                      })
                      .filter(Boolean)
                      .join(' + ');
                    return (
                      <tr key={item.id} className={meta.rowClass}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <MenuThumbnail
                              name={item.name}
                              category={item.category}
                              stockType={item.stock_type}
                              imageUrl={item.imageUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#141715] truncate">{item.name}</div>
                              <div className="text-[11px] text-[#565E59] mt-0.5">{desc}</div>
                            </div>
                          </div>
                        </td>
                        <td className={`py-3 px-3 text-right tabular-nums font-bold ${meta.textClass}`}>
                          {avail} paket
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#565E59]">
                          {formatRupiah(normalTotal)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium">
                          {formatRupiah(hpp)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <div className="font-bold text-[#141715]">{formatRupiah(item.sell_price)}</div>
                          <div className="text-[11px] text-[#565E59]">
                            {item.bundle_pricing_mode === 'discount_pct'
                              ? `Diskon ${item.bundle_discount_pct || 0}%`
                              : 'Harga Tetap'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlers.onOpenPriceEditor(item.id)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#1B4332] text-white text-[12px] font-semibold"
                            >
                              Harga
                            </button>
                            <button
                              type="button"
                              onClick={() => openBundleModal(item)}
                              className="w-8 h-8 rounded-lg bg-white border border-[#D4D8D1] flex items-center justify-center text-[#141715]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({ kind: 'item', id: item.id, label: item.name })
                              }
                              className="w-8 h-8 rounded-lg bg-white border border-[#FECACA] flex items-center justify-center text-[#991B1B]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {bundleItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#565E59]">
                        Belum ada bundling menu.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================ PROMO (%) ================ */}
      {route === 'mgmt_promos' && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-[20px] font-bold text-[#141715]">Promo Persentase</h1>
              <p className="text-[13px] text-[#565E59]">
                Promo aktif langsung berlaku di Mode Kasir dan tercetak pada struk customer (harga normal, diskon %, harga promo).
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPromoModal()}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1B4332] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Promo</span>
            </button>
          </div>

          <div className="space-y-3">
            {state.promos.map((promo) => {
              const targetLabel =
                promo.targetItemId === 'all'
                  ? 'Semua Menu'
                  : state.items.find((i) => i.id === promo.targetItemId)?.name || 'Item dihapus';
              const warnings = getPromoWarnings(promo);

              return (
                <div
                  key={promo.id}
                  className={`rounded-2xl border p-4 bg-white ${
                    warnings.length > 0 ? 'border-[#FECACA]' : 'border-[#E4E6E2]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[15px] text-[#141715]">{promo.name}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EEF0EC] text-[#1B4332] text-[11px] font-bold tabular-nums">
                          {promo.code} · -{promo.discountPct}%
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            promo.active
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#EEF0EC] text-[#565E59]'
                          }`}
                        >
                          {promo.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#565E59] mt-1">
                        Target: <strong className="text-[#141715]">{targetLabel}</strong> · Channel:{' '}
                        {promo.channels.join(', ')} · Periode: {promo.startDate} s/d {promo.endDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlers.onTogglePromo(promo.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#D4D8D1] bg-white text-[12px] font-semibold text-[#141715]"
                      >
                        {promo.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openPromoModal(promo)}
                        className="w-9 h-9 rounded-lg border border-[#D4D8D1] flex items-center justify-center text-[#141715]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({ kind: 'promo', id: promo.id, label: promo.name })
                        }
                        className="w-9 h-9 rounded-lg border border-[#FECACA] flex items-center justify-center text-[#991B1B]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {warnings.length > 0 && (
                    <div className="mt-3 px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[12px] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>Peringatan Rugi (Harga Promo &lt; HPP):</strong>{' '}
                        {warnings.slice(0, 3).join(' · ')}
                        {warnings.length > 3 ? ` (+${warnings.length - 3} lainnya)` : ''}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {state.promos.length === 0 && (
              <div className="bg-white rounded-2xl border border-[#E4E6E2] p-10 text-center text-[#565E59] text-[13px]">
                Belum ada promo persentase.
              </div>
            )}
          </div>
        </>
      )}

      {/* ================ MODALS ================ */}

      {/* Add/Edit Finished Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!itemName.trim()) return;
              const finalPrice =
                itemPrice.trim() !== '' ? parseCurrencyInput(itemPrice) : editingItem?.sell_price || 0;
              const finalStock =
                itemStock.trim() !== '' ? parseNumericInput(itemStock) : editingItem?.stock || 0;
              const finalMin =
                itemMinStock.trim() !== ''
                  ? parseNumericInput(itemMinStock)
                  : editingItem?.min_stock || 0;
              const finalCost =
                itemCost.trim() !== ''
                  ? parseCurrencyInput(itemCost)
                  : editingItem?.avg_cost_per_unit || 0;
              handlers.onSaveFinishedItem({
                id: editingItem?.id,
                name: itemName.trim(),
                sku: itemSku.trim() || `BRG-${Date.now().toString().slice(-3)}`,
                barcode: itemBarcode.trim(),
                category: itemCategory,
                station: itemStation,
                unit: itemUnit.trim() || 'pcs',
                sell_price: finalPrice,
                taxMode: itemTaxMode,
                stock: finalStock,
                min_stock: finalMin,
                avg_cost_per_unit: finalCost,
                imageUrl: itemImageUrl.trim() || undefined,
              });
              setItemModalOpen(false);
              flash(editingItem ? 'Barang berhasil diperbarui.' : 'Barang jadi ditambahkan.');
            }}
            className="bg-white w-full sm:max-w-md max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">
                {editingItem ? 'Edit Barang Jadi' : 'Tambah Barang Jadi'}
              </h3>
              <button type="button" onClick={() => setItemModalOpen(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <MenuPhotoField
                name={itemName || 'Barang'}
                category={itemCategory}
                stockType="finished"
                value={itemImageUrl}
                onChange={setItemImageUrl}
              />
              <div>
                <label className="block font-semibold mb-1">Nama Barang</label>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">SKU</label>
                  <input
                    value={itemSku}
                    onChange={(e) => setItemSku(e.target.value)}
                    placeholder="AIR-03"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Barcode</label>
                  <input
                    value={itemBarcode}
                    onChange={(e) => setItemBarcode(e.target.value)}
                    placeholder="Opsional"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Kategori</label>
                  <select
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    {state.categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stasiun</label>
                  <select
                    value={itemStation}
                    onChange={(e) => setItemStation(e.target.value as 'kitchen' | 'bar')}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    <option value="bar">Bar</option>
                    <option value="kitchen">Dapur</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Satuan</label>
                  <input
                    value={itemUnit}
                    onChange={(e) => setItemUnit(e.target.value)}
                    placeholder="pcs"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">
                    Harga Offline (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={itemPrice}
                    onChange={(e) => setItemPrice(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editingItem && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {formatRupiah(editingItem.sell_price)}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">Modal / HPP (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={itemCost}
                    onChange={(e) => setItemCost(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editingItem && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {formatRupiah(editingItem.avg_cost_per_unit)}
                    </span>
                  )}
                </div>
              </div>
              {/* Opsi Pajak Item (tanpa mengubah HPP) */}
              <div className="p-3 rounded-xl border border-[#E4E6E2] bg-[#FAFBFA] space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold">Opsi Pajak (tidak ubah HPP)</span>
                  <span className="text-[11px] text-[#565E59]">
                    {state.settings.taxName} {state.settings.taxRatePct}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['exempt', 'inclusive', 'exclusive'] as const).map((tm) => (
                    <button
                      key={tm}
                      type="button"
                      onClick={() => setItemTaxMode(tm)}
                      className={`h-8 rounded-lg text-[11px] font-semibold border ${
                        itemTaxMode === tm
                          ? 'bg-accent text-white border-accent'
                          : 'bg-white text-[#141715] border-[#D4D8D1]'
                      }`}
                    >
                      {taxModeLabel(tm)}
                    </button>
                  ))}
                </div>
                {(() => {
                  const previewPrice =
                    itemPrice.trim() !== ''
                      ? parseCurrencyInput(itemPrice)
                      : editingItem?.sell_price || 0;
                  const est = calculateEstimatedBuyerPrice(previewPrice, itemTaxMode, state.settings);
                  return (
                    <div className="flex items-center justify-between text-[11px] text-[#565E59] tabular-nums">
                      <span>Estimasi Harga Pembeli: {est.note}</span>
                      <strong className="text-[#141715]">{formatRupiah(est.buyerPrice)}</strong>
                    </div>
                  );
                })()}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Stok Awal</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={itemStock}
                    onChange={(e) => setItemStock(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editingItem && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {editingItem.stock}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">Min. Stok</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={itemMinStock}
                    onChange={(e) => setItemMinStock(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editingItem && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {editingItem.min_stock}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              const slug = (catSlug.trim() || catName.trim())
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-');
              handlers.onSaveCategory({ id: editingCat?.id, name: catName.trim(), slug });
              setCatModalOpen(false);
              flash('Kategori tersimpan.');
            }}
            className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6E2] p-5 space-y-3"
          >
            <h3 className="font-bold text-[16px]">
              {editingCat ? 'Edit Kategori' : 'Tambah Kategori'}
            </h3>
            <div className="text-[13px] space-y-2.5">
              <div>
                <label className="block font-semibold mb-1">Nama Kategori</label>
                <input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="misal: snack"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Slug (opsional)</label>
                <input
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="otomatis dari nama"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Ingredient Modal */}
      {ingModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!ingName.trim()) return;
              handlers.onAddIngredient({
                name: ingName.trim(),
                unit: ingUnit.trim() || 'g',
                stock: parseNumericInput(ingStock),
                min_stock: parseNumericInput(ingMinStock),
                avg_cost_per_unit: parseCurrencyInput(ingCost),
              });
              setIngModalOpen(false);
              flash('Bahan baku ditambahkan.');
            }}
            className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
          >
            <h3 className="font-bold text-[16px]">Tambah Bahan Baku</h3>
            <div>
              <label className="block font-semibold mb-1">Nama Bahan</label>
              <input
                required
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Satuan</label>
                <input
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value)}
                  placeholder="g / ml / pcs"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Harga / Satuan</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={ingCost}
                  onChange={(e) => setIngCost(formatThousandsInput(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Stok Awal</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={ingStock}
                  onChange={(e) => setIngStock(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Min. Stok</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={ingMinStock}
                  onChange={(e) => setIngMinStock(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIngModalOpen(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Restok Modal (Harga Lama read-only + Harga Baru + Satuan g/ml + Konversi + Metode HPP) */}
      {restockTarget && (() => {
        const activeUnit = restockUnit || restockTarget.unit;
        const convFactor = parseNumericInput(restockConv) || getDefaultConversionFactor(activeUnit, restockTarget.unit);
        const unitOptions = getPurchaseUnitOptions(restockTarget.unit);
        const qn = parseNumericInput(restockQty);
        const un = parseCurrencyInput(restockUnitPrice);
        const preview = calculatePurchasePreview({
          oldStock: restockTarget.oldQty,
          oldAvgCost: restockTarget.oldAvgCost,
          oldUnitCost: restockTarget.oldUnitCost,
          inputQty: qn,
          inputUnitPrice: un,
          conversionFactor: convFactor,
          costMethod: restockCostMethod,
        });
        const showConversion =
          activeUnit.toLowerCase() !== restockTarget.unit.toLowerCase() || convFactor !== 1;

        return (
          <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (qn <= 0 || un <= 0) return;
                if (restockTarget.type === 'ingredient') {
                  handlers.onRestockIngredient(
                    restockTarget.id,
                    qn,
                    un,
                    restockNote,
                    restockCostMethod,
                    activeUnit,
                    convFactor
                  );
                } else {
                  handlers.onRestockFinishedItem(
                    restockTarget.id,
                    qn,
                    un,
                    restockNote,
                    restockCostMethod,
                    activeUnit,
                    convFactor
                  );
                }
                setRestockTarget(null);
                flash('Restok tersimpan & HPP diperbarui sesuai metode pilihan.');
              }}
              className="bg-white w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
            >
              <h3 className="font-bold text-[16px]">Restok · {restockTarget.name}</h3>
              <div className="text-[12px] text-[#565E59] tabular-nums">
                Stok saat ini: <strong>{restockTarget.oldQty} {restockTarget.unit}</strong> · HPP aktif:{' '}
                <strong>{formatRupiah(restockTarget.oldAvgCost)}/{restockTarget.unit}</strong>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Harga Lama (Rp/{restockTarget.unit})</label>
                  <input
                    readOnly
                    tabIndex={-1}
                    value={formatThousandsInput(String(Math.round(restockTarget.oldUnitCost)))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] text-[#565E59] tabular-nums cursor-default"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Harga Baru / {activeUnit} (Rp)</label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={restockUnitPrice}
                    onChange={(e) => setRestockUnitPrice(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] font-semibold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Jumlah</label>
                  <input
                    required
                    type="number"
                    step="any"
                    inputMode="decimal"
                    value={restockQty}
                    onChange={(e) => setRestockQty(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Satuan Beli</label>
                  <select
                    value={activeUnit}
                    onChange={(e) => {
                      const nextU = e.target.value;
                      setRestockUnit(nextU);
                      setRestockConv(String(getDefaultConversionFactor(nextU, restockTarget.unit)));
                    }}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white font-medium"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metode HPP</label>
                  <select
                    value={restockCostMethod}
                    onChange={(e) => setRestockCostMethod(e.target.value as CostMethod)}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white text-[12px] font-medium"
                  >
                    <option value="latest">Harga Baru</option>
                    <option value="average">Moving Avg</option>
                  </select>
                </div>
              </div>

              {showConversion && (
                <div className="p-2.5 rounded-xl bg-[#FAFBFA] border border-[#E4E6E2] flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#565E59]">
                    Konversi opsional: 1 {activeUnit} =
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={restockConv}
                      onChange={(e) => setRestockConv(e.target.value)}
                      className="w-20 h-8 px-2 text-right rounded-lg border border-[#D4D8D1] bg-white tabular-nums font-semibold"
                    />
                    <span className="font-semibold text-[#141715]">{restockTarget.unit}</span>
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] tabular-nums space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#565E59]">Total Harga Otomatis</span>
                  <span className="font-bold text-accent text-[14px]">{formatRupiah(preview.totalCost)}</span>
                </div>
                {showConversion && qn > 0 && (
                  <div className="flex justify-between text-[12px]">
                    <span className="text-[#565E59]">Stok Masuk (Konversi)</span>
                    <span className="font-semibold text-[#141715]">
                      +{Number(preview.baseQtyAdded.toFixed(3))} {restockTarget.unit} ({formatRupiah(preview.unitCostPerBase)}/{restockTarget.unit})
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[12px]">
                  <span className="text-[#565E59]">Harga Lama → Harga Baru/{restockTarget.unit}</span>
                  <span>
                    <span className="line-through text-[#7A827D] mr-1">
                      {formatRupiah(restockTarget.oldUnitCost)}
                    </span>
                    <span className="font-semibold text-[#141715]">
                      {un > 0 ? formatRupiah(preview.unitCostPerBase) : '-'}
                    </span>
                  </span>
                </div>
                <div className="flex justify-between text-[12px] pt-1 border-t border-[#E4E6E2]">
                  <span className="text-[#565E59]">
                    Pratinjau HPP Baru ({restockCostMethod === 'latest' ? 'Harga Baru' : 'Moving Avg'})
                  </span>
                  <span className="font-bold text-[#141715]">
                    {formatRupiah(preview.nextEffectiveHpp)}/{restockTarget.unit}
                    {qn > 0 && un > 0 && preview.diffHpp !== 0 && (
                      <span
                        className={`ml-1 text-[11px] font-semibold ${
                          preview.diffHpp > 0 ? 'text-[#991B1B]' : 'text-[#166534]'
                        }`}
                      >
                        ({preview.diffHpp > 0 ? '+' : ''}
                        {formatRupiah(preview.diffHpp)})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Catatan / Riwayat (opsional)</label>
                <input
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="Nama supplier / no. nota"
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] rounded-xl bg-accent text-white font-bold"
                >
                  Simpan Restok
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Min Stock Modal */}
      {minStockTarget && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = parseNumericInput(minStockInput);
              if (minStockTarget.type === 'ingredient') {
                handlers.onUpdateIngredientMinStock(minStockTarget.id, val);
              } else {
                handlers.onUpdateItemMinStock(minStockTarget.id, val);
              }
              setMinStockTarget(null);
              flash('Batas stok minimum diperbarui.');
            }}
            className="bg-white w-full max-w-xs rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
          >
            <h3 className="font-bold text-[15px]">Ubah Min. Stok · {minStockTarget.name}</h3>
            <div className="text-[12px] text-[#565E59]">
              Saat ini: {minStockTarget.current} {minStockTarget.unit}
            </div>
            <input
              required
              type="number"
              inputMode="decimal"
              value={minStockInput}
              onChange={(e) => setMinStockInput(e.target.value)}
              placeholder="0"
              className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMinStockTarget(null)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recipe Creator/Editor Modal */}
      {recipeModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!recName.trim()) return;
              const recipe = recLines
                .map((l) => ({ ingredientId: l.ingredientId, qty: parseNumericInput(l.qty) }))
                .filter((l) => l.ingredientId && l.qty > 0);
              if (recipe.length === 0) return;
              const finalPrice =
                recPrice.trim() !== ''
                  ? parseCurrencyInput(recPrice)
                  : editingRecipe?.sell_price ||
                    calculateRecommendedPrice(recPreviewHpp, state.settings.targetMarginPct);
              handlers.onSaveRecipeItem({
                id: editingRecipe?.id,
                name: recName.trim(),
                category: recCategory,
                station: recStation,
                unit: recUnit.trim() || 'cup',
                sell_price: finalPrice,
                has_drink_modifiers: recDrinkMod,
                recipe,
                imageUrl: recImageUrl.trim() || undefined,
              });
              setRecipeModalOpen(false);
              flash(editingRecipe ? 'Resep diperbarui.' : 'Menu racikan ditambahkan.');
            }}
            className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">
                {editingRecipe ? 'Edit Menu Racikan' : '+ Menu Racikan'}
              </h3>
              <button type="button" onClick={() => setRecipeModalOpen(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <MenuPhotoField
                name={recName || 'Racikan'}
                category={recCategory}
                stockType="recipe"
                value={recImageUrl}
                onChange={setRecImageUrl}
              />
              <div>
                <label className="block font-semibold mb-1">Nama Menu Racikan</label>
                <input
                  required
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Kategori</label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    {state.categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stasiun</label>
                  <select
                    value={recStation}
                    onChange={(e) => setRecStation(e.target.value as 'kitchen' | 'bar')}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    <option value="bar">Bar</option>
                    <option value="kitchen">Dapur</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Satuan</label>
                  <input
                    value={recUnit}
                    onChange={(e) => setRecUnit(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block font-semibold mb-1">Harga Offline (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={recPrice}
                    onChange={(e) => setRecPrice(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2 h-10 px-2 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recDrinkMod}
                    onChange={(e) => setRecDrinkMod(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span className="text-[12px] font-medium">Opsi Es/Gula/Ukuran</span>
                </label>
              </div>

              <div className="pt-2 border-t border-[#E4E6E2]">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold">Komposisi Bahan Baku</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRecLines((prev) => [
                        ...prev,
                        { ingredientId: state.ingredients[0]?.id || '', qty: '' },
                      ])
                    }
                    className="text-[12px] font-semibold text-[#1B4332]"
                  >
                    + Tambah Baris
                  </button>
                </div>
                <div className="space-y-2">
                  {recLines.map((line, idx) => {
                    const ing = state.ingredients.find((i) => i.id === line.ingredientId);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={line.ingredientId}
                          onChange={(e) =>
                            setRecLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, ingredientId: e.target.value } : l
                              )
                            )
                          }
                          className="flex-1 h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white text-[12px]"
                        >
                          {state.ingredients.map((ig) => (
                            <option key={ig.id} value={ig.id}>
                              {ig.name} ({ig.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={line.qty}
                          onChange={(e) =>
                            setRecLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l))
                            )
                          }
                          placeholder="0"
                          className="w-20 h-10 px-2 text-right rounded-xl border border-[#D4D8D1] tabular-nums"
                        />
                        <span className="text-[11px] text-[#565E59] w-8">{ing?.unit || ''}</span>
                        <button
                          type="button"
                          onClick={() => setRecLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#991B1B] p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] tabular-nums flex items-center justify-between">
                <span className="text-[#565E59]">Estimasi HPP Resep</span>
                <span className="font-bold text-[#1B4332]">{formatRupiah(recPreviewHpp)}</span>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setRecipeModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan Resep
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Produce Batch Modal */}
      {produceTarget && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const qty = parseNumericInput(produceQty);
              if (qty <= 0) return;
              const res = handlers.onProduceBatch(produceTarget.id, qty, produceNote);
              if (!res.ok) {
                setProduceError(res.error || 'Stok bahan baku tidak mencukupi.');
                return;
              }
              setProduceTarget(null);
              flash(`Berhasil produksi ${qty} ${produceTarget.unit} ${produceTarget.name}.`);
            }}
            className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6E2] p-5 space-y-3 text-[13px]"
          >
            <h3 className="font-bold text-[16px]">Catat Produksi · {produceTarget.name}</h3>
            <p className="text-[12px] text-[#565E59]">
              Stok bahan baku otomatis terpotong sesuai resep, dan batch siap jual bertambah.
            </p>
            {produceError && (
              <div className="px-3 py-2 rounded-xl bg-[#FEF2F2] text-[#991B1B] text-[12px] font-medium">
                {produceError}
              </div>
            )}
            <div>
              <label className="block font-semibold mb-1">Jumlah Produksi ({produceTarget.unit})</label>
              <input
                required
                type="number"
                inputMode="numeric"
                value={produceQty}
                onChange={(e) => {
                  setProduceQty(e.target.value);
                  setProduceError('');
                }}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
              />
              <span className="text-[11px] text-[#565E59] tabular-nums">
                Maksimal dari bahan saat ini: {calculateRawPortions(produceTarget, state.ingredients)}{' '}
                {produceTarget.unit}
              </span>
            </div>
            <div>
              <label className="block font-semibold mb-1">Catatan (opsional)</label>
              <input
                value={produceNote}
                onChange={(e) => setProduceNote(e.target.value)}
                placeholder="Batch pagi"
                className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setProduceTarget(null)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[40px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Proses Produksi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bundle Modal */}
      {bundleModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!bndName.trim()) return;
              const comps = bndLines
                .map((l) => ({ itemId: l.itemId, qty: Math.floor(parseNumericInput(l.qty)) }))
                .filter((l) => l.itemId && l.qty > 0);
              if (comps.length === 0) return;
              handlers.onSaveBundleItem({
                id: editingBundle?.id,
                name: bndName.trim(),
                category: bndCategory,
                station: bndStation,
                pricingMode: bndMode,
                fixedPrice:
                  bndFixedPrice.trim() !== ''
                    ? parseCurrencyInput(bndFixedPrice)
                    : editingBundle?.sell_price || bndNormalTotal,
                discountPct:
                  bndDiscountPct.trim() !== ''
                    ? parseNumericInput(bndDiscountPct)
                    : editingBundle?.bundle_discount_pct || 0,
                bundle_items: comps,
                imageUrl: bndImageUrl.trim() || undefined,
              });
              setBundleModalOpen(false);
              flash(editingBundle ? 'Bundling diperbarui.' : 'Bundling menu ditambahkan.');
            }}
            className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">
                {editingBundle ? 'Edit Bundling Menu' : '+ Bundling Menu'}
              </h3>
              <button type="button" onClick={() => setBundleModalOpen(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <MenuPhotoField
                name={bndName || 'Bundling'}
                category={bndCategory}
                stockType="bundle"
                value={bndImageUrl}
                onChange={setBndImageUrl}
              />
              <div>
                <label className="block font-semibold mb-1">Nama Paket Bundling</label>
                <input
                  required
                  value={bndName}
                  onChange={(e) => setBndName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Kategori</label>
                  <select
                    value={bndCategory}
                    onChange={(e) => setBndCategory(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    {state.categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stasiun Utama</label>
                  <select
                    value={bndStation}
                    onChange={(e) => setBndStation(e.target.value as 'kitchen' | 'bar')}
                    className="w-full h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white"
                  >
                    <option value="kitchen">Dapur</option>
                    <option value="bar">Bar</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E4E6E2]">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold">Isi Paket (Barang Jadi / Racikan)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setBndLines((prev) => [
                        ...prev,
                        { itemId: nonBundleItems[0]?.id || '', qty: '1' },
                      ])
                    }
                    className="text-[12px] font-semibold text-[#1B4332]"
                  >
                    + Tambah Item
                  </button>
                </div>
                <div className="space-y-2">
                  {bndLines.map((line, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={line.itemId}
                        onChange={(e) =>
                          setBndLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, itemId: e.target.value } : l))
                          )
                        }
                        className="flex-1 h-10 px-2 rounded-xl border border-[#D4D8D1] bg-white text-[12px]"
                      >
                        {nonBundleItems.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} ({formatRupiah(it.sell_price)})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={line.qty}
                        onChange={(e) =>
                          setBndLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l))
                          )
                        }
                        placeholder="0"
                        className="w-16 h-10 px-2 text-right rounded-xl border border-[#D4D8D1] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setBndLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#991B1B] p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex rounded-xl border border-[#E4E6E2] p-0.5 bg-[#F6F7F5]">
                <button
                  type="button"
                  onClick={() => setBndMode('fixed')}
                  className={`flex-1 py-2 text-[12px] font-semibold rounded-lg ${
                    bndMode === 'fixed' ? 'bg-white shadow-xs text-[#141715]' : 'text-[#565E59]'
                  }`}
                >
                  Harga Paket Tetap
                </button>
                <button
                  type="button"
                  onClick={() => setBndMode('discount_pct')}
                  className={`flex-1 py-2 text-[12px] font-semibold rounded-lg ${
                    bndMode === 'discount_pct'
                      ? 'bg-white shadow-xs text-[#141715]'
                      : 'text-[#565E59]'
                  }`}
                >
                  Diskon % dari Normal
                </button>
              </div>

              {bndMode === 'fixed' ? (
                <div>
                  <label className="block font-semibold mb-1">Harga Paket (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bndFixedPrice}
                    onChange={(e) => setBndFixedPrice(formatThousandsInput(e.target.value))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">Persentase Diskon (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={bndDiscountPct}
                    onChange={(e) => setBndDiscountPct(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] tabular-nums space-y-1 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#565E59]">Total Harga Eceran Normal</span>
                  <span className="font-semibold">{formatRupiah(bndNormalTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#565E59]">HPP Paket (jumlah HPP penyusun)</span>
                  <span className="font-semibold">{formatRupiah(bndHppTotal)}</span>
                </div>
                <div className="flex justify-between text-[13px] pt-1 border-t border-[#E4E6E2]">
                  <span className="font-bold">Harga Paket Aktif</span>
                  <span className="font-bold text-[#1B4332]">
                    {formatRupiah(
                      bndMode === 'fixed'
                        ? bndFixedPrice.trim() !== ''
                          ? parseCurrencyInput(bndFixedPrice)
                          : editingBundle?.sell_price || bndNormalTotal
                        : Math.round(
                            bndNormalTotal *
                              (1 -
                                (bndDiscountPct.trim() !== ''
                                  ? parseNumericInput(bndDiscountPct)
                                  : editingBundle?.bundle_discount_pct || 0) /
                                  100)
                          )
                    )}
                  </span>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setBundleModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan Bundling
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Promo Modal */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!prmName.trim() || !prmCode.trim() || prmChannels.length === 0) return;
              const pct =
                prmPct.trim() !== ''
                  ? Math.min(95, parseNumericInput(prmPct))
                  : editingPromo?.discountPct || 0;
              if (pct <= 0) return;
              handlers.onSavePromo({
                id: editingPromo?.id,
                name: prmName.trim(),
                code: prmCode.trim().toUpperCase(),
                discountPct: pct,
                targetItemId: prmTarget,
                channels: prmChannels,
                startDate: prmStart,
                endDate: prmEnd,
                active: editingPromo ? editingPromo.active : true,
              });
              setPromoModalOpen(false);
              flash('Promo tersimpan.');
            }}
            className="bg-white w-full sm:max-w-md max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">
                {editingPromo ? 'Edit Promo' : 'Tambah Promo (%)'}
              </h3>
              <button type="button" onClick={() => setPromoModalOpen(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <div>
                <label className="block font-semibold mb-1">Nama Promo</label>
                <input
                  required
                  value={prmName}
                  onChange={(e) => setPrmName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Kode Promo</label>
                  <input
                    required
                    value={prmCode}
                    onChange={(e) => setPrmCode(e.target.value.toUpperCase())}
                    placeholder="KOPI15"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Diskon (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={95}
                    value={prmPct}
                    onChange={(e) => setPrmPct(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editingPromo && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {editingPromo.discountPct}%
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Berlaku Untuk</label>
                <select
                  value={prmTarget}
                  onChange={(e) => setPrmTarget(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] bg-white"
                >
                  <option value="all">Semua Menu</option>
                  {state.items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({formatRupiah(it.sell_price)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Channel Berlaku</label>
                <div className="flex flex-wrap gap-2">
                  {SALES_CHANNELS.map(({ id, label }) => {
                    const checked = prmChannels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setPrmChannels((prev) =>
                            prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border ${
                          checked
                            ? 'bg-[#1B4332] text-white border-[#1B4332]'
                            : 'bg-white text-[#141715] border-[#D4D8D1]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Mulai</label>
                  <input
                    type="date"
                    value={prmStart}
                    onChange={(e) => setPrmStart(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Selesai</label>
                  <input
                    type="date"
                    value={prmEnd}
                    onChange={(e) => setPrmEnd(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
              </div>
              {(() => {
                const effPct =
                  prmPct.trim() !== ''
                    ? parseNumericInput(prmPct)
                    : editingPromo?.discountPct || 0;
                if (effPct <= 0) return null;
                const w = getPromoWarnings({
                  discountPct: effPct,
                  targetItemId: prmTarget,
                  channels: prmChannels,
                });
                if (w.length === 0) return null;
                return (
                  <div className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[12px]">
                    <strong>Peringatan:</strong> Diskon ini membuat harga di bawah HPP untuk{' '}
                    {w.slice(0, 2).join(', ')}.
                  </div>
                );
              })()}
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-[#1B4332] text-white font-bold"
              >
                Simpan Promo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[80] bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl border border-[#E4E6E2] p-5 space-y-3">
            <h3 className="font-bold text-[15px] text-[#141715]">Hapus Data?</h3>
            <p className="text-[13px] text-[#565E59]">
              Yakin ingin menghapus <strong>{confirmDelete.label}</strong>?
            </p>
            {confirmDelete.warning && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-[12px] text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{confirmDelete.warning}</span>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 min-h-[40px] rounded-xl border border-[#D4D8D1] font-semibold text-[13px] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDelete.kind === 'item') handlers.onDeleteItem(confirmDelete.id);
                  else if (confirmDelete.kind === 'ingredient')
                    handlers.onDeleteIngredient(confirmDelete.id);
                  else if (confirmDelete.kind === 'category')
                    handlers.onDeleteCategory(confirmDelete.id);
                  else handlers.onDeletePromo(confirmDelete.id);
                  setConfirmDelete(null);
                  flash('Data berhasil dihapus.');
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-[#DC2626] text-white font-bold text-[13px] cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
