const { Product } = require('../models/Product');
const Supplier = require('../models/Supplier');
const { PurchaseOrder } = require('../models/PurchaseOrder');
const {
  calculateReorderRecommendation,
  applyStockMovement,
} = require('../services/inventoryService');
const {
  createPendingPONotification,
  resolvePONotifications,
} = require('../services/notificationService');
const { AppError, asyncHandler } = require('../utils/errors');

async function generateNextPoNumber() {
  const now = new Date();
  const prefix = `PO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-`;
  const lastPo = await PurchaseOrder.findOne({ poNumber: { $regex: `^${prefix}` } })
    .sort({ poNumber: -1 })
    .lean();

  let seq = 1;
  if (lastPo?.poNumber) {
    const parts = lastPo.poNumber.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

const getReorderSuggestions = asyncHandler(async (req, res) => {
  const filter = {
    isActive: true,
    stockStatus: { $in: ['Low Stock', 'Out of Stock'] },
  };
  if (req.query.supplier && req.query.supplier !== 'all') {
    filter.supplier = req.query.supplier;
  }

  const products = await Product.find(filter)
    .populate('category', 'name color')
    .populate('supplier', 'name companyName email phone')
    .sort({ currentStock: 1, name: 1 })
    .lean();

  const activePOs = await PurchaseOrder.find({
    status: { $in: ['Pending', 'Ordered'] },
  })
    .select('poNumber status items.product items.quantity')
    .lean();

  const openOrderMap = new Map();
  for (const po of activePOs) {
    for (const item of po.items) {
      const key = String(item.product);
      if (!openOrderMap.has(key)) {
        openOrderMap.set(key, { poNumber: po.poNumber, status: po.status, quantity: item.quantity });
      }
    }
  }

  const urgencyWeight = { Critical: 0, High: 1, Medium: 2 };

  const suggestions = products
    .map((prod) => {
      const calc = calculateReorderRecommendation(prod);
      return {
        ...prod,
        ...calc,
        openOrder: openOrderMap.get(String(prod._id)) || null,
      };
    })
    .sort((a, b) => urgencyWeight[a.urgency] - urgencyWeight[b.urgency]);

  res.json({
    success: true,
    data: suggestions,
  });
});

const getPurchaseOrders = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status && req.query.status !== 'all') {
    filter.status = req.query.status;
  }
  if (req.query.supplier && req.query.supplier !== 'all') {
    filter.supplier = req.query.supplier;
  }

  const orders = await PurchaseOrder.find(filter)
    .populate('supplier', 'name companyName email phone')
    .populate('createdBy', 'name role')
    .populate('receivedBy', 'name role')
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    data: orders,
  });
});

const getPurchaseOrderById = asyncHandler(async (req, res) => {
  const order = await PurchaseOrder.findById(req.params.id)
    .populate('supplier', 'name companyName contactPerson email phone address')
    .populate('createdBy', 'name email role')
    .populate('receivedBy', 'name email role')
    .populate('items.product', 'name sku currentStock minStockLevel unit')
    .lean();

  if (!order) {
    throw new AppError('Purchase order not found.', 404);
  }

  res.json({
    success: true,
    data: order,
  });
});

const createPurchaseOrder = asyncHandler(async (req, res) => {
  const { supplierId, items, status, notes, expectedDeliveryDate } = req.body;

  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least one product is required to create a purchase order.', 400);
  }

  const productIds = items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true }).lean();
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const normalizedItems = [];
  let totalEstimatedCost = 0;

  for (const item of items) {
    const product = productMap.get(String(item.productId));
    if (!product) {
      throw new AppError(`Product ${item.productId} not found.`, 404);
    }
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty < 1) {
      throw new AppError(`Invalid order quantity for ${product.name}.`, 400);
    }
    const unitCost =
      item.unitCost !== undefined && item.unitCost !== null ? Number(item.unitCost) : product.costPrice;
    const totalCost = Number((qty * unitCost).toFixed(2));
    totalEstimatedCost += totalCost;

    normalizedItems.push({
      product: product._id,
      productName: product.name,
      sku: product.sku,
      unit: product.unit,
      quantity: qty,
      unitCost,
      totalCost,
    });
  }

  const initialStatus = status === 'Ordered' ? 'Ordered' : 'Pending';
  const poNumber = await generateNextPoNumber();

  const po = await PurchaseOrder.create({
    poNumber,
    supplier: supplier._id,
    items: normalizedItems,
    status: initialStatus,
    totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
    notes: notes || '',
    expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
    orderedAt: initialStatus === 'Ordered' ? new Date() : null,
    createdBy: req.user._id,
  });

  await createPendingPONotification(po);

  const populated = await PurchaseOrder.findById(po._id)
    .populate('supplier', 'name companyName email phone')
    .populate('createdBy', 'name role');

  res.status(201).json({
    success: true,
    message: `Purchase order ${po.poNumber} created.`,
    data: populated,
  });
});

