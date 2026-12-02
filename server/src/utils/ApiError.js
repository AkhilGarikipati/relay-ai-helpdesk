// Throw this anywhere in a controller to send a clean error response.
//   throw new ApiError(404, 'Ticket not found');
//   throw new ApiError(400, 'Validation failed', [{ field: 'subject', message: 'Required' }]);
class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

module.exports = ApiError;
