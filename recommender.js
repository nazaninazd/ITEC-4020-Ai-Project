// services/recommender.js
// The AI recommendation feature.
//
// 1. Takes a list of ratings (not a user id), so the same code serves app users
//    (routes/recommendations.js) and MovieLens users (eval/runEval.js).
// 2. Gets candidate movies from our database (repositories/recommendationRepository.js).
// 3. Asks the model to choose from those candidates only and explain each choice.
// 4. Checks every answer against the database: an id that is not a candidate, a duplicate,
//    or a title that does not match the id is rejected and counted as a hallucination.

const repo = require('../repositories/recommendationRepository');
const ai = require('./aiClient');

// The model answered, but not with the JSON we asked for -> 502
class AIResponseError extends ai.AIProviderError {}

const HALLUCINATION_PROBLEMS = new Set(['id not in database', 'not in candidate list', 'title does not match id']);
const MAX_LIKED_IN_PROMPT = 30;
const MAX_DISLIKED_IN_PROMPT = 10;

const SYSTEM_PROMPT = [
  'You are the recommendation engine of MovieMatch, a movie website.',
  'You receive a user\'s movie ratings (0.5 to 5 stars) and a numbered list of candidate movies from our database.',
  'Choose the candidates this user is most likely to rate 4 stars or higher.',
  'Rules:',
  '- Only choose movies from the candidate list, and copy the id and title exactly as listed.',
  '- Never invent movies, ids or titles. Never choose a movie the user already rated.',
  '- Each reason is one sentence (max 25 words) that refers to movies or genres from the user\'s ratings.',
  'Answer with JSON only, in this exact shape:',
  '{"recommendations":[{"movieId":123,"title":"Title as listed","reason":"..."}]}',
].join('\n');

function describeMovie(m) {
  return `${m.title} (${m.year ?? 'n/a'}) [${m.genres.join(', ') || 'no genres'}]`;
}

// ratings must be newest first. The sort below keeps that order within the same star rating,
// so when a user has more liked movies than fit, the model sees their most recent favourites.
function buildUserPrompt(ratings, candidates, limit) {
  const byRating = [...ratings].sort((a, b) => b.rating - a.rating);
  const liked = byRating.filter((r) => r.rating >= 3.5).slice(0, MAX_LIKED_IN_PROMPT);
  const disliked = byRating.filter((r) => r.rating <= 2.5).reverse().slice(0, MAX_DISLIKED_IN_PROMPT);

  const lines = [];
  lines.push(`The user rated ${ratings.length} movies.`);
  lines.push('', 'Movies the user liked:');
  lines.push(...(liked.length ? liked.map((r) => `- ${describeMovie(r)}: ${r.rating} stars`) : ['- (none)']));
  if (disliked.length) {
    lines.push('', 'Movies the user disliked:');
    lines.push(...disliked.map((r) => `- ${describeMovie(r)}: ${r.rating} stars`));
  }
  lines.push('', 'Candidate movies (id | title (year) | genres):');
  lines.push(...candidates.map((c) => `${c.id} | ${c.title} (${c.year ?? 'n/a'}) | ${c.genres.join(', ')}`));
  lines.push('', `Return exactly ${limit} recommendations, best first.`);
  return lines.join('\n');
}

// Pull the JSON object out of the model's text (models sometimes wrap it in ```json fences)
function parseModelJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new AIResponseError('The model did not return JSON.');
  let data;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AIResponseError('The model returned JSON that could not be parsed.');
  }
  const list = Array.isArray(data) ? data : data.recommendations;
  if (!Array.isArray(list)) throw new AIResponseError('The model\'s JSON has no "recommendations" list.');
  return list;
}

