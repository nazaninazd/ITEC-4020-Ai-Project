// server.js
// Starts the web server: serves the pages in /public and all the /api routes.
// Run it with:  node server.js   then open http://localhost:3000

// Load the settings in .env (API key, JWT secret, AI provider) before anything else uses them
require('dotenv').config({ quiet: true, path: require('path').join(__dirname, '.env') });

const fs = require('fs');
const path = require('path');
const express = require('express');

if (!fs.existsSync(path.join(__dirname, 'moviematch.db'))) {
  console.error('moviematch.db not found. Run "node import.js" first.');
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set in .env. Add it and start the server again.');
  process.exit(1);
}

const movieRoutes = require('./routes/movies');
const authRoutes = require('./routes/auth');
const ratingsRoutes = require('./routes/ratings');
const watchlistRoutes = require('./routes/watchlist');
const recommendationRoutes = require('./routes/recommendations');
const evaluationRoutes = require('./routes/evaluation');
const authMiddleware = require('./middleware/authMiddleware');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => {
  console.log('Incoming request:', req.method, req.originalUrl);
  next();
});

// Simple check that the server is up (useful after deploying to AWS)
app.get('/api/hello', (req, res) => {
  res.json({ message: 'MovieMatch server is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/movies', authMiddleware, movieRoutes);
app.use('/api/ratings', authMiddleware, ratingsRoutes);
app.use('/api/watchlist', authMiddleware, watchlistRoutes);
app.use('/api/recommendations', authMiddleware, recommendationRoutes);
// Public, so the Evaluation page opens without logging in
app.use('/api/evaluation', evaluationRoutes);

// Any other /api address does not exist
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// If something breaks inside a route, answer with 500 instead of crashing
app.use((err, req, res, next) => {
  console.error(err);
  // Bad JSON sent by the browser is the client's mistake: 400, not 500
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON' });
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`MovieMatch running at http://localhost:${PORT}`);
});
