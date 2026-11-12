const registration = require('../services/registration.service');
const { serializeRegistration } = require('../serializers/commerce.serializer');
const { successHandler } = require('../utils/response-handler');

const actor = req => ({ id: req.user.id, role: req.user.role });

async function create(req, res) {
  const result = await registration.create(req.validated.body);
  return res.status(201).json(successHandler(201, 'Tạo đăng ký thành công', serializeRegistration(result)));
}
async function getAll(req, res) {
  const result = await registration.findAll(actor(req), req.validated.query);
  return res.status(200).json(successHandler(200, 'Lấy danh sách đăng ký thành công', { ...result, data: result.data.map(serializeRegistration) }));
}
async function getOne(req, res) {
  const result = await registration.findById(req.validated.id, actor(req));
  return res.status(200).json(successHandler(200, 'Lấy thông tin đăng ký thành công', serializeRegistration(result)));
}
async function update(req, res) {
  const result = await registration.update(req.validated.id, req.validated.body, actor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật đăng ký thành công', serializeRegistration(result)));
}
async function updateStatus(req, res) {
  const result = await registration.updateStatus(req.validated.id, req.validated.status, actor(req));
  return res.status(200).json(successHandler(200, 'Cập nhật trạng thái thành công', serializeRegistration(result)));
}
async function remove(req, res) {
  await registration.remove(req.validated.id, actor(req));
  return res.status(200).json(successHandler(200, 'Xóa đăng ký thành công'));
}
module.exports = { create, getAll, getOne, update, updateStatus, remove };
