const { Router } = require('express');
const controller = require('../controllers/teacher.controller');
const { verifyToken, isAdmin } = require('../middlewares/auth.middleware');
const { uploadAvatar } = require('../middlewares/upload.middleware');
const { handleUploadError } = require('../middlewares/handleUploadError.middleware');
const { validateId, validateBody, validateTeacher, validateTeacherQuery } = require('../middlewares/identity-validation.middleware');

const router = Router();
router.param('id', validateId);
router.get('/teachers', controller.getAll);
router.get('/teachers/pagination', validateTeacherQuery, controller.getPaginated);
router.get('/teachers/:id', controller.getOne);
router.post('/teachers', verifyToken, isAdmin, validateBody(validateTeacher), controller.create);
router.delete('/teachers/:id', verifyToken, isAdmin, controller.remove);
router.put('/teachers/:id', verifyToken, isAdmin, validateBody(validateTeacher), controller.update);
router.post('/upload', verifyToken, isAdmin, uploadAvatar.single('image'), handleUploadError, controller.uploadAvatar);
exports.default = router;
