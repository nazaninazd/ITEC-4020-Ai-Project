// public/js/recommendations.js
// Loads AI recommendations with fetch() and shows them without reloading the page.

const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/login.html';

document.getElementById('login-button').style.display = 'none';
document.getElementById('signup-button').style.display = 'none';
document.getElementById('logout-button').style.display = 'inline-block';
document.getElementById('logout-button').addEventListener('click', () => {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('username');
  window.location.href = '/login.html';
});

const grid = document.getElementById('rec-movies');
const loading = document.getElementById('rec-loading');
const notice = document.getElementById('rec-notice');
const summary = document.getElementById('rec-summary');
const refreshButton = document.getElementById('refresh-button');

function showNotice(text, kind) {
  notice.textContent = text;
  notice.className = 'ai-notice ' + (kind || '');
  notice.hidden = !text;
}

async function addToWatchlist(movieId, button) {
  try {
    const response = await fetch('/api/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ movieId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not add movie.');
    button.textContent = '✓ Added to Watchlist';
    button.disabled = true;
  } catch (error) {
    button.textContent = error.message;
  }
}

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

  const badge = document.createElement('span');
  badge.className = 'ai-badge ' + (movie.source === 'ai' ? 'ai-badge-ai' : 'ai-badge-popular');
  badge.textContent = movie.source === 'ai' ? 'AI pick' : 'Popular';

  const why = document.createElement('div');
  why.className = 'ai-reason';
  const whyLabel = document.createElement('strong');
  whyLabel.textContent = 'Why this? ';
  why.appendChild(whyLabel);
  why.appendChild(document.createTextNode(movie.reason || ''));

  const button = document.createElement('button');
  button.className = 'watchlist-button';
  button.textContent = '+ Add to Watchlist';
  button.addEventListener('click', () => addToWatchlist(movie.id, button));

  card.append(poster, title, genres, badge, why, button);
  return card;
}

function showMovies(movies) {
  grid.innerHTML = '';
  for (const movie of movies) grid.appendChild(movieCard(movie));
}

async function loadRecommendations() {
  showNotice('');
  grid.innerHTML = '';
  loading.hidden = false;
  refreshButton.disabled = true;

  try {
    const response = await fetch('/api/recommendations?limit=10', {
      headers: { Authorization: 'Bearer ' + token },
    });

    if (response.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('username');
      window.location.href = '/login.html';
      return;
    }

    const data = await response.json();

    if (response.status === 400) {
      showNotice(data.error + ' Rate movies on the Home page, then come back.', 'ai-notice-info');
      summary.textContent = 'Recommendations need a few of your ratings first.';
      return;
    }

    if (data.source === 'popular-fallback') {
      // 502 / 503: the AI failed, but the server still sent popular movies
      showNotice(data.error, 'ai-notice-warn');
      summary.textContent = 'Showing popular movies you have not rated.';
      showMovies(data.recommendations || []);
      return;
    }

    if (!response.ok) throw new Error(data.error || 'Could not load recommendations.');

    const genres = data.favouriteGenres?.length ? ` · your top genres: ${data.favouriteGenres.join(', ')}` : '';
    summary.textContent = `Based on your ${data.basedOn} ratings${genres} · answered in ${(data.latencyMs / 1000).toFixed(1)} s`;
    showMovies(data.recommendations);
  } catch (error) {
    showNotice(error.message || 'Could not connect to the server.', 'ai-notice-warn');
  } finally {
    loading.hidden = true;
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener('click', loadRecommendations);
loadRecommendations();
