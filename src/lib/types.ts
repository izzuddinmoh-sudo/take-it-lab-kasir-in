export type UserMode = 'cashier' | 'owner';

export type StockType = 'finished' | 'recipe' | 'bundle';

export type SalesChannel = 'offline' | 'grabfood' | 'gofood' | 'shopeefood';

export type OnlineChannel = Exclude<SalesChannel, 'offline'>;

export type PrintStation = 'customer' | 'kitchen' | 'bar';

export type PaperWidth = '58mm' | '57x40mm';

export type PrintMethod = 'rawbt' | 'browser';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type StockLevel = 'critical' | 'warning' | 'safe';

export type CostMethod = 'latest' | 'average';

export type ConsignmentPaymentMethod = 'unpaid' | 'cash' | 'transfer' | 'qris';

export type TaxMode = 'exempt' | 'inclusive' | 'exclusive';

export type SidebarRoute =
  | 'pos'
  | 'purchases'
  | 'consignment'
  | 'mgmt_items'
  | 'mgmt_categories'
  | 'mgmt_stock'
  | 'mgmt_opname'
  | 'mgmt_recipes'
  | 'mgmt_bundles'
  | 'mgmt_promos'
  | 'mgmt_staff'
  | 'finance'
  | 'shift'
  | 'reports'
  | 'settings';

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string; // e.g., air, eskop, food, hot, ice
}

export interface OnlineChannelRule {
  mode: 'markup_pct' | 'manual';
  markupPct: number;
  manualPrice: number;
}

export type ChannelPricingMap = Record<OnlineChannel, OnlineChannelRule>;

export interface Ingredient {
  id: string;
  sku: string;
  name: string;
  unit: string; // g, ml, pcs
  stock: number;
  min_stock: number;
  avg_cost_per_unit: number; // Effective HPP unit cost (hidden in Cashier mode)
  prev_cost_per_unit?: number; // Harga lama sebelum restok terakhir
  latest_cost_per_unit?: number; // Harga beli terbaru
  updatedAt: string;
}

export interface RecipeComponent {
  ingredientId: string;
  qty: number;
}

export interface BundleComponent {
  itemId: string; // References a finished or recipe MenuItem
  qty: number;
}

export interface MenuItem {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string; // Matches CategoryRecord.slug
  stock_type: StockType;
  station: 'kitchen' | 'bar';
  sell_price: number; // Harga Offline (harga asli toko)
  channel_pricing: ChannelPricingMap;
  // Used when stock_type === 'finished'
  stock: number;
  min_stock: number;
  avg_cost_per_unit: number; // Effective HPP unit cost (hidden in Cashier mode)
  prev_cost_per_unit?: number; // Harga lama sebelum restok terakhir
  latest_cost_per_unit?: number; // Harga beli terbaru
  // Used when stock_type === 'recipe'
  recipe: RecipeComponent[];
  batch_stock: number;
  // Used when stock_type === 'bundle'
  bundle_items?: BundleComponent[];
  bundle_pricing_mode?: 'fixed' | 'discount_pct';
  bundle_discount_pct?: number;
  // Optional per-item tax mode (never mixed into HPP)
  taxMode?: TaxMode;
  // Optional menu photo (compressed WebP/JPEG data URL or safe https/http URL)
  imageUrl?: string;
  // Optional quick modifier support
  has_drink_modifiers?: boolean;
  unit: string;
  updatedAt: string;
}

export interface PromoRecord {
  id: string;
  name: string;
  code: string;
  discountPct: number; // e.g. 15 means -15%
  targetItemId: string | 'all';
  channels: SalesChannel[]; // Which channels this promo applies to
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  active: boolean;
  createdAt: string;
}

export interface ItemModifiers {
  size?: 'Reg' | 'Lrg';
  ice?: 'Normal' | 'Less' | 'No Ice';
  sugar?: 'Normal' | 'Less' | 'No Sugar';
  note?: string;
}

export interface CartItem {
  cartKey: string;
  itemId: string;
  name: string;
  category: string;
  station: 'kitchen' | 'bar';
  stock_type: StockType;
  qty: number;
  original_price: number; // Normal price for active channel before promo
  sell_price: number; // Final price after active promo
  promo_discount_pct?: number;
  promo_label?: string;
  modifiers: ItemModifiers;
}

export interface HeldBill {
  id: string;
  label: string;
  channel: SalesChannel;
  items: CartItem[];
  discount: number;
  note: string;
  createdAt: string;
  createdBy: string;
}

