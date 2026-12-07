// repositories/movieRepository.js
// Data layer for movies: every database query about movies lives here,
// separate from the routes (the assignment asks for a separate data layer).

const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, '..', 'moviematch.db'), { readonly: true });

// Movies are stored with genres like "Adventure|Comedy". Wrapping both sides in "|"
// lets us match a whole genre name exactly ("|Adventure|Comedy|" contains "|Comedy|").
const GENRE_MATCH = "('|' || m.genres || '|') LIKE '%|' || @genre || '|%'";

// Turn a database row into the object the website receives
function toMovie(row) {
  return {
    id: row.movie_id,
    title: row.title,
    year: row.year,
    genres: row.genres === '(no genres listed)' ? [] : row.genres.split('|'),
    numRatings: row.num_ratings ?? undefined,
    avgRating: row.avg_rating ?? undefined,
  };
}

// All genre names, e.g. ["Action", "Adventure", ...]
function listGenres() {
  const rows = db.prepare('SELECT genres FROM movies').all();
  const names = new Set();
  for (const row of rows) {
    for (const name of row.genres.split('|')) {
      if (name !== '(no genres listed)') names.add(name);
    }
  }
  return [...names].sort();
}

// One page of movies, optionally only one genre
function listMovies({ genre, limit, offset }) {
  const where = genre ? `WHERE ${GENRE_MATCH}` : '';
  const rows = db.prepare(`
    SELECT m.movie_id, m.title, m.year, m.genres
    FROM movies m
    ${where}
    ORDER BY m.title
    LIMIT @limit OFFSET @offset
  `).all({ genre, limit, offset });
  return rows.map(toMovie);
}

// How many movies there are (in one genre, or in total)
function countMovies({ genre }) {
  const where = genre ? `WHERE ${GENRE_MATCH}` : '';
  return db.prepare(`SELECT COUNT(*) AS n FROM movies m ${where}`).get({ genre }).n;
}

// Movies whose title contains the search words (not case-sensitive)
function searchMovies(query, limit) {
  const escaped = query.replace(/[\\%_]/g, (c) => '\\' + c);
  const rows = db.prepare(`
    SELECT m.movie_id, m.title, m.year, m.genres
    FROM movies m
    WHERE m.title LIKE @pattern ESCAPE '\\'
    ORDER BY m.title
    LIMIT @limit
  `).all({ pattern: `%${escaped}%`, limit });
  return rows.map(toMovie);
}

// Movies with the most ratings (for the homepage)
function popularMovies(limit) {
  const rows = db.prepare(`
    SELECT m.movie_id, m.title, m.year, m.genres,
           COUNT(r.rating) AS num_ratings,
           ROUND(AVG(r.rating), 2) AS avg_rating
    FROM movies m
    JOIN ratings r ON r.movie_id = m.movie_id
    GROUP BY m.movie_id
    ORDER BY num_ratings DESC, avg_rating DESC
    LIMIT @limit
  `).all({ limit });
  return rows.map(toMovie);
}

// One movie by its id, with its rating summary (undefined if it does not exist)
function getMovieById(id) {
  const row = db.prepare(`
    SELECT m.movie_id, m.title, m.year, m.genres,
           COUNT(r.rating) AS num_ratings,
           ROUND(AVG(r.rating), 2) AS avg_rating
    FROM movies m
    LEFT JOIN ratings r ON r.movie_id = m.movie_id
    WHERE m.movie_id = @id
    GROUP BY m.movie_id
  `).get({ id });
  return row ? toMovie(row) : undefined;
}

module.exports = { listGenres, listMovies, countMovies, searchMovies, popularMovies, getMovieById };
