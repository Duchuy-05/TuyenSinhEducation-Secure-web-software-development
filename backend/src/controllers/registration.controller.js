const registration = require('../services/registration.service');
const { serializeRegistration } = require('../serializers/commerce.serializer');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');

// Đăng ký khóa học (khách vãng lai cũng được phép, không cần đăng nhập).
async function create(req, res) {
  const result = await registration.create(req.validated.body);
  return res.status(201).json(
    successHandler(201, 'Tạo đăng ký thành công', serializeRegistration(result)),
  );
}

// Danh sách đăng ký có phân trang (đã lọc theo quyền người thao tác).
async function getAll(req, res) {
  const result = await registration.findAll(getActor(req), req.validated.query);
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách đăng ký thành công', {
      ...result,
      data: result.data.map(serializeRegistration),
    }),
  );
}

// Chi tiết một đăng ký.
async function getOne(req, res) {
  const result = await registration.findById(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy thông tin đăng ký thành công', serializeRegistration(result)),
  );
}

// Cập nhật thông tin đăng ký.
async function update(req, res) {
  const result = await registration.update(
    req.validated.id,
    req.validated.body,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật đăng ký thành công', serializeRegistration(result)),
  );
}

// Chỉ cập nhật trạng thái xử lý của đăng ký.
async function updateStatus(req, res) {
  const result = await registration.updateStatus(
    req.validated.id,
    req.validated.status,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật trạng thái thành công', serializeRegistration(result)),
  );
}

// Xóa đăng ký.
async function remove(req, res) {
  await registration.remove(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa đăng ký thành công'),
  );
}

module.exports = { create, getAll, getOne, update, updateStatus, remove };
