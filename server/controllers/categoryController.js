const Category = require('../models/Category');
const { Product } = require('../models/Product');
const { AppError, asyncHandler } = require('../utils/errors');

const getCategories = asyncHandler(async (req, res) => {
  const search = req.query.search ? req.query.search.trim().toLowerCase() : '';

  const [categories, productStats] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: '$category',
          productCount: { $sum: 1 },
          totalUnits: { $sum: '$currentStock' },
          totalValue: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
          lowStockCount: {
            $sum: { $cond: [{ $in: ['$stockStatus', ['Low Stock', 'Out of Stock']] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const statMap = new Map(productStats.map((s) => [String(s._id), s]));

  let enriched = categories.map((cat) => {
    const stat = statMap.get(String(cat._id));
    return {
      ...cat,
      productCount: stat?.productCount || 0,
      totalUnits: stat?.totalUnits || 0,
      totalValue: Number((stat?.totalValue || 0).toFixed(2)),
      lowStockCount: stat?.lowStockCount || 0,
    };
  });

  if (search) {
    enriched = enriched.filter(
      (c) =>
        c.name.toLowerCase().includes(search) ||
        (c.description && c.description.toLowerCase().includes(search))
    );
  }

  res.json({
    success: true,
    data: enriched,
  });
});

const createCategory = asyncHandler(async (req, res) => {
  const { name, description, color } = req.body;
  const existing = await Category.findOne({
    name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
  });
  if (existing) {
    throw new AppError(`Category "${name}" already exists.`, 409);
  }

  const category = await Category.create({
    name: name.trim(),
    description: description || '',
    color: color || '#2563EB',
  });

  res.status(201).json({
    success: true,
    message: 'Category created successfully.',
    data: {
      ...category.toObject(),
      productCount: 0,
      totalUnits: 0,
      totalValue: 0,
      lowStockCount: 0,
    },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }

  const { name, description, color } = req.body;
  if (name) {
    const duplicate = await Category.findOne({
      name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      _id: { $ne: category._id },
    });
    if (duplicate) {
      throw new AppError(`Category "${name}" already exists.`, 409);
    }
    category.name = name.trim();
  }
  if (description !== undefined) category.description = description;
  if (color !== undefined) category.color = color;

  await category.save();

  res.json({
    success: true,
    message: 'Category updated successfully.',
    data: category,
  });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }

  const reassignTo = req.body?.reassignToCategoryId || req.query?.reassignToCategoryId;
  const assignedCount = await Product.countDocuments({ category: category._id, isActive: true });

  if (assignedCount > 0) {
    if (!reassignTo) {
      throw new AppError(
        `Cannot delete "${category.name}" because ${assignedCount} product(s) are assigned to it. Select a category to reassign them first.`,
        400
      );
    }
    if (String(reassignTo) === String(category._id)) {
      throw new AppError('Reassignment target category must be different.', 400);
    }
    const targetCategory = await Category.findById(reassignTo);
    if (!targetCategory) {
      throw new AppError('Target reassignment category not found.', 404);
    }

    await Product.updateMany(
      { category: category._id },
      { $set: { category: targetCategory._id } }
    );
  }

  await Category.deleteOne({ _id: category._id });

  res.json({
    success: true,
    message:
      assignedCount > 0
        ? `Reassigned ${assignedCount} product(s) and deleted "${category.name}".`
        : `Category "${category.name}" deleted.`,
  });
});

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