const updatePurchaseOrder = asyncHandler(async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) {
    throw new AppError('Purchase order not found.', 404);
  }

  if (po.status === 'Received') {
    throw new AppError('Received purchase orders cannot be modified.', 400);
  }

  const { status, items, notes, expectedDeliveryDate } = req.body;

  if (Array.isArray(items) && items.length > 0) {
    if (po.status !== 'Pending') {
      throw new AppError('Quantities can only be edited while purchase order is Pending.', 400);
    }
    let totalEstimatedCost = 0;
    const updatedItems = po.items.map((existingItem) => {
      const incoming = items.find((i) => String(i.productId) === String(existingItem.product));
      const qty = incoming ? Number(incoming.quantity) : existingItem.quantity;
      if (!Number.isFinite(qty) || qty < 1) {
        throw new AppError(`Invalid quantity for ${existingItem.productName}.`, 400);
      }
      const unitCost =
        incoming?.unitCost !== undefined ? Number(incoming.unitCost) : existingItem.unitCost;
      const totalCost = Number((qty * unitCost).toFixed(2));
      totalEstimatedCost += totalCost;
      return {
        ...existingItem.toObject(),
        quantity: qty,
        unitCost,
        totalCost,
      };
    });
    po.items = updatedItems;
    po.totalEstimatedCost = Number(totalEstimatedCost.toFixed(2));
  }

  if (notes !== undefined) po.notes = notes;
  if (expectedDeliveryDate !== undefined) {
    po.expectedDeliveryDate = expectedDeliveryDate ? new Date(expectedDeliveryDate) : null;
  }

  if (status && status !== po.status) {
    if (status === 'Received') {
      throw new AppError('Use the receive endpoint to mark a purchase order as received.', 400);
    }
    if (!['Pending', 'Ordered', 'Cancelled'].includes(status)) {
      throw new AppError('Invalid purchase order status.', 400);
    }
    po.status = status;
    if (status === 'Ordered' && !po.orderedAt) {
      po.orderedAt = new Date();
    }
    if (status === 'Cancelled') {
      await resolvePONotifications(po._id);
    }
  }

  await po.save();

  const populated = await PurchaseOrder.findById(po._id)
    .populate('supplier', 'name companyName email phone')
    .populate('createdBy', 'name role');

  res.json({
    success: true,
    message: `Purchase order ${po.poNumber} updated.`,
    data: populated,
  });
});

const receivePurchaseOrder = asyncHandler(async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) {
    throw new AppError('Purchase order not found.', 404);
  }

  if (po.status === 'Received') {
    throw new AppError(
      `Purchase order ${po.poNumber} has already been received on ${new Date(po.receivedAt).toLocaleDateString()}.`,
      400
    );
  }

  if (po.status === 'Cancelled') {
    throw new AppError('Cancelled purchase orders cannot be received.', 400);
  }

  // Atomically lock status transition to prevent concurrent double-receive
  const locked = await PurchaseOrder.findOneAndUpdate(
    { _id: po._id, status: { $in: ['Pending', 'Ordered'] } },
    {
      $set: {
        status: 'Received',
        receivedAt: new Date(),
        receivedBy: req.user._id,
        ...(po.orderedAt ? {} : { orderedAt: new Date() }),
      },
    },
    { new: true }
  );

  if (!locked) {
    throw new AppError('Purchase order was already received or modified.', 409);
  }

  for (const item of locked.items) {
    await applyStockMovement({
      productId: item.product,
      type: 'Purchase Received',
      quantity: item.quantity,
      reason: `Received via Purchase Order ${locked.poNumber}`,
      referenceNumber: locked.poNumber,
      purchaseOrderId: locked._id,
      userId: req.user._id,
    });
  }

  await resolvePONotifications(locked._id);

  const populated = await PurchaseOrder.findById(locked._id)
    .populate('supplier', 'name companyName email phone')
    .populate('createdBy', 'name role')
    .populate('receivedBy', 'name role');

  res.json({
    success: true,
    message: `Purchase order ${locked.poNumber} marked as received and stock updated.`,
    data: populated,
  });
});

module.exports = {
  getReorderSuggestions,
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
};
