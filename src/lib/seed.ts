import type {
  AppState,
  CategoryRecord,
  ConsignmentRecord,
  Ingredient,
  MenuItem,
  PromoRecord,
  StaffMember,
  StockLogEntry,
  SupplierPurchase,
  Transaction,
} from './types';
import { defaultChannelPricing, todayIsoDate } from './format';
import { DEMO_STAFF_CREDENTIALS } from './security';

const now = new Date();
const isoMinutesAgo = (mins: number) =>
  new Date(now.getTime() - mins * 60_000).toISOString();

const defaultCategories: CategoryRecord[] = [
  { id: 'cat_air', name: 'air', slug: 'air' },
  { id: 'cat_eskop', name: 'eskop', slug: 'eskop' },
  { id: 'cat_food', name: 'food', slug: 'food' },
  { id: 'cat_hot', name: 'hot', slug: 'hot' },
  { id: 'cat_ice', name: 'ice', slug: 'ice' },
];

const seedIngredients: Ingredient[] = [
  {
    id: 'ing_coffee',
    sku: 'BHN-01',
    name: 'Espresso Blend (House)',
    unit: 'g',
    stock: 420,
    min_stock: 500, // MERAH
    avg_cost_per_unit: 260,
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'ing_milk',
    sku: 'BHN-02',
    name: 'Susu UHT Full Cream',
    unit: 'ml',
    stock: 1850,
    min_stock: 1500, // KUNING
    avg_cost_per_unit: 19,
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'ing_aren',
    sku: 'BHN-03',
    name: 'Gula Aren Cair',
    unit: 'ml',
    stock: 920,
    min_stock: 400, // HIJAU
    avg_cost_per_unit: 45,
    updatedAt: isoMinutesAgo(240),
  },
  {
    id: 'ing_pandan',
    sku: 'BHN-04',
    name: 'Sirup Pandan',
    unit: 'ml',
    stock: 140,
    min_stock: 200, // MERAH
    avg_cost_per_unit: 78,
    updatedAt: isoMinutesAgo(300),
  },
  {
    id: 'ing_matcha',
    sku: 'BHN-05',
    name: 'Matcha Powder Ceremonial',
    unit: 'g',
    stock: 260,
    min_stock: 180, // KUNING
    avg_cost_per_unit: 380,
    updatedAt: isoMinutesAgo(300),
  },
  {
    id: 'ing_cup',
    sku: 'BHN-06',
    name: 'Cup 16oz + Lid',
    unit: 'pcs',
    stock: 148,
    min_stock: 60, // HIJAU
    avg_cost_per_unit: 950,
    updatedAt: isoMinutesAgo(360),
  },
  {
    id: 'ing_ice',
    sku: 'BHN-07',
    name: 'Es Batu Kristal',
    unit: 'g',
    stock: 7200,
    min_stock: 2000, // HIJAU
    avg_cost_per_unit: 3,
    updatedAt: isoMinutesAgo(120),
  },
  {
    id: 'ing_noodle',
    sku: 'BHN-08',
    name: 'Mie Telur Porsi',
    unit: 'pcs',
    stock: 0,
    min_stock: 10, // MERAH (Habis)
    avg_cost_per_unit: 2400,
    updatedAt: isoMinutesAgo(90),
  },
  {
    id: 'ing_chicken',
    sku: 'BHN-09',
    name: 'Ayam Fillet Marinasi',
    unit: 'g',
    stock: 2600,
    min_stock: 1200, // HIJAU
    avg_cost_per_unit: 58,
    updatedAt: isoMinutesAgo(200),
  },
  {
    id: 'ing_rice',
    sku: 'BHN-10',
    name: 'Beras Pulen',
    unit: 'g',
    stock: 1800,
    min_stock: 1500, // KUNING
    avg_cost_per_unit: 16,
    updatedAt: isoMinutesAgo(200),
  },
  {
    id: 'ing_lemon',
    sku: 'BHN-11',
    name: 'Ekstrak Lemon Segar',
    unit: 'ml',
    stock: 650,
    min_stock: 250, // HIJAU
    avg_cost_per_unit: 52,
    updatedAt: isoMinutesAgo(200),
  },
  {
    id: 'ing_tea',
    sku: 'BHN-12',
    name: 'Daun Teh Hitam',
    unit: 'g',
    stock: 480,
    min_stock: 150, // HIJAU
    avg_cost_per_unit: 90,
    updatedAt: isoMinutesAgo(200),
  },
];

