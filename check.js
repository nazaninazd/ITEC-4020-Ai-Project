// check.js
// Quick check that moviematch.db was created correctly.
// Run it with:  node check.js

const Database = require('better-sqlite3');
const db = new Database('moviematch.db', { readonly: true });

const movieCount = db.prepare('SELECT COUNT(*) AS n FROM movies').get().n;
const ratingCount = db.prepare('SELECT COUNT(*) AS n FROM ratings').get().n;
console.log(`Movies: ${movieCount}`);
console.log(`Ratings: ${ratingCount}`);

console.log('\nTop 5 most-rated movies (for the homepage hero section):');
console.table(db.prepare(`
  SELECT m.title, m.year, COUNT(*) AS num_ratings, ROUND(AVG(r.rating), 2) AS avg_rating
  FROM ratings r
  JOIN movies m ON m.movie_id = r.movie_id
  GROUP BY m.movie_id
  ORDER BY num_ratings DESC
  LIMIT 5
`).all());

console.log('\nSearch for "toy":');
console.table(db.prepare(`
  SELECT title, year, genres FROM movies WHERE title LIKE ? LIMIT 5
`).all('%toy%'));

console.log('\nComedy movies (first 5):');
console.table(db.prepare(`
  SELECT title, year FROM movies WHERE genres LIKE ? LIMIT 5
`).all('%Comedy%'));

db.close();
