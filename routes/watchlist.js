
const express = require('express');
const router = express.Router();

const {
  addToWatchlist,
  getWatchlistByUser,
  removeFromWatchlist
} = require('../repositories/userRepository');
const { getMovieById } = require('../repositories/movieRepository');

// ADD A MOVIE TO THE WATCHLIST
router.post('/', (req, res) => {
  try {
    const userId = req.user.id;
    const { movieId } = req.body || {};

    if (!Number.isInteger(Number(movieId)) || Number(movieId) <= 0) {
      return res.status(400).json({ error: 'Valid movie ID is required' });
    }

    if (!getMovieById(Number(movieId))) {
      return res.status(404).json({ error: 'Movie not found' });
    }

    addToWatchlist({
      userId,
      movieId: Number(movieId)
    });

    res.json({ message: 'Movie added to watchlist!' });

  } catch (error) {
    console.error('Add to watchlist error:', error);
    res.status(500).json({ error: 'Could not add movie to watchlist' });
  }
});

// GET THE USER'S WATCHLIST
router.get('/', (req, res) => {
  try {
    const userId = req.user.id;
    const watchlist = getWatchlistByUser(userId);

    res.json(watchlist);

  } catch (error) {
    console.error('Get watchlist error:', error);
    res.status(500).json({ error: 'Could not retrieve watchlist' });
  }
});

// REMOVE A MOVIE FROM THE WATCHLIST
router.delete('/:movieId', (req, res) => {
  try {
    const userId = req.user.id;
    const movieId = Number(req.params.movieId);

    if (!Number.isInteger(movieId) || movieId <= 0) {
      return res.status(400).json({ error: 'Valid movie ID is required' });
    }

    removeFromWatchlist({ userId, movieId });

    res.json({ message: 'Movie removed from watchlist' });

  } catch (error) {
    console.error('Remove from watchlist error:', error);
    res.status(500).json({ error: 'Could not remove movie' });
  }
});

module.exports = router;
