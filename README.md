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

# MovieMatch – Part 2: User Authentication & Personal Movie Features

User authentication and personalized movie features, allowing users to create accounts, log in, rate movies and manage their own watchlists. User account information and personalized movie activity are stored separately from the original MovieLens database.

## Features

- **User Registration:** Allows new users to create an account.
- **User Login:** Allows registered users to log in to their accounts.
- **Authentication:** Uses authentication middleware to protect features that require a logged-in user.
- **Movie Ratings:** Allows users to rate movies and view their previously rated movies on the My Ratings page.
- **Personal Watchlist:** Allows users to add movies to their watchlist, view saved movies and remove movies they no longer want.

## Run it

Part 2 uses the same setup as Part 1.

1. Install the packages:
   ```
   npm install
   ```
2. Make sure the MovieLens dataset is in the `data` folder and build the movie database if it has not already been created:
   ```
   node import.js
   ```
3. Start the server:
   ```
   node server.js
   ```
4. Open http://localhost:3000 in your browser.
5. Register a new account or log in with an existing account to access the personalized features.

The `users.db` database is created automatically when the user repository is initialized.

## Files

| File | What it does |
|---|---|
| `repositories/userRepository.js` | Data layer for user accounts and personalized movie data |
| `middleware/authMiddleware.js` | Checks whether a user is authenticated before allowing access to protected routes |
| `routes/auth.js` | Handles user registration and login |
| `routes/ratings.js` | Handles saving and retrieving user movie ratings |
| `routes/watchlist.js` | Handles adding, retrieving and removing movies from a user's watchlist |
| `public/login.html` | User login page |
| `public/register.html` | User registration page |
| `public/my-ratings.html` | Displays movies rated by the logged-in user |
| `public/watchlist.html` | Displays the logged-in user's personal watchlist |
| `public/css/auth.css` | Styling for authentication pages |
| `public/css/style.css` | Main website styling |
| `public/js/auth.js` | Handles frontend login and registration |
| `public/js/my-ratings.js` | Handles displaying user ratings |
| `public/js/watchlist.js` | Handles watchlist interactions |

## Database

| Database | Purpose |
|---|---|
| `moviematch.db` | Stores the MovieLens movie and rating dataset |
| `users.db` | Stores registered user accounts and personalized movie data |

## Notes

- Each user's ratings and watchlist are associated with their own account.
- Authentication is required to access personalized features.
- `users.db` is not uploaded to GitHub (see `.gitignore`). It is created automatically when the application runs.
- Users need to register their own accounts when setting up the project locally.
