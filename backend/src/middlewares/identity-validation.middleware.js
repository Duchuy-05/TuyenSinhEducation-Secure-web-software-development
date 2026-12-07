const { parseNumericId } = require('../validators/id.validator');
const { parsePagination } = require('../security/inputValidation');
const { validateProfile } = require('../validators/user.validator');
const { validateTeacher } = require('../validators/teacher.validator');
const { AppError } = require('../utils/app-error');

function validateId(req, res, next, value) {
  try { req.validated = { ...req.validated, id: parseNumericId(value) }; next(); }
  catch (error) { next(error); }
}
function validateBody(validator) {
  return (req, res, next) => {
    try { req.validated = { ...req.validated, body: validator(req.body) }; next(); }
    catch (error) { next(error); }
  };
}
function validatePassword(body) {
  if (!body || typeof body.currentPassword !== 'string' || !body.currentPassword ||
      typeof body.newPassword !== 'string' || body.newPassword.length < 6 ||
      body.currentPassword.length > 1024 || body.newPassword.length > 1024) {
    throw new AppError(400, 'Mật khẩu không hợp lệ');
  }
  return { currentPassword: body.currentPassword, newPassword: body.newPassword };
}
function validateTeacherQuery(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query.page, req.query.limit);
    const search = req.query.search === undefined ? '' : req.query.search;
    if (typeof search !== 'string' || search.length > 255) throw new AppError(400, 'Tìm kiếm không hợp lệ');
    req.validated = { ...req.validated, query: { page, limit, search: search.trim() } };
    next();
  } catch (error) { next(error); }
}
module.exports = { validateId, validateBody, validatePassword, validateProfile, validateTeacher, validateTeacherQuery };
