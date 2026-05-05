require('dotenv').config();

const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const { connectDatabase } = require('./src/config/database');
const logger = require('./src/config/logger');
const authRoutes = require('./src/routes/authRoutes');
const todoRoutes = require('./src/routes/todoRoutes');
const { globalErrorHandler } = require('./src/middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// Make sure the logs directory exists so Winston can write to it
if (!fs.existsSync('logs')) {
  fs.mkdirSync('logs');
}

// ─────────────────────────────────────────
// View engine setup
// ─────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// ─────────────────────────────────────────
// Static files (CSS, JS, images)
// ─────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ─────────────────────────────────────────
// Request body parsers
// ─────────────────────────────────────────
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// ─────────────────────────────────────────
// HTTP request logging via Morgan
// Pipe Morgan's output through our Winston logger so all logs stay consistent
// ─────────────────────────────────────────
app.use(
  morgan('tiny', {
    stream: {
      write: (message) => logger.http(message.trim()),
    },
    skip: () => process.env.NODE_ENV === 'test', // Skip request logs in test runs
  })
);

// ─────────────────────────────────────────
// Session configuration
// ─────────────────────────────────────────
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev_secret_change_in_production',
    resave: false,            // Don't resave if nothing changed
    saveUninitialized: false, // Only save sessions that have data
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI || 'mongodb://localhost:27017/taskflow',
      ttl: 7 * 24 * 60 * 60, // Sessions expire after 7 days (in seconds)
      touchAfter: 24 * 3600, // Only update the session once per day unless data changed
    }),
    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
      httpOnly: true,                    // Not accessible from JavaScript
      secure: process.env.NODE_ENV === 'production', // HTTPS-only in production
      sameSite: 'lax',
    },
  })
);

// ─────────────────────────────────────────
// Routes
// ─────────────────────────────────────────

// Redirect root to login or dashboard
app.get('/', (req, res) => {
  if (req.session && req.session.userId) {
    return res.redirect('/todos');
  }
  res.redirect('/auth/login');
});

app.use('/auth', authRoutes);
app.use('/todos', todoRoutes);

// 404 handler — must come after all routes
app.use((req, res, next) => {
  const error = new Error(`Page not found: ${req.path}`);
  error.statusCode = 404;
  next(error);
});

// ─────────────────────────────────────────
// Global error handler — must be last
// ─────────────────────────────────────────
app.use(globalErrorHandler);

// ─────────────────────────────────────────
// Start the server
// ─────────────────────────────────────────
async function startServer() {
  try {
    await connectDatabase();

    if (process.env.NODE_ENV !== 'test') {
      app.listen(PORT, () => {
        logger.info(`TaskFlow server started`, {
          port: PORT,
          env: process.env.NODE_ENV || 'development',
          url: `http://localhost:${PORT}`,
        });
      });
    }
  } catch (error) {
    logger.error('Failed to start server', { error: error.message });
    process.exit(1);
  }
}

startServer();

// Export for testing
module.exports = app;
