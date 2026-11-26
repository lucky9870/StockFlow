const express = require('express');
const {
  stockIn,
  stockOut,
  stockAdjustment,
  stockReturn,
  getMovements,
  exportMovementsCsv,
} = require('../controllers/stockController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { stockOperationSchema, stockAdjustmentSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.get('/movements', getMovements);
router.get('/movements/export/csv', exportMovementsCsv);
router.post('/in', validate(stockOperationSchema), stockIn);
router.post('/out', validate(stockOperationSchema), stockOut);
router.post('/return', validate(stockOperationSchema), stockReturn);
router.post('/adjustment', validate(stockAdjustmentSchema), stockAdjustment);

module.exports = router;
