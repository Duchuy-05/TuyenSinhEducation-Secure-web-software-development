// Router học tập (khóa học, lớp học, ghi danh, lịch học, giáo trình) dùng MongoDB.
const { Router } = require('express');
const course = require('../controllers/course.controller');
const myCourse = require('../controllers/my-course.controller');
const syllabus = require('../controllers/course-syllabus.controller');
const classes = require('../controllers/class.controller');
const enrollment = require('../controllers/class-enrollment.controller');
const schedule = require('../controllers/schedule.controller');
const { verifyToken, isAdmin, requireRoles } = require('../middlewares/auth.middleware');
const { uploadCourseImage } = require('../middlewares/upload.middleware');
const { handleUploadError } = require('../middlewares/handleUploadError.middleware');
const { parseNumericId } = require('../validators/id.validator');
const { parsePagination } = require('../security/inputValidation');
const validators = require('../validators/learning.validator');
const { AppError } = require('../utils/app-error');

const router = Router();
const staff = requireRoles('admin', 'teacher');

function validateParam(name, validator) {
  return (req, res, next, value) => {
    try { req.validated = { ...req.validated, [name]: validator(value) }; next(); }
    catch (error) { next(error); }
  };
}
function groupId(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255) throw new AppError(400, 'Mã khóa học không hợp lệ');
  return value;
}
router.param('id', validateParam('id', parseNumericId));
router.param('courseId', validateParam('courseId', value => /^\d+$/.test(value) ? parseNumericId(value) : groupId(value)));
router.param('courseGroupId', validateParam('courseGroupId', groupId));

function body(validator) {
  return (req, res, next) => {
    try {
      const input = req.file ? { ...req.body, imageUrl: req.file.path } : req.body;
      req.validated = { ...req.validated, body: validator(input) };
      next();
    } catch (error) { next(error); }
  };
}
function pagination(req, res, next) {
  try { req.validated = { ...req.validated, query: parsePagination(req.query.page, req.query.limit) }; next(); }
  catch (error) { next(error); }
}
function classQuery(req, res, next) {
  try { req.validated = { ...req.validated, query: { classId: parseNumericId(req.query.classId) } }; next(); }
  catch (error) { next(error); }
}

router.get('/courses/lecturer', verifyToken, course.getMine);
router.post('/courses/draft', verifyToken, body(validators.validateCourseCreate), course.createDraft);
router.get('/courses/draft/:courseGroupId', verifyToken, course.getDraft);
router.put('/courses/draft/:courseGroupId', verifyToken, body(validators.validateCourseUpdate), course.updateDraft);
router.post('/courses/:courseGroupId/publish', verifyToken, course.publish);
router.delete('/courses/draft/:courseGroupId', verifyToken, course.removeDraft);
router.patch('/courses/draft/:courseGroupId/unpublish', verifyToken, course.unpublish);
router.get('/courses', course.getAll);
router.get('/courses/pagination', pagination, course.getPaginated);
router.get('/courses/:id', course.getOne);
router.post('/courses', verifyToken, isAdmin, uploadCourseImage.single('image'), handleUploadError, body(validators.validateAdminCourseCreate), course.create);
router.put('/courses/:id', verifyToken, isAdmin, uploadCourseImage.single('image'), handleUploadError, body(validators.validateAdminCourseUpdate), course.update);
router.delete('/courses/:id', verifyToken, isAdmin, course.remove);
router.get('/admin/courses', verifyToken, isAdmin, pagination, course.getAdminPage);

router.get('/my-courses', verifyToken, myCourse.getAll);
router.get('/my-courses/:id', verifyToken, myCourse.getContent);
router.post('/my-courses/:id/quiz-answers', verifyToken, body(validators.validateQuizAnswer), myCourse.checkQuiz);

router.get('/classes', classes.getAll);
router.get('/classes/:id', classes.getOne);
router.post('/classes', verifyToken, staff, body(validators.validateClassCreate), classes.create);
router.put('/classes/:id', verifyToken, staff, body(validators.validateClassUpdate), classes.update);

router.get('/class-enrollments/myclasses', verifyToken, enrollment.getMine);
router.get('/class-enrollments', verifyToken, staff, classQuery, enrollment.getByClass);
router.post('/class-enrollments', verifyToken, staff, body(validators.validateEnrollmentCreate), enrollment.create);
router.post('/class-enrollments/bulk', verifyToken, staff, body(validators.validateEnrollmentBulk), enrollment.bulkCreate);
router.put('/class-enrollments/:id', verifyToken, staff, body(validators.validateEnrollmentStatus), enrollment.update);
router.delete('/class-enrollments/:id', verifyToken, staff, enrollment.remove);

router.get('/schedules/my-upcoming', verifyToken, schedule.getMine);
router.get('/schedules', verifyToken, classQuery, schedule.getByClass);
router.get('/schedules/:id', verifyToken, schedule.getOne);
router.post('/schedules', verifyToken, staff, body(validators.validateScheduleCreate), schedule.create);
router.post('/schedules/bulk', verifyToken, staff, body(validators.validateScheduleBulk), schedule.bulkCreate);
router.put('/schedules/:id', verifyToken, staff, body(validators.validateScheduleUpdate), schedule.update);
router.delete('/schedules/:id', verifyToken, staff, schedule.remove);

router.get('/syllabi', syllabus.getAll);
router.get('/syllabi/:id', syllabus.getOne);
router.get('/courses/:courseId/syllabi', syllabus.getByCourse);
router.post('/syllabi', verifyToken, isAdmin, body(validators.validateSyllabusCreate), syllabus.create);
router.put('/syllabi/:id', verifyToken, isAdmin, body(validators.validateSyllabusUpdate), syllabus.update);
router.post('/courses/:courseId/syllabi/bulk', verifyToken, isAdmin, body(validators.validateSyllabusBulk), syllabus.createBulk);
router.put('/courses/:courseId/syllabus', verifyToken, isAdmin, body(validators.validateSyllabusBulk), syllabus.replaceAll);
router.delete('/syllabi/:id', verifyToken, isAdmin, syllabus.remove);

module.exports = router;
