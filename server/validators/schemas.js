const { z } = require('zod');
const { PRODUCT_UNITS } = require('../models/Product');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  phone: z.string().trim().optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  avatar: z.string().trim().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(100),
});

const productCreateSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(140),
  sku: z.string().trim().min(2, 'SKU must be at least 2 characters').max(40),
  description: z.string().trim().max(1000).optional().default(''),
  category: z.string().min(1, 'Category is required'),
  supplier: z.string().min(1, 'Supplier is required'),
  currentStock: z.coerce.number().min(0, 'Current stock cannot be negative'),
  minStockLevel: z.coerce.number().min(0, 'Minimum stock level cannot be negative'),
  maxStockLevel: z.union([z.coerce.number().min(0), z.literal(''), z.null()]).optional(),
  unit: z.enum(PRODUCT_UNITS),
  costPrice: z.coerce.number().min(0, 'Cost price cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  barcode: z.string().trim().max(64).optional().nullable(),
});

const productUpdateSchema = productCreateSchema.partial();

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  description: z.string().trim().max(300).optional().default(''),
  color: z.string().trim().max(20).optional().default('#2563EB'),
});

const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(100),
  companyName: z.string().trim().min(1, 'Company name is required').max(120),
  contactPerson: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().min(6, 'Valid phone number is required').max(30),
  address: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

const stockOperationSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  reason: z.string().trim().min(2, 'Reason is required').max(240),
  referenceNumber: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

const stockAdjustmentSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.coerce.number().min(0).optional(),
  direction: z.enum(['increase', 'decrease']).optional(),
  targetStock: z.union([z.coerce.number().min(0), z.literal(''), z.null()]).optional(),
  reason: z.string().trim().min(2, 'Reason is required').max(240),
  referenceNumber: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

const createPurchaseOrderSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  status: z.enum(['Pending', 'Ordered']).optional().default('Pending'),
  notes: z.string().trim().max(500).optional().default(''),
  expectedDeliveryDate: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
        unitCost: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, 'At least one item is required'),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  productCreateSchema,
  productUpdateSchema,
  categorySchema,
  supplierSchema,
  stockOperationSchema,
  stockAdjustmentSchema,
  createPurchaseOrderSchema,
};
