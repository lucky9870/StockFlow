const { User, USER_ROLES } = require('../models/User');
const { AppError, asyncHandler } = require('../utils/errors');

const getUsers = asyncHandler(async (req, res) => {
  const users = await User.find().sort({ createdAt: 1 }).lean();
  res.json({
    success: true,
    data: users,
  });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { role, isActive } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  if (String(user._id) === String(req.user._id) && role && role !== user.role) {
    throw new AppError('You cannot change your own role.', 400);
  }

  if (role) {
    if (!USER_ROLES.includes(role)) {
      throw new AppError('Invalid role.', 400);
    }
    user.role = role;
  }

  if (isActive !== undefined) {
    if (String(user._id) === String(req.user._id) && !isActive) {
      throw new AppError('You cannot deactivate your own account.', 400);
    }
    user.isActive = Boolean(isActive);
  }

  await user.save();

  res.json({
    success: true,
    message: 'User updated successfully.',
    data: user,
  });
});

module.exports = {
  getUsers,
  updateUserRole,
};
