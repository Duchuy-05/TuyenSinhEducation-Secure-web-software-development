const Teacher = require('../models/teacher.model');
const Registration = require('../models/registration.model');
const Payment = require('../models/payment.model');
const courses = require('./course.service');
const { AppError } = require('../utils/app-error');

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

// Khoảng [start, end) của tháng hiện tại theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ máy chủ.
function currentMonthRange(now = new Date()) {
  const local = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  return {
    start: new Date(Date.UTC(year, month, 1) - VIETNAM_OFFSET_MS),
    end: new Date(Date.UTC(year, month + 1, 1) - VIETNAM_OFFSET_MS),
  };
}

// Payment không lưu ngày trả tiền và updatedAt đổi khi webhook gửi lại,
// nên lấy registeredAt của đăng ký được tạo cùng transaction xác nhận thanh toán.
async function monthlyRevenue(now) {
  const { start, end } = currentMonthRange(now);
  const [result] = await Registration.aggregate([
    { $match: { paymentId: { $type: 'number' }, registeredAt: { $gte: start, $lt: end } } },
    { $lookup: { from: Payment.collection.name, localField: 'paymentId', foreignField: 'id', as: 'payment' } },
    { $unwind: '$payment' },
    { $match: { 'payment.status': 'paid' } },
    { $group: { _id: null, total: { $sum: '$payment.amount' } } },
  ]);
  return result?.total || 0;
}

async function getStats(actor, now = new Date()) {
  if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền truy cập');
  const [totalTeachers, publishedCourses, revenueThisMonth, pendingRegistrations] = await Promise.all([
    Teacher.countDocuments({}),
    courses.findPublishedPage(1, 1),
    monthlyRevenue(now),
    Registration.countDocuments({ status: 'pending' }),
  ]);
  return { totalTeachers, openCourses: publishedCourses.total, revenueThisMonth, pendingRegistrations };
}

module.exports = { getStats, currentMonthRange };
