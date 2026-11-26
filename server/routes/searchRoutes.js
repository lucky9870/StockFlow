const express = require('express');
const { protect } = require('../middleware/auth');
const { Product } = require('../models/Product');
const Supplier = require('../models/Supplier');
const Category = require('../models/Category');
const { PurchaseOrder } = require('../models/PurchaseOrder');
const { asyncHandler } = require('../utils/errors');

const router = express.Router();

router.get(
  '/',
  protect,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({
        success: true,
        data: { products: [], suppliers: [], categories: [], purchaseOrders: [] },
      });
    }

    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    const [products, suppliers, categories, purchaseOrders] = await Promise.all([
      Product.find({ isActive: true, $or: [{ name: regex }, { sku: regex }, { barcode: regex }] })
        .select('name sku currentStock unit stockStatus sellingPrice')
        .limit(5)
        .lean(),
      Supplier.find({
        isActive: true,
        $or: [{ name: regex }, { companyName: regex }, { email: regex }],
      })
        .select('name companyName email phone')
        .limit(4)
        .lean(),
      Category.find({ name: regex }).select('name color').limit(4).lean(),
      PurchaseOrder.find({ poNumber: regex })
        .select('poNumber status totalEstimatedCost')
        .limit(4)
        .lean(),
    ]);

    res.json({
      success: true,
      data: { products, suppliers, categories, purchaseOrders },
    });
  })
);

module.exports = router;