export interface BundleDeductionSnapshot {
  itemId: string;
  name: string;
  stock_type: 'finished' | 'recipe';
  qty: number;
  batch_deducted?: number;
  raw_deducted?: number;
  recipe_snapshot?: RecipeComponent[];
}

export interface TransactionItem {
  itemId: string;
  name: string;
  category: string;
  station: 'kitchen' | 'bar';
  stock_type: StockType;
  qty: number;
  original_price_snapshot?: number; // Normal channel price before promo
  promo_discount_pct?: number;
  promo_label?: string;
  sell_price_snapshot: number; // Final charged unit price
  hpp_snapshot: number; // Locked moving average / BOM / bundle HPP at checkout
  tax_mode_snapshot?: TaxMode;
  tax_rate_snapshot?: number;
  tax_amount_snapshot?: number;
  dpp_amount_snapshot?: number;
  modifiers: ItemModifiers;
  batch_deducted?: number;
  raw_deducted?: number;
  recipe_snapshot?: RecipeComponent[];
  bundle_deductions?: BundleDeductionSnapshot[];
}

export interface Transaction {
  id: string;
  orderNo: string;
  shiftId: string;
  channel: SalesChannel;
  tableOrQueue: string;
  cashierName: string;
  staffId?: string;
  staffName?: string;
  commissionRatePct?: number;
  commissionAmount?: number;
  visitorCount?: number;
  items: TransactionItem[];
  subtotal: number;
  discount: number;
  dppAmount?: number;
  taxName?: string;
  taxRatePct?: number;
  taxInclusive?: boolean;
  taxAmount?: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
  status: 'completed' | 'voided';
  voidReason?: string;
  voidedAt?: string;
  createdAt: string;
  synced: boolean;
}

