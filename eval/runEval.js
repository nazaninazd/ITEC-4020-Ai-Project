// eval/runEval.js
// Measures the AI recommender on the labelled test set (eval/testset.json).
// Run with:  npm run eval                 (all users in the test set)
//            node eval/runEval.js 5       (only the first 5 users: a quick, cheap check)
//
// For every test user the recommender sees only the user's history and returns 10 movies.
// A hit is a recommended movie that is in the user's hidden labels.
//   Precision@10 = hits / 10            Recall@10 = hits / number of hidden labels
// The same is done for two baselines that use no AI, so we can tell whether the AI adds anything:
//   "Most popular"           the 10 most-rated movies the user has not rated
//   "Popular in your genres" the first 10 of the candidate list the AI chooses from
// Also recorded: hallucination rate, latency per request, tokens and cost per 100 requests.
// Results go to eval/results.json (shown on the Evaluation page) and eval/results.csv.

require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const repo = require('../repositories/recommendationRepository');
const recommender = require('../services/recommender');
const { getConfig, AIProviderError } = require('../services/aiClient');

const K = 10;
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY) || 3;
const testSet = JSON.parse(fs.readFileSync(path.join(__dirname, 'testset.json'), 'utf8'));
const onlyFirst = Number(process.argv[2]) || testSet.users.length;
const users = testSet.users.slice(0, onlyFirst);

