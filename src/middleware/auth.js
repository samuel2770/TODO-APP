const logger = require('../config/logger');

// Protects routes that require a logged-in user.
// Redirects to /auth/login if no session exists.
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }

  logger.debug('Unauthenticated request blocked', {
    path: req.path,
    ip: req.ip,
  });

  // Store the page they tried to visit so we can redirect after login
  req.session.returnTo = req.originalUrl;
  res.redirect('/auth/login');
}

// Prevents logged-in users from visiting the login/signup pages.
// Redirects them to the dashboard instead.
function redirectIfLoggedIn(req, res, next) {
  if (req.session && req.session.userId) {
    return res.redirect('/todos');
  }
  next();
}

module.exports = { requireAuth, redirectIfLoggedIn };
