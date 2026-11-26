const { Notification } = require('../models/Notification');
const { AppError, asyncHandler } = require('../utils/errors');

const getNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 25));
  const [items, unreadCount] = await Promise.all([
    Notification.find().sort({ isRead: 1, createdAt: -1 }).limit(limit).lean(),
    Notification.countDocuments({ isRead: false }),
  ]);

  res.json({
    success: true,
    data: {
      items,
      unreadCount,
    },
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findByIdAndUpdate(
    req.params.id,
    { $set: { isRead: true } },
    { new: true }
  );

  if (!notification) {
    throw new AppError('Notification not found.', 404);
  }

  res.json({
    success: true,
    data: notification,
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ isRead: false }, { $set: { isRead: true } });

  res.json({
    success: true,
    message: 'All notifications marked as read.',
  });
});

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
};
