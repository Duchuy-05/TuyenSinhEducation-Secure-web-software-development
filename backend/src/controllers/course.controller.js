const service = require('../services/course.service');
const { serializeCourse } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

async function getAll(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách khóa học thành công', await service.findPublished()));
}
async function getMine(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách khóa học thành công', await service.findMine(getActor(req))));
}
async function getPaginated(req, res) {
  const { page, limit } = req.validated.query;
  return res.status(200).json(successHandler(200, 'Lấy danh sách khóa học thành công', await service.findPublishedPage(page, limit)));
}
async function getOne(req, res) {
  const result = await service.findPublishedById(req.validated.id);
  if (!result) throw new AppError(404, 'Không tìm thấy khóa học');
  return res.status(200).json(successHandler(200, 'Lấy thông tin khóa học thành công', result));
}
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(successHandler(201, 'Tạo khóa học thành công', serializeCourse(result)));
}
async function update(req, res) {
  const result = await service.update(req.validated.id, req.validated.body, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật khóa học thành công', serializeCourse(result)));
}
async function remove(req, res) {
  await service.remove(req.validated.id, getActor(req));
  return res.status(200).json(successHandler(200, 'Xóa khóa học thành công', null));
}

async function createDraft(req, res) {
  const result = await service.createDraft(req.validated.body.title, getActor(req));
  return res.status(201).json(successHandler(201, 'Tạo bản nháp thành công', serializeCourse(result)));
}
async function getDraft(req, res) {
  const result = await service.getDraft(req.validated.courseGroupId, getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy bản nháp thành công', serializeCourse(result)));
}
async function updateDraft(req, res) {
  const result = await service.updateDraft(req.validated.courseGroupId, req.validated.body, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật bản nháp thành công', serializeCourse(result)));
}
async function publish(req, res) {
  const result = await service.publishDraft(req.validated.courseGroupId, getActor(req));
  return res.status(200).json(successHandler(200, 'Xuất bản khóa học thành công', serializeCourse(result)));
}
async function unpublish(req, res) {
  const result = await service.unpublish(req.validated.courseGroupId, getActor(req));
  return res.status(200).json(successHandler(200, 'Gỡ khóa học thành công', result));
}
module.exports = { getAll, getMine, getPaginated, getOne, create, update, remove, createDraft, getDraft, updateDraft, publish, unpublish };
