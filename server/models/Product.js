const mongoose = require('mongoose');

const STOCK_STATUSES = ['In Stock', 'Low Stock', 'Out of Stock'];
const PRODUCT_UNITS = ['piece', 'kg', 'litre', 'box', 'pack', 'dozen', 'bottle', 'gram', 'meter'];

function computeStockStatus(currentStock, minStockLevel) {
  const qty = Number(currentStock) || 0;
  const min = Number(minStockLevel) || 0;
  if (qty <= 0) return 'Out of Stock';
  if (qty <= min) return 'Low Stock';
  return 'In Stock';
}

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [140, 'Product name cannot exceed 140 characters'],
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [40, 'SKU cannot exceed 40 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Supplier is required'],
    },
    currentStock: {
      type: Number,
      required: true,
      min: [0, 'Current stock cannot be negative'],
      default: 0,
    },
    minStockLevel: {
      type: Number,
      required: true,
      min: [0, 'Minimum stock level cannot be negative'],
      default: 10,
    },
    maxStockLevel: {
      type: Number,
      min: [0, 'Maximum stock level cannot be negative'],
      default: null,
    },
    unit: {
      type: String,
      enum: PRODUCT_UNITS,
      default: 'piece',
      required: true,
    },
    costPrice: {
      type: Number,
      required: [true, 'Cost price is required'],
      min: [0, 'Cost price cannot be negative'],
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    barcode: {
      type: String,
      trim: true,
      default: undefined,
    },
    stockStatus: {
      type: String,
      enum: STOCK_STATUSES,
      default: 'In Stock',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ name: 'text', sku: 'text', description: 'text' });
productSchema.index({ category: 1 });
productSchema.index({ supplier: 1 });
productSchema.index({ stockStatus: 1 });
productSchema.index({ barcode: 1 }, { sparse: true });

productSchema.pre('save', function updateStatusBeforeSave(next) {
  if (this.currentStock < 0) {
    return next(new Error('Stock quantity cannot be negative'));
  }
  this.stockStatus = computeStockStatus(this.currentStock, this.minStockLevel);
  next();
});

module.exports = {
  Product: mongoose.model('Product', productSchema),
  STOCK_STATUSES,
  PRODUCT_UNITS,
  computeStockStatus,
};
