const Settings = require('../models/Settings');
const { asyncHandler } = require('../utils/errors');

const getSettings = asyncHandler(async (req, res) => {
  let settings = await Settings.findOne({ singletonKey: 'default' });
  if (!settings) {
    settings = await Settings.create({ singletonKey: 'default' });
  }

  res.json({
    success: true,
    data: settings,
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  let settings = await Settings.findOne({ singletonKey: 'default' });
  if (!settings) {
    settings = new Settings({ singletonKey: 'default' });
  }

  const {
    businessName,
    businessLogo,
    currency,
    currencySymbol,
    timezone,
    defaultLowStockThreshold,
    notificationPreferences,
  } = req.body;

  if (businessName !== undefined) settings.businessName = businessName;
  if (businessLogo !== undefined) settings.businessLogo = businessLogo;
  if (currency !== undefined) settings.currency = currency;
  if (currencySymbol !== undefined) settings.currencySymbol = currencySymbol;
  if (timezone !== undefined) settings.timezone = timezone;
  if (defaultLowStockThreshold !== undefined) {
    settings.defaultLowStockThreshold = Number(defaultLowStockThreshold);
  }
  if (notificationPreferences) {
    settings.notificationPreferences = {
      ...settings.notificationPreferences.toObject?.(),
      ...settings.notificationPreferences,
      ...notificationPreferences,
    };
  }

  await settings.save();

  res.json({
    success: true,
    message: 'Settings saved successfully.',
    data: settings,
  });
});

module.exports = {
  getSettings,
  updateSettings,
};
