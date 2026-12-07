const { Router } = require('express');
const controller = require('../controllers/registration.controller');
const { verifyToken, isAdmin } = require('../middlewares/auth.middleware');
const { validateRegistrationBody, validateId, validateList, validateStatus } = require('../validators/registration.validator');

const router = Router();
router.param('id', validateId);
router.get('/registrations', verifyToken, isAdmin, validateList, controller.getAll);
router.get('/registrations/:id', verifyToken, isAdmin, controller.getOne);
router.patch('/registrations/:id/status', verifyToken, isAdmin, validateStatus, controller.updateStatus);
router.post('/registrations', validateRegistrationBody, controller.create);
router.put('/registrations/:id', verifyToken, isAdmin, validateRegistrationBody, controller.update);
router.delete('/registrations/:id', verifyToken, isAdmin, controller.remove);
module.exports = router;
