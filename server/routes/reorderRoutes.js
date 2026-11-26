const express = require('express');
const {
  getReorderSuggestions,
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
} = require('../controllers/reorderController');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createPurchaseOrderSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.get('/suggestions', getReorderSuggestions);
router.get('/', getPurchaseOrders);
router.get('/:id', getPurchaseOrderById);
router.post('/', authorize('Admin', 'Manager'), validate(createPurchaseOrderSchema), createPurchaseOrder);
router.put('/:id', authorize('Admin', 'Manager'), updatePurchaseOrder);
router.post('/:id/receive', authorize('Admin', 'Manager'), receivePurchaseOrder);

module.exports = router;
