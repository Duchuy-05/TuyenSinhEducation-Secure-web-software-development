const service = require('../services/course.service');
const { serializeCourseContent } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

// ---------- Công khai (không cần đăng nhập) ----------

// Danh sách khóa học đã xuất bản.
async function getAll(req, res) {
  const result = await service.findPublished();
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách khóa học thành công', result),
  );
}

// Danh sách khóa học có phân trang (page, limit đã được validator kiểm tra).
async function getPaginated(req, res) {
  const { page, limit } = req.validated.query;
  const result = await service.findPublishedPage(page, limit);
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách khóa học thành công', result),
  );
}

// Chi tiết một khóa học đã xuất bản.
async function getOne(req, res) {
  const result = await service.findPublishedById(req.validated.id);
  if (!result) throw new AppError(404, 'Không tìm thấy khóa học');
  return res.status(200).json(
    successHandler(200, 'Lấy thông tin khóa học thành công', result),
  );
}

// ---------- Giảng viên / quản trị (cần đăng nhập) ----------

// Khóa học do chính người dùng tạo/quản lý.
async function getMine(req, res) {
  const result = await service.findMine(getActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách khóa học thành công', result),
  );
}

// Toàn bộ khóa học cho trang quản trị, gồm cả bản nháp của giảng viên.
async function getAdminPage(req, res) {
  const { page, limit } = req.validated.query;
  const result = await service.findAdminPage(page, limit, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách khóa học thành công', result),
  );
}

// Tạo khóa học mới.
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo khóa học thành công', serializeCourseContent(result)),
  );
}

// Cập nhật khóa học đã có.
async function update(req, res) {
  const result = await service.update(
    req.validated.id,
    req.validated.body,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật khóa học thành công', serializeCourseContent(result)),
  );
}

// Xóa khóa học. Service sẽ trả 409 nếu khóa học còn lớp học hoặc đã có thanh toán.
async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa khóa học thành công', null),
  );
}

// ---------- Bản nháp (draft) theo nhóm khóa học ----------

// Tạo bản nháp mới từ tiêu đề.
async function createDraft(req, res) {
  const result = await service.createDraft(req.validated.body.title, getActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo bản nháp thành công', serializeCourseContent(result)),
  );
}

// Lấy bản nháp của một nhóm khóa học.
async function getDraft(req, res) {
  const result = await service.getDraft(
    req.validated.courseGroupId,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy bản nháp thành công', serializeCourseContent(result)),
  );
}

// Cập nhật bản nháp (service đảm bảo không đổi nhóm/chủ sở hữu).
async function updateDraft(req, res) {
  const result = await service.updateDraft(
    req.validated.courseGroupId,
    req.validated.body,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật bản nháp thành công', serializeCourseContent(result)),
  );
}

// Xuất bản bản nháp thành khóa học công khai.
async function publish(req, res) {
  const result = await service.publishDraft(
    req.validated.courseGroupId,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Xuất bản khóa học thành công', serializeCourseContent(result)),
  );
}

// Giảng viên xóa khóa học của mình. Service trả 409 nếu còn lớp học hoặc đã có thanh toán.
async function removeDraft(req, res) {
  await service.removeDraftGroup(req.validated.courseGroupId, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa khóa học thành công', null),
  );
}

// Gỡ khóa học khỏi trạng thái công khai.
async function unpublish(req, res) {
  const result = await service.unpublish(
    req.validated.courseGroupId,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Gỡ khóa học thành công', result),
  );
}

module.exports = {
  getAll,
  getMine,
  getPaginated,
  getAdminPage,
  getOne,
  create,
  update,
  remove,
  createDraft,
  getDraft,
  updateDraft,
  removeDraft,
  publish,
  unpublish,
};
