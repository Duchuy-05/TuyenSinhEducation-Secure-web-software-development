const posts = require('../services/post.service');
const { successHandler } = require('../utils/response-handler');
const { AppError } = require('../utils/app-error');

const actorFrom = req => req.user ? { id: Number(req.user.id), role: req.user.role } : null;
async function getPublished(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách bài viết thành công', await posts.findPublished()));
}
async function getPaginated(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách bài viết thành công', await posts.findPaginated(req.validated.pagination, actorFrom(req))));
}
async function getOne(req, res) {
  const post = await posts.findOne(req.validated.postFilter, actorFrom(req));
  if (!post) throw new AppError(404, 'Bài viết không tồn tại');
  return res.status(200).json(successHandler(200, 'Lấy bài viết thành công', post));
}
async function create(req, res) {
  return res.status(201).json(successHandler(201, 'Tạo bài viết thành công', await posts.create(req.validated.body, actorFrom(req))));
}
async function update(req, res) {
  return res.status(200).json(successHandler(200, 'Cập nhật bài viết thành công', await posts.update(req.validated.id, req.validated.body, actorFrom(req))));
}
async function remove(req, res) {
  await posts.remove(req.validated.id, actorFrom(req));
  return res.status(200).json(successHandler(200, 'Xóa bài viết thành công'));
}
module.exports = { getPublished, getPaginated, getOne, create, update, remove };
