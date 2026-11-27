const { Product, computeStockStatus } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { AppError } = require('../utils/errors');
const {
  syncProductStockAlerts,
  createAdjustmentNotification,
} = require('./notificationService');
const { invalidateAiCache } = require('./aiProviderService');

/**
 * Applies a stock change safely, preventing negative stock,
 * updating product stockStatus, creating a StockMovement audit log,
 * and triggering non-duplicate low/out-of-stock notifications.
 */
async function applyStockMovement({
  productId,
  type,
  quantity,
  direction,
  targetStock,
  reason,
  referenceNumber = '',
  userId,
  purchaseOrderId = null,
  notes = '',
}) {
  const product = await Product.findById(productId);
  if (!product || !product.isActive) {
    throw new AppError('Product not found.', 404);
  }

  const previousStock = product.currentStock;
  let newStock;
  let deltaQuantity;

  if (type === 'Stock In' || type === 'Return' || type === 'Purchase Received') {
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError('Quantity must be a positive number.', 400);
    }
    deltaQuantity = qty;
    newStock = previousStock + qty;
  } else if (type === 'Stock Out') {
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError('Quantity must be a positive number.', 400);
    }
    if (previousStock - qty < 0) {
      throw new AppError(
        `Insufficient stock for ${product.name}. Available: ${previousStock} ${product.unit}, requested: ${qty}.`,
        400
      );
    }
    deltaQuantity = qty;
    newStock = previousStock - qty;
  } else if (type === 'Adjustment') {
    if (targetStock !== undefined && targetStock !== null && targetStock !== '') {
      const target = Number(targetStock);
      if (!Number.isFinite(target) || target < 0) {
        throw new AppError('Adjusted stock level cannot be negative.', 400);
      }
      if (target === previousStock) {
        throw new AppError('Adjusted stock level must differ from current stock.', 400);
      }
      newStock = target;
      deltaQuantity = Math.abs(target - previousStock);
    } else {
      const qty = Number(quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new AppError('Adjustment quantity must be a positive number.', 400);
      }
      const dir = direction === 'decrease' ? 'decrease' : 'increase';
      newStock = dir === 'decrease' ? previousStock - qty : previousStock + qty;
      if (newStock < 0) {
        throw new AppError(
          `Adjustment would result in negative stock. Current stock is ${previousStock} ${product.unit}.`,
          400
        );
      }
      deltaQuantity = qty;
    }
  } else {
    throw new AppError(`Unsupported movement type: ${type}`, 400);
  }

  product.currentStock = newStock;
  product.stockStatus = computeStockStatus(newStock, product.minStockLevel);
  await product.save();

  const movement = await StockMovement.create({
    product: product._id,
    type,
    quantity: deltaQuantity,
    previousStock,
    newStock,
    reason: reason || type,
    referenceNumber,
    user: userId,
    purchaseOrder: purchaseOrderId,
    notes,
  });

  await syncProductStockAlerts(product);
  if (type === 'Adjustment') {
    await createAdjustmentNotification(product, movement);
  }
  invalidateAiCache();

  return { product, movement };
}

/**
 * Computes recommended reorder quantity & urgency for a low/out-of-stock product.
 */
function calculateReorderRecommendation(product) {
  const current = Number(product.currentStock) || 0;
  const min = Number(product.minStockLevel) || 0;
  const max = product.maxStockLevel ? Number(product.maxStockLevel) : null;

  const targetLevel = max && max > 0 ? max : min * 2;
  const recommendedQuantity = Math.max(0, targetLevel - current);

  let urgency = 'Medium';
  if (current === 0) {
    urgency = 'Critical';
  } else if (min > 0 && current < min * 0.5) {
    urgency = 'High';
  }

  const estimatedCost = Number((recommendedQuantity * (Number(product.costPrice) || 0)).toFixed(2));

  return {
    recommendedQuantity,
    targetLevel,
    urgency,
    estimatedCost,
  };
}

module.exports = {
  applyStockMovement,
  calculateReorderRecommendation,
};
