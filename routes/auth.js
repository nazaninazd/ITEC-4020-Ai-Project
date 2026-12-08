
// routes/auth.js
// Handles user registration, login, and authentication.

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');

const router = express.Router();
console.log("AUTH ROUTES FILE LOADED");


// Temporary development secret.
// We will move this into an environment variable before deployment.
const JWT_SECRET = process.env.JWT_SECRET;

// REGISTER
router.post('/register', async (req, res, next) => {
    console.log("REGISTER ROUTE REACHED");
  try {
    const { username, email, password } = req.body || {};

    if ([username, email, password].some((v) => v !== undefined && typeof v !== 'string')) {
      return res.status(400).json({ error: 'Username, email and password must be text.' });
    }

    // Check that all fields are provided.
    if (!username || !email || !password) {
      return res.status(400).json({
        error: 'Please fill in all fields.'
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanUsername.length < 3) {
      return res.status(400).json({
        error: 'Username must be at least 3 characters.'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters.'
      });
    }

    // Check whether the email is already registered.
    const existingUser = userRepository.findUserByEmail(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        error: 'An account with this email already exists.'
      });
    }

    // Hash the password before saving it.
    const passwordHash = await bcrypt.hash(password, 12);

    const newUser = userRepository.createUser({
      username: cleanUsername,
      email: cleanEmail,
      passwordHash
    });

    return res.status(201).json({
      message: 'Account created successfully!',
      user: newUser
    });

  } catch (error) {
    next(error);
  }
});

// LOGIN
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if ([email, password].some((v) => v !== undefined && typeof v !== 'string')) {
      return res.status(400).json({ error: 'Email and password must be text.' });
    }

    if (!email || !password) {
      return res.status(400).json({
        error: 'Please enter your email and password.'
      });
    }

    const user = userRepository.findUserByEmail(
      email.trim().toLowerCase()
    );

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email or password.'
      });
    }

    // Compare the entered password with the stored password hash.
    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: 'Invalid email or password.'
      });
    }

    // Create a login token.
    const token = jwt.sign(
      { id: user.id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(200).json({
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      }
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
