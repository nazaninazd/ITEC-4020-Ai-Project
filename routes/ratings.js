// routes/ratings.js
// API routes for movie ratings.

const express = require('express');
const router = express.Router();
router.use((req, res, next) => {
  console.log('Ratings route reached:', req.method, req.originalUrl);
  next();
});

const {
  createOrUpdateRating,
  getRatingsByUser
} = require('../repositories/userRepository');
const { getMovieById } = require('../repositories/movieRepository');

// Save or update a movie rating.
router.post('/', (req, res) => {
  try {
    const userId = req.user.id;
    const { movieId, rating } = req.body || {};

    if (!movieId || !Number.isInteger(Number(movieId))) {
      return res.status(400).json({ error: 'Valid movie ID is required' });
    }

    if (typeof rating !== 'number' || rating < 0.5 || rating > 5 || rating * 2 % 1 !== 0) {
      return res.status(400).json({ error: 'Rating must be between 0.5 and 5, in half-star increments' });
    }

    if (!getMovieById(Number(movieId))) {
      return res.status(404).json({ error: 'Movie not found' });
    }

    createOrUpdateRating({
      userId,
      movieId: Number(movieId),
      rating
    });

    res.json({ message: 'Rating saved successfully' });
  } catch (error) {
    console.error('Save rating error:', error);
    res.status(500).json({ error: 'Could not save rating' });
  }
});

// Get all ratings for the logged-in user.
router.get('/', (req, res) => {
  try {
    const userId = req.user.id;
    const ratings = getRatingsByUser(userId);

    res.json(ratings);
  } catch (error) {
    console.error('Get ratings error:', error);
    res.status(500).json({ error: 'Could not retrieve ratings' });
  }
});

module.exports = router;