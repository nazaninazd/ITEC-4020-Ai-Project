# MovieMatch – Part 1: Movie Data & Movie Functions

MovieLens data in a SQLite database, plus the server routes for the movie list, genre filter, search and popular movies.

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
5. Start the server:
   ```
   node server.js
   ```
   Open http://localhost:3000 for the Checkpoint 1 test page (search + most popular).

## Files

| File | What it does |
|---|---|
| `import.js` | Loads MovieLens into `moviematch.db` (tables `movies` and `ratings`) |
| `check.js` | Prints counts, top movies, a sample search |
| `repositories/movieRepository.js` | Data layer: all movie database queries |
| `routes/movies.js` | Movie routes: checks the request, calls the data layer, returns JSON |
| `server.js` | Starts the Express server |
| `public/index.html` | Simple test page (browser → server → database) |

## Routes (for the pages and the other parts)

| Route | Returns | Errors |
|---|---|---|
| `GET /api/hello` | `{ message }` – server is up | |
| `GET /api/movies?genre=Comedy&page=1&limit=20` | `{ page, limit, total, movies }` | 400 unknown genre, bad page/limit |
| `GET /api/movies/search?q=toy&limit=20` | `{ query, count, movies }` | 400 missing or too-long `q`, bad limit |
| `GET /api/movies/popular?limit=10` | `{ movies }` with `numRatings`, `avgRating` | 400 bad limit |
| `GET /api/movies/genres` | `{ genres }` | |
| `GET /api/movies/:id` | one movie with `numRatings`, `avgRating` | 400 bad id, 404 not found |

A movie looks like: `{ "id": 1, "title": "Toy Story", "year": 1995, "genres": ["Adventure", "Comedy"] }`

`limit` is 1–50. MovieLens users have ids 1–610.

## Tables

| Table | Columns |
|---|---|
| movies | movie_id, title, year, genres (e.g. `Adventure\|Comedy`) |
| ratings | user_id, movie_id, rating (0.5–5), rated_at |

## Notes

- The dataset and `moviematch.db` are not uploaded to GitHub (see `.gitignore`). Anyone can rebuild them with the steps above.
- Dataset: MovieLens ml-latest-small, GroupLens Research, https://grouplens.org/datasets/movielens/
