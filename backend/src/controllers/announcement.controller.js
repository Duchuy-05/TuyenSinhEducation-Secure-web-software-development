const announcements = require('../services/announcement.service');
const { successHandler } = require('../utils/response-handler');

const actorFrom = req => req.user ? { id: Number(req.user.id), role: req.user.role } : null;
async function getMine(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách thông báo thành công', await announcements.findMine(actorFrom(req))));
}
async function getByClass(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy danh sách thông báo thành công', await announcements.findByClass(req.validated.classId, actorFrom(req))));
}
async function getOne(req, res) {
  return res.status(200).json(successHandler(200, 'Lấy thông báo thành công', await announcements.findById(req.validated.id, actorFrom(req))));
}
async function create(req, res) {
  return res.status(201).json(successHandler(201, 'Đăng thông báo thành công', await announcements.create(req.validated.body, actorFrom(req))));
}
async function update(req, res) {
  return res.status(200).json(successHandler(200, 'Cập nhật thông báo thành công', await announcements.update(req.validated.id, req.validated.body, actorFrom(req))));
}
async function remove(req, res) {
  await announcements.remove(req.validated.id, actorFrom(req));
  return res.status(200).json(successHandler(200, 'Xóa thông báo thành công'));
}
module.exports = { getMine, getByClass, getOne, create, update, remove };