const seedItems: MenuItem[] = [
  {
    id: 'item_air_600',
    sku: 'AIR-01',
    barcode: '899100100101',
    name: 'Air Mineral 600ml',
    category: 'air',
    stock_type: 'finished',
    station: 'bar',
    sell_price: 6000,
    channel_pricing: {
      grabfood: { mode: 'manual', markupPct: 20, manualPrice: 8000 },
      gofood: { mode: 'manual', markupPct: 20, manualPrice: 8000 },
      shopeefood: { mode: 'markup_pct', markupPct: 20, manualPrice: 0 },
    },
    stock: 28,
    min_stock: 12,
    avg_cost_per_unit: 2600,
    recipe: [],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'btl',
    updatedAt: isoMinutesAgo(240),
  },
  {
    id: 'item_sparkling',
    sku: 'AIR-02',
    barcode: '899100100102',
    name: 'Air Sparkling 330ml',
    category: 'air',
    stock_type: 'finished',
    station: 'bar',
    sell_price: 12000,
    channel_pricing: defaultChannelPricing(20),
    stock: 6,
    min_stock: 8,
    avg_cost_per_unit: 6200,
    recipe: [],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'klg',
    updatedAt: isoMinutesAgo(240),
  },
  {
    id: 'item_eskop_susu',
    sku: 'ESK-01',
    barcode: '899200100201',
    name: 'Es Kopi Susu Lab',
    category: 'eskop',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 18000,
    channel_pricing: {
      grabfood: { mode: 'markup_pct', markupPct: 22, manualPrice: 0 },
      gofood: { mode: 'manual', markupPct: 20, manualPrice: 22000 },
      shopeefood: { mode: 'markup_pct', markupPct: 20, manualPrice: 0 },
    },
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_coffee', qty: 18 },
      { ingredientId: 'ing_milk', qty: 120 },
      { ingredientId: 'ing_aren', qty: 25 },
      { ingredientId: 'ing_ice', qty: 130 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 4,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_eskop_pandan',
    sku: 'ESK-02',
    barcode: '899200100202',
    name: 'Es Kopi Pandan',
    category: 'eskop',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 22000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_coffee', qty: 18 },
      { ingredientId: 'ing_milk', qty: 130 },
      { ingredientId: 'ing_pandan', qty: 25 },
      { ingredientId: 'ing_ice', qty: 130 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_eskop_americano',
    sku: 'ESK-03',
    barcode: '899200100203',
    name: 'Es Americano',
    category: 'eskop',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 15000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_coffee', qty: 18 },
      { ingredientId: 'ing_ice', qty: 140 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_hot_latte',
    sku: 'HOT-01',
    barcode: '899300100301',
    name: 'Caffe Latte Hot',
    category: 'hot',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 20000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_coffee', qty: 18 },
      { ingredientId: 'ing_milk', qty: 160 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_hot_americano',
    sku: 'HOT-02',
    barcode: '899300100302',
    name: 'Americano Hot',
    category: 'hot',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 15000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_coffee', qty: 18 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_ice_matcha',
    sku: 'ICE-01',
    barcode: '899400100401',
    name: 'Matcha Latte Ice',
    category: 'ice',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 24000,
    channel_pricing: {
      grabfood: { mode: 'manual', markupPct: 20, manualPrice: 29000 },
      gofood: { mode: 'markup_pct', markupPct: 20, manualPrice: 0 },
      shopeefood: { mode: 'markup_pct', markupPct: 20, manualPrice: 0 },
    },
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_matcha', qty: 10 },
      { ingredientId: 'ing_milk', qty: 140 },
      { ingredientId: 'ing_aren', qty: 15 },
      { ingredientId: 'ing_ice', qty: 130 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_ice_lemontea',
    sku: 'ICE-02',
    barcode: '899400100402',
    name: 'Lemon Tea Ice',
    category: 'ice',
    stock_type: 'recipe',
    station: 'bar',
    sell_price: 14000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_tea', qty: 8 },
      { ingredientId: 'ing_lemon', qty: 25 },
      { ingredientId: 'ing_aren', qty: 15 },
      { ingredientId: 'ing_ice', qty: 140 },
      { ingredientId: 'ing_cup', qty: 1 },
    ],
    batch_stock: 0,
    has_drink_modifiers: true,
    unit: 'cup',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_food_ayam',
    sku: 'FOD-01',
    barcode: '899500100501',
    name: 'Nasi Ayam Crispy',
    category: 'food',
    stock_type: 'recipe',
    station: 'kitchen',
    sell_price: 28000,
    channel_pricing: {
      grabfood: { mode: 'markup_pct', markupPct: 25, manualPrice: 0 },
      gofood: { mode: 'markup_pct', markupPct: 25, manualPrice: 0 },
      shopeefood: { mode: 'manual', markupPct: 20, manualPrice: 34000 },
    },
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_chicken', qty: 130 },
      { ingredientId: 'ing_rice', qty: 150 },
    ],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'porsi',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_food_mie',
    sku: 'FOD-02',
    barcode: '899500100502',
    name: 'Mie Tek-Tek Lab',
    category: 'food',
    stock_type: 'recipe',
    station: 'kitchen',
    sell_price: 22000,
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [
      { ingredientId: 'ing_noodle', qty: 1 },
      { ingredientId: 'ing_chicken', qty: 40 },
    ],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'porsi',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_food_croissant',
    sku: 'FOD-03',
    barcode: '899500100503',
    name: 'Croissant Butter',
    category: 'food',
    stock_type: 'finished',
    station: 'kitchen',
    sell_price: 19000,
    channel_pricing: defaultChannelPricing(20),
    stock: 7,
    min_stock: 5,
    avg_cost_per_unit: 8800,
    recipe: [],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'pcs',
    updatedAt: isoMinutesAgo(180),
  },
  {
    id: 'item_food_risol',
    sku: 'FOD-04',
    barcode: '899500100504',
    name: 'Risol Mayo (Isi 3)',
    category: 'food',
    stock_type: 'finished',
    station: 'kitchen',
    sell_price: 15000,
    channel_pricing: defaultChannelPricing(20),
    stock: 3,
    min_stock: 5,
    avg_cost_per_unit: 6500,
    recipe: [],
    batch_stock: 0,
    has_drink_modifiers: false,
    unit: 'pack',
    updatedAt: isoMinutesAgo(180),
  },
  // Bundling Menu
  {
    id: 'item_bundle_pagi',
    sku: 'BND-01',
    barcode: '899600100601',
    name: 'Paket Kopi + Croissant',
    category: 'food',
    stock_type: 'bundle',
    station: 'kitchen',
    sell_price: 33000, // Normal 18k + 19k = 37k
    channel_pricing: defaultChannelPricing(20),
    stock: 0,
    min_stock: 0,
    avg_cost_per_unit: 0,
    recipe: [],
    batch_stock: 0,
    bundle_items: [
      { itemId: 'item_eskop_susu', qty: 1 },
      { itemId: 'item_food_croissant', qty: 1 },
    ],
    bundle_pricing_mode: 'fixed',
    bundle_discount_pct: 10,
    has_drink_modifiers: false,
    unit: 'paket',
    updatedAt: isoMinutesAgo(120),
  },
];

const today = todayIsoDate();
const nextMonthDate = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
})();

const seedPromos: PromoRecord[] = [
  {
    id: 'promo_seed_1',
    name: 'Promo Opening Es Kopi',
    code: 'KOPI10',
    discountPct: 10,
    targetItemId: 'item_eskop_susu',
    channels: ['offline'],
    startDate: today,
    endDate: nextMonthDate,
    active: true,
    createdAt: isoMinutesAgo(180),
  },
];

const seedPurchases: SupplierPurchase[] = [
  {
    id: 'pur_seed_1',
    supplierName: 'Roastery Nusantara',
    targetType: 'ingredient',
    targetId: 'ing_coffee',
    targetName: 'Espresso Blend (House)',
    unit: 'g',
    qty: 1000,
    oldUnitPrice: 245,
    unitPrice: 260,
    totalCost: 260000,
    staffName: 'Raka',
    note: 'Batch mingguan biji espresso',
    actor: 'Owner',
    createdAt: isoMinutesAgo(360),
  },
];

const defaultStaff: StaffMember[] = [
  {
    id: 'staff_raka',
    name: 'Raka',
    role: 'Kasir',
    allowedRoutes: ['pos', 'finance', 'shift', 'consignment'],
    commissionPct: 2,
    active: true,
    accessCodeSalt: DEMO_STAFF_CREDENTIALS.staff_raka.salt,
    accessCodeHash: DEMO_STAFF_CREDENTIALS.staff_raka.hash,
    isDemoCode: true,
    createdAt: isoMinutesAgo(1440),
  },
  {
    id: 'staff_dinda',
    name: 'Dinda',
    role: 'Barista',
    allowedRoutes: ['pos', 'mgmt_stock', 'mgmt_recipes'],
    commissionPct: 3,
    active: true,
    accessCodeSalt: DEMO_STAFF_CREDENTIALS.staff_dinda.salt,
    accessCodeHash: DEMO_STAFF_CREDENTIALS.staff_dinda.hash,
    isDemoCode: true,
    createdAt: isoMinutesAgo(1440),
  },
  {
    id: 'staff_bima',
    name: 'Bima',
    role: 'Koki',
    allowedRoutes: ['pos', 'mgmt_stock', 'mgmt_opname'],
    commissionPct: 2,
    active: true,
    accessCodeSalt: DEMO_STAFF_CREDENTIALS.staff_bima.salt,
    accessCodeHash: DEMO_STAFF_CREDENTIALS.staff_bima.hash,
    isDemoCode: true,
    createdAt: isoMinutesAgo(1440),
  },
  {
    id: 'staff_supervisor',
    name: 'Nadia',
    role: 'Supervisor',
    allowedRoutes: [
      'pos',
      'purchases',
      'consignment',
      'mgmt_items',
      'mgmt_categories',
      'mgmt_stock',
      'mgmt_opname',
      'mgmt_recipes',
      'mgmt_bundles',
      'mgmt_promos',
      'finance',
      'shift',
      'reports',
    ],
    commissionPct: 4,
    active: true,
    accessCodeSalt: DEMO_STAFF_CREDENTIALS.staff_supervisor.salt,
    accessCodeHash: DEMO_STAFF_CREDENTIALS.staff_supervisor.hash,
    isDemoCode: true,
    createdAt: isoMinutesAgo(1440),
  },
];

const seedConsignments: ConsignmentRecord[] = [
  {
    id: 'csg_seed_1',
    consignorName: 'Dapur Bu Sari',
    itemName: 'Soft Cookies Choco (Pack)',
    qtyInitial: 20,
    qtySold: 12,
    qtyReturned: 0,
    unitCost: 11000,
    sellPrice: 15000,
    paymentMethod: 'transfer',
    paidAmount: 132000,
    status: 'active',
    note: 'Titip mingguan etalase kasir',
    actor: 'Owner',
    createdAt: isoMinutesAgo(720),
    updatedAt: isoMinutesAgo(120),
  },
  {
    id: 'csg_seed_2',
    consignorName: 'Kue Mini Kemang',
    itemName: 'Brownies Bites Box',
    qtyInitial: 10,
    qtySold: 10,
    qtyReturned: 0,
    unitCost: 18000,
    sellPrice: 25000,
    paymentMethod: 'cash',
    paidAmount: 180000,
    status: 'settled',
    note: 'Sudah lunas setor tunai',
    actor: 'Raka',
    createdAt: isoMinutesAgo(2880),
    updatedAt: isoMinutesAgo(1440),
  },
];

const seedStockLogs: StockLogEntry[] = [
  {
    id: 'sl_seed_1',
    targetType: 'ingredient',
    targetId: 'ing_coffee',
    targetName: 'Espresso Blend (House)',
    unit: 'g',
    direction: 'in',
    reason: 'restock',
    qtyChange: 1000,
    balanceAfter: 1000,
    note: 'Pembelian Roastery Nusantara',
    actor: 'Owner',
    createdAt: isoMinutesAgo(360),
  },
];

const shiftId = 'shift_initial_01';

const seedTransactions: Transaction[] = [
  {
    id: 'tx_seed_1',
    orderNo: 'TIL-SEED-001',
    shiftId,
    channel: 'offline',
    tableOrQueue: 'Meja 02',
    cashierName: 'Raka',
    staffId: 'staff_raka',
    staffName: 'Raka',
    commissionRatePct: 2,
    commissionAmount: 1208,
    visitorCount: 2,
    items: [
      {
        itemId: 'item_eskop_susu',
        name: 'Es Kopi Susu Lab',
        category: 'eskop',
        station: 'bar',
        stock_type: 'recipe',
        qty: 2,
        original_price_snapshot: 18000,
        promo_discount_pct: 10,
        promo_label: 'KOPI10',
        sell_price_snapshot: 16200,
        hpp_snapshot: 9425,
        modifiers: { size: 'Reg', ice: 'Normal', sugar: 'Less' },
        raw_deducted: 2,
        recipe_snapshot: [
          { ingredientId: 'ing_coffee', qty: 18 },
          { ingredientId: 'ing_milk', qty: 120 },
          { ingredientId: 'ing_aren', qty: 25 },
          { ingredientId: 'ing_ice', qty: 130 },
          { ingredientId: 'ing_cup', qty: 1 },
        ],
      },
      {
        itemId: 'item_food_ayam',
        name: 'Nasi Ayam Crispy',
        category: 'food',
        station: 'kitchen',
        stock_type: 'recipe',
        qty: 1,
        original_price_snapshot: 28000,
        sell_price_snapshot: 28000,
        hpp_snapshot: 9940,
        modifiers: { note: 'Sambal pisah' },
        raw_deducted: 1,
        recipe_snapshot: [
          { ingredientId: 'ing_chicken', qty: 130 },
          { ingredientId: 'ing_rice', qty: 150 },
        ],
      },
    ],
    subtotal: 60400,
    discount: 0,
    dppAmount: 60400,
    taxName: 'PB1',
    taxRatePct: 10,
    taxInclusive: false,
    taxAmount: 6040,
    total: 66440,
    paymentMethod: 'cash',
    amountPaid: 100000,
    change: 33560,
    status: 'completed',
    createdAt: isoMinutesAgo(95),
    synced: true,
  },
  {
    id: 'tx_seed_2',
    orderNo: 'TIL-SEED-002',
    shiftId,
    channel: 'grabfood',
    tableOrQueue: 'GF-882',
    cashierName: 'Raka',
    staffId: 'staff_dinda',
    staffName: 'Dinda',
    commissionRatePct: 3,
    commissionAmount: 1554,
    visitorCount: 1,
    items: [
      {
        itemId: 'item_ice_matcha',
        name: 'Matcha Latte Ice',
        category: 'ice',
        station: 'bar',
        stock_type: 'recipe',
        qty: 1,
        original_price_snapshot: 29000,
        sell_price_snapshot: 29000,
        hpp_snapshot: 8475,
        modifiers: { size: 'Reg', ice: 'Less', sugar: 'Less' },
        raw_deducted: 1,
        recipe_snapshot: [
          { ingredientId: 'ing_matcha', qty: 10 },
          { ingredientId: 'ing_milk', qty: 140 },
          { ingredientId: 'ing_aren', qty: 15 },
          { ingredientId: 'ing_ice', qty: 130 },
          { ingredientId: 'ing_cup', qty: 1 },
        ],
      },
      {
        itemId: 'item_food_croissant',
        name: 'Croissant Butter',
        category: 'food',
        station: 'kitchen',
        stock_type: 'finished',
        qty: 1,
        original_price_snapshot: 22800,
        sell_price_snapshot: 22800,
        hpp_snapshot: 8800,
        modifiers: { note: 'Hangatkan' },
      },
    ],
    subtotal: 51800,
    discount: 0,
    dppAmount: 51800,
    taxName: 'PB1',
    taxRatePct: 10,
    taxInclusive: false,
    taxAmount: 5180,
    total: 56980,
    paymentMethod: 'qris',
    amountPaid: 56980,
    change: 0,
    status: 'completed',
    createdAt: isoMinutesAgo(48),
    synced: true,
  },
];

export function normalizeLoadedState(saved: AppState): AppState {
  const defaultWidth = saved.settings?.defaultPaperWidth || '58mm';
  return {
    ...saved,
    categories:
      Array.isArray(saved.categories) && saved.categories.length > 0
        ? saved.categories
        : defaultCategories,
    promos: Array.isArray(saved.promos) ? saved.promos : [],
    staff: (Array.isArray(saved.staff) && saved.staff.length > 0 ? saved.staff : defaultStaff).map(
      (member) => {
        const demoEnabled = saved.settings?.demoModeEnabled !== false;
        const demoCred = DEMO_STAFF_CREDENTIALS[member.id];
        if (demoEnabled && demoCred && !member.accessCodeSalt && !member.accessCodeHash) {
          return {
            ...member,
            accessCodeSalt: demoCred.salt,
            accessCodeHash: demoCred.hash,
            isDemoCode: true,
          };
        }
        return member;
      }
    ),
    consignments: Array.isArray(saved.consignments)
      ? saved.consignments
      : seedConsignments,
    financeEntries: Array.isArray(saved.financeEntries) ? saved.financeEntries : [],
    supplierPurchases: Array.isArray(saved.supplierPurchases)
      ? saved.supplierPurchases
      : [],
    stockLogs: Array.isArray(saved.stockLogs) ? saved.stockLogs : [],
    ingredients: saved.ingredients.map((ing) => ({
      ...ing,
      latest_cost_per_unit:
        typeof ing.latest_cost_per_unit === 'number'
          ? ing.latest_cost_per_unit
          : ing.avg_cost_per_unit,
      prev_cost_per_unit:
        typeof ing.prev_cost_per_unit === 'number'
          ? ing.prev_cost_per_unit
          : ing.avg_cost_per_unit,
    })),
    items: saved.items.map((item) => ({
      ...item,
      channel_pricing: item.channel_pricing || defaultChannelPricing(20),
      batch_stock: typeof item.batch_stock === 'number' ? item.batch_stock : 0,
      bundle_items: item.bundle_items || [],
      latest_cost_per_unit:
        typeof item.latest_cost_per_unit === 'number'
          ? item.latest_cost_per_unit
          : item.avg_cost_per_unit,
      prev_cost_per_unit:
        typeof item.prev_cost_per_unit === 'number'
          ? item.prev_cost_per_unit
          : item.avg_cost_per_unit,
      taxMode: item.taxMode,
    })),
    shifts: (saved.shifts || []).map((sh) => ({
      ...sh,
      needsReview:
        typeof sh.needsReview === 'boolean'
          ? sh.needsReview
          : Boolean(sh.status === 'closed' && (sh.cashDiff || 0) !== 0 && !sh.diffApprovedByOwner && !sh.reviewedAt),
      reviewStatus:
        sh.reviewStatus ||
        (sh.status === 'closed'
          ? (sh.cashDiff || 0) === 0
            ? 'OK'
            : sh.diffApprovedByOwner || sh.reviewedAt
              ? 'SUDAH DIREVIEW'
              : 'SELISIH / PERLU REVIEW'
          : undefined),
    })),
    heldBills: saved.heldBills.map((bill) => ({
      ...bill,
      channel: bill.channel || 'offline',
    })),
    transactions: saved.transactions.map((tx) => ({
      ...tx,
      channel: tx.channel || 'offline',
    })),
    settings: {
      ...saved.settings,
      costMethod: saved.settings.costMethod || 'latest',
      themeAccent: saved.settings.themeAccent || '#1B4332',
      themeBg: saved.settings.themeBg || '#F6F7F5',
      taxEnabled:
        typeof saved.settings.taxEnabled === 'boolean' ? saved.settings.taxEnabled : true,
      taxName: saved.settings.taxName || 'PB1',
      taxRatePct:
        typeof saved.settings.taxRatePct === 'number' ? saved.settings.taxRatePct : 10,
      taxInclusive: Boolean(saved.settings.taxInclusive),
      ownerAutoLockMinutes:
        typeof saved.settings.ownerAutoLockMinutes === 'number'
          ? saved.settings.ownerAutoLockMinutes
          : 15,
      targetMarginPct:
        typeof saved.settings.targetMarginPct === 'number' &&
        saved.settings.targetMarginPct > 0
          ? saved.settings.targetMarginPct
          : 65,
      shiftDiffTolerance:
        typeof saved.settings.shiftDiffTolerance === 'number'
          ? saved.settings.shiftDiffTolerance
          : 0,
      demoModeEnabled:
        typeof saved.settings.demoModeEnabled === 'boolean'
          ? saved.settings.demoModeEnabled
          : true,
      printers: saved.settings.printers || {
        customer: {
          enabled: true,
          paperWidth: defaultWidth,
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Kasir · Bluetooth RawBT',
        },
        kitchen: {
          enabled: true,
          paperWidth: defaultWidth,
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Dapur · Bluetooth RawBT',
        },
        bar: {
          enabled: true,
          paperWidth: defaultWidth,
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Bar · Bluetooth RawBT',
        },
      },
    },
  };
}

export function createInitialState(): AppState {
  return {
    categories: defaultCategories,
    ingredients: seedIngredients.map((i) => ({
      ...i,
      prev_cost_per_unit: i.id === 'ing_coffee' ? 245 : i.avg_cost_per_unit,
      latest_cost_per_unit: i.avg_cost_per_unit,
    })),
    items: seedItems.map((i) => ({
      ...i,
      prev_cost_per_unit: i.avg_cost_per_unit,
      latest_cost_per_unit: i.avg_cost_per_unit,
    })),
    promos: seedPromos,
    staff: defaultStaff,
    consignments: seedConsignments,
    heldBills: [
      {
        id: 'hold_seed_1',
        label: 'Meja 05',
        channel: 'offline',
        items: [
          {
            cartKey: 'item_eskop_susu|Reg|Normal|Normal|',
            itemId: 'item_eskop_susu',
            name: 'Es Kopi Susu Lab',
            category: 'eskop',
            station: 'bar',
            stock_type: 'recipe',
            qty: 1,
            original_price: 18000,
            sell_price: 16200,
            promo_discount_pct: 10,
            promo_label: 'KOPI10',
            modifiers: { size: 'Reg', ice: 'Normal', sugar: 'Normal' },
          },
          {
            cartKey: 'item_air_600||||',
            itemId: 'item_air_600',
            name: 'Air Mineral 600ml',
            category: 'air',
            station: 'bar',
            stock_type: 'finished',
            qty: 2,
            original_price: 6000,
            sell_price: 6000,
            modifiers: {},
          },
        ],
        discount: 0,
        note: 'Menunggu tambahan makanan',
        createdAt: isoMinutesAgo(18),
        createdBy: 'Raka',
      },
    ],
    transactions: seedTransactions,
    cashMovements: [
      {
        id: 'cm_seed_1',
        shiftId,
        type: 'out',
        amount: 25000,
        category: 'Belanja Darurat',
        note: 'Beli es batu cadangan',
        actor: 'Raka',
        createdAt: isoMinutesAgo(62),
      },
    ],
    financeEntries: [
      {
        id: 'fin_seed_1',
        type: 'expense',
        amount: 25000,
        category: 'Belanja Darurat',
        note: 'Beli es batu cadangan',
        includeInCashDrawer: true,
        linkedCashMovementId: 'cm_seed_1',
        actor: 'Raka',
        createdAt: isoMinutesAgo(62),
      },
    ],
    supplierPurchases: seedPurchases,
    stockLogs: seedStockLogs,
    shifts: [
      {
        id: shiftId,
        cashierName: 'Raka',
        openedAt: isoMinutesAgo(180),
        openingCash: 300000,
        status: 'open',
      },
    ],
    auditLogs: [
      {
        id: 'log_seed_1',
        action: 'shift_open',
        actor: 'Raka',
        detail: 'Buka shift awal dengan modal Rp 300.000',
        createdAt: isoMinutesAgo(180),
      },
    ],
    settings: {
      tenantId: 'take-it-lab-main',
      outletName: 'Take It Lab',
      outletAddress: 'Jl. Kemang Timur No. 18, Jakarta',
      outletPhone: '0812-0000-4820',
      receiptFooter: 'Terima kasih telah berkunjung ke Take It Lab.',
      defaultPaperWidth: '58mm',
      cashierName: 'Raka',
      costMethod: 'latest',
      ownerAutoLockMinutes: 15,
      targetMarginPct: 65,
      shiftDiffTolerance: 0,
      themeAccent: '#1B4332',
      themeBg: '#F6F7F5',
      taxEnabled: true,
      taxName: 'PB1',
      taxRatePct: 10,
      taxInclusive: false,
      demoModeEnabled: true,
      printers: {
        customer: {
          enabled: true,
          paperWidth: '58mm',
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Kasir · Bluetooth RawBT',
        },
        kitchen: {
          enabled: true,
          paperWidth: '58mm',
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Dapur · Bluetooth RawBT',
        },
        bar: {
          enabled: true,
          paperWidth: '58mm',
          method: 'rawbt',
          connected: true,
          connectionLabel: 'Printer Bar · Bluetooth RawBT',
        },
      },
    },
    orderSequence: 3,
  };
}
