// TEMPLATE MODULE: copy this pattern for your own controllers. DELETE before final submission.
//
// The rules every controller follows:
//   1. Wrap each handler in asyncHandler (so errors reach errorHandler).
//   2. Never pass req.body straight into a query. Pick the allowed fields.
//   3. Throw ApiError for expected problems (404, 403, 409...).
//   4. Respond with sendSuccess so every response has the same shape.
//   5. Role checks live in the route file; ownership checks ("is this MY ticket?") live here.
const Example = require('../models/Example');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { sendSuccess } = require('../utils/response');
const { ROLES } = require('../constants');

const EDITABLE_FIELDS = ['title', 'body'];

// GET /api/examples?page=1&limit=10
const listExamples = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [items, total] = await Promise.all([
    Example.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('createdBy', 'name role') // replace the id with the user's name and role
      .lean(),
    Example.countDocuments(),
  ]);

  sendSuccess(res, items, 200, { page, limit, total, totalPages: Math.ceil(total / limit) });
});

// GET /api/examples/:id
const getExample = asyncHandler(async (req, res) => {
  const item = await Example.findById(req.params.id).populate('createdBy', 'name role').lean();
  if (!item) throw new ApiError(404, 'Example not found');
  sendSuccess(res, item);
});

// POST /api/examples
const createExample = asyncHandler(async (req, res) => {
  const fields = pick(req.body, EDITABLE_FIELDS);
  // createdBy comes from the signed-in user, never from the request body
  const item = await Example.create({ ...fields, createdBy: req.user.id });
  sendSuccess(res, item, 201);
});

// PATCH /api/examples/:id: only the creator or an admin may edit
const updateExample = asyncHandler(async (req, res) => {
  const item = await Example.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Example not found');

  const isOwner = item.createdBy.toString() === req.user.id;
  if (!isOwner && req.user.role !== ROLES.ADMIN) {
    throw new ApiError(403, 'You can only edit examples you created');
  }

  Object.assign(item, pick(req.body, EDITABLE_FIELDS));
  await item.save(); // save() runs schema validation
  sendSuccess(res, item);
});

// DELETE /api/examples/:id
const deleteExample = asyncHandler(async (req, res) => {
  const item = await Example.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, 'Example not found');
  res.status(204).send();
});

module.exports = { listExamples, getExample, createExample, updateExample, deleteExample };