function score(ids, hidden) {
  const hiddenIds = new Set(hidden.map((h) => h.movieId));
  const hits = ids.slice(0, K).filter((id) => hiddenIds.has(id)).length;
  return { hits, precision: hits / K, recall: hits / hidden.length };
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function percentile(xs, p) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}
const round = (x, d = 4) => (x === null || x === undefined ? null : Math.round(x * 10 ** d) / 10 ** d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function recommendWithRetry(ratings) {
  try {
    return await recommender.recommend(ratings, { limit: K, fillUp: false });
  } catch (error) {
    if (!(error instanceof AIProviderError)) throw error;
    await sleep(2000);
    return recommender.recommend(ratings, { limit: K, fillUp: false }); // one retry
  }
}

async function evaluateUser(user) {
  // History is stored oldest first; the website passes ratings newest first, so do the same here
  const ratings = repo.withMovieDetails([...user.history].reverse().map(([movieId, rating]) => ({ movieId, rating })));
  const hiddenIds = new Set(user.hidden.map((h) => h.movieId));

  const popular = recommender.popularFallback(ratings, K).map((m) => m.id);
  const { candidates } = repo.getCandidates(ratings, { limit: Number(process.env.CANDIDATE_COUNT) || 80 });
  const genrePopular = candidates.slice(0, K).map((m) => m.id);
  const coverage = user.hidden.filter((h) => candidates.some((c) => c.id === h.movieId)).length / user.hidden.length;

  const row = {
    userId: user.userId,
    historyCount: user.historyCount,
    hiddenCount: user.hidden.length,
    candidateCoverage: round(coverage),
    popular: score(popular, user.hidden),
    genrePopular: score(genrePopular, user.hidden),
  };

  try {
    const result = await recommendWithRetry(ratings);
    const aiIds = result.recommendations.map((m) => m.id);
    Object.assign(row, {
      ok: true,
      ai: score(aiIds, user.hidden),
      returnedByModel: result.stats.returnedByModel,
      accepted: result.stats.accepted,
      hallucinated: result.stats.hallucinated,
      otherInvalid: result.stats.otherInvalid,
      latencyMs: result.latencyMs,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      costUsd: result.costUsd,
      rejected: result.rejected.map((r) => ({ ...r, userId: user.userId })),
      rawRecommendations: result.recommendations.map((m) => ({
        id: m.id, title: m.title, year: m.year, reason: m.reason, hit: hiddenIds.has(m.id),
      })),
    });
  } catch (error) {
    Object.assign(row, { ok: false, error: error.message });
  }
  return row;
}

async function main() {
  const cfg = getConfig();
  console.log(`Evaluating ${users.length} users with ${cfg.provider} / ${cfg.model} (k=${K}, ${CONCURRENCY} at a time)...`);
  if (cfg.provider === 'mock') console.log('WARNING: mock provider. These numbers are NOT a real model and must not be reported.');

  const rows = new Array(users.length);
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < users.length) {
      const i = next++;
      rows[i] = await evaluateUser(users[i]);
      done++;
      const r = rows[i];
      console.log(`[${done}/${users.length}] user ${r.userId}: `
        + (r.ok ? `AI hits ${r.ai.hits}, popular ${r.popular.hits}, genre-popular ${r.genrePopular.hits}, ${r.latencyMs} ms`
          : `FAILED (${r.error})`));
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const okRows = rows.filter((r) => r.ok);
  const failed = rows.length - okRows.length;
  if (!okRows.length) {
    console.error('Every request failed, so no results were saved. Check the API key and model name in .env.');
    process.exit(1);
  }

  // All methods are compared on the same users: the ones where the AI call succeeded
  const method = (name, label) => ({
    method: label,
    precisionAtK: round(mean(okRows.map((r) => r[name].precision))),
    recallAtK: round(mean(okRows.map((r) => r[name].recall))),
    totalHits: okRows.reduce((s, r) => s + r[name].hits, 0),
    usersWithAHit: okRows.filter((r) => r[name].hits > 0).length,
  });

  const latencies = okRows.map((r) => r.latencyMs);
  const returned = okRows.reduce((s, r) => s + r.returnedByModel, 0);
  const hallucinated = okRows.reduce((s, r) => s + r.hallucinated, 0);
  const costs = okRows.map((r) => r.costUsd).filter((c) => c !== null);

  const summary = {
    k: K,
    usersEvaluated: rows.length,
    usersSucceeded: okRows.length,
    usersFailed: failed,
    labelsEvaluated: okRows.reduce((s, r) => s + r.hiddenCount, 0),
    methods: [
      method('ai', `AI (${cfg.model})`),
      method('genrePopular', 'Popular in your genres (no AI)'),
      method('popular', 'Most popular overall (no AI)'),
    ],
    hallucination: {
      itemsReturned: returned,
      itemsHallucinated: hallucinated,
      itemRate: round(returned ? hallucinated / returned : 0),
      responsesWithHallucination: okRows.filter((r) => r.hallucinated > 0).length,
      responseRate: round(okRows.filter((r) => r.hallucinated > 0).length / okRows.length),
      otherInvalidItems: okRows.reduce((s, r) => s + r.otherInvalid, 0),
    },
    latencyMs: { mean: Math.round(mean(latencies)), p50: percentile(latencies, 0.5), p95: percentile(latencies, 0.95) },
    tokens: {
      meanInput: Math.round(mean(okRows.map((r) => r.inputTokens))),
      meanOutput: Math.round(mean(okRows.map((r) => r.outputTokens))),
    },
    costPer100RequestsUsd: costs.length ? round(mean(costs) * 100, 4) : null,
    pricesUsed: costs.length ? {
      inputPerMillionTokens: Number(process.env.AI_PRICE_INPUT_PER_MTOK),
      outputPerMillionTokens: Number(process.env.AI_PRICE_OUTPUT_PER_MTOK),
    } : null,
    meanCandidateCoverage: round(mean(okRows.map((r) => r.candidateCoverage))),
  };

  // Examples for the report and the Evaluation page: wrong answers first
  // Real hallucinations (made-up id, movie outside the list, wrong title) first, then rule-breaks
  const isHallucination = (r) => recommender.HALLUCINATION_PROBLEMS.has(r.problem);
  const allRejected = okRows.flatMap((r) => r.rejected);
  const hallucinationExamples = [...allRejected.filter(isHallucination), ...allRejected.filter((r) => !isHallucination(r))].slice(0, 6);
  const missExamples = okRows.filter((r) => r.ai.hits === 0).slice(0, 2).map((r) => ({
    userId: r.userId,
    aiPicks: r.rawRecommendations.slice(0, 5).map((m) => `${m.title} (${m.year})`),
    userActuallyLiked: users.find((u) => u.userId === r.userId).hidden.slice(0, 5).map((h) => `${h.title} (${h.year})`),
  }));
  const best = [...okRows].sort((a, b) => b.ai.hits - a.ai.hits)[0];
  const hitExample = best && best.ai.hits > 0 ? {
    userId: best.userId,
    hits: best.rawRecommendations.filter((m) => m.hit).map((m) => ({ title: `${m.title} (${m.year})`, reason: m.reason })),
  } : null;

  const results = {
    createdAt: new Date().toISOString(),
    provider: cfg.provider,
    model: cfg.model,
    isMock: cfg.provider === 'mock',
    testSet: {
      file: 'eval/testset.json',
      source: testSet.source,
      selection: testSet.method.users,
      split: testSet.method.split,
      label: testSet.method.label,
      usersInFile: testSet.summary.users,
      labelsInFile: testSet.summary.totalLabels,
      usersUsedInThisRun: users.length,
    },
    summary,
    examples: { hallucinations: hallucinationExamples, misses: missExamples, hit: hitExample },
    perUser: rows.map(({ rejected, ...r }) => r),
  };

  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 1));

  const csv = ['user_id,history,hidden,coverage,ai_hits,ai_p10,ai_r10,genre_pop_hits,pop_hits,hallucinated,latency_ms,input_tokens,output_tokens,cost_usd,ok'];
  for (const r of rows) {
    csv.push([r.userId, r.historyCount, r.hiddenCount, r.candidateCoverage, r.ai?.hits ?? '', round(r.ai?.precision) ?? '',
      round(r.ai?.recall) ?? '', r.genrePopular.hits, r.popular.hits, r.hallucinated ?? '', r.latencyMs ?? '',
      r.inputTokens ?? '', r.outputTokens ?? '', r.costUsd ?? '', r.ok].join(','));
  }
  fs.writeFileSync(path.join(__dirname, 'results.csv'), csv.join('\n') + '\n');

  console.log('\nSaved eval/results.json and eval/results.csv');
  console.table(summary.methods);
  console.log('Hallucination rate (items):', summary.hallucination.itemRate,
    '| latency mean/p95 ms:', summary.latencyMs.mean, '/', summary.latencyMs.p95,
    '| cost per 100 requests ($):', summary.costPer100RequestsUsd ?? 'not set (add prices to .env)',
    '| failed requests:', failed);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
