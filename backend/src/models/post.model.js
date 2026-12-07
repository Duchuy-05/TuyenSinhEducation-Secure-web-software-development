const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, min: 1, validate: Number.isSafeInteger },
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, trim: true },
  thumbnailUrl: { type: String, default: null },
  shortDesc: { type: String, default: null },
  content: { type: String, required: true },
  authorName: { type: String, default: null },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
}, { collection: 'posts', timestamps: true, id: false });
postSchema.index({ slug: 1 }, { unique: true });
module.exports = mongoose.models.Post || mongoose.model('Post', postSchema);
