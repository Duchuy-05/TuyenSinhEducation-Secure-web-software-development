const posts = require('../services/post.service');
const { successHandler } = require('../utils/response-handler');
const { AppError } = require('../utils/app-error');
const { optionalActor } = require('../utils/actor');

// Danh sách bài viết đã xuất bản (công khai).
async function getPublished(req, res) {
  const result = await posts.findPublished();
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách bài viết thành công', result),
  );
}

// Danh sách bài viết có phân trang. Người đăng nhập có thể thấy thêm bài nháp.
async function getPaginated(req, res) {
  const result = await posts.findPaginated(
    req.validated.pagination,
    optionalActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách bài viết thành công', result),
  );
}

// Chi tiết một bài viết theo id hoặc slug.
async function getOne(req, res) {
  const post = await posts.findOne(req.validated.postFilter, optionalActor(req));
  if (!post) throw new AppError(404, 'Bài viết không tồn tại');
  return res.status(200).json(
    successHandler(200, 'Lấy bài viết thành công', post),
  );
}

// Tạo bài viết mới.
async function create(req, res) {
  const result = await posts.create(req.validated.body, optionalActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo bài viết thành công', result),
  );
}

// Cập nhật bài viết.
async function update(req, res) {
  const result = await posts.update(
    req.validated.id,
    req.validated.body,
    optionalActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật bài viết thành công', result),
  );
}

// Xóa bài viết.
async function remove(req, res) {
  await posts.remove(req.validated.id, optionalActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa bài viết thành công'),
  );
}

module.exports = { getPublished, getPaginated, getOne, create, update, remove };