export interface CashMovement {
  id: string;
  shiftId: string;
  type: 'in' | 'out';
  amount: number;
  category: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface FinanceEntry {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  note: string;
  includeInCashDrawer: boolean;
  linkedCashMovementId?: string;
  receiptImage?: string;
  staffName?: string;
  actor: string;
  createdAt: string;
}

export interface SupplierPurchase {
  id: string;
  supplierName: string;
  targetType: 'ingredient' | 'finished';
  targetId: string;
  targetName: string;
  unit: string; // Base stock unit
  qty: number; // Base qty added to stock
  inputUnit?: string; // Purchase unit (e.g., g, ml, kg, L, pack, dus)
  inputQty?: number; // Quantity entered in inputUnit
  conversionFactor?: number; // 1 inputUnit = conversionFactor base unit
  baseQtyAdded?: number; // Same as qty when converted
  oldUnitPrice?: number;
  unitPrice: number; // Price per base unit
  inputUnitPrice?: number; // Price per inputUnit
  totalCost: number;
  costMethod?: CostMethod;
  receiptImage?: string;
  staffName?: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string; // e.g., Kasir, Barista, Koki, Supervisor, Owner
  allowedRoutes: SidebarRoute[];
  commissionPct: number;
  active: boolean;
  accessCodeSalt?: string;
  accessCodeHash?: string;
  accessCodeUpdatedAt?: string;
  isDemoCode?: boolean;
  createdAt: string;
}

export interface ConsignmentRecord {
  id: string;
  consignorName: string;
  itemName: string;
  qtyInitial: number;
  qtySold: number;
  qtyReturned: number;
  unitCost: number; // Harga setor ke penitip
  sellPrice: number; // Harga jual di toko
  paymentMethod: ConsignmentPaymentMethod;
  paidAmount: number;
  status: 'active' | 'settled' | 'returned';
  receiptImage?: string;
  note: string;
  actor: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockLogEntry {
  id: string;
  targetType: 'ingredient' | 'finished' | 'recipe';
  targetId: string;
  targetName: string;
  unit: string;
  direction: 'in' | 'out' | 'opname';
  reason: 'restock' | 'production' | 'sale' | 'void' | 'opname';
  qtyChange: number; // Positive for in, negative for out
  balanceAfter: number;
  note: string;
  actor: string;
  createdAt: string;
}

export type ReimbursementMethod = 'tunai' | 'transfer' | 'potong_gaji' | 'lainnya';

export interface ShiftReimbursement {
  id: string;
  amount: number;
  method: ReimbursementMethod;
  note?: string;
  recordedAt: string;
  recordedBy: string;
}

export interface Shift {
  id: string;
  cashierName: string;
  openedAt: string;
  openingCash: number;
  closedAt?: string;
  expectedCash?: number;
  actualCash?: number;
  cashDiff?: number;
  diffReason?: string;
  diffApprovedByOwner?: boolean;
  needsReview?: boolean;
  reviewStatus?: 'OK' | 'SELISIH / PERLU REVIEW' | 'SUDAH DIREVIEW';
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  reimbursements?: ShiftReimbursement[];
  note?: string;
  status: 'open' | 'closed';
}

export interface AuditLog {
  id: string;
  action:
    | 'owner_login'
    | 'owner_lock'
    | 'session_auto_lock'
    | 'pin_failed'
    | 'pin_locked'
    | 'void_transaction'
    | 'shift_open'
    | 'shift_close'
    | 'shift_close_with_diff'
    | 'shift_diff_reviewed'
    | 'shift_reimbursement_recorded'
    | 'staff_login'
    | 'staff_logout'
    | 'staff_login_failed'
    | 'staff_code_updated'
    | 'create_item'
    | 'update_item'
    | 'delete_item'
    | 'update_price'
    | 'update_channel_price'
    | 'create_category'
    | 'update_category'
    | 'delete_category'
    | 'create_recipe'
    | 'update_recipe'
    | 'delete_recipe'
    | 'create_bundle'
    | 'update_bundle'
    | 'delete_bundle'
    | 'create_promo'
    | 'update_promo'
    | 'delete_promo'
    | 'produce_batch'
    | 'stock_opname'
    | 'supplier_purchase'
    | 'finance_entry'
    | 'update_min_stock'
    | 'restock_ingredient'
    | 'delete_ingredient'
    | 'restock_finished'
    | 'create_staff'
    | 'update_staff'
    | 'delete_staff'
    | 'consignment_entry'
    | 'consignment_settle'
    | 'printer_test'
    | 'change_pin'
    | 'update_settings'
    | 'sync_queue'
    | 'RESET_TRANSAKSI_DUMMY';
  actor: string;
  detail: string;
  createdAt: string;
}

export interface PrinterStationConfig {
  enabled: boolean;
  paperWidth: PaperWidth;
  method: PrintMethod;
  connected?: boolean;
  connectionLabel?: string;
  lastTestedAt?: string;
}

export interface OutletSettings {
  tenantId: string;
  outletName: string;
  outletAddress: string;
  outletPhone: string;
  receiptFooter: string;
  defaultPaperWidth: PaperWidth;
  cashierName: string;
  costMethod: CostMethod;
  ownerAutoLockMinutes: number; // 0 = nonaktif, 5 / 15 / 30 menit
  targetMarginPct: number; // Default 65%
  shiftDiffTolerance: number; // Toleransi selisih kas sebelum wajib PIN (default 0)
  logoDataUrl?: string;
  themeAccent: string;
  themeBg: string;
  taxEnabled: boolean;
  taxName: string;
  taxRatePct: number;
  taxInclusive: boolean;
  demoModeEnabled?: boolean;
  printers: Record<PrintStation, PrinterStationConfig>;
}

export interface OfflineQueueEntry {
  id: string;
  tenantId: string;
  collection: string;
  operation: 'create' | 'update' | 'delete';
  role: UserMode;
  docId: string;
  payload: unknown;
  createdAt: string;
  synced: boolean;
  retries: number;
}

export interface AppState {
  categories: CategoryRecord[];
  ingredients: Ingredient[];
  items: MenuItem[];
  promos: PromoRecord[];
  staff: StaffMember[];
  consignments: ConsignmentRecord[];
  heldBills: HeldBill[];
  transactions: Transaction[];
  cashMovements: CashMovement[];
  financeEntries: FinanceEntry[];
  supplierPurchases: SupplierPurchase[];
  stockLogs: StockLogEntry[];
  shifts: Shift[];
  auditLogs: AuditLog[];
  settings: OutletSettings;
  orderSequence: number;
}

export interface PinAuthState {
  salt: string;
  hash: string;
  failedAttempts: number;
  lockedUntil: number | null;
  lockCount: number;
}

export interface ThermalTicket {
  station: PrintStation;
  label: string;
  enabled: boolean;
  paperWidth: PaperWidth;
  method: PrintMethod;
  text: string;
  rawbtUrl: string;
  skipped: boolean;
  itemCount: number;
}
