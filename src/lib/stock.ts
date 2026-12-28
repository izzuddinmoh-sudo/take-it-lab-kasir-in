import type { AppState, AuditLog, CostMethod, StockLogEntry, SupplierPurchase } from './types';
import { calculateMovingAverageCost, formatRupiah } from './format';

const STANDARD_UNITS = ['g', 'ml', 'kg', 'L', 'pcs', 'pack', 'dus', 'box', 'botol'];

export function getPurchaseUnitOptions(baseUnit: string): string[] {
  const cleanBase = baseUnit.trim() || 'pcs';
  const normalizedBase = cleanBase.toLowerCase();
  const preferred: string[] = [cleanBase];

  if (normalizedBase === 'g' || normalizedBase === 'gr' || normalizedBase === 'gram') {
    preferred.push('g', 'kg', 'pack', 'dus');
  } else if (normalizedBase === 'kg') {
    preferred.push('kg', 'g', 'pack', 'dus');
  } else if (normalizedBase === 'ml') {
    preferred.push('ml', 'L', 'botol', 'pack', 'dus');
  } else if (normalizedBase === 'l' || normalizedBase === 'liter') {
    preferred.push('L', 'ml', 'botol', 'dus');
  } else {
    preferred.push('g', 'ml', 'pack', 'dus', 'box', 'pcs');
  }

  const seen = new Set<string>();
  const out: string[] = [];
  [...preferred, ...STANDARD_UNITS].forEach((u) => {
    const key = u.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(u);
    }
  });
  return out;
}

export function getDefaultConversionFactor(inputUnit: string, baseUnit: string): number {
  const from = inputUnit.trim().toLowerCase();
  const to = baseUnit.trim().toLowerCase();
  if (from === to) return 1;

  const isGram = (u: string) => u === 'g' || u === 'gr' || u === 'gram';
  const isKg = (u: string) => u === 'kg' || u === 'kilogram';
  const isMl = (u: string) => u === 'ml' || u === 'mililiter';
  const isLiter = (u: string) => u === 'l' || u === 'liter';

  if (isKg(from) && isGram(to)) return 1000;
  if (isGram(from) && isKg(to)) return 0.001;
  if (isLiter(from) && isMl(to)) return 1000;
  if (isMl(from) && isLiter(to)) return 0.001;
  return 1;
}

export interface PurchasePreviewInput {
  oldStock: number;
  oldAvgCost: number;
  oldUnitCost: number;
  inputQty: number;
  inputUnitPrice: number;
  conversionFactor: number;
  costMethod: CostMethod;
}

export interface PurchasePreviewResult {
  safeConversion: number;
  baseQtyAdded: number;
  totalCost: number;
  unitCostPerBase: number;
  nextAvgCost: number;
  nextEffectiveHpp: number;
  diffHpp: number;
}

export function calculatePurchasePreview(input: PurchasePreviewInput): PurchasePreviewResult {
  const safeConversion =
    Number.isFinite(input.conversionFactor) && input.conversionFactor > 0
      ? input.conversionFactor
      : 1;
  const safeQty = Math.max(0, input.inputQty || 0);
  const safeInputPrice = Math.max(0, input.inputUnitPrice || 0);
  const baseQtyAdded = safeQty * safeConversion;
  const totalCost = safeQty * safeInputPrice;
  const unitCostPerBase = safeConversion > 0 ? safeInputPrice / safeConversion : safeInputPrice;

  const hasValidInput = baseQtyAdded > 0 && safeInputPrice > 0;
  const nextAvgCost = hasValidInput
    ? calculateMovingAverageCost(input.oldStock, input.oldAvgCost, baseQtyAdded, unitCostPerBase)
    : input.oldAvgCost;
  const nextEffectiveHpp = hasValidInput
    ? input.costMethod === 'latest'
      ? unitCostPerBase
      : nextAvgCost
    : input.oldAvgCost;
  const diffHpp = Math.round(nextEffectiveHpp - input.oldAvgCost);

  return {
    safeConversion,
    baseQtyAdded,
    totalCost,
    unitCostPerBase,
    nextAvgCost,
    nextEffectiveHpp,
    diffHpp,
  };
}

export interface UnifiedPurchasePayload {
  source: 'supplier' | 'restock';
  targetType: 'ingredient' | 'finished';
  targetId: string;
  inputQty: number;
  inputUnit?: string;
  conversionFactor?: number;
  inputUnitPrice: number;
  costMethod?: CostMethod;
  supplierName?: string;
  receiptImage?: string;
  staffName?: string;
  note?: string;
  recordFinance?: boolean;
  includeInCashDrawer?: boolean;
  activeShiftId?: string | null;
  actor: string;
}

