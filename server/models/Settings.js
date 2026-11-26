const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'default',
      unique: true,
    },
    businessName: {
      type: String,
      trim: true,
      default: 'StockFlow Retail & Trading Co.',
    },
    businessLogo: {
      type: String,
      trim: true,
      default: '',
    },
    currency: {
      type: String,
      trim: true,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      trim: true,
      default: '₹',
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    defaultLowStockThreshold: {
      type: Number,
      min: 0,
      default: 10,
    },
    notificationPreferences: {
      lowStockAlerts: { type: Boolean, default: true },
      outOfStockAlerts: { type: Boolean, default: true },
      poReminders: { type: Boolean, default: true },
      adjustmentAlerts: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Settings', settingsSchema);
