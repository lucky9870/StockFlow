const express = require('express');
const {
  getDashboardData,
  getInventoryReport,
  getMovementReport,
  getLowStockReport,
  getReorderReport,
} = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/dashboard', getDashboardData);
router.get('/inventory', authorize('Admin', 'Manager', 'Staff'), getInventoryReport);
router.get('/movements', authorize('Admin', 'Manager', 'Staff'), getMovementReport);
router.get('/low-stock', authorize('Admin', 'Manager', 'Staff'), getLowStockReport);
router.get('/reorders', authorize('Admin', 'Manager'), getReorderReport);

module.exports = router;
