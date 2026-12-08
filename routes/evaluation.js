// routes/evaluation.js
// GET /api/evaluation -> the latest evaluation results (eval/results.json, written by eval/runEval.js)
// Public on purpose, so the marker can open the Evaluation page without an account.

const fs = require('fs');
const path = require('path');
const express = require('express');

const router = express.Router();
const RESULTS_FILE = path.join(__dirname, '..', 'eval', 'results.json');

router.get('/', (req, res, next) => {
  if (!fs.existsSync(RESULTS_FILE)) {
    return res.status(404).json({ error: 'No evaluation results yet. Run "npm run eval" on the server first.' });
  }
  try {
    const results = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8'));
    // The page needs the summary, the per-user table and the examples, not every raw answer
    const { perUser, ...rest } = results;
    res.json({ ...rest, perUser: perUser.map(({ rawRecommendations, ...row }) => row) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
