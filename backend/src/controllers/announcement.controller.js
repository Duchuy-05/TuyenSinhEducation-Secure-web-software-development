const announcements = require('../services/announcement.service');
const { successHandler } = require('../utils/response-handler');
const { optionalActor } = require('../utils/actor');

// Thông báo của các lớp mà người dùng tham gia.
async function getMine(req, res) {
  const result = await announcements.findMine(optionalActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách thông báo thành công', result),
  );
}

// Thông báo của một lớp (classId đã được validator kiểm tra).
async function getByClass(req, res) {
  const result = await announcements.findByClass(
    req.validated.classId,
    optionalActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách thông báo thành công', result),
  );
}

// Chi tiết một thông báo.
async function getOne(req, res) {
  const result = await announcements.findById(
    req.validated.id,
    optionalActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy thông báo thành công', result),
  );
}

// Đăng thông báo mới.
async function create(req, res) {
  const result = await announcements.create(
    req.validated.body,
    optionalActor(req),
  );
  return res.status(201).json(
    successHandler(201, 'Đăng thông báo thành công', result),
  );
}

// Cập nhật thông báo.
async function update(req, res) {
  const result = await announcements.update(
    req.validated.id,
    req.validated.body,
    optionalActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật thông báo thành công', result),
  );
}

// Xóa thông báo.
async function remove(req, res) {
  await announcements.remove(req.validated.id, optionalActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa thông báo thành công'),
  );
}

module.exports = { getMine, getByClass, getOne, create, update, remove };
