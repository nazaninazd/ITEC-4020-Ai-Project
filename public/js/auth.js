
// REGISTRATION FORM
const registerForm = document.getElementById("register-form");

if (registerForm) {
  registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirm-password").value;
    const message = document.getElementById("register-message");

    if (password !== confirmPassword) {
      message.textContent = "Passwords do not match.";
      return;
    }

    message.textContent = "Creating your account...";

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          username,
          email,
          password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        message.textContent = data.error || "Registration failed.";
        return;
      }

      message.textContent = "Account created! Redirecting to login...";

      setTimeout(() => {
        window.location.href = "/login.html";
      }, 1500);

    } catch (error) {
      message.textContent = "Could not connect to the server.";
      console.error(error);
    }
  });
}


// LOGIN FORM
const loginForm = document.getElementById("login-form");

if (loginForm) {
  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const message = document.getElementById("login-message");

    message.textContent = "Logging in...";

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email,
          password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        message.textContent = data.error || "Login failed.";
        return;
      }

      // Save the login token for this browser session.
      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("username", data.user.username);

      message.textContent = "Login successful! Redirecting...";

      setTimeout(() => {
        window.location.href = "/";
      }, 1000);

    } catch (error) {
      message.textContent = "Could not connect to the server.";
      console.error(error);
    }
  });
}