export function applyStockPurchase(prev: AppState, payload: UnifiedPurchasePayload): AppState {
  const nowIso = new Date().toISOString();
  const isIngredient = payload.targetType === 'ingredient';
  const target = isIngredient
    ? prev.ingredients.find((ig) => ig.id === payload.targetId)
    : prev.items.find((it) => it.id === payload.targetId && it.stock_type === 'finished');

  if (!target) return prev;

  const baseUnit = target.unit || 'pcs';
  const inputUnit = payload.inputUnit?.trim() || baseUnit;
  const rawConv =
    typeof payload.conversionFactor === 'number' && payload.conversionFactor > 0
      ? payload.conversionFactor
      : getDefaultConversionFactor(inputUnit, baseUnit);
  const effectiveMethod: CostMethod = payload.costMethod || prev.settings.costMethod;
  const oldUnitPrice = target.latest_cost_per_unit ?? target.avg_cost_per_unit;

  const preview = calculatePurchasePreview({
    oldStock: target.stock,
    oldAvgCost: target.avg_cost_per_unit,
    oldUnitCost: oldUnitPrice,
    inputQty: payload.inputQty,
    inputUnitPrice: payload.inputUnitPrice,
    conversionFactor: rawConv,
    costMethod: effectiveMethod,
  });

  if (preview.baseQtyAdded <= 0 || preview.unitCostPerBase <= 0) return prev;

  const newStock = target.stock + preview.baseQtyAdded;
  const methodLabel = effectiveMethod === 'latest' ? 'Harga Baru' : 'Moving Average';
  const convLabel =
    inputUnit.toLowerCase() !== baseUnit.toLowerCase() || preview.safeConversion !== 1
      ? `${payload.inputQty} ${inputUnit} (= ${Number(preview.baseQtyAdded.toFixed(3))} ${baseUnit})`
      : `${Number(preview.baseQtyAdded.toFixed(3))} ${baseUnit}`;

  const nextIngredients = isIngredient
    ? prev.ingredients.map((ig) =>
        ig.id === target.id
          ? {
              ...ig,
              stock: newStock,
              prev_cost_per_unit: oldUnitPrice,
              latest_cost_per_unit: preview.unitCostPerBase,
              avg_cost_per_unit: preview.nextEffectiveHpp,
              updatedAt: nowIso,
            }
          : ig
      )
    : prev.ingredients;

  const nextItems = !isIngredient
    ? prev.items.map((it) =>
        it.id === target.id
          ? {
              ...it,
              stock: newStock,
              prev_cost_per_unit: oldUnitPrice,
              latest_cost_per_unit: preview.unitCostPerBase,
              avg_cost_per_unit: preview.nextEffectiveHpp,
              updatedAt: nowIso,
            }
          : it
      )
    : prev.items;

  const supplierLabel = payload.supplierName?.trim() || 'Restok Manual';
  const logEntry: StockLogEntry = {
    id: `sl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    targetType: payload.targetType,
    targetId: target.id,
    targetName: target.name,
    unit: baseUnit,
    direction: 'in',
    reason: 'restock',
    qtyChange: preview.baseQtyAdded,
    balanceAfter: newStock,
    note: `${payload.source === 'supplier' ? `Supplier ${supplierLabel}` : 'Restok'} ${convLabel} (${formatRupiah(oldUnitPrice)} → ${formatRupiah(preview.unitCostPerBase)}/${baseUnit}, ${methodLabel} → HPP ${formatRupiah(preview.nextEffectiveHpp)})${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`,
    actor: payload.actor,
    createdAt: nowIso,
  };

  const purchaseRecord: SupplierPurchase | null =
    payload.source === 'supplier'
      ? {
          id: `pur_${Date.now()}`,
          supplierName: supplierLabel,
          targetType: payload.targetType,
          targetId: target.id,
          targetName: target.name,
          unit: baseUnit,
          qty: preview.baseQtyAdded,
          inputUnit,
          inputQty: payload.inputQty,
          conversionFactor: preview.safeConversion,
          baseQtyAdded: preview.baseQtyAdded,
          oldUnitPrice,
          unitPrice: preview.unitCostPerBase,
          inputUnitPrice: payload.inputUnitPrice,
          totalCost: preview.totalCost,
          costMethod: effectiveMethod,
          receiptImage: payload.receiptImage,
          staffName: payload.staffName?.trim() || undefined,
          note: payload.note?.trim() || '',
          actor: payload.actor,
          createdAt: nowIso,
        }
      : null;

  const shouldRecordFinance = Boolean(payload.source === 'supplier' && payload.recordFinance);
  const cmId =
    shouldRecordFinance && payload.includeInCashDrawer && payload.activeShiftId
      ? `cm_${Date.now()}`
      : undefined;

  const auditAction: AuditLog['action'] =
    payload.source === 'supplier'
      ? 'supplier_purchase'
      : isIngredient
        ? 'restock_ingredient'
        : 'restock_finished';

  const auditEntry: AuditLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action: auditAction,
    actor: payload.actor,
    detail: `${payload.source === 'supplier' ? `Pembelian dari ${supplierLabel}:` : 'Restok'} ${target.name} +${convLabel} (${formatRupiah(oldUnitPrice)} → ${formatRupiah(preview.unitCostPerBase)}/${baseUnit}, ${methodLabel}, HPP ${formatRupiah(preview.nextEffectiveHpp)}).`,
    createdAt: nowIso,
  };

  return {
    ...prev,
    ingredients: nextIngredients,
    items: nextItems,
    supplierPurchases: purchaseRecord
      ? [purchaseRecord, ...prev.supplierPurchases]
      : prev.supplierPurchases,
    stockLogs: [logEntry, ...prev.stockLogs].slice(0, 500),
    financeEntries: shouldRecordFinance
      ? [
          {
            id: `fin_${Date.now()}`,
            type: 'expense',
            amount: preview.totalCost,
            category: 'Pembelian Supplier',
            note: `${supplierLabel} · ${target.name} (${convLabel})`,
            receiptImage: payload.receiptImage,
            staffName: payload.staffName?.trim() || undefined,
            includeInCashDrawer: Boolean(cmId),
            linkedCashMovementId: cmId,
            actor: payload.actor,
            createdAt: nowIso,
          },
          ...prev.financeEntries,
        ]
      : prev.financeEntries,
    cashMovements:
      cmId && payload.activeShiftId
        ? [
            {
              id: cmId,
              shiftId: payload.activeShiftId,
              type: 'out',
              amount: preview.totalCost,
              category: 'Pembelian Supplier',
              note: `${supplierLabel} · ${target.name}`,
              actor: payload.actor,
              createdAt: nowIso,
            },
            ...prev.cashMovements,
          ]
        : prev.cashMovements,
    auditLogs: [auditEntry, ...prev.auditLogs].slice(0, 300),
  };
}
