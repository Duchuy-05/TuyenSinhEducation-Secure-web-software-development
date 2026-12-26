const service = require('../services/my-course.service');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');

// Các khóa học mà người dùng đang sở hữu.
async function getAll(req, res) {
  const result = await service.findMine(getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy khóa học của tôi thành công', result));
}

// Nội dung đầy đủ để học, chỉ dành cho người đã sở hữu khóa học.
async function getContent(req, res) {
  const result = await service.findContent(req.validated.id, getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy nội dung khóa học thành công', result));
}

// Chấm một câu trắc nghiệm.
async function checkQuiz(req, res) {
  const result = await service.checkQuiz(req.validated.id, req.validated.body, getActor(req));
  return res.status(200).json(successHandler(200, 'Đã chấm câu trả lời', result));
}

module.exports = { getAll, getContent, checkQuiz };
