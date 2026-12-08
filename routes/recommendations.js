// routes/recommendations.js
// GET /api/recommendations?limit=10  (login required, mounted behind authMiddleware)
//
// 200  { source: "ai", recommendations: [...], ... }
// 400  bad limit, or the user has rated fewer than MIN_RATINGS movies
// 502  the AI provider failed or answered with something unusable -> includes popular fallback
// 503  the AI is not configured on the server (no API key)       -> includes popular fallback

const fs = require('fs');
const path = require('path');
const express = require('express');
const repo = require('../repositories/recommendationRepository');
const recommender = require('../services/recommender');
const { AIConfigError, AIProviderError } = require('../services/aiClient');

const router = express.Router();
const MIN_RATINGS = 3;
const LOG_FILE = path.join(__dirname, '..', 'logs', 'ai-calls.jsonl');

// One line per AI call in logs/ai-calls.jsonl: the server log for latency and cost
function logCall(entry) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, JSON.stringify({ time: new Date().toISOString(), ...entry }) + '\n');
  } catch (error) {
    console.error('Could not write AI call log:', error.message);
  }
}

router.get('/', async (req, res, next) => {
  const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    return res.status(400).json({ error: 'limit must be a whole number from 1 to 20' });
  }

  const userId = req.user.id;
  let ratings;
  let watchlistIds;
  try {
    ratings = repo.getAppUserRatings(userId);
    watchlistIds = repo.getAppUserWatchlistIds(userId);
  } catch (error) {
    return next(error);
  }

  if (ratings.length < MIN_RATINGS) {
    return res.status(400).json({
      error: `Rate at least ${MIN_RATINGS} movies to get recommendations (you have rated ${ratings.length}).`,
      ratingsCount: ratings.length,
      minRatings: MIN_RATINGS,
    });
  }

  const started = Date.now();
  try {
    const result = await recommender.recommend(ratings, { limit, fillUp: true, excludeIds: watchlistIds });
    logCall({
      userId, ok: true, provider: result.provider, model: result.model, latencyMs: result.latencyMs,
      inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens, costUsd: result.costUsd,
      accepted: result.stats.accepted, hallucinated: result.stats.hallucinated, otherInvalid: result.stats.otherInvalid,
    });
    return res.json({
      source: 'ai',
      model: result.model,
      basedOn: ratings.length,
      favouriteGenres: result.favouriteGenres,
      latencyMs: result.latencyMs,
      recommendations: result.recommendations,
      rejectedCount: result.rejected.length,
    });
  } catch (error) {
    if (!(error instanceof AIProviderError) && !(error instanceof AIConfigError)) return next(error);
    logCall({ userId, ok: false, latencyMs: Date.now() - started, error: error.message });
    console.error('AI recommendation failed:', error.message);
    const status = error instanceof AIConfigError ? 503 : 502;
    return res.status(status).json({
      error: status === 503
        ? 'AI recommendations are not available right now.'
        : 'The AI service did not answer properly. Showing popular movies instead.',
      source: 'popular-fallback',
      recommendations: recommender.popularFallback(ratings, limit, watchlistIds),
    });
  }
});

module.exports = router;
