// Central error handler. Every error in the app ends up here and is sent as:
//   { success: false, error: { message, details? } }
// It also translates common Mongoose errors into the right HTTP status codes.
const ApiError = require('../utils/ApiError');

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  let status = err.statusCode || 500;
  let { message } = err;
  let { details } = err;

  if (err.name === 'ValidationError') {
    // Mongoose schema validation failed (required field missing, too long, bad enum...)
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.code === 11000) {
    // Unique index violation, e.g. email already registered
    status = 409;
    message = `Already exists: ${Object.keys(err.keyValue || {}).join(', ')}`;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  }

  if (status >= 500) console.error(err);

  // An ApiError is thrown on purpose with a message written for users, so it is shown even for
  // 5xx (such as 503 "AI drafting isn't set up yet"). Unexpected errors stay hidden in production.
  const hideMessage = status >= 500 && isProd && !(err instanceof ApiError);
  const error = {
    message: hideMessage ? 'Something went wrong on the server' : message,
  };
  if (details) error.details = details;
  if (status >= 500 && !isProd) error.stack = err.stack;

  res.status(status).json({ success: false, error });
};
