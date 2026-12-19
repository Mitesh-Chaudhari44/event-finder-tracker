const { sendError } = require('../utils/apiResponse');

/**
 * Centralized Error Handling Middleware
 * Normalizes Mongoose, JWT, JSON syntax, and custom application errors
 */
const errorMiddleware = (err, req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    console.error('[Error Middleware]:', err.stack || err.message);
  }

  let statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';
  let data = err.errors || null;

  // Mongoose invalid ObjectId / cast failure
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'identifier'}: ${err.value}`;
    data = null;
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError' && err.errors && typeof err.errors === 'object' && !Array.isArray(err.errors)) {
    statusCode = 400;
    message = 'Validation failed';
    data = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    message = fields.length > 0
      ? `Duplicate value for field(s): ${fields.join(', ')}`
      : 'Resource already exists';
    data = null;
  }

  // Malformed JSON request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON in request body';
    data = null;
  }

  // JWT verification errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = err.name === 'TokenExpiredError' ? 'Token has expired' : 'Invalid authentication token';
    data = null;
  }

  return sendError(res, statusCode, message, data);
};

module.exports = errorMiddleware;
