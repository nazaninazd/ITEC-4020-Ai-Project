// public/js/main.js
// Home page: search movies, show the most popular movies, rate a movie, add it to the watchlist.
// Everything is loaded with fetch(), so the page never reloads.
// The movie routes need a login, so the token from sessionStorage goes with every request.

const token = sessionStorage.getItem('token');

const searchForm = document.getElementById('search-form');
const searchBox = document.getElementById('search-box');
const message = document.getElementById('message');
const results = document.getElementById('results');
const popularMovies = document.getElementById('popular-movies');

// The user's ratings: movie id -> stars, so the stars on each card show what they already gave
const myRatings = new Map();

// ---------- Navigation: show Login/Sign Up or Logout ----------
function setUpNav() {
  if (!token) return;
  document.getElementById('login-button').style.display = 'none';
  document.getElementById('signup-button').style.display = 'none';
  const logout = document.getElementById('logout-button');
  logout.style.display = 'inline-block';
  logout.addEventListener('click', () => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('username');
    window.location.href = '/';
  });
}

// ---------- Talking to the server ----------
// Sends a request with the login token. Returns the JSON answer, or throws an Error with the server's message.
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    // Token missing or expired: log out and ask the user to log in again
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('username');
    throw new Error('Your session has expired. Please log in again.');
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

// ---------- Building one movie card ----------
function movieCard(movie) {
  const card = document.createElement('div');
  card.className = 'movie-card';

  const poster = document.createElement('div');
  poster.className = 'poster';
  const posterTitle = document.createElement('span');
  posterTitle.textContent = movie.title;
  poster.appendChild(posterTitle);

  const title = document.createElement('h3');
  title.textContent = `${movie.title} (${movie.year ?? 'n/a'})`;

  const genres = document.createElement('p');
  genres.textContent = (movie.genres || []).join(', ');

  card.append(poster, title, genres);

  // Popular movies come with how many MovieLens users rated them
  if (movie.numRatings) {
    const stats = document.createElement('p');
    stats.textContent = `★ ${movie.avgRating} average · ${movie.numRatings} ratings`;
    card.appendChild(stats);
  }

  card.append(ratingSection(movie.id), watchlistButton(movie.id));
  return card;
}

// Five clickable stars. Clicking star number N saves a rating of N.
function ratingSection(movieId) {
  const section = document.createElement('div');
  section.className = 'rating-section';

  const label = document.createElement('p');
  label.textContent = myRatings.has(movieId) ? 'Your rating:' : 'Rate this movie:';

  const stars = document.createElement('div');
  stars.className = 'rating-stars';

  function paint(value) {
    stars.querySelectorAll('.star').forEach((star, i) => {
      star.classList.toggle('selected', i < value);
    });
  }

  for (let i = 1; i <= 5; i++) {
    const star = document.createElement('span');
    star.className = 'star';
    star.textContent = '★';
    star.title = `${i} star${i > 1 ? 's' : ''}`;
    star.addEventListener('click', async () => {
      try {
        await api('/api/ratings', { method: 'POST', body: JSON.stringify({ movieId, rating: i }) });
        myRatings.set(movieId, i);
        paint(i);
        label.textContent = 'Your rating: saved!';
      } catch (error) {
        label.textContent = error.message;
      }
    });
    stars.appendChild(star);
  }

  paint(myRatings.get(movieId) || 0);
  section.append(label, stars);
  return section;
}

function watchlistButton(movieId) {
  const button = document.createElement('button');
  button.className = 'watchlist-button';
  button.textContent = '+ Add to Watchlist';
  button.addEventListener('click', async () => {
    try {
      await api('/api/watchlist', { method: 'POST', body: JSON.stringify({ movieId }) });
      button.textContent = '✓ Added to Watchlist';
      button.disabled = true;
    } catch (error) {
      button.textContent = error.message;
    }
  });
  return button;
}

function showMovies(container, movies) {
  container.innerHTML = '';
  for (const movie of movies) container.appendChild(movieCard(movie));
}

// ---------- Search ----------
searchForm.addEventListener('submit', async (event) => {
  event.preventDefault(); // stop the browser from reloading the page

  const query = searchBox.value.trim();
  results.innerHTML = '';

  if (!token) {
    message.textContent = 'Please log in to search for movies.';
    return;
  }
  if (!query) {
    message.textContent = 'Type a movie title to search.';
    return;
  }

  message.textContent = 'Searching...';
  try {
    const data = await api(`/api/movies/search?q=${encodeURIComponent(query)}&limit=20`);
    message.textContent = data.count === 0 ? `No movies found for "${query}".` : '';
    showMovies(results, data.movies);
  } catch (error) {
    message.textContent = error.message;
  }
});

// ---------- Browse by genre (GET /api/movies?genre=...&page=...) ----------
const browseSection = document.getElementById('browse');
const genreSelect = document.getElementById('genre-select');
const browseMovies = document.getElementById('browse-movies');
const pageInfo = document.getElementById('page-info');
const prevPage = document.getElementById('prev-page');
const nextPage = document.getElementById('next-page');
const PAGE_SIZE = 12;
let browsePage = 1;

async function loadBrowse() {
  const genre = genreSelect.value;
  const query = `page=${browsePage}&limit=${PAGE_SIZE}` + (genre ? `&genre=${encodeURIComponent(genre)}` : '');
  try {
    const data = await api('/api/movies?' + query);
    showMovies(browseMovies, data.movies);
    const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    pageInfo.textContent = `Page ${data.page} of ${pages} · ${data.total} movies`;
    prevPage.disabled = data.page <= 1;
    nextPage.disabled = data.page >= pages;
  } catch (error) {
    browseMovies.innerHTML = '';
    pageInfo.textContent = error.message;
  }
}

async function setUpBrowse() {
  const data = await api('/api/movies/genres');
  for (const name of data.genres) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    genreSelect.appendChild(option);
  }
  genreSelect.addEventListener('change', () => { browsePage = 1; loadBrowse(); });
  prevPage.addEventListener('click', () => { browsePage--; loadBrowse(); });
  nextPage.addEventListener('click', () => { browsePage++; loadBrowse(); });
  await loadBrowse();
}

// ---------- Page start ----------
async function start() {
  setUpNav();

  if (!token) {
    browseSection.hidden = true;
    popularMovies.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'message';
    note.innerHTML = '<a href="/login.html">Log in</a> or <a href="/register.html">sign up</a> to browse and rate movies.';
    popularMovies.appendChild(note);
    return;
  }

  try {
    // Load the user's own ratings first, so the stars show them
    const ratings = await api('/api/ratings');
    for (const r of ratings) myRatings.set(r.movie_id, r.rating);

    const data = await api('/api/movies/popular?limit=10');
    showMovies(popularMovies, data.movies);
    await setUpBrowse();
  } catch (error) {
    popularMovies.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'message';
    note.textContent = error.message;
    popularMovies.appendChild(note);
  }
}

start();
