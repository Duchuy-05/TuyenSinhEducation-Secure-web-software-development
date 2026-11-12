// Router chưa mount: các endpoint đọc thông báo lớp yêu cầu xác thực và kiểm tra quyền lớp.
const { Router } = require('express');
const controller = require('../../controllers/announcement.controller');
const { verifyToken, requireRoles } = require('../../middlewares/auth.middleware');
const { validateId, validateClassQuery, validateAnnouncementBody } = require('../../middlewares/content-validation.middleware');

const router = Router();
const requireStaff = requireRoles('admin', 'teacher');
router.param('id', validateId);
router.get('/announcements/my', verifyToken, controller.getMine);
router.get('/announcements', verifyToken, validateClassQuery, controller.getByClass);
router.get('/announcements/:id', verifyToken, controller.getOne);
router.post('/announcements', verifyToken, requireStaff, validateAnnouncementBody(true), controller.create);
router.put('/announcements/:id', verifyToken, requireStaff, validateAnnouncementBody(false), controller.update);
router.delete('/announcements/:id', verifyToken, requireStaff, controller.remove);
module.exports = router;
