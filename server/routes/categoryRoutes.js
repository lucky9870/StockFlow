const express = require('express');
const {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { categorySchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.get('/', getCategories);
router.post('/', authorize('Admin', 'Manager'), validate(categorySchema), createCategory);
router.put('/:id', authorize('Admin', 'Manager'), validate(categorySchema.partial()), updateCategory);
router.delete('/:id', authorize('Admin', 'Manager'), deleteCategory);

module.exports = router;
