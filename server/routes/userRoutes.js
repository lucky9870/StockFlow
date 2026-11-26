const express = require('express');
const { getUsers, updateUserRole } = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('Admin'));

router.get('/', getUsers);
router.put('/:id', updateUserRole);

module.exports = router;
