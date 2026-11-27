const express = require('express');
const { z } = require('zod');
const {
  getInsights,
  getForecast,
  getInventoryHealth,
  getReorderRecommendations,
  chatWithAi,
} = require('../controllers/aiController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const aiReadLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 40 });
const aiChatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 15,
  message: 'AI chat rate limit reached. Please wait a few seconds before sending another message.',
});

const chatSchema = z.object({
  message: z.string().trim().min(2, 'Please enter a question (at least 2 characters)').max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1500),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

router.use(protect);

router.get('/insights', aiReadLimiter, getInsights);
router.get('/forecast', aiReadLimiter, getForecast);
router.get('/inventory-health', aiReadLimiter, getInventoryHealth);
router.get('/reorder-recommendations', aiReadLimiter, getReorderRecommendations);
router.post('/chat', aiChatLimiter, validate(chatSchema), chatWithAi);

module.exports = router;
