// Router MongoDB chờ tích hợp khi dữ liệu bài viết đã được chuyển an toàn.
const { Router } = require('express');
const jwt = require('jsonwebtoken');
const controller = require('../../controllers/post.controller');
const { verifyToken, isAdmin } = require('../../middlewares/auth.middleware');
const { uploadCourseImage } = require('../../middlewares/upload.middleware');
const { handleUploadError } = require('../../middlewares/handleUploadError.middleware');
const { cleanupUploadOnError } = require('../../middlewares/cleanup-upload.middleware');
const { validateId, validatePostIdentifier, validatePostBody, validatePagination } = require('../../middlewares/content-validation.middleware');

function optionalUser(req, res, next) {
  const token = req.cookies?.access_token;
  if (token && process.env.ACCESS_TOKEN_SECRET) {
    try { req.user = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET); } catch { /* Bài viết công khai không yêu cầu phiên. */ }
  }
  next();
}

const router = Router();
router.param('id', validateId);
router.param('slugOrId', validatePostIdentifier);
router.get('/posts', verifyToken, isAdmin, validatePagination, controller.getPaginated);
router.get('/posts/published', controller.getPublished);
router.get('/posts/:slugOrId', optionalUser, controller.getOne);
router.post('/posts', verifyToken, isAdmin, uploadCourseImage.single('thumbnail'), handleUploadError, validatePostBody(true), controller.create);
router.put('/posts/:id', verifyToken, isAdmin, uploadCourseImage.single('thumbnail'), handleUploadError, validatePostBody(false), controller.update);
router.delete('/posts/:id', verifyToken, isAdmin, controller.remove);
router.use(cleanupUploadOnError);
module.exports = router;
