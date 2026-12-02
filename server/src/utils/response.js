// Every successful response uses this shape: { success: true, data, meta? }
// Errors are shaped by middleware/errorHandler.js: { success: false, error: { message, details? } }
function sendSuccess(res, data, statusCode = 200, meta) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(statusCode).json(body);
}

module.exports = { sendSuccess };
