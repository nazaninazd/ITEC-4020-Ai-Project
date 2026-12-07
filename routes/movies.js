// routes/movies.js
// The movie routes: check what the browser sent, ask the data layer, send back JSON.

const express = require('express');
const movies = require('../repositories/movieRepository');

const router = express.Router();

// Read a whole number from the query string, or return an error message
function readNumber(value, { name, min, max, fallback }) {
  if (value === undefined) return { value: fallback };
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    return { error: `${name} must be a whole number from ${min} to ${max}` };
  }
  return { value: n };
}

// GET /api/movies/genres  -> list of genre names
router.get('/genres', (req, res) => {
  res.json({ genres: movies.listGenres() });
});

// GET /api/movies/search?q=toy&limit=20  -> movies whose title contains "toy"
router.get('/search', (req, res) => {
  const q = (req.query.q ?? '').toString().trim();
  if (q.length === 0) return res.status(400).json({ error: 'q (search words) is required' });
  if (q.length > 100) return res.status(400).json({ error: 'q must be 100 characters or fewer' });

  const limit = readNumber(req.query.limit, { name: 'limit', min: 1, max: 50, fallback: 20 });
  if (limit.error) return res.status(400).json({ error: limit.error });

  const results = movies.searchMovies(q, limit.value);
  res.json({ query: q, count: results.length, movies: results });
});

// GET /api/movies/popular?limit=10  -> most-rated movies
router.get('/popular', (req, res) => {
  const limit = readNumber(req.query.limit, { name: 'limit', min: 1, max: 50, fallback: 10 });
  if (limit.error) return res.status(400).json({ error: limit.error });

  res.json({ movies: movies.popularMovies(limit.value) });
});

// GET /api/movies?genre=Comedy&page=1&limit=20  -> one page of movies
router.get('/', (req, res) => {
  const genre = req.query.genre ? req.query.genre.toString() : undefined;
  if (genre && !movies.listGenres().includes(genre)) {
    return res.status(400).json({ error: `Unknown genre: ${genre}` });
  }
  const page = readNumber(req.query.page, { name: 'page', min: 1, max: 100000, fallback: 1 });
  if (page.error) return res.status(400).json({ error: page.error });
  const limit = readNumber(req.query.limit, { name: 'limit', min: 1, max: 50, fallback: 20 });
  if (limit.error) return res.status(400).json({ error: limit.error });

  const offset = (page.value - 1) * limit.value;
  res.json({
    page: page.value,
    limit: limit.value,
    total: movies.countMovies({ genre }),
    movies: movies.listMovies({ genre, limit: limit.value, offset }),
  });
});

// GET /api/movies/123  -> one movie
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'id must be a positive whole number' });

  const movie = movies.getMovieById(id);
  if (!movie) return res.status(404).json({ error: `No movie with id ${id}` });
  res.json(movie);
});

module.exports = router;