// "Shawshank Redemption, The (1994)" and "The Shawshank Redemption" both become "shawshankredemption".
// Accents are dropped too, so "Leon" matches "Léon".
function normaliseTitle(title) {
  return String(title || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(\d{4}\)\s*$/, '')
    .trim()
    .replace(/^a\.k\.a\.\s*/, '')
    .replace(/^(.*),\s*(the|a|an|le|la|les|l'|il|el|der|die|das)$/, '$1')
    .replace(/^(the|a|an)\s+/, '')
    .replace(/[^a-z0-9]/g, '');
}

// Every name a title can be written as. MovieLens titles carry alternate names in brackets:
// "Seven (a.k.a. Se7en)" -> "Seven (a.k.a. Se7en)", "Seven", "Se7en"
function titleVariants(title) {
  const text = String(title || '').replace(/\s*\(\d{4}\)\s*$/, '');
  const variants = [text, text.split(' (')[0]];
  for (const match of text.matchAll(/\(([^()]+)\)/g)) variants.push(match[1]);
  return new Set(variants.map(normaliseTitle).filter(Boolean));
}

// Does the title the model wrote name the same movie as the title in our database?
// One of its names must match one of the database names exactly (after normalising),
// so "Alien" does not match "Aliens" and "Toy Story 2" does not match "Toy Story".
function titlesMatch(fromModel, fromDb) {
  if (!fromModel) return true; // no title given: only the id is checked
  const dbNames = titleVariants(fromDb);
  for (const name of titleVariants(fromModel)) {
    if (dbNames.has(name)) return true;
  }
  return false;
}

// Check each item the model returned against the candidate list and the database
function validate(items, candidates, ratings) {
  const candidateById = new Map(candidates.map((c) => [c.id, c]));
  const rated = new Set(ratings.map((r) => r.movieId));
  const seen = new Set();
  const accepted = [];
  const rejected = [];

  for (const item of items) {
    const movieId = Number(item?.movieId ?? item?.id);
    const title = typeof item?.title === 'string' ? item.title : undefined;
    const reason = typeof item?.reason === 'string' ? item.reason.trim() : '';
    let problem = null;

    if (!Number.isInteger(movieId)) problem = 'no valid movie id';
    else if (seen.has(movieId)) problem = 'duplicate';
    else if (!repo.movieExists(movieId)) problem = 'id not in database';
    else if (rated.has(movieId)) problem = 'already rated by the user';
    else if (!candidateById.has(movieId)) problem = 'not in candidate list';
    else if (!titlesMatch(title, candidateById.get(movieId).title)) problem = 'title does not match id';

    if (Number.isInteger(movieId)) seen.add(movieId);
    if (problem) {
      rejected.push({ movieId: Number.isInteger(movieId) ? movieId : null, title: title ?? null, reason, problem,
        dbTitle: Number.isInteger(movieId) ? repo.getMovie(movieId)?.title ?? null : null });
    } else {
      accepted.push({ ...candidateById.get(movieId), reason: reason || 'Matches your favourite genres.', source: 'ai' });
    }
  }
  return { accepted, rejected };
}

/**
 * Recommend movies for a list of ratings.
 * @param {Array<{movieId:number, rating:number, title?:string, genres?:string[]}>} ratings
 * @param {object} options  limit (default 10), candidateCount (default 80),
 *                          fillUp: top up with popular-in-your-genres movies when the model
 *                          returns fewer valid picks (the website uses this; the evaluation does not)
 *                          excludeIds: movies to keep out, e.g. the user's watchlist
 */
async function recommend(ratings, { limit = 10, candidateCount, fillUp = false, excludeIds = [] } = {}) {
  const detailed = ratings[0]?.genres ? ratings : repo.withMovieDetails(ratings);
  const { candidates, favouriteGenres } = repo.getCandidates(detailed, {
    limit: candidateCount || Number(process.env.CANDIDATE_COUNT) || 80,
    excludeIds,
  });

  const system = SYSTEM_PROMPT;
  const user = buildUserPrompt(detailed, candidates, limit);
  const response = await ai.complete({ system, user, mockInput: { ratings: detailed, candidates, limit } });

  let items;
  try {
    items = parseModelJson(response.text);
  } catch (error) {
    if (response.stopReason === 'max_tokens') {
      throw new AIResponseError('The model ran out of output tokens before finishing. Raise AI_MAX_OUTPUT_TOKENS in .env.');
    }
    throw error;
  }
  const { accepted, rejected } = validate(items, candidates, detailed);
  const aiPicks = accepted.slice(0, limit);

  let recommendations = aiPicks;
  if (fillUp && aiPicks.length < limit) {
    const used = new Set(aiPicks.map((m) => m.id));
    const extra = candidates.filter((c) => !used.has(c.id)).slice(0, limit - aiPicks.length)
      .map((c) => ({ ...c, reason: `Popular with MovieLens users who like ${favouriteGenres.join(', ')}.`, source: 'popular' }));
    recommendations = aiPicks.concat(extra);
  }

  return {
    recommendations,
    rejected,
    stats: {
      returnedByModel: items.length,
      accepted: aiPicks.length,
      // Claims not supported by our database: a made-up id, a movie outside the list, a wrong title
      hallucinated: rejected.filter((r) => HALLUCINATION_PROBLEMS.has(r.problem)).length,
      // Broke a rule but did not invent anything: duplicates, already-rated movies, missing id
      otherInvalid: rejected.filter((r) => !HALLUCINATION_PROBLEMS.has(r.problem)).length,
    },
    favouriteGenres,
    candidateCount: candidates.length,
    candidateIds: candidates.map((c) => c.id),
    provider: response.provider,
    model: response.model,
    latencyMs: response.latencyMs,
    usage: { inputTokens: response.inputTokens, outputTokens: response.outputTokens },
    costUsd: ai.costOf(response.inputTokens, response.outputTokens),
  };
}

// Baseline used when the AI fails, and in the evaluation: most-rated movies the user has not rated
function popularFallback(ratings, limit = 10, excludeIds = []) {
  return repo.getPopularUnseen(ratings, limit, excludeIds).map((m) => ({ ...m, reason: 'One of the most-rated movies on MovieLens.', source: 'popular' }));
}

module.exports = { recommend, popularFallback, AIResponseError, HALLUCINATION_PROBLEMS, normaliseTitle, titlesMatch, buildUserPrompt };
