const { parseNumericId } = require('./id.validator');
const { parsePagination } = require('../security/inputValidation');
const { AppError } = require('../utils/app-error');
const FIELDS = { contactName: 255, contactEmail: 255, contactPhone: 50, note: 10000 };

function validateInput(input, creating = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Dữ liệu không hợp lệ');
  const data = {};
  if (input.courseId !== undefined) {
    if (!Number.isSafeInteger(input.courseId) || input.courseId <= 0) throw new AppError(400, 'Mã khóa học không hợp lệ');
    data.courseId = input.courseId;
  }
  for (const [name, limit] of Object.entries(FIELDS)) {
    if (input[name] === undefined) continue;
    if (input[name] === null && name === 'note') { data[name] = null; continue; }
    if (typeof input[name] !== 'string' || input[name].length > limit) throw new AppError(400, 'Dữ liệu không hợp lệ');
    data[name] = input[name].trim();
  }
  if (creating && (!data.courseId || !data.contactName || !data.contactEmail || !data.contactPhone)) throw new AppError(400, 'Thiếu thông tin đăng ký');
  if (data.contactEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) throw new AppError(400, 'Email không hợp lệ');
  return data;
}

function validateRegistrationBody(req, res, next) {
  try {
    const body = { ...req.body };
    if (body.courseId !== undefined) body.courseId = parseNumericId(body.courseId);
    req.validated = { ...req.validated, body: validateInput(body, req.method === 'POST') };
    next();
  } catch (error) { next(error); }
}

function validateId(req, res, next, value) {
  try { req.validated = { ...req.validated, id: parseNumericId(value) }; next(); }
  catch (error) { next(error); }
}

function validateList(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query.page, req.query.limit);
    req.validated = { ...req.validated, query: { page, limit, status: req.query.status } };
    next();
  } catch (error) { next(error); }
}

function validateStatus(req, res, next) {
  const status = req.body?.status;
  if (!['pending', 'contacted', 'confirmed', 'cancelled'].includes(status)) return next(new AppError(400, 'Trạng thái không hợp lệ'));
  req.validated = { ...req.validated, status };
  return next();
}

module.exports = { validateInput, validateRegistrationBody, validateId, validateList, validateStatus };
