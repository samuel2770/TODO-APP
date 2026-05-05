const logger = require('../config/logger');

// Catches errors passed via next(error) from anywhere in the app.
// Must have 4 parameters — Express identifies this as an error handler by the arity.
function globalErrorHandler(err, req, res, next) {
  // Default to 500 if no status was set on the error
  const statusCode = err.statusCode || err.status || 500;
  const isServerError = statusCode >= 500;

  // Log server errors at error level, client errors at warn level
  if (isServerError) {
    logger.error('Server error', {
      message: err.message,
      stack: err.stack,
      path: req.path,
      method: req.method,
      userId: req.session?.userId || 'anonymous',
    });
  } else {
    logger.warn('Client error', {
      message: err.message,
      statusCode,
      path: req.path,
    });
  }

  // If the request expected JSON, respond with JSON
  if (req.accepts('json') && !req.accepts('html')) {
    return res.status(statusCode).json({
      success: false,
      message: isServerError ? 'Something went wrong on our end' : err.message,
    });
  }

  // Otherwise render the error page
  res.status(statusCode).render('error', {
    title: 'Error',
    statusCode,
    message: isServerError ? 'Something went wrong on our end. Please try again.' : err.message,
    user: req.session?.username || null,
  });
}

// Creates a custom error with an HTTP status code attached
function createError(message, statusCode = 500) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

module.exports = { globalErrorHandler, createError };
