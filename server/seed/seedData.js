const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const connectDB = require('../config/db');
const { User } = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const { Product, computeStockStatus } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { PurchaseOrder } = require('../models/PurchaseOrder');
const { Notification } = require('../models/Notification');
const Settings = require('../models/Settings');

function daysAgo(n, hour = 11) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, Math.floor(Math.random() * 50), 0, 0);
  return d;
}

async function seed() {
  await connectDB();
  console.log('Clearing existing StockFlow collections...');

  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    StockMovement.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    Notification.deleteMany({}),
    Settings.deleteMany({}),
  ]);

  // 1. Business Settings
  await Settings.create({
    singletonKey: 'default',
    businessName: 'BharatMart Retail & Traders',
    businessLogo: '',
    currency: 'INR',
    currencySymbol: '₹',
    timezone: 'Asia/Kolkata',
    defaultLowStockThreshold: 10,
    notificationPreferences: {
      lowStockAlerts: true,
      outOfStockAlerts: true,
      poReminders: true,
      adjustmentAlerts: true,
    },
  });

  // 2. Demo Users
  const users = await User.create([
    {
      name: 'Aarav Sharma',
      email: 'admin@stockflow.in',
      password: 'Password@123',
      role: 'Admin',
      phone: '+91 98201 11223',
      lastLoginAt: new Date(),
    },
    {
      name: 'Priya Nair',
      email: 'manager@stockflow.in',
      password: 'Password@123',
      role: 'Manager',
      phone: '+91 98450 22334',
      lastLoginAt: daysAgo(1),
    },
    {
      name: 'Rohan Verma',
      email: 'staff@stockflow.in',
      password: 'Password@123',
      role: 'Staff',
      phone: '+91 98111 44556',
      lastLoginAt: daysAgo(2),
    },
  ]);

  const [adminUser, managerUser, staffUser] = users;

  // 3. Categories (7)
  const categoriesData = [
    { name: 'Grocery', description: 'Staples, grains, pulses, cooking oils, and spices', color: '#10B981' },
    { name: 'Electronics', description: 'Mobile accessories, cables, bulbs, and batteries', color: '#2563EB' },
    { name: 'Stationery', description: 'Notebooks, pens, office supplies, and packaging', color: '#8B5CF6' },
    { name: 'Personal Care', description: 'Soaps, shampoos, oral care, and grooming essentials', color: '#EC4899' },
    { name: 'Household', description: 'Detergents, cleaners, kitchenware, and utilities', color: '#F59E0B' },
    { name: 'Snacks & Beverages', description: 'Tea, coffee, biscuits, juices, and ready snacks', color: '#06B6D4' },
    { name: 'Clothing', description: 'Everyday apparel, socks, handkerchiefs, and basics', color: '#6366F1' },
  ];
  const categories = await Category.create(categoriesData);
  const catMap = Object.fromEntries(categories.map((c) => [c.name, c._id]));

  // 4. Suppliers (6)
  const suppliers = await Supplier.create([
    {
      name: 'Rajeshwari Agro Wholesale',
      companyName: 'Rajeshwari Agro Foods Pvt. Ltd.',
      contactPerson: 'Vikram Patel',
      email: 'orders@rajeshwariagro.in',
      phone: '+91 98250 77881',
      address: 'APMC Market Yard, Navi Mumbai, Maharashtra 400703',
      notes: 'Primary supplier for grains, oils, and dry grocery staples. Net 15 payment.',
    },
    {
      name: 'VoltEdge Distribution',
      companyName: 'VoltEdge Electronics & Accessories LLP',
      contactPerson: 'Sandeep Kulkarni',
      email: 'sales@voltedgedist.in',
      phone: '+91 99001 55442',
      address: 'SP Road, Bengaluru, Karnataka 560002',
      notes: 'Same-day dispatch on cables, LED bulbs, and power banks.',
    },
    {
      name: 'Kagaz & Co. Stationers',
      companyName: 'Kagaz Paper & Office Mart',
      contactPerson: 'Meera Joshi',
      email: 'b2b@kagazmart.in',
      phone: '+91 98104 33229',
      address: 'Chawri Bazar, New Delhi 110006',
      notes: 'Bulk discounts on cartons of A4 paper and gel pens.',
    },
    {
      name: 'Swachh & Care Agencies',
      companyName: 'Swachh FMCG Distributors',
      contactPerson: 'Ananya Deshmukh',
      email: 'supply@swachhfmcg.in',
      phone: '+91 97654 88990',
      address: 'MIDC Bhosari, Pune, Maharashtra 411026',
      notes: 'FMCG personal care and household cleaning distributor.',
    },
    {
      name: 'Deccan Brew & Snacks',
      companyName: 'Deccan Beverage Supply Co.',
      contactPerson: 'Karthik Reddy',
      email: 'dispatch@deccanbrew.in',
      phone: '+91 98490 66112',
      address: 'Sanath Nagar, Hyderabad, Telangana 500018',
      notes: 'Weekly route delivery every Tuesday & Friday.',
    },
    {
      name: 'Tirupur Basics Looms',
      companyName: 'Tirupur Cotton & Basics Pvt. Ltd.',
      contactPerson: 'Murugan S.',
      email: 'wholesale@tirupurlooms.in',
      phone: '+91 94431 22009',
      address: 'Avinashi Road, Tirupur, Tamil Nadu 641602',
      notes: 'Cotton apparel basics, socks, and innerwear.',
    },
  ]);
  const supMap = Object.fromEntries(suppliers.map((s) => [s.name, s._id]));

  // 5. Products (32 realistic Indian small-business SKUs)
  const productsInput = [
    // Grocery (7)
    {
      name: 'India Gate Basmati Rice 5kg',
      sku: 'GRC-RICE-001',
      description: 'Aged long-grain basmati rice retail pack (5 kg).',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 42,
      minStockLevel: 15,
      maxStockLevel: 60,
      unit: 'pack',
      costPrice: 465,
      sellingPrice: 560,
      barcode: '8901234001011',
    },
    {
      name: 'Fortune Sunlite Sunflower Oil 1L',
      sku: 'GRC-OIL-002',
      description: 'Refined sunflower cooking oil 1 litre pouch.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 8,
      minStockLevel: 20,
      maxStockLevel: 60,
      unit: 'litre',
      costPrice: 122,
      sellingPrice: 145,
      barcode: '8901234001028',
    },
    {
      name: 'Aashirvaad Whole Wheat Atta 10kg',
      sku: 'GRC-ATTA-003',
      description: 'Chakki fresh whole wheat flour 10 kg bag.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 26,
      minStockLevel: 12,
      maxStockLevel: 45,
      unit: 'pack',
      costPrice: 385,
      sellingPrice: 445,
      barcode: '8901234001035',
    },
    {
      name: 'Tata Sampann Toor Dal 1kg',
      sku: 'GRC-DAL-004',
      description: 'Unpolished yellow pigeon peas 1 kg pouch.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 0,
      minStockLevel: 15,
      maxStockLevel: 40,
      unit: 'kg',
      costPrice: 148,
      sellingPrice: 182,
      barcode: '8901234001042',
    },
    {
      name: 'Tata Iodized Salt 1kg',
      sku: 'GRC-SALT-005',
      description: 'Vacuum evaporated iodized crystal salt.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 85,
      minStockLevel: 25,
      maxStockLevel: 100,
      unit: 'kg',
      costPrice: 21,
      sellingPrice: 28,
      barcode: '8901234001059',
    },
    {
      name: 'MDH Garam Masala 100g',
      sku: 'GRC-SPIC-006',
      description: 'Blended aromatic Indian spice mix.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 11,
      minStockLevel: 15,
      maxStockLevel: 50,
      unit: 'box',
      costPrice: 68,
      sellingPrice: 88,
      barcode: '8901234001066',
    },
    {
      name: 'Amul Pure Cow Ghee 500ml',
      sku: 'GRC-GHEE-007',
      description: 'Clarified butter tin pack 500 ml.',
      category: catMap['Grocery'],
      supplier: supMap['Rajeshwari Agro Wholesale'],
      currentStock: 19,
      minStockLevel: 10,
      maxStockLevel: 35,
      unit: 'bottle',
      costPrice: 285,
      sellingPrice: 330,
      barcode: '8901234001073',
    },

    // Electronics (5)
    {
      name: 'Philips 9W LED Bulb Cool Day Light',
      sku: 'ELC-BULB-008',
      description: 'B22 base energy-saving 9W LED bulb.',
      category: catMap['Electronics'],
      supplier: supMap['VoltEdge Distribution'],
      currentStock: 64,
      minStockLevel: 20,
      maxStockLevel: 80,
      unit: 'piece',
      costPrice: 65,
      sellingPrice: 99,
      barcode: '8902234002018',
    },
    {
      name: 'boAt Type-C Braided Cable 1.5m',
      sku: 'ELC-CABL-009',
      description: 'Fast charging USB-A to Type-C 3A cable.',
      category: catMap['Electronics'],
      supplier: supMap['VoltEdge Distribution'],
      currentStock: 4,
      minStockLevel: 12,
      maxStockLevel: 36,
      unit: 'piece',
      costPrice: 140,
      sellingPrice: 249,
      barcode: '8902234002025',
    },
    {
      name: 'Duracell AA Alkaline Batteries (Pack of 4)',
      sku: 'ELC-BATT-010',
      description: 'Long-lasting AA alkaline cells blister pack.',
      category: catMap['Electronics'],
      supplier: supMap['VoltEdge Distribution'],
      currentStock: 38,
      minStockLevel: 15,
      maxStockLevel: 60,
      unit: 'pack',
      costPrice: 115,
      sellingPrice: 165,
      barcode: '8902234002032',
    },
    {
      name: 'Syska 4-Socket Extension Board 2m',
      sku: 'ELC-EXTN-011',
      description: 'Surge-protected 4-socket power strip with master switch.',
      category: catMap['Electronics'],
      supplier: supMap['VoltEdge Distribution'],
      currentStock: 0,
      minStockLevel: 8,
      maxStockLevel: 24,
      unit: 'piece',
      costPrice: 290,
      sellingPrice: 425,
      barcode: '8902234002049',
    },
    {
      name: 'MI 10000mAh Power Bank',
      sku: 'ELC-PWRB-012',
      description: 'Dual output 18W fast charge lithium polymer power bank.',
      category: catMap['Electronics'],
      supplier: supMap['VoltEdge Distribution'],
      currentStock: 14,
      minStockLevel: 6,
      maxStockLevel: 20,
      unit: 'piece',
      costPrice: 920,
      sellingPrice: 1299,
      barcode: '8902234002056',
    },

    // Stationery (5)
    {
      name: 'Classmate Long Notebook 172 Pages',
      sku: 'STN-NOTE-013',
      description: 'Single-line ruled softcover notebook.',
      category: catMap['Stationery'],
      supplier: supMap['Kagaz & Co. Stationers'],
      currentStock: 92,
      minStockLevel: 30,
      maxStockLevel: 150,
      unit: 'piece',
      costPrice: 36,
      sellingPrice: 55,
      barcode: '8903234003015',
    },
    {
      name: 'Reynolds Trimax Blue Gel Pen (Box of 10)',
      sku: 'STN-PEN-014',
      description: 'Smooth liquid-ink roller gel pens.',
      category: catMap['Stationery'],
      supplier: supMap['Kagaz & Co. Stationers'],
      currentStock: 9,
      minStockLevel: 10,
      maxStockLevel: 30,
      unit: 'box',
      costPrice: 380,
      sellingPrice: 480,
      barcode: '8903234003022',
    },
    {
      name: 'JK Copier A4 Paper 75 GSM (500 Sheets)',
      sku: 'STN-PAPR-015',
      description: 'Bright white A4 multipurpose printing ream.',
      category: catMap['Stationery'],
      supplier: supMap['Kagaz & Co. Stationers'],
      currentStock: 28,
      minStockLevel: 12,
      maxStockLevel: 50,
      unit: 'pack',
      costPrice: 235,
      sellingPrice: 310,
      barcode: '8903234003039',
    },
    {
      name: '3M Scotch Packing Tape 48mm',
      sku: 'STN-TAPE-016',
      description: 'Heavy-duty clear BOPP carton sealing tape 65m.',
      category: catMap['Stationery'],
      supplier: supMap['Kagaz & Co. Stationers'],
      currentStock: 5,
      minStockLevel: 15,
      maxStockLevel: 45,
      unit: 'piece',
      costPrice: 42,
      sellingPrice: 65,
      barcode: '8903234003046',
    },
    {
      name: 'Kangaro No.10 Stapler + Pins Combo',
      sku: 'STN-STPL-017',
      description: 'Compact metal office stapler with 1000 pins.',
      category: catMap['Stationery'],
      supplier: supMap['Kagaz & Co. Stationers'],
      currentStock: 22,
      minStockLevel: 8,
      maxStockLevel: 30,
      unit: 'piece',
      costPrice: 64,
      sellingPrice: 95,
      barcode: '8903234003053',
    },

    // Personal Care (5)
    {
      name: 'Dove Cream Beauty Bathing Bar (Pack of 4)',
      sku: 'PRC-SOAP-018',
      description: 'Moisturizing bathing bar 4 x 100g value pack.',
      category: catMap['Personal Care'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 34,
      minStockLevel: 12,
      maxStockLevel: 48,
      unit: 'pack',
      costPrice: 195,
      sellingPrice: 255,
      barcode: '8904234004012',
    },
    {
      name: 'Colgate Strong Teeth Toothpaste 200g',
      sku: 'PRC-PAST-019',
      description: 'Anticavity calcium boost family pack toothpaste.',
      category: catMap['Personal Care'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 47,
      minStockLevel: 15,
      maxStockLevel: 60,
      unit: 'piece',
      costPrice: 92,
      sellingPrice: 120,
      barcode: '8904234004029',
    },
    {
      name: 'Head & Shoulders Cool Menthol 340ml',
      sku: 'PRC-SHMP-020',
      description: 'Anti-dandruff menthol shampoo pump bottle.',
      category: catMap['Personal Care'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 0,
      minStockLevel: 10,
      maxStockLevel: 30,
      unit: 'bottle',
      costPrice: 245,
      sellingPrice: 325,
      barcode: '8904234004036',
    },
    {
      name: 'Dettol Original Handwash Refill 750ml',
      sku: 'PRC-HNDW-021',
      description: 'Germ protection liquid handwash refill pouch.',
      category: catMap['Personal Care'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 16,
      minStockLevel: 10,
      maxStockLevel: 36,
      unit: 'pack',
      costPrice: 112,
      sellingPrice: 149,
      barcode: '8904234004043',
    },
    {
      name: 'Parachute Pure Coconut Oil 500ml',
      sku: 'PRC-HAIR-022',
      description: '100% pure edible-grade coconut hair oil.',
      category: catMap['Personal Care'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 29,
      minStockLevel: 12,
      maxStockLevel: 40,
      unit: 'bottle',
      costPrice: 165,
      sellingPrice: 210,
      barcode: '8904234004050',
    },

    // Household (4)
    {
      name: 'Surf Excel Easy Wash Detergent 2kg',
      sku: 'HSH-DETG-023',
      description: 'Stain removal washing powder 2 kg pack.',
      category: catMap['Household'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 24,
      minStockLevel: 10,
      maxStockLevel: 40,
      unit: 'pack',
      costPrice: 215,
      sellingPrice: 270,
      barcode: '8905234005019',
    },
    {
      name: 'Lizol Citrus Surface Disinfectant 1L',
      sku: 'HSH-CLNR-024',
      description: 'Floor and surface cleaner 99.9% germ kill.',
      category: catMap['Household'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 7,
      minStockLevel: 12,
      maxStockLevel: 36,
      unit: 'bottle',
      costPrice: 158,
      sellingPrice: 205,
      barcode: '8905234005026',
    },
    {
      name: 'Vim Dishwash Gel Lemon 750ml',
      sku: 'HSH-DISH-025',
      description: 'Concentrated lemon power dishwashing liquid.',
      category: catMap['Household'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 31,
      minStockLevel: 12,
      maxStockLevel: 45,
      unit: 'bottle',
      costPrice: 132,
      sellingPrice: 175,
      barcode: '8905234005033',
    },
    {
      name: 'Scotch-Brite Scrub Pad (Pack of 3)',
      sku: 'HSH-SCRB-026',
      description: 'Heavy-duty utensil scrubber sponge pads.',
      category: catMap['Household'],
      supplier: supMap['Swachh & Care Agencies'],
      currentStock: 44,
      minStockLevel: 15,
      maxStockLevel: 60,
      unit: 'pack',
      costPrice: 38,
      sellingPrice: 55,
      barcode: '8905234005040',
    },

    // Snacks & Beverages (4)
    {
      name: 'Tata Tea Gold 500g',
      sku: 'SNK-TEA-027',
      description: 'Assam CTC and long leaf rich aroma tea.',
      category: catMap['Snacks & Beverages'],
      supplier: supMap['Deccan Brew & Snacks'],
      currentStock: 35,
      minStockLevel: 12,
      maxStockLevel: 48,
      unit: 'pack',
      costPrice: 230,
      sellingPrice: 285,
      barcode: '8906234006016',
    },
    {
      name: 'Nescafe Classic Instant Coffee 100g',
      sku: 'SNK-COFF-028',
      description: 'Pure soluble instant coffee glass jar.',
      category: catMap['Snacks & Beverages'],
      supplier: supMap['Deccan Brew & Snacks'],
      currentStock: 3,
      minStockLevel: 10,
      maxStockLevel: 30,
      unit: 'bottle',
      costPrice: 275,
      sellingPrice: 345,
      barcode: '8906234006023',
    },
    {
      name: 'Britannia Good Day Cashew (Carton of 12)',
      sku: 'SNK-BISC-029',
      description: 'Butter cashew cookies retail display box.',
      category: catMap['Snacks & Beverages'],
      supplier: supMap['Deccan Brew & Snacks'],
      currentStock: 18,
      minStockLevel: 8,
      maxStockLevel: 30,
      unit: 'box',
      costPrice: 190,
      sellingPrice: 240,
      barcode: '8906234006030',
    },
    {
      name: 'Real Fruit Power Mixed Fruit 1L',
      sku: 'SNK-JUIC-030',
      description: 'Tetra Pak mixed fruit beverage 1 litre.',
      category: catMap['Snacks & Beverages'],
      supplier: supMap['Deccan Brew & Snacks'],
      currentStock: 0,
      minStockLevel: 12,
      maxStockLevel: 36,
      unit: 'litre',
      costPrice: 88,
      sellingPrice: 120,
      barcode: '8906234006047',
    },

    // Clothing (2)
    {
      name: 'Men Combed Cotton Ankle Socks (Dozen)',
      sku: 'CLH-SOCK-031',
      description: 'Breathable assorted cotton ankle socks (12 pairs).',
      category: catMap['Clothing'],
      supplier: supMap['Tirupur Basics Looms'],
      currentStock: 21,
      minStockLevel: 8,
      maxStockLevel: 30,
      unit: 'dozen',
      costPrice: 480,
      sellingPrice: 720,
      barcode: '8907234007013',
    },
    {
      name: 'Pure Cotton Round-Neck Tee (L)',
      sku: 'CLH-TSHT-032',
      description: '180 GSM bio-washed cotton casual t-shirt.',
      category: catMap['Clothing'],
      supplier: supMap['Tirupur Basics Looms'],
      currentStock: 15,
      minStockLevel: 10,
      maxStockLevel: 40,
      unit: 'piece',
      costPrice: 185,
      sellingPrice: 299,
      barcode: '8907234007020',
    },
  ];

  const createdProducts = [];
  for (const item of productsInput) {
    const prod = await Product.create({
      ...item,
      stockStatus: computeStockStatus(item.currentStock, item.minStockLevel),
      createdAt: daysAgo(Math.floor(Math.random() * 25) + 5),
    });
    createdProducts.push(prod);
  }

  const prodBySku = Object.fromEntries(createdProducts.map((p) => [p.sku, p]));

  // 6. Historical Stock Movements over the past 28 days
  const movementSeeds = [
    { sku: 'GRC-RICE-001', type: 'Stock In', qty: 30, prev: 12, next: 42, reason: 'Monthly grain restock', ref: 'GRN-1001', days: 24, user: adminUser._id },
    { sku: 'ELC-BULB-008', type: 'Stock In', qty: 50, prev: 14, next: 64, reason: 'Bulk lighting replenishment', ref: 'GRN-1004', days: 21, user: managerUser._id },
    { sku: 'STN-NOTE-013', type: 'Stock In', qty: 60, prev: 32, next: 92, reason: 'Back-to-school stock intake', ref: 'GRN-1008', days: 18, user: managerUser._id },
    { sku: 'GRC-OIL-002', type: 'Stock Out', qty: 18, prev: 26, next: 8, reason: 'Weekend retail counter sales', ref: 'POS-4410', days: 14, user: staffUser._id },
    { sku: 'ELC-CABL-009', type: 'Stock Out', qty: 11, prev: 15, next: 4, reason: 'Corporate walk-in bulk order', ref: 'INV-2091', days: 11, user: staffUser._id },
    { sku: 'GRC-DAL-004', type: 'Stock Out', qty: 14, prev: 14, next: 0, reason: 'Daily retail sales', ref: 'POS-4502', days: 8, user: staffUser._id },
    { sku: 'PRC-SHMP-020', type: 'Stock Out', qty: 9, prev: 9, next: 0, reason: 'Salon partner order', ref: 'INV-2104', days: 6, user: staffUser._id },
    { sku: 'SNK-TEA-027', type: 'Purchase Received', qty: 25, prev: 10, next: 35, reason: 'Received via PO-202611-0001', ref: 'PO-202611-0001', days: 5, user: managerUser._id },
    { sku: 'STN-TAPE-016', type: 'Stock Out', qty: 15, prev: 20, next: 5, reason: 'Warehouse dispatch packaging', ref: 'INT-088', days: 4, user: staffUser._id },
    { sku: 'HSH-CLNR-024', type: 'Stock Out', qty: 10, prev: 17, next: 7, reason: 'Retail sales', ref: 'POS-4611', days: 3, user: staffUser._id },
    { sku: 'SNK-COFF-028', type: 'Stock Out', qty: 8, prev: 11, next: 3, reason: 'Office pantry supply order', ref: 'INV-2130', days: 3, user: staffUser._id },
    { sku: 'GRC-ATTA-003', type: 'Return', qty: 2, prev: 24, next: 26, reason: 'Customer unopened bag exchange', ref: 'RET-302', days: 2, user: staffUser._id },
    { sku: 'ELC-PWRB-012', type: 'Stock In', qty: 10, prev: 4, next: 14, reason: 'Festive season restock', ref: 'GRN-1025', days: 2, user: managerUser._id },
    { sku: 'PRC-SOAP-018', type: 'Stock Out', qty: 6, prev: 40, next: 34, reason: 'Daily POS sales', ref: 'POS-4688', days: 1, user: staffUser._id },
    { sku: 'STN-PEN-014', type: 'Adjustment', qty: 2, prev: 11, next: 9, reason: 'Damaged display boxes written off', ref: 'ADJ-019', days: 1, user: managerUser._id },
    { sku: 'SNK-JUIC-030', type: 'Stock Out', qty: 12, prev: 12, next: 0, reason: 'Canteen supply dispatch', ref: 'INV-2149', days: 0, user: staffUser._id },
    { sku: 'ELC-EXTN-011', type: 'Stock Out', qty: 6, prev: 6, next: 0, reason: 'Hardware store fulfillment', ref: 'INV-2152', days: 0, user: staffUser._id },
    { sku: 'GRC-SALT-005', type: 'Stock In', qty: 35, prev: 50, next: 85, reason: 'Morning wholesaler delivery', ref: 'GRN-1030', days: 0, user: adminUser._id },
  ];

  await StockMovement.insertMany(
    movementSeeds.map((m) => {
      const p = prodBySku[m.sku];
      const ts = daysAgo(m.days);
      return {
        product: p._id,
        type: m.type,
        quantity: m.qty,
        previousStock: m.prev,
        newStock: m.next,
        reason: m.reason,
        referenceNumber: m.ref,
        user: m.user,
        createdAt: ts,
        updatedAt: ts,
      };
    })
  );

  // 7. Sample Purchase Orders (3: Received, Ordered, Pending)
  const po1 = await PurchaseOrder.create({
    poNumber: 'PO-202611-0001',
    supplier: supMap['Deccan Brew & Snacks'],
    items: [
      {
        product: prodBySku['SNK-TEA-027']._id,
        productName: prodBySku['SNK-TEA-027'].name,
        sku: 'SNK-TEA-027',
        unit: 'pack',
        quantity: 25,
        unitCost: 230,
        totalCost: 5750,
      },
    ],
    status: 'Received',
    totalEstimatedCost: 5750,
    notes: 'Delivered on schedule with invoice #DB-884.',
    orderedAt: daysAgo(7),
    receivedAt: daysAgo(5),
    createdBy: managerUser._id,
    receivedBy: managerUser._id,
    createdAt: daysAgo(8),
  });

  const po2 = await PurchaseOrder.create({
    poNumber: 'PO-202611-0002',
    supplier: supMap['Rajeshwari Agro Wholesale'],
    items: [
      {
        product: prodBySku['GRC-DAL-004']._id,
        productName: prodBySku['GRC-DAL-004'].name,
        sku: 'GRC-DAL-004',
        unit: 'kg',
        quantity: 40,
        unitCost: 148,
        totalCost: 5920,
      },
      {
        product: prodBySku['GRC-OIL-002']._id,
        productName: prodBySku['GRC-OIL-002'].name,
        sku: 'GRC-OIL-002',
        unit: 'litre',
        quantity: 52,
        unitCost: 122,
        totalCost: 6344,
      },
    ],
    status: 'Ordered',
    totalEstimatedCost: 12264,
    notes: 'Priority dispatch requested for Toor Dal.',
    expectedDeliveryDate: new Date(Date.now() + 2 * 86400000),
    orderedAt: daysAgo(1),
    createdBy: adminUser._id,
    createdAt: daysAgo(1),
  });

  const po3 = await PurchaseOrder.create({
    poNumber: 'PO-202611-0003',
    supplier: supMap['VoltEdge Distribution'],
    items: [
      {
        product: prodBySku['ELC-EXTN-011']._id,
        productName: prodBySku['ELC-EXTN-011'].name,
        sku: 'ELC-EXTN-011',
        unit: 'piece',
        quantity: 24,
        unitCost: 290,
        totalCost: 6960,
      },
      {
        product: prodBySku['ELC-CABL-009']._id,
        productName: prodBySku['ELC-CABL-009'].name,
        sku: 'ELC-CABL-009',
        unit: 'piece',
        quantity: 32,
        unitCost: 140,
        totalCost: 4480,
      },
    ],
    status: 'Pending',
    totalEstimatedCost: 11440,
    notes: 'Awaiting manager approval before sending to VoltEdge.',
    createdBy: managerUser._id,
    createdAt: daysAgo(0),
  });

  // Link PO1 movement
  await StockMovement.updateOne(
    { referenceNumber: 'PO-202611-0001' },
    { $set: { purchaseOrder: po1._id } }
  );

  // 8. Notifications (non-duplicate for all low/out-of-stock products + open POs)
  const notificationsToCreate = [];
  for (const prod of createdProducts) {
    if (prod.stockStatus === 'Out of Stock') {
      notificationsToCreate.push({
        type: 'OUT_OF_STOCK',
        severity: 'critical',
        title: `Out of Stock: ${prod.name}`,
        message: `${prod.name} (${prod.sku}) is completely out of stock. Immediate reorder recommended.`,
        link: '/reorders',
        relatedProduct: prod._id,
        resolved: false,
      });
    } else if (prod.stockStatus === 'Low Stock') {
      notificationsToCreate.push({
        type: 'LOW_STOCK',
        severity: 'warning',
        title: `Low Stock Alert: ${prod.name}`,
        message: `${prod.name} (${prod.sku}) has ${prod.currentStock} ${prod.unit} left (min threshold: ${prod.minStockLevel}).`,
        link: `/inventory?product=${prod._id}`,
        relatedProduct: prod._id,
        resolved: false,
      });
    }
  }

  notificationsToCreate.push(
    {
      type: 'PENDING_PO',
      severity: 'info',
      title: `Purchase Order ${po3.poNumber} Created`,
      message: `PO ${po3.poNumber} (2 item(s)) is pending confirmation.`,
      link: `/reorders?po=${po3._id}`,
      relatedOrder: po3._id,
      resolved: false,
    },
    {
      type: 'REORDER_REMINDER',
      severity: 'warning',
      title: `Expected Delivery: ${po2.poNumber}`,
      message: `PO ${po2.poNumber} with Rajeshwari Agro Wholesale is ordered and awaiting receipt.`,
      link: `/reorders?po=${po2._id}`,
      relatedOrder: po2._id,
      resolved: false,
    }
  );

  await Notification.insertMany(notificationsToCreate);

  console.log('Seed completed successfully:');
  console.log(`- Users: ${users.length}`);
  console.log(`- Categories: ${categories.length}`);
  console.log(`- Suppliers: ${suppliers.length}`);
  console.log(`- Products: ${createdProducts.length}`);
  console.log(`- Stock Movements: ${movementSeeds.length}`);
  console.log(`- Purchase Orders: 3`);
  console.log(`- Notifications: ${notificationsToCreate.length}`);
  console.log('\nDemo Accounts:');
  console.log('  Admin:   admin@stockflow.in   / Password@123');
  console.log('  Manager: manager@stockflow.in / Password@123');
  console.log('  Staff:   staff@stockflow.in   / Password@123');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
