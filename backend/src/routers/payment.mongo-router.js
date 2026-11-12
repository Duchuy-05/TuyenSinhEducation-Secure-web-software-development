const { Router } = require('express');
const controller = require('../controllers/payment.controller');
const { verifyToken } = require('../middlewares/auth.middleware');
const { checkOrigin } = require('../middlewares/checkOrigin.middleware');
const { parseNumericId } = require('../validators/id.validator');

const router = Router();
router.param('courseId', (req, res, next, value) => {
  try { req.validated = { ...req.validated, courseId: parseNumericId(value) }; next(); }
  catch (error) { next(error); }
});
router.post('/payments/payos-webhook', controller.handleWebhook);
router.post('/payments/courses/:courseId/create-link', verifyToken, checkOrigin, controller.createLink);
router.get('/payments/orders/:orderCode', verifyToken, controller.getOrder);
module.exports = router;
