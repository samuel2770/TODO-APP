const User = require('../models/User');
const logger = require('../config/logger');
const { createError } = require('../middleware/errorHandler');

// GET /auth/signup — render signup form
function getSignup(req, res) {
  res.render('signup', {
    title: 'Create Account',
    error: null,
    username: '',
  });
}

// POST /auth/signup — create a new user account
async function postSignup(req, res, next) {
  const { username, password, confirmPassword } = req.body;

  // Local validation before hitting the database
  if (!username || !password || !confirmPassword) {
    return res.render('signup', {
      title: 'Create Account',
      error: 'All fields are required',
      username: username || '',
    });
  }

  if (password !== confirmPassword) {
    return res.render('signup', {
      title: 'Create Account',
      error: 'Passwords do not match',
      username,
    });
  }

  if (password.length < 6) {
    return res.render('signup', {
      title: 'Create Account',
      error: 'Password must be at least 6 characters',
      username,
    });
  }

  try {
    const existingUser = await User.findOne({ username: username.trim() });
    if (existingUser) {
      logger.debug('Signup attempt with taken username', { username });
      return res.render('signup', {
        title: 'Create Account',
        error: 'That username is already taken',
        username,
      });
    }

    const user = await User.create({ username: username.trim(), password });

    // Log the user in immediately after signup
    req.session.userId = user._id;
    req.session.username = user.username;

    logger.info('New user registered', { username: user.username, userId: user._id });

    res.redirect('/todos');
  } catch (error) {
    // Handle Mongoose validation errors nicely
    if (error.name === 'ValidationError') {
      const message = Object.values(error.errors)[0].message;
      return res.render('signup', {
        title: 'Create Account',
        error: message,
        username,
      });
    }
    next(error);
  }
}

// GET /auth/login — render login form
function getLogin(req, res) {
  res.render('login', {
    title: 'Sign In',
    error: null,
    username: '',
  });
}

// POST /auth/login — authenticate user and start session
async function postLogin(req, res, next) {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.render('login', {
      title: 'Sign In',
      error: 'Username and password are required',
      username: username || '',
    });
  }

  try {
    const user = await User.findOne({ username: username.trim() });

    // Use the same error message for "user not found" and "wrong password"
    // to prevent username enumeration attacks
    if (!user || !(await user.comparePassword(password))) {
      logger.debug('Failed login attempt', { username });
      return res.render('login', {
        title: 'Sign In',
        error: 'Invalid username or password',
        username,
      });
    }

    req.session.userId = user._id;
    req.session.username = user.username;

    logger.info('User logged in', { username: user.username, userId: user._id });

    // Redirect to wherever they were trying to go, or the dashboard
    const returnTo = req.session.returnTo || '/todos';
    delete req.session.returnTo;
    res.redirect(returnTo);
  } catch (error) {
    next(error);
  }
}

// POST /auth/logout — destroy session and redirect to login
async function postLogout(req, res, next) {
  const username = req.session.username;

  req.session.destroy((err) => {
    if (err) {
      logger.error('Error destroying session during logout', { error: err.message });
      return next(err);
    }

    logger.info('User logged out', { username });
    res.redirect('/auth/login');
  });
}

module.exports = { getSignup, postSignup, getLogin, postLogin, postLogout };
