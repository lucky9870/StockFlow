const express = require('express');
const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkActionProducts,
  exportProductsCsv,
} = require('../controllers/productController');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { productCreateSchema, productUpdateSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.get('/export/csv', exportProductsCsv);
router.post('/bulk', authorize('Admin', 'Manager'), bulkActionProducts);

router.get('/', getProducts);
router.get('/:id', getProductById);
router.post('/', authorize('Admin', 'Manager'), validate(productCreateSchema), createProduct);
router.put('/:id', authorize('Admin', 'Manager'), validate(productUpdateSchema), updateProduct);
router.delete('/:id', authorize('Admin', 'Manager'), deleteProduct);

module.exports = router;
