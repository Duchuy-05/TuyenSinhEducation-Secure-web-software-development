const { Router } = require('express');
const controller = require('../controllers/user.controller');
const { verifyToken, isAdmin } = require('../middlewares/auth.middleware');
const { checkOrigin } = require('../middlewares/checkOrigin.middleware');
const { validateId, validateBody, validateProfile, validatePassword } = require('../middlewares/identity-validation.middleware');

const router = Router();
router.param('id', validateId);
router.get('/users', verifyToken, isAdmin, controller.getAll);
router.get('/users/:id', verifyToken, isAdmin, controller.getOne);
router.delete('/users/:id', verifyToken, isAdmin, controller.remove);
router.put('/users/me', verifyToken, validateBody(validateProfile), controller.updateProfile);
router.put('/users/me/password', verifyToken, checkOrigin, validateBody(validatePassword), controller.changePassword);
exports.default = router;
