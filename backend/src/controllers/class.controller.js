const service = require('../services/class.service');
const { serializeClass } = require('../serializers/learning.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { AppError } = require('../utils/app-error');

async function getAll(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách lớp học thành công', await service.findAll()));
}
async function getOne(req, res) {
  const result = await service.findById(req.validated.id);
  if (!result) throw new AppError(404, 'Lớp học không tồn tại');
  return res.status(200).json(successHandler(200, 'Lấy thông tin lớp học thành công', result));
}
async function create(req, res) {
  const result = await service.create(req.validated.body, getActor(req));
  return res.status(201).json(successHandler(201, 'Tạo lớp học thành công', serializeClass(result)));
}
async function update(req, res) {
  const result = await service.update(req.validated.id, req.validated.body, getActor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật lớp học thành công', serializeClass(result)));
}
module.exports = { getAll, getOne, create, update };
