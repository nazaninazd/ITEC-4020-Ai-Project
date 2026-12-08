# MovieMatch

A client-server movie website: search the MovieLens movies, rate them, keep a watchlist, and get AI recommendations that explain each pick. An Evaluation page measures how good those recommendations are.

Stack: Node.js + Express, SQLite (better-sqlite3), OpenAI or Anthropic API, deployed on AWS EC2.

## Run it

1. Install the packages:
   ```
   npm install
   ```
2. Download the dataset: https://files.grouplens.org/datasets/movielens/ml-latest-small.zip
   Unzip it and copy `movies.csv` and `ratings.csv` into the `data` folder.
3. Build the database (about 9,700 movies and 100,000 ratings):
   ```
   node import.js
   ```
4. Optional check:
   ```
   node check.js
   ```
5. Create your `.env` file and fill it in (JWT secret, AI provider, API key, prices):
   ```
   cp .env.example .env
   ```
6. Start the server:
   ```
   npm start
   ```
   Open http://localhost:3000, register, log in, and rate at least 3 movies. Then open **Recommendations**.

## Files

| File | What it does |
|---|---|
| `import.js` | Loads MovieLens into `moviematch.db` (tables `movies` and `ratings`) |
| `check.js` | Prints counts, top movies, a sample search |
| `server.js` | Starts the Express server and mounts every route |
| `middleware/authMiddleware.js` | Checks the login token on protected routes |
| `repositories/movieRepository.js` | Data layer: movie queries |
| `repositories/userRepository.js` | Data layer: users, ratings and watchlist in `users.db` |
| `repositories/recommendationRepository.js` | Data layer for the AI: user ratings with titles, candidate movies, popularity |
| `services/aiClient.js` | Calls OpenAI or Anthropic; measures latency and tokens; works out cost |
| `services/recommender.js` | Builds the prompt, checks the model's answer against the database |
| `routes/movies.js`, `auth.js`, `ratings.js`, `watchlist.js` | Movie, login, rating and watchlist routes |
| `routes/recommendations.js` | AI recommendation route |
| `routes/evaluation.js` | Serves the evaluation results |
| `eval/buildTestSet.js` | Builds the labelled test set `eval/testset.json` |
| `eval/runEval.js` | Runs the test set, writes `eval/results.json` and `eval/results.csv` |
| `public/` | Pages: home, login, register, my ratings, watchlist, recommendations, evaluation |

## Routes

| Route | Login | Returns | Errors |
|---|---|---|---|
| `GET /api/hello` | no | `{ message }` – server is up | |
| `POST /api/auth/register` | no | new user | 400 missing/short fields, 409 email taken |
| `POST /api/auth/login` | no | `{ token, user }` | 400 missing fields, 401 wrong email/password |
| `GET /api/movies?genre=Comedy&page=1&limit=20` | yes | `{ page, limit, total, movies }` | 400 unknown genre, bad page/limit |
| `GET /api/movies/search?q=toy&limit=20` | yes | `{ query, count, movies }` | 400 missing or too-long `q`, bad limit |
| `GET /api/movies/popular?limit=10` | yes | `{ movies }` with `numRatings`, `avgRating` | 400 bad limit |
| `GET /api/movies/genres` | yes | `{ genres }` | |
| `GET /api/movies/:id` | yes | one movie with `numRatings`, `avgRating` | 400 bad id, 404 not found |
| `GET/POST /api/ratings` | yes | the user's ratings / save a rating | 400 bad movie id or rating |
| `GET/POST /api/watchlist`, `DELETE /api/watchlist/:movieId` | yes | the user's watchlist | 400 bad movie id |
| `GET /api/recommendations?limit=10` | yes | `{ source: "ai", recommendations: [{ id, title, year, genres, reason, source }] }` | 400 bad limit or fewer than 3 ratings, 502 AI failed, 503 AI not configured (both include popular movies as a fallback) |
| `GET /api/evaluation` | no | the latest evaluation results | 404 evaluation not run yet |

## AI recommendations

1. The server reads the user's ratings from `users.db` and adds titles and genres from `moviematch.db`.
2. It builds a **candidate list** from our database: the 80 most-rated MovieLens movies in the user's three favourite genres that the user has not rated or added to their watchlist.
3. It sends the user's liked and disliked movies plus the candidate list to the model, and asks for 10 picks as JSON: `{ movieId, title, reason }`.
4. Every pick is checked against the database. A pick is rejected and counted as a **hallucination** if its id is not in the database or not in the candidate list, or its title does not match the id (titles are compared after ignoring case, accents, the year and a moved "The", and alternate names in brackets count, so "Se7en" matches "Seven (a.k.a. Se7en)" but "Toy Story 2" does not match "Toy Story"). Duplicates and already-rated movies are rejected too.
5. If fewer than 10 picks survive, the page is topped up with popular movies in the user's genres (marked "Popular", not "AI pick"). If the AI fails, the route answers 502/503 and the page shows popular movies.

Every AI call is logged to `logs/ai-calls.jsonl` with its latency, tokens and cost.

The API key is read from `.env` (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`) and is never in the code or on GitHub.

## Evaluation

```
npm run eval:testset   # builds eval/testset.json (60 users, done once)
npm run eval:quick     # first 5 users only: a cheap check that the key and model work
npm run eval           # all 60 users -> eval/results.json and eval/results.csv
```

Then open **/evaluation.html**.

- **Test set**: 60 MovieLens users with 40–400 ratings. Each user's ratings are sorted by time; the oldest 80% are shown to the model, and the movies rated 4+ in the newest 20% are hidden **labels**.
- **Metrics**: Precision@10, Recall@10, hallucination rate, latency (mean / median / 95th percentile), tokens and cost per 100 requests.
- **Baselines** (no AI): "Most popular overall" and "Popular in your genres" (the first 10 candidates). This shows whether the AI adds anything over simple ranking.
- `AI_PROVIDER=mock` runs the whole pipeline without an API key, for testing only. Its numbers are not real and the Evaluation page says so.

## Notes

- The dataset, `moviematch.db`, `users.db`, `.env`, `logs/` and `node_modules/` are not uploaded to GitHub (see `.gitignore`).
- Dataset: MovieLens ml-latest-small, GroupLens Research, https://grouplens.org/datasets/movielens/
