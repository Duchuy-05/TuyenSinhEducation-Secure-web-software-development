const service = require('../services/course-syllabus.service');
const { serializeSyllabus } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

// Danh sách toàn bộ giáo trình.
async function getAll(req, res) {
  const result = await service.findAll();
  return res.status(200).json(
    successHandler(200, 'Lấy giáo trình thành công', result),
  );
}

// Chi tiết một giáo trình theo id.
async function getOne(req, res) {
  const result = await service.findById(req.validated.id);
  if (!result) throw new AppError(404, 'Không tìm thấy giáo trình');
  return res.status(200).json(
    successHandler(200, 'Lấy giáo trình thành công', result),
  );
}

// Các giáo trình thuộc một khóa học.
async function getByCourse(req, res) {
  const result = await service.findByCourse(req.validated.courseId);
  return res.status(200).json(
    successHandler(200, 'Lấy giáo trình thành công', result),
  );
}

// Tạo một giáo trình.
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo giáo trình thành công', serializeSyllabus(result)),
  );
}

// Cập nhật một giáo trình.
async function update(req, res) {
  const result = await service.update(
    req.validated.id,
    req.validated.body,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật giáo trình thành công', serializeSyllabus(result)),
  );
}

// Xóa một giáo trình.
async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa giáo trình thành công'),
  );
}

// Tạo nhiều giáo trình cho một khóa học cùng lúc.
async function createBulk(req, res) {
  const result = await service.createBulk(
    req.validated.courseId,
    req.validated.body.syllabus,
    getActor(req),
  );
  return res.status(201).json(
    successHandler(201, 'Tạo giáo trình thành công', result.map(serializeSyllabus)),
  );
}

// Thay thế toàn bộ lộ trình (giáo trình) của một khóa học.
async function replaceAll(req, res) {
  await service.replaceAll(
    req.validated.courseId,
    req.validated.body.syllabus,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật lộ trình khóa học thành công', null),
  );
}

module.exports = {
  getAll,
  getOne,
  getByCourse,
  create,
  update,
  remove,
  createBulk,
  replaceAll,
};
