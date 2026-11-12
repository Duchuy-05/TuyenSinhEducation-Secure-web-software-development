const { parsePositiveInteger, parsePagination } = require('../security/inputValidation');
const { validatePost, validateAnnouncement } = require('../validators/content.validator');
const { AppError } = require('../utils/app-error');

function setValidated(req, field, value) {
  req.validated = { ...req.validated, [field]: value };
}
function validateId(req, res, next, value) {
  try { setValidated(req, 'id', parsePositiveInteger(value, 'id')); next(); }
  catch (error) { next(error); }
}
function validatePostIdentifier(req, res, next, value) {
  try {
    if (/^\d+$/.test(value)) setValidated(req, 'postFilter', { id: parsePositiveInteger(value, 'id') });
    else {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 255) throw new AppError(400, 'Đường dẫn bài viết không hợp lệ');
      setValidated(req, 'postFilter', { slug: value });
    }
    next();
  } catch (error) { next(error); }
}
function validatePostBody(creating) {
  return (req, res, next) => {
    try {
      const body = validatePost(req.body, { creating });
      // Ảnh chỉ được lấy từ kết quả upload của server.
      delete body.thumbnailUrl;
      if (req.file) body.thumbnailUrl = req.file.path;
      setValidated(req, 'body', body);
      next();
    } catch (error) { next(error); }
  };
}
function validateAnnouncementBody(creating) {
  return (req, res, next) => {
    try { setValidated(req, 'body', validateAnnouncement(req.body, { creating })); next(); }
    catch (error) { next(error); }
  };
}
function validateClassQuery(req, res, next) {
  try { setValidated(req, 'classId', parsePositiveInteger(req.query.classId, 'classId')); next(); }
  catch (error) { next(error); }
}
function validatePagination(req, res, next) {
  try { setValidated(req, 'pagination', parsePagination(req.query.page, req.query.limit)); next(); }
  catch (error) { next(error); }
}

module.exports = { validateId, validatePostIdentifier, validatePostBody, validateAnnouncementBody, validateClassQuery, validatePagination };
