
const jwt = require('jsonwebtoken');

// Use the same secret used when creating login tokens.
const JWT_SECRET = process.env.JWT_SECRET || 'moviematch-development-secret-change-this';

function authMiddleware(req, res, next) {
  // Get the token from the request headers.
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Please log in to access this resource.'
    });
  }

  // Extract the token.
  const token = authHeader.split(' ')[1];

  try {
    // Verify the token.
    const decoded = jwt.verify(token, JWT_SECRET);

    // Attach the logged-in user's ID to the request.
    req.user = decoded;

    // Allow the request to continue.
    next();

  } catch (error) {
    return res.status(401).json({
      error: 'Your session is invalid or expired. Please log in again.'
    });
  }
}

module.exports = authMiddleware;
