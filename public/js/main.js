let userRatings = {};

// Check whether the user is logged in.
const token = sessionStorage.getItem('token');

if (!token) {
  window.location.href = '/login.html';
}
// Show the correct navigation buttons.
document.getElementById('login-button').style.display = 'none';
document.getElementById('signup-button').style.display = 'none';
document.getElementById('logout-button').style.display = 'inline-block';

// LOGOUT
document.getElementById('logout-button').addEventListener('click', function () {
  // Remove the saved login information.
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('username');

  // Redirect to the login page.
  window.location.href = '/login.html';
});

// Display movies on the homepage
function showMovies(container, movies) {
  container.innerHTML = '';

  for (const movie of movies) {
    const card = document.createElement('div');
    card.className = 'movie-card';
    card.dataset.movieId = movie.id;

    // Create the movie poster area
    const poster = document.createElement('div');
    poster.className = 'poster';

    const posterTitle = document.createElement('span');
    posterTitle.textContent = movie.title;

    poster.appendChild(posterTitle);

    // Create the movie title and year
    const title = document.createElement('h3');
    title.textContent =
      `${movie.title} (${movie.year ?? 'n/a'})`;

    // Display movie genres
    const genres = document.createElement('p');
    genres.textContent = Array.isArray(movie.genres)
      ? movie.genres.join(', ')
      : movie.genres;

card.appendChild(poster);
card.appendChild(title);
card.appendChild(genres);

// Create the rating section.
const ratingSection = document.createElement('div');
ratingSection.className = 'rating-section';

const ratingLabel = document.createElement('p');
ratingLabel.textContent = 'Your Rating';

const ratingStars = document.createElement('div');
ratingStars.className = 'rating-stars';
ratingStars.innerHTML = `
  ${[1, 2, 3, 4, 5].map(star => `
    <span class="star" data-rating="${star}">★</span>
  `).join('')}
`;

ratingSection.appendChild(ratingLabel);
ratingSection.appendChild(ratingStars);

// Display previously saved rating.
const savedRating = userRatings[movie.id];

if (savedRating) {
  ratingStars.querySelectorAll('.star').forEach(star => {
    if (Number(star.dataset.rating) <= savedRating) {
      star.classList.add('selected');
    }
  });
}

card.appendChild(ratingSection);

// Create the Add to Watchlist button.
const watchlistButton = document.createElement('button');
watchlistButton.className = 'watchlist-button';
watchlistButton.textContent = '+ Add to Watchlist';

card.appendChild(watchlistButton);
// Save the movie to the user's watchlist.
watchlistButton.addEventListener('click', async () => {
  try {
    const response = await fetch('/api/watchlist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + sessionStorage.getItem('token')
      },
      body: JSON.stringify({
        movieId: movie.id
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not add movie.');
    }

    watchlistButton.textContent = '✓ Added to Watchlist';
    alert('Movie added to your watchlist!');

  } catch (error) {
    alert(error.message);
  }
});

// Handle star rating clicks.
// Handle star rating clicks.
ratingStars.addEventListener('click', async (event) => {
  const selectedRating = Number(event.target.dataset.rating);

  if (!selectedRating) return;

  // Update the star colors.
  const stars = ratingStars.querySelectorAll('.star');

  stars.forEach(star => {
    const starRating = Number(star.dataset.rating);

    if (starRating <= selectedRating) {
      star.classList.add('selected');
    } else {
      star.classList.remove('selected');
    }
  });

  try {
    const response = await fetch('/api/ratings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + sessionStorage.getItem('token')
      },
      body: JSON.stringify({
        movieId: movie.id,
        rating: selectedRating
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not save rating.');
    }

    alert('Rating saved successfully!');

  } catch (error) {
    alert(error.message);
  }
});

container.appendChild(card);
}
}


// SEARCH FOR MOVIES
document.getElementById('search-form')
  .addEventListener('submit', async (event) => {

    event.preventDefault();

    const words =
      document.getElementById('search-box').value.trim();

    const message =
      document.getElementById('message');

    const results =
      document.getElementById('results');

    if (!words) {
      message.textContent = 'Please enter a movie title.';
      results.innerHTML = '';
      return;
    }

    try {
      const token = sessionStorage.getItem('token');
      
      const response = await fetch(
        '/api/movies/search?q=' + encodeURIComponent(words),
        {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        }
    );

      const data = await response.json();
      if (response.status === 401) {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('username');
        window.location.href = '/login.html';
        return;
    }
    
    if (!response.ok) {
        throw new Error(data.error || 'Search failed.');
    }

      message.textContent =
        data.count === 0 ? 'No movies found.' : '';

      showMovies(results, data.movies);

    } catch (error) {
      message.textContent = error.message;
    }
  });

// LOAD THE USER'S SAVED RATINGS
async function loadUserRatings() {
  try {
    const response = await fetch('/api/ratings', {
      headers: {
        'Authorization': 'Bearer ' + sessionStorage.getItem('token')
      }
    });

    if (response.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('username');
      window.location.href = '/login.html';
      return;
    }

    if (!response.ok) {
      throw new Error('Could not load your ratings.');
    }

    const ratings = await response.json();

    userRatings = {};

    ratings.forEach(item => {
      userRatings[item.movie_id] = item.rating;
    });

  } catch (error) {
    console.error(error);
  }
}

// LOAD MOST POPULAR MOVIES
async function loadPopularMovies() {

  const popular =
    document.getElementById('popular-movies');

  try {
    const token = sessionStorage.getItem('token');
    const response = await fetch(
        '/api/movies/popular?limit=10',
        {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        }
    );
    
    if (response.status === 401) {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('username');
        window.location.href = '/login.html';
        return;
    }
    
    if (!response.ok) {
        throw new Error('Could not load popular movies.');
    }

    const data = await response.json();

    showMovies(popular, data.movies);

  } catch (error) {
    popular.textContent = error.message;
  }
}


// Load saved ratings first, then load popular movies.
async function initializePage() {
  await loadUserRatings();
  await loadPopularMovies();
}

initializePage();
