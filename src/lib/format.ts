import type {
  CartItem,
  ChannelPricingMap,
  Ingredient,
  MenuItem,
  OnlineChannel,
  OutletSettings,
  PromoRecord,
  SalesChannel,
  StockLevel,
  TaxMode,
} from './types';

export const SALES_CHANNELS: { id: SalesChannel; label: string; short: string }[] = [
  { id: 'offline', label: 'Offline', short: 'Offline' },
  { id: 'grabfood', label: 'GrabFood', short: 'Grab' },
  { id: 'gofood', label: 'GoFood', short: 'GoFood' },
  { id: 'shopeefood', label: 'ShopeeFood', short: 'Shopee' },
];

export const ONLINE_CHANNELS: { id: OnlineChannel; label: string; short: string }[] = [
  { id: 'grabfood', label: 'GrabFood', short: 'Grab' },
  { id: 'gofood', label: 'GoFood', short: 'GoFood' },
  { id: 'shopeefood', label: 'ShopeeFood', short: 'Shopee' },
];

export function channelLabel(channel: SalesChannel): string {
  return SALES_CHANNELS.find((c) => c.id === channel)?.label || 'Offline';
}

export function defaultChannelPricing(markupPct = 20): ChannelPricingMap {
  return {
    grabfood: { mode: 'markup_pct', markupPct, manualPrice: 0 },
    gofood: { mode: 'markup_pct', markupPct, manualPrice: 0 },
    shopeefood: { mode: 'markup_pct', markupPct, manualPrice: 0 },
  };
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getChannelPrice(item: MenuItem, channel: SalesChannel): number {
  const base = Number(item.sell_price) || 0;
  if (channel === 'offline') return Math.round(base);
  const rule = item.channel_pricing?.[channel];
  if (!rule) return Math.round(base);
  if (rule.mode === 'manual' && rule.manualPrice > 0) {
    return Math.round(rule.manualPrice);
  }
  return Math.round(base * (1 + (rule.markupPct || 0) / 100));
}

export function getActivePromoForItem(
  item: MenuItem,
  channel: SalesChannel,
  promos: PromoRecord[]
): PromoRecord | null {
  if (!promos || promos.length === 0) return null;
  const today = todayIsoDate();
  const matching = promos.filter((p) => {
    if (!p.active || p.discountPct <= 0) return false;
    if (!p.channels.includes(channel)) return false;
    if (p.startDate && today < p.startDate) return false;
    if (p.endDate && today > p.endDate) return false;
    return p.targetItemId === 'all' || p.targetItemId === item.id;
  });
  if (matching.length === 0) return null;
  matching.sort((a, b) => b.discountPct - a.discountPct);
  return matching[0];
}

export function resolveEffectivePrice(
  item: MenuItem,
  channel: SalesChannel,
  promos: PromoRecord[]
): {
  basePrice: number;
  finalPrice: number;
  promo: PromoRecord | null;
  discountPct: number;
} {
  const basePrice = getChannelPrice(item, channel);
  const promo = getActivePromoForItem(item, channel, promos);
  if (!promo) {
    return { basePrice, finalPrice: basePrice, promo: null, discountPct: 0 };
  }
  const finalPrice = Math.max(
    0,
    Math.round(basePrice * (1 - Math.min(100, promo.discountPct) / 100))
  );
  return {
    basePrice,
    finalPrice,
    promo,
    discountPct: promo.discountPct,
  };
}

export function calculateRecommendedPrice(hpp: number, targetMarginPct: number): number {
  if (hpp <= 0) return 0;
  const clamped = Math.min(95, Math.max(5, targetMarginPct));
  const raw = hpp / (1 - clamped / 100);
  return Math.ceil(raw / 500) * 500;
}

export function calculateMarginPct(sellPrice: number, hpp: number): number {
  if (sellPrice <= 0) return 0;
  return ((sellPrice - hpp) / sellPrice) * 100;
}

export function calculateMarkupPct(sellPrice: number, hpp: number): number {
  if (hpp <= 0) return 0;
  return ((sellPrice - hpp) / hpp) * 100;
}

export function calculateOnlineDiffPct(onlinePrice: number, offlinePrice: number): number {
  if (offlinePrice <= 0) return 0;
  return ((onlinePrice - offlinePrice) / offlinePrice) * 100;
}

export function formatRupiah(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const prefix = safe < 0 ? '-Rp ' : 'Rp ';
  return prefix + Math.abs(safe).toLocaleString('id-ID');
}

export function formatRupiahPlain(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('id-ID');
}

export function formatThousandsInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseCurrencyInput(raw: string): number {
  if (!raw || !raw.trim()) return 0;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function parseNumericInput(raw: string): number {
  if (!raw || !raw.trim()) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function parseSignedNumber(raw: string): number {
  if (!raw || !raw.trim()) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${min}`;
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function classifyStock(stock: number, minStock: number): StockLevel {
  if (stock <= 0 || stock <= minStock) return 'critical';
  if (stock <= minStock * 1.5) return 'warning';
  return 'safe';
}

export function getStockRowStyle(level: StockLevel, isEmpty = false): {
  level: StockLevel;
  label: string;
  textClass: string;
  rowClass: string;
} {
  if (level === 'critical') {
    return {
      level,
      label: isEmpty ? 'Habis' : 'Kritis',
      textClass: 'text-[#991B1B]',
      rowClass: 'bg-[#FEF2F2] hover:bg-[#FEE2E2]/70 border-l-4 border-l-[#DC2626]',
    };
  }
  if (level === 'warning') {
    return {
      level,
      label: 'Menipis',
      textClass: 'text-[#92400E]',
      rowClass: 'bg-[#FFFBEB] hover:bg-[#FEF3C7]/70 border-l-4 border-l-[#D97706]',
    };
  }
  return {
    level,
    label: 'Aman',
    textClass: 'text-[#166534]',
    rowClass: 'bg-[#F0FDF4]/85 hover:bg-[#DCFCE7]/60 border-l-4 border-l-[#16A34A]',
  };
}

export function stockLevelMeta(stock: number, minStock: number) {
  const level = classifyStock(stock, minStock);
  return getStockRowStyle(level, stock <= 0);
}

export function calculateMovingAverageCost(
  oldQty: number,
  oldAvgCost: number,
  addQty: number,
  buyUnitCost: number
): number {
  const safeOldQty = Math.max(0, oldQty);
  const safeAddQty = Math.max(0, addQty);
  const totalQty = safeOldQty + safeAddQty;
  if (totalQty <= 0) return buyUnitCost;
  return (safeOldQty * oldAvgCost + safeAddQty * buyUnitCost) / totalQty;
}

export function calculateRecipeHpp(
  item: MenuItem,
  ingredients: Ingredient[]
): number {
  if (item.stock_type === 'finished') {
    return item.avg_cost_per_unit;
  }
  const map = new Map(ingredients.map((i) => [i.id, i]));
  return item.recipe.reduce((sum, comp) => {
    const ing = map.get(comp.ingredientId);
    if (!ing) return sum;
    return sum + ing.avg_cost_per_unit * comp.qty;
  }, 0);
}

export function calculateItemHpp(
  item: MenuItem,
  allItems: MenuItem[],
  ingredients: Ingredient[]
): number {
  if (item.stock_type === 'finished') return item.avg_cost_per_unit;
  if (item.stock_type === 'recipe') return calculateRecipeHpp(item, ingredients);
  // Bundling: sum of constituent items' HPP (does NOT modify master items' HPP)
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  return (item.bundle_items || []).reduce((sum, comp) => {
    const child = itemMap.get(comp.itemId);
    if (!child || child.stock_type === 'bundle') return sum;
    return sum + calculateRecipeHpp(child, ingredients) * comp.qty;
  }, 0);
}

export function calculateBundleNormalPrice(
  item: MenuItem,
  allItems: MenuItem[],
  channel: SalesChannel = 'offline'
): number {
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  return (item.bundle_items || []).reduce((sum, comp) => {
    const child = itemMap.get(comp.itemId);
    if (!child) return sum;
    return sum + getChannelPrice(child, channel) * comp.qty;
  }, 0);
}

export function calculateRawPortions(
  item: MenuItem,
  ingredients: Ingredient[]
): number {
  if (item.stock_type !== 'recipe') return 0;
  if (item.recipe.length === 0) return 0;
  const map = new Map(ingredients.map((i) => [i.id, i]));
  let minPortions = Infinity;
  for (const comp of item.recipe) {
    const ing = map.get(comp.ingredientId);
    if (!ing || comp.qty <= 0) return 0;
    const possible = Math.floor(ing.stock / comp.qty);
    if (possible < minPortions) minPortions = possible;
  }
  return minPortions === Infinity ? 0 : Math.max(0, minPortions);
}

export function calculateAvailablePortions(
  item: MenuItem,
  ingredients: Ingredient[],
  allItems?: MenuItem[]
): number {
  if (item.stock_type === 'finished') {
    return Math.max(0, Math.floor(item.stock));
  }
  if (item.stock_type === 'recipe') {
    const batch = Math.max(0, Math.floor(item.batch_stock || 0));
    return batch + calculateRawPortions(item, ingredients);
  }
  // Bundling: limited by weakest constituent item
  const comps = item.bundle_items || [];
  if (comps.length === 0 || !allItems) return 0;
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  let minBundles = Infinity;
  for (const comp of comps) {
    const child = itemMap.get(comp.itemId);
    if (!child || comp.qty <= 0) return 0;
    const childAvail =
      child.stock_type === 'finished'
        ? Math.max(0, Math.floor(child.stock))
        : Math.max(0, Math.floor(child.batch_stock || 0)) +
          calculateRawPortions(child, ingredients);
    const possible = Math.floor(childAvail / comp.qty);
    if (possible < minBundles) minBundles = possible;
  }
  return minBundles === Infinity ? 0 : Math.max(0, minBundles);
}

export function classifyRecipeItem(
  item: MenuItem,
  ingredients: Ingredient[]
) {
  const totalAvail = calculateAvailablePortions(item, ingredients);
  if (totalAvail <= 0) return getStockRowStyle('critical', true);
  const map = new Map(ingredients.map((i) => [i.id, i]));
  let worst: StockLevel = 'safe';
  for (const comp of item.recipe) {
    const ing = map.get(comp.ingredientId);
    if (!ing) {
      worst = 'critical';
      break;
    }
    const lv = classifyStock(ing.stock, ing.min_stock);
    if (lv === 'critical') {
      worst = 'critical';
      break;
    }
    if (lv === 'warning') worst = 'warning';
  }
  if (worst === 'safe' && totalAvail <= 5) worst = 'warning';
  return getStockRowStyle(worst, false);
}

export function classifyBundleItem(
  item: MenuItem,
  allItems: MenuItem[],
  ingredients: Ingredient[]
) {
  const avail = calculateAvailablePortions(item, ingredients, allItems);
  if (avail <= 0) return getStockRowStyle('critical', true);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  let worst: StockLevel = 'safe';
  for (const comp of item.bundle_items || []) {
    const child = itemMap.get(comp.itemId);
    if (!child) {
      worst = 'critical';
      break;
    }
    const childStatus =
      child.stock_type === 'finished'
        ? stockLevelMeta(child.stock, child.min_stock).level
        : classifyRecipeItem(child, ingredients).level;
    if (childStatus === 'critical') {
      worst = 'critical';
      break;
    }
    if (childStatus === 'warning') worst = 'warning';
  }
  if (worst === 'safe' && avail <= 5) worst = 'warning';
  return getStockRowStyle(worst, false);
}

export function classifyAnyMenuItem(
  item: MenuItem,
  allItems: MenuItem[],
  ingredients: Ingredient[]
) {
  if (item.stock_type === 'finished') return stockLevelMeta(item.stock, item.min_stock);
  if (item.stock_type === 'recipe') return classifyRecipeItem(item, ingredients);
  return classifyBundleItem(item, allItems, ingredients);
}

export function sortByStockPriority<T extends { stock: number; min_stock: number; name: string }>(
  list: T[]
): T[] {
  const rank: Record<StockLevel, number> = { critical: 0, warning: 1, safe: 2 };
  return [...list].sort((a, b) => {
    const ra = rank[classifyStock(a.stock, a.min_stock)];
    const rb = rank[classifyStock(b.stock, b.min_stock)];
    if (ra !== rb) return ra - rb;
    if ((a.stock <= 0) !== (b.stock <= 0)) return a.stock <= 0 ? -1 : 1;
    const ratioA = a.min_stock > 0 ? a.stock / a.min_stock : a.stock;
    const ratioB = b.min_stock > 0 ? b.stock / b.min_stock : b.stock;
    if (ratioA !== ratioB) return ratioA - ratioB;
    return a.name.localeCompare(b.name);
  });
}

export function sortMenuItemsByPriority(
  items: MenuItem[],
  allItems: MenuItem[],
  ingredients: Ingredient[]
): MenuItem[] {
  const rank: Record<StockLevel, number> = { critical: 0, warning: 1, safe: 2 };
  return [...items].sort((a, b) => {
    const ca = classifyAnyMenuItem(a, allItems, ingredients);
    const cb = classifyAnyMenuItem(b, allItems, ingredients);
    if (rank[ca.level] !== rank[cb.level]) return rank[ca.level] - rank[cb.level];
    const aa = calculateAvailablePortions(a, ingredients, allItems);
    const ab = calculateAvailablePortions(b, ingredients, allItems);
    if ((aa <= 0) !== (ab <= 0)) return aa <= 0 ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function sortRecipesByPriority(
  items: MenuItem[],
  ingredients: Ingredient[]
): MenuItem[] {
  return sortMenuItemsByPriority(items, items, ingredients);
}

export function buildOrderNumber(seq: number): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `TIL-${mm}${dd}-${String(seq).padStart(3, '0')}`;
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ================= PER-ITEM TAX HELPERS (NEVER ALTER HPP) ================= */

export function taxModeLabel(mode: TaxMode): string {
  if (mode === 'exempt') return 'Bebas Pajak';
  if (mode === 'inclusive') return 'Inklusif';
  return 'Eksklusif';
}

export function resolveItemTaxMode(
  item: Pick<MenuItem, 'taxMode'> | undefined,
  settings: Pick<OutletSettings, 'taxEnabled' | 'taxInclusive'>
): TaxMode {
  if (item?.taxMode === 'exempt' || item?.taxMode === 'inclusive' || item?.taxMode === 'exclusive') {
    return item.taxMode;
  }
  if (!settings.taxEnabled) return 'exempt';
  return settings.taxInclusive ? 'inclusive' : 'exclusive';
}

export function calculateEstimatedBuyerPrice(
  sellPrice: number,
  taxMode: TaxMode,
  settings: Pick<OutletSettings, 'taxEnabled' | 'taxRatePct' | 'taxName'>
): { buyerPrice: number; taxPart: number; dppPart: number; note: string } {
  const safePrice = Math.max(0, Math.round(sellPrice || 0));
  const rate = Math.max(0, settings.taxRatePct || 0);
  if (taxMode === 'exempt' || !settings.taxEnabled || rate <= 0) {
    return {
      buyerPrice: safePrice,
      taxPart: 0,
      dppPart: safePrice,
      note: taxMode === 'exempt' ? 'Bebas pajak' : 'Pajak outlet nonaktif',
    };
  }
  if (taxMode === 'inclusive') {
    const taxPart = Math.round(safePrice - safePrice / (1 + rate / 100));
    return {
      buyerPrice: safePrice,
      taxPart,
      dppPart: Math.max(0, safePrice - taxPart),
      note: `Sudah termasuk ${settings.taxName || 'Pajak'} ${rate}% (${formatRupiah(taxPart)})`,
    };
  }
  const taxPart = Math.round((safePrice * rate) / 100);
  return {
    buyerPrice: safePrice + taxPart,
    taxPart,
    dppPart: safePrice,
    note: `+${settings.taxName || 'Pajak'} ${rate}% (${formatRupiah(taxPart)}) saat checkout`,
  };
}

export interface CartTaxLineResult {
  itemId: string;
  taxMode: TaxMode;
  taxRatePct: number;
  dppAmount: number;
  taxAmount: number;
  buyerLineTotal: number;
}

export interface CartTaxSummary {
  subtotal: number;
  discount: number;
  afterDiscount: number;
  dppAmount: number;
  taxAmount: number;
  total: number;
  hasInclusive: boolean;
  hasExclusive: boolean;
  hasExempt: boolean;
  summaryLabel: string;
  byIndex: CartTaxLineResult[];
}

export function calculateCartTax(
  cartItems: Pick<CartItem, 'itemId' | 'qty' | 'sell_price'>[],
  discountInput: number,
  allItems: MenuItem[],
  settings: Pick<OutletSettings, 'taxEnabled' | 'taxInclusive' | 'taxRatePct' | 'taxName'>
): CartTaxSummary {
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const subtotal = cartItems.reduce((sum, c) => sum + c.qty * c.sell_price, 0);
  const discount = Math.min(subtotal, Math.max(0, Math.round(discountInput || 0)));
  const afterDiscount = Math.max(0, subtotal - discount);
  const rate = settings.taxEnabled ? Math.max(0, settings.taxRatePct || 0) : 0;

  let remainingDiscount = discount;
  let totalDpp = 0;
  let totalTax = 0;
  let totalBuyer = 0;
  let hasInclusive = false;
  let hasExclusive = false;
  let hasExempt = false;

  const byIndex: CartTaxLineResult[] = cartItems.map((c, idx) => {
    const lineGross = c.qty * c.sell_price;
    const lineDiscount =
      subtotal > 0
        ? idx === cartItems.length - 1
          ? remainingDiscount
          : Math.min(remainingDiscount, Math.round((discount * lineGross) / subtotal))
        : 0;
    remainingDiscount = Math.max(0, remainingDiscount - lineDiscount);
    const lineNet = Math.max(0, lineGross - lineDiscount);

    const master = itemMap.get(c.itemId);
    const taxMode = resolveItemTaxMode(master, settings);

    let taxAmount = 0;
    let dppAmount = lineNet;
    let buyerLineTotal = lineNet;

    if (taxMode === 'exempt' || rate <= 0) {
      hasExempt = true;
    } else if (taxMode === 'inclusive') {
      hasInclusive = true;
      taxAmount = Math.round(lineNet - lineNet / (1 + rate / 100));
      dppAmount = Math.max(0, lineNet - taxAmount);
      buyerLineTotal = lineNet;
    } else {
      hasExclusive = true;
      taxAmount = Math.round((lineNet * rate) / 100);
      dppAmount = lineNet;
      buyerLineTotal = lineNet + taxAmount;
    }

    totalDpp += dppAmount;
    totalTax += taxAmount;
    totalBuyer += buyerLineTotal;

    return {
      itemId: c.itemId,
      taxMode,
      taxRatePct: taxMode === 'exempt' ? 0 : rate,
      dppAmount,
      taxAmount,
      buyerLineTotal,
    };
  });

  const taxName = settings.taxName || 'Pajak';
  let summaryLabel = `${taxName} ${rate}%`;
  if (hasInclusive && hasExclusive) {
    summaryLabel = `${taxName} ${rate}% (campuran)`;
  } else if (hasInclusive) {
    summaryLabel = `${taxName} ${rate}% (termasuk)`;
  } else if (hasExempt && !hasExclusive) {
    summaryLabel = 'Bebas Pajak';
  }

  return {
    subtotal,
    discount,
    afterDiscount,
    dppAmount: totalDpp,
    taxAmount: totalTax,
    total: totalBuyer,
    hasInclusive,
    hasExclusive,
    hasExempt,
    summaryLabel,
    byIndex,
  };
}

