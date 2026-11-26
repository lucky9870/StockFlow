const { Product } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { PurchaseOrder } = require('../models/PurchaseOrder');
const { calculateReorderRecommendation } = require('../services/inventoryService');
const { asyncHandler } = require('../utils/errors');

const getDashboardData = asyncHandler(async (req, res) => {
  const days = Number(req.query.days) === 30 ? 30 : 7;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);

  const [
    products,
    categoryValuation,
    movementsInRange,
    recentMovements,
    recentlyAddedProducts,
    pendingOrdersCount,
  ] = await Promise.all([
    Product.find({ isActive: true })
      .populate('category', 'name color')
      .populate('supplier', 'companyName name')
      .lean(),
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'cat',
        },
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$category',
          name: { $first: { $ifNull: ['$cat.name', 'Uncategorized'] } },
          color: { $first: { $ifNull: ['$cat.color', '#64748B'] } },
          value: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
          units: { $sum: '$currentStock' },
          count: { $sum: 1 },
        },
      },
      { $sort: { value: -1 } },
    ]),
    StockMovement.find({ createdAt: { $gte: startDate } })
      .select('type quantity createdAt')
      .lean(),
    StockMovement.find()
      .populate('product', 'name sku unit')
      .populate('user', 'name role')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true })
      .populate('category', 'name color')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    PurchaseOrder.countDocuments({ status: { $in: ['Pending', 'Ordered'] } }),
  ]);

  let totalStockUnits = 0;
  let totalInventoryValue = 0;
  let totalRetailValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const lowAndOutProducts = [];

  for (const p of products) {
    totalStockUnits += p.currentStock;
    totalInventoryValue += p.currentStock * p.costPrice;
    totalRetailValue += p.currentStock * p.sellingPrice;

    if (p.stockStatus === 'Low Stock') {
      lowStockCount += 1;
      lowAndOutProducts.push({ ...p, ...calculateReorderRecommendation(p) });
    } else if (p.stockStatus === 'Out of Stock') {
      outOfStockCount += 1;
      lowAndOutProducts.push({ ...p, ...calculateReorderRecommendation(p) });
    }
  }

  lowAndOutProducts.sort((a, b) => a.currentStock - b.currentStock);

  // Build daily series for line chart
  const dailyMap = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: key,
      label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      stockIn: 0,
      stockOut: 0,
      adjustments: 0,
    });
  }

  for (const m of movementsInRange) {
    const key = new Date(m.createdAt).toISOString().slice(0, 10);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    if (m.type === 'Stock In' || m.type === 'Purchase Received' || m.type === 'Return') {
      bucket.stockIn += m.quantity;
    } else if (m.type === 'Stock Out') {
      bucket.stockOut += m.quantity;
    } else if (m.type === 'Adjustment') {
      bucket.adjustments += m.quantity;
    }
  }

  const lowStockChart = lowAndOutProducts.slice(0, 8).map((p) => ({
    id: p._id,
    name: p.name.length > 20 ? `${p.name.slice(0, 18)}…` : p.name,
    fullName: p.name,
    sku: p.sku,
    currentStock: p.currentStock,
    minStockLevel: p.minStockLevel,
    status: p.stockStatus,
  }));

  res.json({
    success: true,
    data: {
      summary: {
        totalProducts: products.length,
        totalStockUnits,
        lowStockCount,
        outOfStockCount,
        healthyStockCount: products.length - lowStockCount - outOfStockCount,
        totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
        totalRetailValue: Number(totalRetailValue.toFixed(2)),
        pendingOrdersCount,
      },
      charts: {
        categoryValuation: categoryValuation.map((c) => ({
          ...c,
          value: Number(c.value.toFixed(2)),
        })),
        movementTrend: Array.from(dailyMap.values()),
        lowStockProducts: lowStockChart,
      },
      lists: {
        lowStockAlerts: lowAndOutProducts.slice(0, 6),
        immediateReorders: lowAndOutProducts
          .filter((p) => p.urgency === 'Critical' || p.urgency === 'High')
          .slice(0, 6),
        recentlyAddedProducts,
        recentMovements,
      },
    },
  });
});

const getInventoryReport = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.category && req.query.category !== 'all') {
    filter.category = req.query.category;
  }
  if (req.query.supplier && req.query.supplier !== 'all') {
    filter.supplier = req.query.supplier;
  }

  const products = await Product.find(filter)
    .populate('category', 'name color')
    .populate('supplier', 'companyName name')
    .sort({ name: 1 })
    .lean();

  let totalCostValue = 0;
  let totalRetailValue = 0;
  let totalUnits = 0;

  const categoryMap = new Map();
  const supplierMap = new Map();

  for (const p of products) {
    const costVal = p.currentStock * p.costPrice;
    const retailVal = p.currentStock * p.sellingPrice;
    totalCostValue += costVal;
    totalRetailValue += retailVal;
    totalUnits += p.currentStock;

    const catName = p.category?.name || 'Uncategorized';
    const catColor = p.category?.color || '#64748B';
    if (!categoryMap.has(catName)) {
      categoryMap.set(catName, {
        name: catName,
        color: catColor,
        productCount: 0,
        totalUnits: 0,
        costValue: 0,
        retailValue: 0,
      });
    }
    const cat = categoryMap.get(catName);
    cat.productCount += 1;
    cat.totalUnits += p.currentStock;
    cat.costValue = Number((cat.costValue + costVal).toFixed(2));
    cat.retailValue = Number((cat.retailValue + retailVal).toFixed(2));

    const supName = p.supplier?.companyName || p.supplier?.name || 'Unknown';
    if (!supplierMap.has(supName)) {
      supplierMap.set(supName, {
        name: supName,
        productCount: 0,
        totalUnits: 0,
        costValue: 0,
        retailValue: 0,
      });
    }
    const sup = supplierMap.get(supName);
    sup.productCount += 1;
    sup.totalUnits += p.currentStock;
    sup.costValue = Number((sup.costValue + costVal).toFixed(2));
    sup.retailValue = Number((sup.retailValue + retailVal).toFixed(2));
  }

  res.json({
    success: true,
    data: {
      summary: {
        totalProducts: products.length,
        totalUnits,
        totalCostValue: Number(totalCostValue.toFixed(2)),
        totalRetailValue: Number(totalRetailValue.toFixed(2)),
        potentialProfit: Number((totalRetailValue - totalCostValue).toFixed(2)),
      },
      byCategory: Array.from(categoryMap.values()).sort((a, b) => b.costValue - a.costValue),
      bySupplier: Array.from(supplierMap.values()).sort((a, b) => b.costValue - a.costValue),
      products,
    },
  });
});

