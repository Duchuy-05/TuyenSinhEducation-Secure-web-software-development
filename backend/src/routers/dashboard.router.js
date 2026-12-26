const { Router } = require('express');
const controller = require('../controllers/dashboard.controller');
const { verifyToken, isAdmin } = require('../middlewares/auth.middleware');

const router = Router();
router.get('/admin/dashboard/stats', verifyToken, isAdmin, controller.getStats);
module.exports = router;
