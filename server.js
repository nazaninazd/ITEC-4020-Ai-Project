// server.js
// Starts the web server: serves the pages in /public and the movie routes under /api/movies.
// Run it with:  node server.js   then open http://localhost:3000

const fs = require('fs');
const path = require('path');
const express = require('express');

if (!fs.existsSync(path.join(__dirname, 'moviematch.db'))) {
  console.error('moviematch.db not found. Run "node import.js" first.');
  process.exit(1);
}

const movieRoutes = require('./routes/movies');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Simple check that the server is up (useful after deploying to AWS)
app.get('/api/hello', (req, res) => {
  res.json({ message: 'MovieMatch server is running' });
});

app.use('/api/movies', movieRoutes);

// Any other /api address does not exist
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// If something breaks inside a route, answer with 500 instead of crashing
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`MovieMatch running at http://localhost:${PORT}`);
});
