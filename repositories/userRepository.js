
// repositories/userRepository.js
// Data layer for MovieMatch user accounts.

const path = require('path');
const Database = require('better-sqlite3');

// A separate database so we don't modify the MovieLens database.
const db = new Database(path.join(__dirname, '..', 'users.db'));

// Create the users table if it doesn't already exist.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

// Create the ratings table if it doesn't already exist.
db.exec(`
  CREATE TABLE IF NOT EXISTS ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    movie_id INTEGER NOT NULL,
    rating REAL NOT NULL CHECK (rating >= 0.5 AND rating <= 5),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE (user_id, movie_id)
  )
`);

// Find a user by email.
function findUserByEmail(email) {
  return db.prepare(`
    SELECT id, username, email, password_hash
    FROM users
    WHERE email = ?
  `).get(email);
}

// Create a new user.
function createUser({ username, email, passwordHash }) {
  const result = db.prepare(`
    INSERT INTO users (username, email, password_hash)
    VALUES (?, ?, ?)
  `).run(username, email, passwordHash);

  return {
    id: result.lastInsertRowid,
    username,
    email
  };
}

// Save a rating or update it if the user has already rated the movie.
function createOrUpdateRating({ userId, movieId, rating }) {
  return db.prepare(`
    INSERT INTO ratings (user_id, movie_id, rating)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, movie_id)
    DO UPDATE SET
      rating = excluded.rating,
      created_at = CURRENT_TIMESTAMP
  `).run(userId, movieId, rating);
}

// Get all ratings submitted by a particular user.
function getRatingsByUser(userId) {
  return db.prepare(`
    SELECT movie_id, rating, created_at
    FROM ratings
    WHERE user_id = ?
    ORDER BY created_at DESC
  `).all(userId);
}

// Create the watchlist table if it doesn't already exist.
db.exec(`
  CREATE TABLE IF NOT EXISTS watchlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    movie_id INTEGER NOT NULL,
    added_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id) REFERENCES users(id),
    UNIQUE (user_id, movie_id)
  )
`);

 // Add a movie to a user's watchlist.
function addToWatchlist({ userId, movieId }) {
  return db.prepare(`
    INSERT OR IGNORE INTO watchlist (user_id, movie_id)
    VALUES (?, ?)
  `).run(userId, movieId);
}

// Get all movies in a user's watchlist.
function getWatchlistByUser(userId) {
  return db.prepare(`
    SELECT movie_id, added_at
    FROM watchlist
    WHERE user_id = ?
    ORDER BY added_at DESC
  `).all(userId);
}
// Remove a movie from a user's watchlist.
function removeFromWatchlist({ userId, movieId }) {
  return db.prepare(`
    DELETE FROM watchlist
    WHERE user_id = ? AND movie_id = ?
  `).run(userId, movieId);
}

module.exports = {
  findUserByEmail,
  createUser,
  createOrUpdateRating,
  getRatingsByUser,
  addToWatchlist,
  getWatchlistByUser,
  removeFromWatchlist
};
