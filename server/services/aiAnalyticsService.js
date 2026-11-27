const { Product } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { PurchaseOrder } = require('../models/PurchaseOrder');

const MS_PER_DAY = 86400000;

function sanitizeText(str, maxLen = 120) {
  if (!str) return '';
  return String(str)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>`]/g, '')
    .replace(/(ignore previous instructions|system prompt|reveal secret)/gi, '[redacted]')
    .trim()
    .slice(0, maxLen);
}

/**
 * Builds complete deterministic inventory intelligence from real MongoDB records.
 * Never fabricates historical movements or hides insufficient-data states.
 */
async function computeInventoryIntelligence() {
  const now = new Date();
  const sixtyDaysAgo = new Date(now.getTime() - 60 * MS_PER_DAY);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * MS_PER_DAY);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * MS_PER_DAY);
  const sevenDaysAgo = new Date(now.getTime() - 7 * MS_PER_DAY);

  const [products, recentMovements, latestMovementPerProduct, openPOs] = await Promise.all([
    Product.find({ isActive: true })
      .populate('category', 'name color')
      .populate('supplier', 'name companyName email phone')
      .lean(),
    StockMovement.find({ createdAt: { $gte: sixtyDaysAgo } })
      .sort({ createdAt: 1 })
      .lean(),
    StockMovement.aggregate([
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$product',
          lastMovementAt: { $first: '$createdAt' },
          totalMovementsAllTime: { $sum: 1 },
        },
      },
    ]),
    PurchaseOrder.find({ status: { $in: ['Pending', 'Ordered'] } })
      .select('poNumber status items.product items.quantity totalEstimatedCost')
      .lean(),
  ]);

  const lastMovMap = new Map(latestMovementPerProduct.map((m) => [String(m._id), m]));
  const openPoByProduct = new Map();
  for (const po of openPOs) {
    for (const item of po.items || []) {
      const pid = String(item.product);
      if (!openPoByProduct.has(pid)) {
        openPoByProduct.set(pid, {
          poNumber: po.poNumber,
          status: po.status,
          orderedQty: item.quantity,
        });
      }
    }
  }

  // Group movements by product
  const movByProduct = new Map();
  for (const m of recentMovements) {
    const pid = String(m.product);
    if (!movByProduct.has(pid)) movByProduct.set(pid, []);
    movByProduct.get(pid).push(m);
  }

  // Build 14-day historical daily series (actual stock-out units across all products)
  const historyDayMap = new Map();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * MS_PER_DAY);
    const key = d.toISOString().slice(0, 10);
    historyDayMap.set(key, {
      date: key,
      label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      actualDemand: 0,
      forecastDemand: null,
    });
  }

  let totalInventoryValue = 0;
  let totalRetailValue = 0;
  let totalUnits = 0;
  const categoryTotals = new Map();

  const productMetrics = products.map((p) => {
    const pid = String(p._id);
    const prodMovs = movByProduct.get(pid) || [];
    const lastMeta = lastMovMap.get(pid);

    const stockValue = Number((p.currentStock * p.costPrice).toFixed(2));
    const retailValue = Number((p.currentStock * p.sellingPrice).toFixed(2));
    totalInventoryValue += stockValue;
    totalRetailValue += retailValue;
    totalUnits += p.currentStock;

    const catName = p.category?.name || 'Uncategorized';
    categoryTotals.set(catName, (categoryTotals.get(catName) || 0) + stockValue);

    const out30 = prodMovs.filter(
      (m) => m.type === 'Stock Out' && new Date(m.createdAt) >= thirtyDaysAgo
    );
    const out14 = out30.filter((m) => new Date(m.createdAt) >= fourteenDaysAgo);
    const outPrev16 = out30.filter((m) => new Date(m.createdAt) < fourteenDaysAgo);
    const out7 = out14.filter((m) => new Date(m.createdAt) >= sevenDaysAgo);
    const adjustments30 = prodMovs.filter(
      (m) => m.type === 'Adjustment' && new Date(m.createdAt) >= thirtyDaysAgo
    );

    // Add to aggregate 14-day chart
    for (const m of out14) {
      const key = new Date(m.createdAt).toISOString().slice(0, 10);
      if (historyDayMap.has(key)) {
        historyDayMap.get(key).actualDemand += m.quantity;
      }
    }

    const totalOut30Units = out30.reduce((s, m) => s + m.quantity, 0);
    const totalOut14Units = out14.reduce((s, m) => s + m.quantity, 0);
    const totalOutPrev16Units = outPrev16.reduce((s, m) => s + m.quantity, 0);
    const totalOut7Units = out7.reduce((s, m) => s + m.quantity, 0);

    // Determine observation span (at least 7 days if product existed longer, up to 30 days)
    const productAgeDays = Math.max(
      1,
      Math.min(30, Math.ceil((now.getTime() - new Date(p.createdAt).getTime()) / MS_PER_DAY))
    );
    const outEventCount30 = out30.length;

    // Reliability rule: require at least 2 Stock Out events OR >= 5 units across observation
    const hasSufficientData = outEventCount30 >= 2 || totalOut30Units >= 5;

    let avgDailyDemand = 0;
    if (totalOut30Units > 0) {
      // Blend 14d rate and 30d rate if enough events, else straightforward observation rate
      const rate30 = totalOut30Units / Math.max(productAgeDays, 14);
      const rate14 = totalOut14Units / 14;
      avgDailyDemand =
        outEventCount30 >= 2 ? Number((rate14 * 0.6 + rate30 * 0.4).toFixed(2)) : Number(rate30.toFixed(2));
    }

    // Demand Trend Classification
    let trend = 'Insufficient Data';
    if (hasSufficientData) {
      const recentRate = totalOut14Units / 14;
      const priorRate = totalOutPrev16Units / 16;
      if (priorRate === 0 && recentRate > 0) {
        trend = 'Increasing';
      } else if (priorRate > 0) {
        const changeRatio = (recentRate - priorRate) / priorRate;
        if (changeRatio >= 0.2) trend = 'Increasing';
        else if (changeRatio <= -0.2) trend = 'Decreasing';
        else trend = 'Stable';
      } else {
        trend = 'Stable';
      }
    }

    // Confidence level
    let confidence = 'Insufficient Data';
    if (outEventCount30 >= 4 && productAgeDays >= 10) {
      confidence = 'High';
    } else if (hasSufficientData) {
      confidence = 'Medium';
    }

    const forecast7Day = hasSufficientData ? Math.round(avgDailyDemand * 7) : null;
    const forecast30Day = hasSufficientData ? Math.round(avgDailyDemand * 30) : null;

    let estimatedDaysUntilStockout = null;
    let estimatedDepletionDate = null;
    if (p.currentStock === 0) {
      estimatedDaysUntilStockout = 0;
      estimatedDepletionDate = now.toISOString();
    } else if (avgDailyDemand > 0) {
      estimatedDaysUntilStockout = Number((p.currentStock / avgDailyDemand).toFixed(1));
      estimatedDepletionDate = new Date(
        now.getTime() + estimatedDaysUntilStockout * MS_PER_DAY
      ).toISOString();
    }

    // Safety stock & Smart Reorder calculation
    const safetyStock = Math.max(p.minStockLevel, Math.ceil(avgDailyDemand * 3));
    const maxTarget =
      p.maxStockLevel && p.maxStockLevel > 0
        ? p.maxStockLevel
        : Math.max(p.minStockLevel * 2, Math.ceil(avgDailyDemand * 14) + safetyStock);

    const needsReorder =
      p.stockStatus !== 'In Stock' ||
      (estimatedDaysUntilStockout !== null && estimatedDaysUntilStockout <= 14);

    const suggestedReorderQty = needsReorder ? Math.max(0, maxTarget - p.currentStock) : 0;

    let priority = 'Low';
    if (p.currentStock === 0 || (estimatedDaysUntilStockout !== null && estimatedDaysUntilStockout <= 3)) {
      priority = 'Critical';
    } else if (
      p.currentStock <= p.minStockLevel * 0.5 ||
      (estimatedDaysUntilStockout !== null && estimatedDaysUntilStockout <= 7)
    ) {
      priority = 'High';
    } else if (
      p.currentStock <= p.minStockLevel ||
      (estimatedDaysUntilStockout !== null && estimatedDaysUntilStockout <= 14)
    ) {
      priority = 'Medium';
    }

    // Overstock & Slow-moving classification
    const overstockThreshold = p.maxStockLevel && p.maxStockLevel > 0 ? p.maxStockLevel * 1.15 : Math.max(p.minStockLevel * 3, 50);
    const isOverstocked = p.currentStock > overstockThreshold && avgDailyDemand < p.currentStock / 45;

    const lastMoveAt = lastMeta?.lastMovementAt ? new Date(lastMeta.lastMovementAt) : null;
    const daysSinceLastMovement = lastMoveAt
      ? Math.floor((now.getTime() - lastMoveAt.getTime()) / MS_PER_DAY)
      : productAgeDays;
    const isSlowMoving = totalOut30Units === 0 && p.currentStock > 0;

    // Irregular movement detection (e.g., high single-event spike or >=2 adjustments in 30d)
    const maxSingleOut = out30.reduce((mx, m) => Math.max(mx, m.quantity), 0);
    const isIrregular =
      adjustments30.length >= 2 ||
      (outEventCount30 >= 2 && avgDailyDemand > 0 && maxSingleOut > avgDailyDemand * 6);

    const reliabilityNote = hasSufficientData
      ? `Based on ${outEventCount30} stock-out record(s) totaling ${totalOut30Units} ${p.unit} over ${productAgeDays} days.`
      : `Insufficient historical stock-out data (${outEventCount30} event(s), ${totalOut30Units} ${p.unit} out in 30d). Forecast is unreliable until more movement data is recorded.`;

    let deterministicReason = '';
    if (p.currentStock === 0) {
      deterministicReason = `${p.name} is completely out of stock (0 ${p.unit}). Reordering ${suggestedReorderQty} ${p.unit} restores inventory to target level (${maxTarget} ${p.unit}).`;
    } else if (estimatedDaysUntilStockout !== null && estimatedDaysUntilStockout <= 7 && hasSufficientData) {
      deterministicReason = `At an average demand of ${avgDailyDemand} ${p.unit}/day, current stock (${p.currentStock} ${p.unit}) may deplete in ~${estimatedDaysUntilStockout} days. Reordering ${suggestedReorderQty} ${p.unit} covers 14-day demand plus ${safetyStock} ${p.unit} safety stock.`;
    } else if (p.stockStatus === 'Low Stock') {
      deterministicReason = `Current stock (${p.currentStock} ${p.unit}) is at or below minimum threshold (${p.minStockLevel} ${p.unit}). Reordering ${suggestedReorderQty} ${p.unit} keeps buffer healthy.`;
    } else {
      deterministicReason = `Stock is healthy (${p.currentStock} ${p.unit}). Projected demand does not require immediate ordering.`;
    }

    return {
      productId: pid,
      name: p.name,
      sku: p.sku,
      category: p.category?.name || 'Uncategorized',
      categoryColor: p.category?.color || '#64748B',
      supplier: p.supplier?.companyName || p.supplier?.name || 'Unknown',
      supplierId: p.supplier?._id ? String(p.supplier._id) : null,
      unit: p.unit,
      currentStock: p.currentStock,
      minStockLevel: p.minStockLevel,
      maxStockLevel: p.maxStockLevel,
      costPrice: p.costPrice,
      sellingPrice: p.sellingPrice,
      stockValue,
      retailValue,
      stockStatus: p.stockStatus,
      totalOut7Units,
      totalOut14Units,
      totalOut30Units,
      outEventCount30,
      productAgeDays,
      hasSufficientData,
      confidence,
      reliabilityNote,
      avgDailyDemand,
      forecast7Day,
      forecast30Day,
      estimatedDaysUntilStockout,
      estimatedDepletionDate,
      trend,
      safetyStock,
      maxTarget,
      suggestedReorderQty,
      estimatedReorderCost: Number((suggestedReorderQty * p.costPrice).toFixed(2)),
      priority,
      needsReorder,
      isOverstocked,
      isSlowMoving,
      isIrregular,
      daysSinceLastMovement,
      openOrder: openPoByProduct.get(pid) || null,
      deterministicReason,
    };
  });

  // Aggregate 7-day forecast points appended to 14-day historical series
  const totalDailyForecastRate = productMetrics.reduce(
    (sum, pm) => sum + (pm.hasSufficientData ? pm.avgDailyDemand : 0),
    0
  );
  const forecastSeries = Array.from(historyDayMap.values());
  const reliableForecastProductsCount = productMetrics.filter((p) => p.hasSufficientData).length;

  for (let i = 1; i <= 7; i += 1) {
    const d = new Date(now.getTime() + i * MS_PER_DAY);
    forecastSeries.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      actualDemand: null,
      forecastDemand: reliableForecastProductsCount > 0 ? Math.round(totalDailyForecastRate) : null,
    });
  }

  // Risk & Health Scoring (0 - 100, transparent deterministic weights)
  const totalProducts = productMetrics.length;
  const outOfStockItems = productMetrics.filter((p) => p.stockStatus === 'Out of Stock');
  const lowStockItems = productMetrics.filter((p) => p.stockStatus === 'Low Stock');
  const stockoutWithin7Days = productMetrics.filter(
    (p) => p.hasSufficientData && p.estimatedDaysUntilStockout !== null && p.estimatedDaysUntilStockout <= 7 && p.currentStock > 0
  );
  const overstockedItems = productMetrics.filter((p) => p.isOverstocked);
  const slowMovingItems = productMetrics.filter((p) => p.isSlowMoving);
  const irregularItems = productMetrics.filter((p) => p.isIrregular);
  const highValueRisks = productMetrics.filter(
    (p) => p.stockValue >= 5000 && (p.stockStatus !== 'In Stock' || p.isSlowMoving || p.isOverstocked)
  );

  let healthScore = 100;
  const deductions = [];

  if (totalProducts === 0) {
    healthScore = 0;
    deductions.push({ factor: 'Empty Inventory', penalty: 100, detail: 'No active products in catalog.' });
  } else {
    const outPenalty = Math.min(35, Math.round((outOfStockItems.length / totalProducts) * 140));
    if (outPenalty > 0) {
      deductions.push({
        factor: 'Out-of-Stock Shortages',
        penalty: outPenalty,
        detail: `${outOfStockItems.length} of ${totalProducts} SKUs have 0 stock.`,
      });
      healthScore -= outPenalty;
    }

    const lowPenalty = Math.min(25, Math.round((lowStockItems.length / totalProducts) * 80));
    if (lowPenalty > 0) {
      deductions.push({
        factor: 'Low-Stock Exposure',
        penalty: lowPenalty,
        detail: `${lowStockItems.length} of ${totalProducts} SKUs are at or below minimum threshold.`,
      });
      healthScore -= lowPenalty;
    }

    const slowPenalty = Math.min(15, Math.round((slowMovingItems.length / totalProducts) * 25));
    if (slowPenalty > 0) {
      deductions.push({
        factor: 'Slow-Moving / Dead Stock',
        penalty: slowPenalty,
        detail: `${slowMovingItems.length} SKUs recorded zero stock-outs in the past 30 days.`,
      });
      healthScore -= slowPenalty;
    }

    const overPenalty = Math.min(15, Math.round((overstockedItems.length / totalProducts) * 50));
    if (overPenalty > 0) {
      deductions.push({
        factor: 'Overstock Capital Lockup',
        penalty: overPenalty,
        detail: `${overstockedItems.length} SKUs exceed optimal target stock with low turnover.`,
      });
      healthScore -= overPenalty;
    }

    const irregPenalty = Math.min(10, irregularItems.length * 3);
    if (irregPenalty > 0) {
      deductions.push({
        factor: 'Irregular Movement / Adjustments',
        penalty: irregPenalty,
        detail: `${irregularItems.length} SKUs show unusual consumption spikes or frequent adjustments.`,
      });
      healthScore -= irregPenalty;
    }

    healthScore = Math.max(0, Math.min(100, healthScore));
  }

  let healthStatus = 'Healthy';
  if (healthScore < 55) healthStatus = 'At Risk';
  else if (healthScore < 80) healthStatus = 'Moderate Risk';

  // Top category by value
  const categoryShares = Array.from(categoryTotals.entries())
    .map(([name, value]) => ({
      name,
      value: Number(value.toFixed(2)),
      sharePercent: totalInventoryValue > 0 ? Math.round((value / totalInventoryValue) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  // Build 3-5 Deterministic Insights
  const deterministicInsights = [];

  if (outOfStockItems.length > 0 || stockoutWithin7Days.length > 0) {
    const count7d = outOfStockItems.length + stockoutWithin7Days.length;
    const topItem = outOfStockItems[0] || stockoutWithin7Days[0];
    deterministicInsights.push({
      id: 'insight-stockout-7d',
      title: `${count7d} product${count7d > 1 ? 's' : ''} out of stock or depleting within 7 days`,
      description: `${outOfStockItems.length} SKU(s) are already at zero and ${stockoutWithin7Days.length} SKU(s) are projected to deplete within 7 days at current demand.`,
      severity: outOfStockItems.length > 0 ? 'critical' : 'warning',
      relevantProduct: topItem ? `${topItem.name} (${topItem.sku})` : null,
      suggestedAction: 'Review Smart Reorders & generate PO',
      actionPath: '/reorders',
    });
  }

  if (categoryShares.length > 0 && totalInventoryValue > 0) {
    const topCat = categoryShares[0];
    deterministicInsights.push({
      id: 'insight-top-category',
      title: `${topCat.name} accounts for ${topCat.sharePercent}% of total inventory value`,
      description: `₹${topCat.value.toLocaleString('en-IN')} out of ₹${Math.round(totalInventoryValue).toLocaleString('en-IN')} total cost valuation is concentrated in ${topCat.name}.`,
      severity: topCat.sharePercent >= 50 ? 'warning' : 'info',
      relevantProduct: topCat.name,
      suggestedAction: 'Inspect category valuation report',
      actionPath: '/reports',
    });
  }

  if (slowMovingItems.length > 0) {
    const highestSlow = [...slowMovingItems].sort((a, b) => b.stockValue - a.stockValue)[0];
    const lockedVal = slowMovingItems.reduce((s, p) => s + p.stockValue, 0);
    deterministicInsights.push({
      id: 'insight-slow-moving',
      title: `${slowMovingItems.length} product${slowMovingItems.length > 1 ? 's have' : ' has'} not moved out in 30 days`,
      description: `₹${Math.round(lockedVal).toLocaleString('en-IN')} in capital is sitting in slow-moving stock such as ${highestSlow.name}. Consider promotional bundles or pausing reorders.`,
      severity: slowMovingItems.length >= 5 ? 'warning' : 'info',
      relevantProduct: `${highestSlow.name} (${highestSlow.sku})`,
      suggestedAction: 'View inventory health breakdown',
      actionPath: '/ai-insights?tab=health',
    });
  }

  if (overstockedItems.length > 0) {
    const topOver = overstockedItems[0];
    deterministicInsights.push({
      id: 'insight-overstock',
      title: `${overstockedItems.length} product${overstockedItems.length > 1 ? 's may be' : ' may be'} overstocked`,
      description: `${topOver.name} currently holds ${topOver.currentStock} ${topOver.unit} with low recent turnover.`,
      severity: 'info',
      relevantProduct: `${topOver.name} (${topOver.sku})`,
      suggestedAction: 'Review stock levels',
      actionPath: `/inventory?search=${encodeURIComponent(topOver.sku)}`,
    });
  }

  if (deterministicInsights.length < 3 && totalProducts > 0) {
    const topValProd = [...productMetrics].sort((a, b) => b.stockValue - a.stockValue)[0];
    deterministicInsights.push({
      id: 'insight-top-value',
      title: `Highest inventory capital is in ${topValProd.name}`,
      description: `${topValProd.currentStock} ${topValProd.unit} on hand worth ₹${Math.round(topValProd.stockValue).toLocaleString('en-IN')} at cost price.`,
      severity: 'info',
      relevantProduct: `${topValProd.name} (${topValProd.sku})`,
      suggestedAction: 'View SKU details',
      actionPath: `/inventory?search=${encodeURIComponent(topValProd.sku)}`,
    });
  }

  if (totalProducts === 0) {
    deterministicInsights.push({
      id: 'insight-empty',
      title: 'Inventory catalog is empty',
      description: 'Add products and record stock movements to unlock AI demand forecasting and smart reorder recommendations.',
      severity: 'info',
      relevantProduct: null,
      suggestedAction: 'Add first product',
      actionPath: '/inventory',
    });
  }

  // Sort reorder recommendations by priority then days until stockout
  const priorityWeight = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  const reorderRecommendations = productMetrics
    .filter((p) => p.needsReorder && p.suggestedReorderQty > 0)
    .sort((a, b) => {
      const pw = priorityWeight[a.priority] - priorityWeight[b.priority];
      if (pw !== 0) return pw;
      const ad = a.estimatedDaysUntilStockout ?? 9999;
      const bd = b.estimatedDaysUntilStockout ?? 9999;
      return ad - bd;
    });

  // Compact sanitized context for LLM prompts (never sends sensitive data)
  const llmSnapshot = {
    summary: {
      totalProducts,
      totalUnits,
      totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
      totalRetailValue: Number(totalRetailValue.toFixed(2)),
      outOfStockCount: outOfStockItems.length,
      lowStockCount: lowStockItems.length,
      slowMovingCount: slowMovingItems.length,
      overstockedCount: overstockedItems.length,
      healthScore,
      healthStatus,
      openPurchaseOrders: openPOs.length,
    },
    categoryShares: categoryShares.slice(0, 8),
    urgentProducts: reorderRecommendations.slice(0, 12).map((p) => ({
      name: sanitizeText(p.name, 80),
      sku: sanitizeText(p.sku, 30),
      category: sanitizeText(p.category, 40),
      currentStock: p.currentStock,
      minStockLevel: p.minStockLevel,
      unit: p.unit,
      avgDailyDemand: p.avgDailyDemand,
      daysUntilStockout: p.estimatedDaysUntilStockout,
      suggestedReorderQty: p.suggestedReorderQty,
      priority: p.priority,
      hasSufficientData: p.hasSufficientData,
      supplier: sanitizeText(p.supplier, 60),
    })),
    slowMovingTop: slowMovingItems.slice(0, 8).map((p) => ({
      name: sanitizeText(p.name, 80),
      sku: sanitizeText(p.sku, 30),
      currentStock: p.currentStock,
      stockValue: p.stockValue,
      daysSinceLastMovement: p.daysSinceLastMovement,
    })),
    overstockedTop: overstockedItems.slice(0, 6).map((p) => ({
      name: sanitizeText(p.name, 80),
      sku: sanitizeText(p.sku, 30),
      currentStock: p.currentStock,
      maxTarget: p.maxTarget,
      stockValue: p.stockValue,
    })),
    highestValueProducts: [...productMetrics]
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 6)
      .map((p) => ({
        name: sanitizeText(p.name, 80),
        sku: sanitizeText(p.sku, 30),
        currentStock: p.currentStock,
        stockValue: p.stockValue,
        stockStatus: p.stockStatus,
      })),
  };

  return {
    generatedAt: now.toISOString(),
    summary: {
      totalProducts,
      totalUnits,
      totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
      totalRetailValue: Number(totalRetailValue.toFixed(2)),
      outOfStockCount: outOfStockItems.length,
      lowStockCount: lowStockItems.length,
      stockoutRisk7dCount: outOfStockItems.length + stockoutWithin7Days.length,
      overstockedCount: overstockedItems.length,
      slowMovingCount: slowMovingItems.length,
      irregularCount: irregularItems.length,
      reliableForecastCount: reliableForecastProductsCount,
      openPurchaseOrdersCount: openPOs.length,
    },
    forecast: {
      series: forecastSeries,
      products: productMetrics.sort((a, b) => {
        const ad = a.estimatedDaysUntilStockout ?? 9999;
        const bd = b.estimatedDaysUntilStockout ?? 9999;
        return ad - bd;
      }),
    },
    reorderRecommendations,
    health: {
      score: healthScore,
      status: healthStatus,
      formulaExplanation:
        'Score starts at 100 and deducts weighted penalties for out-of-stock SKUs (up to -35), low-stock exposure (up to -25), 30-day slow-moving inventory (up to -15), overstocked capital lockup (up to -15), and irregular adjustments/spikes (up to -10).',
      deductions,
      riskBreakdown: {
        criticalShortages: outOfStockItems.slice(0, 10),
        lowStockExposure: lowStockItems.slice(0, 10),
        overstockedItems: overstockedItems.slice(0, 10),
        slowMovingItems: slowMovingItems.slice(0, 10),
        irregularMovements: irregularItems.slice(0, 10),
        highValueRisks: highValueRisks.slice(0, 10),
        potentialWasteValue: Number(
          slowMovingItems.reduce((s, p) => s + p.stockValue, 0).toFixed(2)
        ),
      },
    },
    insights: deterministicInsights.slice(0, 5),
    llmSnapshot,
  };
}

module.exports = {
  computeInventoryIntelligence,
  sanitizeText,
};
