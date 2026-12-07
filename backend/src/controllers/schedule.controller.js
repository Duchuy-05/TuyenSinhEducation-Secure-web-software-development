const service = require('../services/schedule.service');
const { serializeSchedule } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

// Lịch học của một lớp (classId lấy từ query, đã được validator kiểm tra).
async function getByClass(req, res) {
  const result = await service.findByClass(
    req.validated.query.classId,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy lịch học thành công', result),
  );
}

// Các buổi học sắp tới của người dùng hiện tại.
async function getMine(req, res) {
  const result = await service.findUpcomingForUser(getActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy lịch học sắp tới thành công', result),
  );
}

// Chi tiết một buổi học.
async function getOne(req, res) {
  const result = await service.findById(req.validated.id, getActor(req));
  if (!result) throw new AppError(404, 'Buổi học không tồn tại');
  return res.status(200).json(
    successHandler(200, 'Lấy thông tin buổi học thành công', result),
  );
}

// Tạo một buổi học.
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo buổi học thành công', serializeSchedule(result)),
  );
}

// Tạo nhiều buổi học cho một lớp cùng lúc.
async function bulkCreate(req, res) {
  const { classId, sessions } = req.validated.body;
  const result = await service.bulkCreate(classId, sessions, getActor(req));
  return res.status(201).json(
    successHandler(201, 'Tạo lịch học thành công', result.map(serializeSchedule)),
  );
}

// Cập nhật một buổi học.
async function update(req, res) {
  const result = await service.update(
    req.validated.id,
    req.validated.body,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật buổi học thành công', serializeSchedule(result)),
  );
}

// Xóa một buổi học.
async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa buổi học thành công'),
  );
}

module.exports = {
  getByClass,
  getMine,
  getOne,
  create,
  bulkCreate,
  update,
  remove,
};
