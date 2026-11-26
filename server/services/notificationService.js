const { Notification } = require('../models/Notification');
const Settings = require('../models/Settings');

async function getPreferences() {
  const settings = await Settings.findOne({ singletonKey: 'default' }).lean();
  return (
    settings?.notificationPreferences || {
      lowStockAlerts: true,
      outOfStockAlerts: true,
      poReminders: true,
      adjustmentAlerts: true,
    }
  );
}

/**
 * Synchronizes stock alert notifications for a product without creating duplicates.
 * Resolves stale alerts when stock recovers.
 */
async function syncProductStockAlerts(product) {
  const prefs = await getPreferences();
  const status = product.stockStatus;

  if (status === 'In Stock') {
    await Notification.updateMany(
      {
        relatedProduct: product._id,
        type: { $in: ['LOW_STOCK', 'OUT_OF_STOCK'] },
        resolved: false,
      },
      { $set: { resolved: true } }
    );
    return null;
  }

  if (status === 'Low Stock') {
    // Resolve any outdated OUT_OF_STOCK alert if stock is now > 0
    await Notification.updateMany(
      {
        relatedProduct: product._id,
        type: 'OUT_OF_STOCK',
        resolved: false,
      },
      { $set: { resolved: true } }
    );

    if (!prefs.lowStockAlerts) return null;

    const existing = await Notification.findOne({
      relatedProduct: product._id,
      type: 'LOW_STOCK',
      resolved: false,
    });

    if (existing) {
      existing.message = `${product.name} (${product.sku}) has ${product.currentStock} ${product.unit} left (min threshold: ${product.minStockLevel}).`;
      await existing.save();
      return existing;
    }

    return Notification.create({
      type: 'LOW_STOCK',
      severity: 'warning',
      title: `Low Stock Alert: ${product.name}`,
      message: `${product.name} (${product.sku}) has ${product.currentStock} ${product.unit} left (min threshold: ${product.minStockLevel}).`,
      link: `/inventory?product=${product._id}`,
      relatedProduct: product._id,
      resolved: false,
    });
  }

  if (status === 'Out of Stock') {
    await Notification.updateMany(
      {
        relatedProduct: product._id,
        type: 'LOW_STOCK',
        resolved: false,
      },
      { $set: { resolved: true } }
    );

    if (!prefs.outOfStockAlerts) return null;

    const existing = await Notification.findOne({
      relatedProduct: product._id,
      type: 'OUT_OF_STOCK',
      resolved: false,
    });

    if (existing) return existing;

    return Notification.create({
      type: 'OUT_OF_STOCK',
      severity: 'critical',
      title: `Out of Stock: ${product.name}`,
      message: `${product.name} (${product.sku}) is completely out of stock. Immediate reorder recommended.`,
      link: `/reorders`,
      relatedProduct: product._id,
      resolved: false,
    });
  }

  return null;
}

async function createPendingPONotification(purchaseOrder) {
  const prefs = await getPreferences();
  if (!prefs.poReminders) return null;

  const existing = await Notification.findOne({
    relatedOrder: purchaseOrder._id,
    type: 'PENDING_PO',
    resolved: false,
  });
  if (existing) return existing;

  return Notification.create({
    type: 'PENDING_PO',
    severity: 'info',
    title: `Purchase Order ${purchaseOrder.poNumber} Created`,
    message: `PO ${purchaseOrder.poNumber} (${purchaseOrder.items.length} item(s)) is ${purchaseOrder.status.toLowerCase()}.`,
    link: `/reorders?po=${purchaseOrder._id}`,
    relatedOrder: purchaseOrder._id,
    resolved: false,
  });
}

async function resolvePONotifications(purchaseOrderId) {
  await Notification.updateMany(
    {
      relatedOrder: purchaseOrderId,
      type: { $in: ['PENDING_PO', 'REORDER_REMINDER'] },
      resolved: false,
    },
    { $set: { resolved: true } }
  );
}

async function createAdjustmentNotification(product, movement) {
  const prefs = await getPreferences();
  if (!prefs.adjustmentAlerts) return null;

  return Notification.create({
    type: 'STOCK_ADJUSTMENT',
    severity: 'info',
    title: `Stock Adjusted: ${product.name}`,
    message: `${product.name} (${product.sku}) adjusted from ${movement.previousStock} to ${movement.newStock} ${product.unit}. Reason: ${movement.reason}`,
    link: `/stock-movements?product=${product._id}`,
    relatedProduct: product._id,
    resolved: true,
  });
}

module.exports = {
  syncProductStockAlerts,
  createPendingPONotification,
  resolvePONotifications,
  createAdjustmentNotification,
};
