// TEMPLATE MODULE: a tiny resource that shows the project's patterns.
// Copy it when you start your own module. DELETE before final submission.
const mongoose = require('mongoose');

const exampleSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 120 },
    body: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }, // adds createdAt and updatedAt automatically
);

module.exports = mongoose.model('Example', exampleSchema);
