// Wrap every async controller with this so thrown errors reach errorHandler
// instead of crashing the server or hanging the request (Express 4 needs this).
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
