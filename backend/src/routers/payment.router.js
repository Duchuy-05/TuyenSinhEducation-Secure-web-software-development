const { Router } = require('express');
const controller = require('../controllers/payment.controller');
const { verifyToken } = require('../middlewares/auth.middleware');
const { checkOrigin } = require('../middlewares/checkOrigin.middleware');
const { parseNumericId } = require('../validators/id.validator');

const router = Router();
// Kiểm tra courseId trước khi vào controller; lỗi được chuyển cho middleware xử lý lỗi.
function validateCourseIdParam(req, res, next, value) {
  try { req.validated = { ...req.validated, courseId: parseNumericId(value) }; next(); }
  catch (error) { next(error); }
}
router.param('courseId', validateCourseIdParam);
router.post('/payments/payos-webhook', controller.handleWebhook);
router.post('/payments/courses/:courseId/create-link', verifyToken, checkOrigin, controller.createLink);
router.get('/payments/orders/:orderCode', verifyToken, controller.getOrder);
router.post('/payments/orders/:orderCode/confirm', verifyToken, checkOrigin, controller.confirmOrder);
module.exports = router;
