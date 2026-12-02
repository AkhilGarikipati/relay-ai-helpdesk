// Rejects requests whose :id (or another param) is not a valid MongoDB ObjectId,
// so controllers never run a query with a malformed id.
//   router.get('/:id', validateObjectId('id'), getTicket);
const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');

const validateObjectId = (paramName = 'id') => (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params[paramName])) {
    return next(new ApiError(400, `Invalid ${paramName}`));
  }
  return next();
};

module.exports = validateObjectId;
