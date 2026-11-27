const { asyncHandler } = require('../utils/errors');
const { getIntelligenceBundle, generateChatReply } = require('../services/aiProviderService');

const getInsights = asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  const bundle = await getIntelligenceBundle({ forceRefresh, enrichWithLlm: true });

  res.json({
    success: true,
    data: {
      insights: bundle.insights,
      summary: bundle.summary,
      aiMode: bundle.aiMode,
      model: bundle.model,
      generatedAt: bundle.generatedAt,
    },
  });
});

const getForecast = asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  const bundle = await getIntelligenceBundle({ forceRefresh, enrichWithLlm: false });

  res.json({
    success: true,
    data: {
      series: bundle.forecast.series,
      products: bundle.forecast.products,
      summary: bundle.summary,
      generatedAt: bundle.generatedAt,
    },
  });
});

const getInventoryHealth = asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  const bundle = await getIntelligenceBundle({ forceRefresh, enrichWithLlm: true });

  res.json({
    success: true,
    data: {
      ...bundle.health,
      summary: bundle.summary,
      aiMode: bundle.aiMode,
      model: bundle.model,
      generatedAt: bundle.generatedAt,
    },
  });
});

const getReorderRecommendations = asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === 'true';
  const bundle = await getIntelligenceBundle({ forceRefresh, enrichWithLlm: true });

  res.json({
    success: true,
    data: {
      recommendations: bundle.reorderRecommendations,
      summary: bundle.summary,
      aiMode: bundle.aiMode,
      model: bundle.model,
      generatedAt: bundle.generatedAt,
    },
  });
});

const chatWithAi = asyncHandler(async (req, res) => {
  const { message, history } = req.body;
  const result = await generateChatReply({ message, history });

  res.json({
    success: true,
    data: result,
  });
});

module.exports = {
  getInsights,
  getForecast,
  getInventoryHealth,
  getReorderRecommendations,
  chatWithAi,
};