const getMovementReport = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.startDate || req.query.endDate) {
    filter.createdAt = {};
    if (req.query.startDate) filter.createdAt.$gte = new Date(req.query.startDate);
    if (req.query.endDate) {
      const end = new Date(req.query.endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const movements = await StockMovement.find(filter)
    .populate('product', 'name sku unit costPrice')
    .populate('user', 'name role')
    .sort({ createdAt: -1 })
    .lean();

  const summaryByType = {
    'Stock In': { count: 0, units: 0 },
    'Stock Out': { count: 0, units: 0 },
    Adjustment: { count: 0, units: 0 },
    Return: { count: 0, units: 0 },
    'Purchase Received': { count: 0, units: 0 },
  };

  const dailyMap = new Map();
  for (const m of movements) {
    if (summaryByType[m.type]) {
      summaryByType[m.type].count += 1;
      summaryByType[m.type].units += m.quantity;
    }
    const day = new Date(m.createdAt).toISOString().slice(0, 10);
    if (!dailyMap.has(day)) {
      dailyMap.set(day, { date: day, stockIn: 0, stockOut: 0, adjustment: 0 });
    }
    const d = dailyMap.get(day);
    if (m.type === 'Stock In' || m.type === 'Purchase Received' || m.type === 'Return') {
      d.stockIn += m.quantity;
    } else if (m.type === 'Stock Out') {
      d.stockOut += m.quantity;
    } else {
      d.adjustment += m.quantity;
    }
  }

  res.json({
    success: true,
    data: {
      totalMovements: movements.length,
      summaryByType,
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      movements: movements.slice(0, 200),
    },
  });
});

const getLowStockReport = asyncHandler(async (req, res) => {
  const products = await Product.find({
    isActive: true,
    stockStatus: { $in: ['Low Stock', 'Out of Stock'] },
  })
    .populate('category', 'name color')
    .populate('supplier', 'companyName name email phone')
    .sort({ currentStock: 1 })
    .lean();

  let totalEstimatedReorderCost = 0;
  let outOfStockCount = 0;
  let lowStockCount = 0;

  const items = products.map((p) => {
    const rec = calculateReorderRecommendation(p);
    totalEstimatedReorderCost += rec.estimatedCost;
    if (p.stockStatus === 'Out of Stock') outOfStockCount += 1;
    else lowStockCount += 1;
    return { ...p, ...rec };
  });

  res.json({
    success: true,
    data: {
      summary: {
        totalAlertProducts: items.length,
        outOfStockCount,
        lowStockCount,
        totalEstimatedReorderCost: Number(totalEstimatedReorderCost.toFixed(2)),
      },
      items,
    },
  });
});

const getReorderReport = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.startDate || req.query.endDate) {
    filter.createdAt = {};
    if (req.query.startDate) filter.createdAt.$gte = new Date(req.query.startDate);
    if (req.query.endDate) {
      const end = new Date(req.query.endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const orders = await PurchaseOrder.find(filter)
    .populate('supplier', 'companyName name')
    .populate('createdBy', 'name')
    .sort({ createdAt: -1 })
    .lean();

  const statusTotals = { Pending: 0, Ordered: 0, Received: 0, Cancelled: 0 };
  let totalSpend = 0;
  let receivedSpend = 0;
  const supplierSpendMap = new Map();

  for (const po of orders) {
    statusTotals[po.status] = (statusTotals[po.status] || 0) + 1;
    if (po.status !== 'Cancelled') {
      totalSpend += po.totalEstimatedCost;
    }
    if (po.status === 'Received') {
      receivedSpend += po.totalEstimatedCost;
    }
    const supName = po.supplier?.companyName || po.supplier?.name || 'Unknown';
    if (!supplierSpendMap.has(supName)) {
      supplierSpendMap.set(supName, { name: supName, orders: 0, amount: 0 });
    }
    const s = supplierSpendMap.get(supName);
    s.orders += 1;
    if (po.status !== 'Cancelled') {
      s.amount = Number((s.amount + po.totalEstimatedCost).toFixed(2));
    }
  }

  res.json({
    success: true,
    data: {
      summary: {
        totalOrders: orders.length,
        statusTotals,
        totalSpend: Number(totalSpend.toFixed(2)),
        receivedSpend: Number(receivedSpend.toFixed(2)),
      },
      bySupplier: Array.from(supplierSpendMap.values()).sort((a, b) => b.amount - a.amount),
      orders,
    },
  });
});

module.exports = {
  getDashboardData,
  getInventoryReport,
  getMovementReport,
  getLowStockReport,
  getReorderReport,
};
