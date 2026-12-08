
// CHECK WHETHER THE USER IS LOGGED IN
const token = sessionStorage.getItem('token');

if (!token) {
  window.location.href = '/login.html';
}

// NAVIGATION BUTTONS
document.getElementById('login-button').style.display = 'none';
document.getElementById('signup-button').style.display = 'none';
document.getElementById('logout-button').style.display = 'inline-block';

// LOGOUT
document.getElementById('logout-button').addEventListener('click', function () {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('username');
  window.location.href = '/login.html';
});


// LOAD MY RATINGS
async function loadMyRatings() {
  const container = document.getElementById('my-rated-movies');

  try {
    // Get the user's saved ratings.
    const ratingsResponse = await fetch('/api/ratings', {
      headers: {
        'Authorization': 'Bearer ' + token
      }
    });

    if (ratingsResponse.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('username');
      window.location.href = '/login.html';
      return;
    }

    if (!ratingsResponse.ok) {
      throw new Error('Could not load your ratings.');
    }

    const ratings = await ratingsResponse.json();

    if (ratings.length === 0) {
      container.innerHTML = '<p>You haven\'t rated any movies yet.</p>';
      return;
    }

    // Get the details of each rated movie.
    const movies = await Promise.all(
      ratings.map(async (item) => {
        const response = await fetch('/api/movies/' + item.movie_id, {
          headers: {
            'Authorization': 'Bearer ' + token
          }
        });

        if (!response.ok) {
          throw new Error('Could not load movie details.');
        }

        const movie = await response.json();

        return {
          ...movie,
          userRating: item.rating
        };
      })
    );

    // Display the rated movies.
    container.innerHTML = '';

    movies.forEach(movie => {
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
      genres.textContent = Array.isArray(movie.genres)
        ? movie.genres.join(', ')
        : movie.genres;

      const ratingSection = document.createElement('div');
      ratingSection.className = 'rating-section';

      const ratingLabel = document.createElement('p');
      ratingLabel.textContent = 'Your Rating';

      const ratingStars = document.createElement('div');
      ratingStars.className = 'rating-stars';

      for (let star = 1; star <= 5; star++) {
        const starElement = document.createElement('span');
        starElement.className = 'star';
        starElement.textContent = '★';

        if (star <= movie.userRating) {
          starElement.classList.add('selected');
        }

        ratingStars.appendChild(starElement);
      }

      ratingSection.appendChild(ratingLabel);
      ratingSection.appendChild(ratingStars);

      card.appendChild(poster);
      card.appendChild(title);
      card.appendChild(genres);
      card.appendChild(ratingSection);

      container.appendChild(card);
    });

  } catch (error) {
    container.textContent = error.message;
  }
}


// OPEN THE PAGE
loadMyRatings();
