const express = require('express');
const router = express.Router();

const { getSignup, postSignup, getLogin, postLogin, postLogout } = require('../controllers/authController');
const { redirectIfLoggedIn } = require('../middleware/auth');

// Show signup page (only if not already logged in)
router.get('/signup', redirectIfLoggedIn, getSignup);
router.post('/signup', redirectIfLoggedIn, postSignup);

// Show login page (only if not already logged in)
router.get('/login', redirectIfLoggedIn, getLogin);
router.post('/login', redirectIfLoggedIn, postLogin);

// Logout — use POST to prevent accidental logouts from link crawlers
router.post('/logout', postLogout);

module.exports = router;
