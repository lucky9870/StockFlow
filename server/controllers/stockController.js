const { StockMovement } = require('../models/StockMovement');
const { Product } = require('../models/Product');
const { applyStockMovement } = require('../services/inventoryService');
const { asyncHandler } = require('../utils/errors');
const { toCsv } = require('../utils/csv');

const stockIn = asyncHandler(async (req, res) => {
  const { productId, quantity, reason, referenceNumber, notes } = req.body;
  const result = await applyStockMovement({
    productId,
    type: 'Stock In',
    quantity,
    reason: reason || 'Manual stock in',
    referenceNumber,
    notes,
    userId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `Added ${quantity} ${result.product.unit} to ${result.product.name}.`,
    data: result,
  });
});

const stockOut = asyncHandler(async (req, res) => {
  const { productId, quantity, reason, referenceNumber, notes } = req.body;
  const result = await applyStockMovement({
    productId,
    type: 'Stock Out',
    quantity,
    reason: reason || 'Stock dispatch / sale',
    referenceNumber,
    notes,
    userId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `Removed ${quantity} ${result.product.unit} from ${result.product.name}.`,
    data: result,
  });
});

const stockAdjustment = asyncHandler(async (req, res) => {
  const { productId, quantity, direction, targetStock, reason, referenceNumber, notes } = req.body;
  const result = await applyStockMovement({
    productId,
    type: 'Adjustment',
    quantity,
    direction,
    targetStock,
    reason: reason || 'Inventory audit adjustment',
    referenceNumber,
    notes,
    userId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `Stock adjusted for ${result.product.name} (${result.movement.previousStock} → ${result.movement.newStock}).`,
    data: result,
  });
});

const stockReturn = asyncHandler(async (req, res) => {
  const { productId, quantity, reason, referenceNumber, notes } = req.body;
  const result = await applyStockMovement({
    productId,
    type: 'Return',
    quantity,
    reason: reason || 'Customer / supplier return',
    referenceNumber,
    notes,
    userId: req.user._id,
  });

  res.status(201).json({
    success: true,
    message: `Returned ${quantity} ${result.product.unit} to ${result.product.name}.`,
    data: result,
  });
});

async function buildMovementFilter(query) {
  const filter = {};
  if (query.type && query.type !== 'all') {
    filter.type = query.type;
  }
  if (query.productId && query.productId !== 'all') {
    filter.product = query.productId;
  }
  if (query.startDate || query.endDate) {
    filter.createdAt = {};
    if (query.startDate) {
      filter.createdAt.$gte = new Date(query.startDate);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  if (query.search) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingProducts = await Product.find({ $or: [{ name: regex }, { sku: regex }] })
      .select('_id')
      .lean();
    const productIds = matchingProducts.map((p) => p._id);
    filter.$or = [
      { reason: regex },
      { referenceNumber: regex },
      { notes: regex },
      ...(productIds.length > 0 ? [{ product: { $in: productIds } }] : []),
    ];
  }
  return filter;
}

const getMovements = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter = await buildMovementFilter(req.query);

  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('product', 'name sku unit')
      .populate('user', 'name email role')
      .populate('purchaseOrder', 'poNumber')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter),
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

const exportMovementsCsv = asyncHandler(async (req, res) => {
  const filter = await buildMovementFilter(req.query);
  const movements = await StockMovement.find(filter)
    .populate('product', 'name sku unit')
    .populate('user', 'name role')
    .sort({ createdAt: -1 })
    .limit(5000)
    .lean();

  const csv = toCsv(
    [
      { label: 'Date & Time', value: (r) => new Date(r.createdAt).toISOString() },
      { label: 'Product', value: (r) => r.product?.name || 'Deleted Product' },
      { label: 'SKU', value: (r) => r.product?.sku || '' },
      { label: 'Movement Type', key: 'type' },
      { label: 'Quantity', key: 'quantity' },
      { label: 'Previous Stock', key: 'previousStock' },
      { label: 'New Stock', key: 'newStock' },
      { label: 'Reason', key: 'reason' },
      { label: 'Reference #', key: 'referenceNumber' },
      { label: 'User', value: (r) => (r.user ? `${r.user.name} (${r.user.role})` : '') },
    ],
    movements
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="stockflow-movements.csv"');
  res.send(csv);
});

module.exports = {
  stockIn,
  stockOut,
  stockAdjustment,
  stockReturn,
  getMovements,
  exportMovementsCsv,
};
