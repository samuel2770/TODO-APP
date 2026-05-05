const winston = require('winston');

// Custom log format: timestamp | level | message | (optional metadata)
const logFormat = winston.format.printf(({ timestamp, level, message, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ' | ' + JSON.stringify(meta) : '';
  return `${timestamp} | ${level.toUpperCase().padEnd(5)} | ${message}${metaStr}`;
});

const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    logFormat
  ),
  transports: [
    // Always log to console
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize({ level: true }),
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        logFormat
      ),
    }),

    // Log errors to a separate file
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
    }),

    // Log everything to a combined file
    new winston.transports.File({
      filename: 'logs/combined.log',
    }),
  ],
});

// Silence logs completely during tests to keep output clean
if (process.env.NODE_ENV === 'test') {
  logger.silent = true;
}

module.exports = logger;
