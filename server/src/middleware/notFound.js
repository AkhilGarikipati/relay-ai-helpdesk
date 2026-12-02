const ApiError = require('../utils/ApiError');

// Runs when no route matched
module.exports = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};
