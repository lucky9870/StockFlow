const Supplier = require('../models/Supplier');
const { Product } = require('../models/Product');
const { PurchaseOrder } = require('../models/PurchaseOrder');
const { AppError, asyncHandler } = require('../utils/errors');

const getSuppliers = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.search) {
    const regex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { name: regex },
      { companyName: regex },
      { contactPerson: regex },
      { email: regex },
      { phone: regex },
    ];
  }

  const [suppliers, productCounts, poCounts] = await Promise.all([
    Supplier.find(filter).sort({ companyName: 1 }).lean(),
    Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$supplier', count: { $sum: 1 } } },
    ]),
    PurchaseOrder.aggregate([
      { $group: { _id: '$supplier', count: { $sum: 1 }, totalSpent: { $sum: '$totalEstimatedCost' } } },
    ]),
  ]);

  const prodMap = new Map(productCounts.map((p) => [String(p._id), p.count]));
  const poMap = new Map(poCounts.map((p) => [String(p._id), p]));

  const enriched = suppliers.map((sup) => ({
    ...sup,
    productCount: prodMap.get(String(sup._id)) || 0,
    orderCount: poMap.get(String(sup._id))?.count || 0,
    totalOrderValue: Number((poMap.get(String(sup._id))?.totalSpent || 0).toFixed(2)),
  }));

  res.json({
    success: true,
    data: enriched,
  });
});

const getSupplierById = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findOne({ _id: req.params.id, isActive: true }).lean();
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  const [products, purchaseOrders] = await Promise.all([
    Product.find({ supplier: supplier._id, isActive: true })
      .populate('category', 'name color')
      .sort({ name: 1 })
      .lean(),
    PurchaseOrder.find({ supplier: supplier._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      ...supplier,
      products,
      purchaseOrders,
    },
  });
});

const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.create(req.body);
  res.status(201).json({
    success: true,
    message: 'Supplier added successfully.',
    data: {
      ...supplier.toObject(),
      productCount: 0,
      orderCount: 0,
      totalOrderValue: 0,
    },
  });
});

const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findOne({ _id: req.params.id, isActive: true });
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  Object.assign(supplier, req.body);
  await supplier.save();

  res.json({
    success: true,
    message: 'Supplier updated successfully.',
    data: supplier,
  });
});

const deleteSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findOne({ _id: req.params.id, isActive: true });
  if (!supplier) {
    throw new AppError('Supplier not found.', 404);
  }

  const productCount = await Product.countDocuments({ supplier: supplier._id, isActive: true });
  if (productCount > 0) {
    throw new AppError(
      `Cannot delete "${supplier.companyName}" while ${productCount} active product(s) are linked to it. Reassign those products to another supplier first.`,
      400
    );
  }

  await Supplier.deleteOne({ _id: supplier._id });

  res.json({
    success: true,
    message: `Supplier "${supplier.companyName}" deleted.`,
  });
});

module.exports = {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
