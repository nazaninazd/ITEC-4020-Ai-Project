// public/js/watchlist.js
// My Watchlist page: shows the movies the user saved for later, and lets them remove one.
// GET /api/watchlist returns movie ids; the title and genres come from GET /api/movies/:id.

const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/login.html';

const grid = document.getElementById('watchlist-movies');

// ---------- Navigation ----------
document.getElementById('login-button').style.display = 'none';
document.getElementById('signup-button').style.display = 'none';
const logoutButton = document.getElementById('logout-button');
logoutButton.style.display = 'inline-block';
logoutButton.addEventListener('click', () => {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('username');
  window.location.href = '/';
});

// ---------- Talking to the server ----------
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('username');
    window.location.href = '/login.html';
    throw new Error('Please log in again.');
  }
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function showText(text) {
  grid.innerHTML = '';
  const p = document.createElement('p');
  p.textContent = text;
  grid.appendChild(p);
}

// ---------- One card ----------
function watchlistCard(movie) {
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

  const removeButton = document.createElement('button');
  removeButton.className = 'watchlist-button';
  removeButton.textContent = '✕ Remove from Watchlist';
  removeButton.addEventListener('click', async () => {
    try {
      await api(`/api/watchlist/${movie.id}`, { method: 'DELETE' });
      card.remove();
      if (grid.children.length === 0) showText('Your watchlist is empty.');
    } catch (error) {
      removeButton.textContent = error.message;
    }
  });

  card.append(poster, title, genres, removeButton);
  return card;
}

// ---------- Page start ----------
async function loadWatchlist() {
  try {
    const items = await api('/api/watchlist');
    if (items.length === 0) {
      showText('Your watchlist is empty. Add movies from the Home page or from Recommendations.');
      return;
    }

    // Get the details of every saved movie at the same time
    const movies = await Promise.all(
      items.map((item) => api(`/api/movies/${item.movie_id}`).catch(() => null))
    );

    grid.innerHTML = '';
    for (const movie of movies) {
      if (movie) grid.appendChild(watchlistCard(movie));
    }
  } catch (error) {
    showText(error.message);
  }
}

loadWatchlist();
