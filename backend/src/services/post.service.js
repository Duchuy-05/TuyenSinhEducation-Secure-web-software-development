const { sanitizePostHtml } = require('../utils/sanitize-post-html');
const Post = require('../models/post.model');
const ids = require('./id.service');
const { AppError } = require('../utils/app-error');
const { validatePost } = require('../validators/content.validator');
const { serializePost } = require('../serializers/content.serializer');

function requireAdmin(actor) { if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền quản lý bài viết'); }
function generateSlug(title) {
  return title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
}
function publicListItem(post) {
  const { id, title, slug, thumbnailUrl, shortDesc, authorName, createdAt } = serializePost(post);
  return { id, title, slug, thumbnailUrl, shortDesc, authorName, createdAt };
}

async function findPublished() {
  const posts = await Post.find({ status: 'published' }).sort({ createdAt: -1, id: -1 }).lean();
  return posts.map(publicListItem);
}
async function findPaginated({ page = 1, limit = 10 } = {}, actor) {
  requireAdmin(actor);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new AppError(400, 'Phân trang không hợp lệ');
  const [posts, total] = await Promise.all([
    Post.find({}).sort({ createdAt: -1, id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Post.countDocuments({}),
  ]);
  return { data: posts.map(post => ({ ...publicListItem(post), status: post.status })), total, page, limit, totalPages: Math.ceil(total / limit) };
}
async function findOne(filter, actor) {
  const query = actor?.role === 'admin' ? filter : { ...filter, status: 'published' };
  const post = serializePost(await Post.findOne(query).lean());
  if (post && typeof post.content === 'string') post.content = sanitizePostHtml(post.content);
  return post;
}
async function create(data, actor) {
  requireAdmin(actor);
  const values = validatePost(data, { creating: true });
  values.slug ||= generateSlug(values.title);
  if (!values.slug) throw new AppError(400, 'Đường dẫn bài viết không hợp lệ');
  values.content = sanitizePostHtml(values.content);
  return serializePost(await Post.create({ ...values, id: await ids.getNextId('posts') }));
}
async function update(id, data, actor) {
  requireAdmin(actor);
  const values = validatePost(data);
  if (values.content !== undefined) values.content = sanitizePostHtml(values.content);
  const post = await Post.findOneAndUpdate({ id }, { $set: values }, { new: true, runValidators: true });
  if (!post) throw new AppError(404, 'Không tìm thấy bài viết');
  return serializePost(post);
}
async function remove(id, actor) {
  requireAdmin(actor);
  if (!await Post.findOneAndDelete({ id })) throw new AppError(404, 'Không tìm thấy bài viết');
}

module.exports = { sanitizePostHtml, findPublished, findPaginated, findOne, create, update, remove };
