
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

// LOAD MY WATCHLIST
async function loadWatchlist() {
  const container = document.getElementById('watchlist-movies');

  try {
    const response = await fetch('/api/watchlist', {
      headers: {
        'Authorization': 'Bearer ' + token
      }
    });

    if (response.status === 401) {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('username');
      window.location.href = '/login.html';
      return;
    }

    if (!response.ok) {
      throw new Error('Could not load your watchlist.');
    }

    const watchlist = await response.json();

    if (watchlist.length === 0) {
      container.innerHTML = '<p>Your watchlist is empty. Add some movies!</p>';
      return;
    }

    const movies = await Promise.all(
      watchlist.map(async (item) => {
        const movieResponse = await fetch('/api/movies/' + item.movie_id, {
          headers: {
            'Authorization': 'Bearer ' + token
          }
        });

        if (!movieResponse.ok) {
          throw new Error('Could not load movie details.');
        }

        return await movieResponse.json();
      })
    );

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

      const removeButton = document.createElement('button');
      removeButton.className = 'watchlist-button';
      removeButton.textContent = 'Remove from Watchlist';

      removeButton.addEventListener('click', async () => {
        try {
          const removeResponse = await fetch('/api/watchlist/' + movie.id, {
            method: 'DELETE',
            headers: {
              'Authorization': 'Bearer ' + token
            }
          });

          if (!removeResponse.ok) {
            throw new Error('Could not remove movie.');
          }

          card.remove();

          if (container.children.length === 0) {
            container.innerHTML = '<p>Your watchlist is empty. Add some movies!</p>';
          }

        } catch (error) {
          alert(error.message);
        }
      });

      card.appendChild(poster);
      card.appendChild(title);
      card.appendChild(genres);
      card.appendChild(removeButton);

      container.appendChild(card);
    });

  } catch (error) {
    container.textContent = error.message;
  }
}

// OPEN THE PAGE
loadWatchlist();
