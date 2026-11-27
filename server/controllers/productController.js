const { Product, computeStockStatus } = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const { StockMovement } = require('../models/StockMovement');
const { AppError, asyncHandler } = require('../utils/errors');
const { syncProductStockAlerts } = require('../services/notificationService');
const { invalidateAiCache } = require('../services/aiProviderService');
const { toCsv } = require('../utils/csv');

function buildProductFilter(query) {
  const filter = { isActive: true };
  if (query.search) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { barcode: regex }];
  }
  if (query.category && query.category !== 'all') {
    filter.category = query.category;
  }
  if (query.supplier && query.supplier !== 'all') {
    filter.supplier = query.supplier;
  }
  if (query.stockStatus && query.stockStatus !== 'all') {
    filter.stockStatus = query.stockStatus;
  }
  return filter;
}

const getProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 15));
  const skip = (page - 1) * limit;

  const filter = buildProductFilter(req.query);

  const sortFieldMap = {
    name: 'name',
    sku: 'sku',
    currentStock: 'currentStock',
    sellingPrice: 'sellingPrice',
    costPrice: 'costPrice',
    stockStatus: 'stockStatus',
    createdAt: 'createdAt',
  };
  const sortField = sortFieldMap[req.query.sortBy] || 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name slug color')
      .populate('supplier', 'name companyName email phone')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isActive: true })
    .populate('category', 'name slug color description')
    .populate('supplier', 'name companyName contactPerson email phone address notes')
    .lean();

  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const recentMovements = await StockMovement.find({ product: product._id })
    .populate('user', 'name role')
    .sort({ createdAt: -1 })
    .limit(15)
    .lean();

  res.json({
    success: true,
    data: {
      ...product,
      recentMovements,
    },
  });
});

const createProduct = asyncHandler(async (req, res) => {
  const {
    name,
    sku,
    description,
    category,
    supplier,
    currentStock,
    minStockLevel,
    maxStockLevel,
    unit,
    costPrice,
    sellingPrice,
    barcode,
  } = req.body;

  const [catExists, supExists] = await Promise.all([
    Category.findById(category),
    Supplier.findById(supplier),
  ]);
  if (!catExists) throw new AppError('Selected category does not exist.', 400);
  if (!supExists) throw new AppError('Selected supplier does not exist.', 400);

  const normalizedSku = sku.trim().toUpperCase();
  const existingSku = await Product.findOne({ sku: normalizedSku });
  if (existingSku) {
    throw new AppError(`A product with SKU "${normalizedSku}" already exists.`, 409);
  }

  const stockQty = Number(currentStock) || 0;
  const minQty = Number(minStockLevel) || 0;
  const maxQty = maxStockLevel !== undefined && maxStockLevel !== '' && maxStockLevel !== null ? Number(maxStockLevel) : null;

  const product = await Product.create({
    name: name.trim(),
    sku: normalizedSku,
    description: description || '',
    category,
    supplier,
    currentStock: stockQty,
    minStockLevel: minQty,
    maxStockLevel: maxQty,
    unit,
    costPrice: Number(costPrice),
    sellingPrice: Number(sellingPrice),
    barcode: barcode?.trim() || undefined,
    stockStatus: computeStockStatus(stockQty, minQty),
  });

  if (stockQty > 0) {
    await StockMovement.create({
      product: product._id,
      type: 'Stock In',
      quantity: stockQty,
      previousStock: 0,
      newStock: stockQty,
      reason: 'Initial opening stock',
      referenceNumber: `INIT-${product.sku}`,
      user: req.user._id,
    });
  }

  await syncProductStockAlerts(product);
  invalidateAiCache();

  const populated = await Product.findById(product._id)
    .populate('category', 'name slug color')
    .populate('supplier', 'name companyName email phone');

  res.status(201).json({
    success: true,
    message: 'Product created successfully.',
    data: populated,
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isActive: true });
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  const updates = req.body;
  if (updates.category) {
    const cat = await Category.findById(updates.category);
    if (!cat) throw new AppError('Selected category does not exist.', 400);
  }
  if (updates.supplier) {
    const sup = await Supplier.findById(updates.supplier);
    if (!sup) throw new AppError('Selected supplier does not exist.', 400);
  }
  if (updates.sku) {
    const normalizedSku = updates.sku.trim().toUpperCase();
    const duplicate = await Product.findOne({ sku: normalizedSku, _id: { $ne: product._id } });
    if (duplicate) {
      throw new AppError(`A product with SKU "${normalizedSku}" already exists.`, 409);
    }
    updates.sku = normalizedSku;
  }

  const previousStock = product.currentStock;

  Object.assign(product, {
    ...updates,
    maxStockLevel:
      updates.maxStockLevel === '' || updates.maxStockLevel === null
        ? null
        : updates.maxStockLevel !== undefined
        ? Number(updates.maxStockLevel)
        : product.maxStockLevel,
    barcode: updates.barcode === '' ? undefined : updates.barcode ?? product.barcode,
  });

  product.stockStatus = computeStockStatus(product.currentStock, product.minStockLevel);
  await product.save();

  // If stock was directly modified via Edit Product, log an Adjustment movement
  if (updates.currentStock !== undefined && Number(updates.currentStock) !== previousStock) {
    const newStock = product.currentStock;
    await StockMovement.create({
      product: product._id,
      type: 'Adjustment',
      quantity: Math.abs(newStock - previousStock),
      previousStock,
      newStock,
      reason: 'Updated via product edit',
      user: req.user._id,
    });
  }

  await syncProductStockAlerts(product);
  invalidateAiCache();

  const populated = await Product.findById(product._id)
    .populate('category', 'name slug color')
    .populate('supplier', 'name companyName email phone');

  res.json({
    success: true,
    message: 'Product updated successfully.',
    data: populated,
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isActive: true });
  if (!product) {
    throw new AppError('Product not found.', 404);
  }

  await Product.deleteOne({ _id: product._id });
  invalidateAiCache();

  res.json({
    success: true,
    message: `Product "${product.name}" deleted.`,
  });
});

