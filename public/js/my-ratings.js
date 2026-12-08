// public/js/my-ratings.js
// My Ratings page: shows every movie the logged-in user has rated, and lets them change a rating.
// GET /api/ratings returns movie ids and stars; the title and genres come from GET /api/movies/:id.

const token = sessionStorage.getItem('token');
if (!token) window.location.href = '/login.html';

const grid = document.getElementById('my-rated-movies');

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
function ratedCard(movie, rating, ratedAt) {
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

  // Stars: shows the current rating; click another star to change it
  const section = document.createElement('div');
  section.className = 'rating-section';
  const label = document.createElement('p');
  label.textContent = `Your rating: ${rating} / 5` + (ratedAt ? ` · ${ratedAt.slice(0, 10)}` : '');
  const stars = document.createElement('div');
  stars.className = 'rating-stars';

  function paint(value) {
    stars.querySelectorAll('.star').forEach((star, i) => star.classList.toggle('selected', i < value));
  }

  for (let i = 1; i <= 5; i++) {
    const star = document.createElement('span');
    star.className = 'star';
    star.textContent = '★';
    star.addEventListener('click', async () => {
      try {
        await api('/api/ratings', { method: 'POST', body: JSON.stringify({ movieId: movie.id, rating: i }) });
        paint(i);
        label.textContent = `Your rating: ${i} / 5 · saved!`;
      } catch (error) {
        label.textContent = error.message;
      }
    });
    stars.appendChild(star);
  }
  paint(Math.round(rating));

  section.append(label, stars);
  card.append(poster, title, genres, section);
  return card;
}

// ---------- Page start ----------
async function loadRatings() {
  try {
    const ratings = await api('/api/ratings');
    if (ratings.length === 0) {
      showText('You have not rated any movies yet. Search for a movie on the Home page and click the stars.');
      return;
    }

    // Get the details of every rated movie at the same time
    const movies = await Promise.all(
      ratings.map((r) => api(`/api/movies/${r.movie_id}`).catch(() => null))
    );

    grid.innerHTML = '';
    ratings.forEach((r, i) => {
      if (movies[i]) grid.appendChild(ratedCard(movies[i], r.rating, r.created_at));
    });
  } catch (error) {
    showText(error.message);
  }
}

loadRatings();
