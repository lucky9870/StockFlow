const express = require('express');
const {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} = require('../controllers/supplierController');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { supplierSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.get('/', getSuppliers);
router.get('/:id', getSupplierById);
router.post('/', authorize('Admin', 'Manager'), validate(supplierSchema), createSupplier);
router.put('/:id', authorize('Admin', 'Manager'), validate(supplierSchema.partial()), updateSupplier);
router.delete('/:id', authorize('Admin', 'Manager'), deleteSupplier);

module.exports = router;