const bulkActionProducts = asyncHandler(async (req, res) => {
  const { action, productIds, categoryId } = req.body;
  if (!Array.isArray(productIds) || productIds.length === 0) {
    throw new AppError('Select at least one product.', 400);
  }

  if (action === 'delete') {
    const result = await Product.deleteMany({ _id: { $in: productIds } });
    invalidateAiCache();
    return res.json({
      success: true,
      message: `${result.deletedCount} product(s) deleted.`,
    });
  }

  if (action === 'reassign_category') {
    if (!categoryId) {
      throw new AppError('Target category is required.', 400);
    }
    const cat = await Category.findById(categoryId);
    if (!cat) throw new AppError('Target category not found.', 404);

    const result = await Product.updateMany(
      { _id: { $in: productIds } },
      { $set: { category: categoryId } }
    );
    return res.json({
      success: true,
      message: `${result.modifiedCount} product(s) moved to ${cat.name}.`,
    });
  }

  throw new AppError('Unsupported bulk action.', 400);
});

const exportProductsCsv = asyncHandler(async (req, res) => {
  const filter = buildProductFilter(req.query);
  if (req.query.ids) {
    const ids = String(req.query.ids)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length > 0) filter._id = { $in: ids };
  }

  const products = await Product.find(filter)
    .populate('category', 'name')
    .populate('supplier', 'companyName name')
    .sort({ name: 1 })
    .lean();

  const csv = toCsv(
    [
      { label: 'SKU', key: 'sku' },
      { label: 'Product Name', key: 'name' },
      { label: 'Category', value: (r) => r.category?.name || '' },
      { label: 'Supplier', value: (r) => r.supplier?.companyName || r.supplier?.name || '' },
      { label: 'Current Stock', key: 'currentStock' },
      { label: 'Min Stock Level', key: 'minStockLevel' },
      { label: 'Max Stock Level', value: (r) => r.maxStockLevel ?? '' },
      { label: 'Unit', key: 'unit' },
      { label: 'Cost Price (INR)', key: 'costPrice' },
      { label: 'Selling Price (INR)', key: 'sellingPrice' },
      { label: 'Stock Value (INR)', value: (r) => (r.currentStock * r.costPrice).toFixed(2) },
      { label: 'Status', key: 'stockStatus' },
      { label: 'Barcode', value: (r) => r.barcode || '' },
    ],
    products
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="stockflow-inventory.csv"');
  res.send(csv);
});

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkActionProducts,
  exportProductsCsv,
};
