// repositories/recommendationRepository.js
// Data layer for the AI recommendation feature and its evaluation.
// Every SQL query the recommender needs lives here, not in the routes or the AI service.
//
// Two databases are used:
//   moviematch.db  movies + the 100,836 MovieLens ratings (Suning's import)
//   users.db       app users and the ratings they give in MovieMatch (Ishrat's part)

const path = require('path');
const Database = require('better-sqlite3');

const ROOT = path.join(__dirname, '..');
const movieDb = new Database(path.join(ROOT, 'moviematch.db'), { readonly: true });
// Opened on first use, so the evaluation scripts also run where users.db does not exist yet
let usersDb;
function getUsersDb() {
  if (!usersDb) usersDb = new Database(process.env.USERS_DB_PATH || path.join(ROOT, 'users.db'), { readonly: true });
  return usersDb;
}

function splitGenres(text) {
  return !text || text === '(no genres listed)' ? [] : text.split('|');
}

// ---------------------------------------------------------------------------
// Popularity table, loaded once when the server starts.
// About 9,700 rows: every movie with how many MovieLens ratings it has.
// Kept in memory so building a candidate list does not re-scan 100,000 ratings.
// ---------------------------------------------------------------------------
const popularity = movieDb.prepare(`
  SELECT m.movie_id, m.title, m.year, m.genres,
         COUNT(r.rating)          AS num_ratings,
         ROUND(AVG(r.rating), 2)  AS avg_rating
  FROM movies m
  JOIN ratings r ON r.movie_id = m.movie_id
  GROUP BY m.movie_id
  ORDER BY num_ratings DESC, avg_rating DESC
`).all().map((row) => ({
  id: row.movie_id,
  title: row.title,
  year: row.year,
  genres: splitGenres(row.genres),
  numRatings: row.num_ratings,
  avgRating: row.avg_rating,
}));

const getMovieStmt = movieDb.prepare('SELECT movie_id, title, year, genres FROM movies WHERE movie_id = ?');

// One movie by id, or undefined
function getMovie(id) {
  const row = getMovieStmt.get(id);
  return row && { id: row.movie_id, title: row.title, year: row.year, genres: splitGenres(row.genres) };
}

// Does this movie id exist in our database at all?
function movieExists(id) {
  return Number.isInteger(id) && getMovieStmt.get(id) !== undefined;
}

// Add title / year / genres to a list of { movieId, rating }
function withMovieDetails(ratings) {
  const result = [];
  for (const r of ratings) {
    const movie = getMovie(r.movieId);
    if (movie) result.push({ ...movie, movieId: movie.id, rating: r.rating });
  }
  return result;
}

// Ratings a MovieMatch user saved in the app (users.db), with movie details from moviematch.db
function getAppUserRatings(userId) {
  const rows = getUsersDb().prepare(
    'SELECT movie_id, rating FROM ratings WHERE user_id = ? ORDER BY created_at DESC'
  ).all(userId);
  return withMovieDetails(rows.map((r) => ({ movieId: r.movie_id, rating: r.rating })));
}

// Movie ids on a MovieMatch user's watchlist (users.db). Kept out of their recommendations,
// because the user has already chosen to watch them.
function getAppUserWatchlistIds(userId) {
  return getUsersDb().prepare('SELECT movie_id FROM watchlist WHERE user_id = ?').all(userId).map((r) => r.movie_id);
}

// Ratings of one MovieLens user (moviematch.db), oldest first. Used to build the test set.
function getMovieLensUserRatings(userId) {
  return movieDb.prepare(
    'SELECT movie_id AS movieId, rating, rated_at AS ratedAt FROM ratings WHERE user_id = ? ORDER BY rated_at, movie_id'
  ).all(userId);
}

// MovieLens users and how many ratings each has
function listMovieLensUsers() {
  return movieDb.prepare(
    'SELECT user_id AS userId, COUNT(*) AS numRatings FROM ratings GROUP BY user_id ORDER BY user_id'
  ).all();
}

// The user's favourite genres, weighted by how much they liked each movie.
// A 5-star movie counts more than a 3.5; movies under 3 stars are ignored.
function favouriteGenres(ratings, howMany = 3) {
  const score = new Map();
  for (const r of ratings) {
    const weight = r.rating - 2.5;
    if (weight <= 0) continue;
    for (const g of r.genres || []) score.set(g, (score.get(g) || 0) + weight);
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, howMany).map(([g]) => g);
}

// Candidate movies for the AI to choose from:
// the most-rated movies in the user's favourite genres that the user has not rated yet.
// The AI may ONLY recommend from this list, which is how we can detect hallucinations.
function getCandidates(ratings, { limit = 80, minRatings = 10, excludeIds = [] } = {}) {
  const rated = new Set([...ratings.map((r) => r.movieId), ...excludeIds]);
  const genres = favouriteGenres(ratings);
  const genreSet = new Set(genres);

  const out = [];
  for (const movie of popularity) {
    if (out.length >= limit) break;
    if (rated.has(movie.id) || movie.numRatings < minRatings) continue;
    if (genreSet.size === 0 || movie.genres.some((g) => genreSet.has(g))) out.push(movie);
  }
  return { candidates: out, favouriteGenres: genres };
}

// Most-rated movies the user has not rated (fallback and baseline)
function getPopularUnseen(ratings, limit = 10, excludeIds = []) {
  const rated = new Set([...ratings.map((r) => r.movieId), ...excludeIds]);
  const out = [];
  for (const movie of popularity) {
    if (out.length >= limit) break;
    if (!rated.has(movie.id)) out.push(movie);
  }
  return out;
}

module.exports = {
  getMovie,
  movieExists,
  withMovieDetails,
  getAppUserRatings,
  getAppUserWatchlistIds,
  getMovieLensUserRatings,
  listMovieLensUsers,
  favouriteGenres,
  getCandidates,
  getPopularUnseen,
};
