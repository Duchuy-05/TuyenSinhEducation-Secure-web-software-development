const dashboard = require('../services/dashboard.service');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');

// Số liệu tổng quan cho trang quản trị.
async function getStats(req, res) {
  const stats = await dashboard.getStats(getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy số liệu tổng quan thành công', stats));
}

module.exports = { getStats };
