// public/js/auth.js
// Used by register.html and login.html.
// Sends the form to the server with fetch() and shows the answer without reloading the page.
// After login, the token is kept in sessionStorage under "token" (the other pages read it from there).

const registerForm = document.getElementById('register-form');
const loginForm = document.getElementById('login-form');

// Show a message under the form: red for errors, green for success
function showMessage(element, text, isError) {
  element.textContent = text;
  element.style.color = isError ? '#e67b7b' : '#7bd88f';
}

// Send JSON to the server and return { ok, status, data }
async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

// REGISTER PAGE
if (registerForm) {
  const message = document.getElementById('register-message');

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault(); // stop the browser from reloading the page

    const username = document.getElementById('username').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm-password').value;

    // Quick checks in the browser (the server checks again)
    if (username.length < 3) return showMessage(message, 'Username must be at least 3 characters.', true);
    if (password.length < 8) return showMessage(message, 'Password must be at least 8 characters.', true);
    if (password !== confirmPassword) return showMessage(message, 'The two passwords do not match.', true);

    try {
      const result = await postJson('/api/auth/register', { username, email, password });
      if (!result.ok) {
        return showMessage(message, result.data.error || 'Could not create the account.', true);
      }
      showMessage(message, 'Account created! Taking you to the login page...', false);
      setTimeout(() => { window.location.href = '/login.html'; }, 1500);
    } catch (error) {
      showMessage(message, 'Could not connect to the server.', true);
    }
  });
}

// LOGIN PAGE
if (loginForm) {
  const message = document.getElementById('login-message');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    try {
      const result = await postJson('/api/auth/login', { email, password });
      if (!result.ok) {
        return showMessage(message, result.data.error || 'Login failed.', true);
      }
      // Keep the token for this browser tab; every protected request sends it
      sessionStorage.setItem('token', result.data.token);
      sessionStorage.setItem('username', result.data.user.username);
      showMessage(message, 'Login successful!', false);
      window.location.href = '/';
    } catch (error) {
      showMessage(message, 'Could not connect to the server.', true);
    }
  });
}
