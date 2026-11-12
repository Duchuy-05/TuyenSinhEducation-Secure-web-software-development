const service = require('../services/course-syllabus.service');
const { serializeSyllabus } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

async function getAll(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy giáo trình thành công', await service.findAll()));
}
async function getOne(req, res) {
  const result = await service.findById(req.validated.id);
  if (!result) throw new AppError(404, 'Không tìm thấy giáo trình');
  return res.status(200).json(successHandler(200, 'Lấy giáo trình thành công', result));
}
async function getByCourse(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy giáo trình thành công', await service.findByCourse(req.validated.courseId)));
}
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(successHandler(201, 'Tạo giáo trình thành công', serializeSyllabus(result)));
}
async function update(req, res) {
  const result = await service.update(req.validated.id, req.validated.body, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật giáo trình thành công', serializeSyllabus(result)));
}
async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(successHandler(200, 'Xóa giáo trình thành công'));
}
async function createBulk(req, res) {
  const result = await service.createBulk(req.validated.courseId, req.validated.body.syllabus, getActor(req));
  return res.status(201).json(successHandler(201, 'Tạo giáo trình thành công', result.map(serializeSyllabus)));
}
async function replaceAll(req, res) {
  await service.replaceAll(req.validated.courseId, req.validated.body.syllabus, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật lộ trình khóa học thành công', null));
}
module.exports = { getAll, getOne, getByCourse, create, update, remove, createBulk, replaceAll };
