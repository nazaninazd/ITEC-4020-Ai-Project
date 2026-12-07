// import.js
// Loads the MovieLens "ml-latest-small" dataset (movies.csv + ratings.csv)
// into a SQLite database file called moviematch.db.
// Run it with:  node import.js

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { parse } = require('csv-parse/sync');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(__dirname, 'moviematch.db');

// Read a CSV file and turn every line into an object, e.g. { movieId: '1', title: 'Toy Story (1995)', ... }
function readCsv(fileName) {
  const filePath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    console.error(`Missing ${filePath}. Download ml-latest-small.zip and put movies.csv and ratings.csv in the data folder.`);
    process.exit(1);
  }
  const text = fs.readFileSync(filePath, 'utf8');
  return parse(text, { columns: true, skip_empty_lines: true });
}

// "Toy Story (1995)" -> { title: 'Toy Story', year: 1995 }
function splitTitle(rawTitle) {
  const text = rawTitle.trim();
  const match = text.match(/^(.*)\s+\((\d{4})\)$/);
  if (match) return { title: match[1], year: Number(match[2]) };
  return { title: text, year: null };
}

// Start from an empty database every time
if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
const db = new Database(DB_FILE);

// Create the two tables
db.exec(`
  CREATE TABLE movies (
    movie_id INTEGER PRIMARY KEY,
    title    TEXT NOT NULL,
    year     INTEGER,
    genres   TEXT NOT NULL
  );

  CREATE TABLE ratings (
    user_id  INTEGER NOT NULL,
    movie_id INTEGER NOT NULL REFERENCES movies(movie_id),
    rating   REAL    NOT NULL,
    rated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, movie_id)
  );

  CREATE INDEX idx_ratings_movie ON ratings(movie_id);
`);

// Put every movie into the movies table
const movies = readCsv('movies.csv');
const insertMovie = db.prepare(
  'INSERT INTO movies (movie_id, title, year, genres) VALUES (?, ?, ?, ?)'
);
db.transaction(() => {
  for (const row of movies) {
    const { title, year } = splitTitle(row.title);
    insertMovie.run(Number(row.movieId), title, year, row.genres);
  }
})();

// Put every rating into the ratings table
const ratings = readCsv('ratings.csv');
const insertRating = db.prepare(
  'INSERT INTO ratings (user_id, movie_id, rating, rated_at) VALUES (?, ?, ?, ?)'
);
db.transaction(() => {
  for (const row of ratings) {
    insertRating.run(Number(row.userId), Number(row.movieId), Number(row.rating), Number(row.timestamp));
  }
})();

console.log(`Done: ${movies.length} movies and ${ratings.length} ratings saved to moviematch.db`);
db.close();
