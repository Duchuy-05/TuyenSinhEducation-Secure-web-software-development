const service = require('../services/class-enrollment.service');
const { serializeEnrollment } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');

async function getByClass(req, res) {
  const result = await service.findByClass(req.validated.query.classId, getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy danh sách học viên trong lớp thành công', result));
}

async function getMine(req, res) {
  const result = await service.findForUser(getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy danh sách lớp học thành công', result));
}

async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(successHandler(201, 'Thêm học viên vào lớp thành công', serializeEnrollment(result)));
}

async function bulkCreate(req, res) {
  const result = await service.bulkCreate(req.validated.body, getActor(req));
  return res.status(201).json(successHandler(201, 'Thêm danh sách học viên vào lớp thành công', result.map(serializeEnrollment)));
}

async function update(req, res) {
  const result = await service.updateStatus(req.validated.id, req.validated.body.status, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật trạng thái thành công', serializeEnrollment(result)));
}

async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(successHandler(200, 'Đã gỡ học viên khỏi lớp'));
}

module.exports = { getByClass, getMine, create, bulkCreate, update, remove };
