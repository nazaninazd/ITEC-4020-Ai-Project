// eval/buildTestSet.js
// Builds the labelled test set for the AI recommender from our MovieLens data.
// Run with:  npm run eval:testset            (60 users)
//            node eval/buildTestSet.js 80    (any number of users)
//
// Method (a time-based hold-out, the usual way to test a recommender):
//   - Take MovieLens users with 40 to 400 ratings (enough history, prompt stays a sensible size).
//   - Sort each user's ratings by time. The oldest 80% are the HISTORY the recommender sees.
//   - The newest 20% are hidden. Of those, the movies rated 4 stars or higher are the LABELS:
//     movies we know this user went on to like.
//   - Keep users with at least 3 labels, then spread the choice evenly over the user ids.
// A recommendation is a "hit" when it is one of the user's hidden labels.

const fs = require('fs');
const path = require('path');
const repo = require('../repositories/recommendationRepository');

const WANTED_USERS = Number(process.argv[2]) || 60;
const MIN_RATINGS = 40;
const MAX_RATINGS = 400;
const HOLDOUT_SHARE = 0.2;
const LIKED_THRESHOLD = 4;
const MIN_LABELS = 3;

const eligible = [];
for (const { userId, numRatings } of repo.listMovieLensUsers()) {
  if (numRatings < MIN_RATINGS || numRatings > MAX_RATINGS) continue;

  const ratings = repo.getMovieLensUserRatings(userId); // oldest first
  const cut = Math.floor(ratings.length * (1 - HOLDOUT_SHARE));
  const history = ratings.slice(0, cut);
  const future = ratings.slice(cut);
  const labels = future.filter((r) => r.rating >= LIKED_THRESHOLD);
  if (labels.length < MIN_LABELS) continue;

  eligible.push({ userId, history, labels });
}

if (eligible.length < WANTED_USERS) {
  console.error(`Only ${eligible.length} users qualify; asked for ${WANTED_USERS}.`);
  process.exit(1);
}

// Spread the chosen users evenly across the eligible list (same result every run)
const step = eligible.length / WANTED_USERS;
const chosen = Array.from({ length: WANTED_USERS }, (_, i) => eligible[Math.floor(i * step)]);

const users = chosen.map(({ userId, history, labels }) => ({
  userId,
  historyCount: history.length,
  history: history.map((r) => [r.movieId, r.rating]), // [movieId, rating] pairs, oldest first
  hidden: labels.map((r) => {
    const movie = repo.getMovie(r.movieId);
    return { movieId: r.movieId, title: movie?.title ?? null, year: movie?.year ?? null, rating: r.rating };
  }),
}));

const testSet = {
  createdAt: new Date().toISOString(),
  source: 'MovieLens ml-latest-small (moviematch.db)',
  method: {
    users: `${WANTED_USERS} MovieLens users with ${MIN_RATINGS}-${MAX_RATINGS} ratings and at least ${MIN_LABELS} labels, spread evenly over ${eligible.length} eligible users`,
    split: `each user's ratings sorted by time: oldest ${100 - HOLDOUT_SHARE * 100}% = history shown to the model, newest ${HOLDOUT_SHARE * 100}% hidden`,
    label: `a hidden movie the user rated ${LIKED_THRESHOLD} stars or higher`,
    k: 10,
  },
  summary: {
    users: users.length,
    totalLabels: users.reduce((s, u) => s + u.hidden.length, 0),
    avgHistory: Math.round(users.reduce((s, u) => s + u.historyCount, 0) / users.length),
  },
  users,
};

const out = path.join(__dirname, 'testset.json');
fs.writeFileSync(out, JSON.stringify(testSet, null, 1));
console.log(`Test set saved to eval/testset.json: ${users.length} users, ${testSet.summary.totalLabels} labelled movies, `
  + `average history ${testSet.summary.avgHistory} ratings.`);
