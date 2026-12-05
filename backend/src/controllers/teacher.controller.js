const { TeacherService } = require('../services/teacher.service');
const { AppError } = require('../utils/app-error');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { serializeTeacher } = require('../serializers/teacher.serializer');
const { serializeRelations } = require('../serializers/identity-relations');

// Chuyển giáo viên thành dạng an toàn để trả về client.
const toTeacherResponse = (teacher) => serializeTeacher(teacher, serializeRelations);

// Nếu có file ảnh upload thì dùng đường dẫn ảnh làm avatarUrl.
function buildTeacherData(req) {
  return req.file
    ? { ...req.validated.body, avatarUrl: req.file.path }
    : req.validated.body;
}

// Danh sách giáo viên có phân trang và tìm kiếm.
async function getPaginated(req, res) {
  const { page, limit, search } = req.validated.query;
  const teachers = await TeacherService.getAllTeachersPagination(page, limit, search);
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách giáo viên thành công', {
      ...teachers,
      data: teachers.data.map(toTeacherResponse),
    }),
  );
}

// Toàn bộ giáo viên (không phân trang).
async function getAll(req, res) {
  const teachers = await TeacherService.getAllTeachers();
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách giáo viên thành công', teachers.map(toTeacherResponse)),
  );
}

// Chi tiết một giáo viên.
async function getOne(req, res) {
  const teacher = await TeacherService.getTeacherById(req.validated.id);
  if (!teacher) throw new AppError(404, 'Không tìm thấy giáo viên');
  return res.status(200).json(
    successHandler(200, 'Lấy thông tin giáo viên thành công', toTeacherResponse(teacher)),
  );
}

// Tạo giáo viên mới (service trả về mật khẩu tạm đã sinh).
async function create(req, res) {
  const result = await TeacherService.createTeacher(
    buildTeacherData(req),
    getActor(req),
  );
  return res.status(201).json(
    successHandler(201, 'Tạo giáo viên thành công', {
      ...result,
      teacher: toTeacherResponse(result.teacher),
    }),
  );
}

// Cập nhật giáo viên.
async function update(req, res) {
  const teacher = await TeacherService.updateTeacher(
    req.validated.id,
    buildTeacherData(req),
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật giáo viên thành công', toTeacherResponse(teacher)),
  );
}

// Xóa giáo viên. Service trả 409 nếu giáo viên còn khóa học liên kết.
async function remove(req, res) {
  await TeacherService.deleteTeacher(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa giáo viên thành công'),
  );
}

// Upload ảnh đại diện giáo viên. Giữ nguyên dạng phản hồi { url } cho FE.
async function uploadAvatar(req, res) {
  if (!req.file) throw new AppError(400, 'Vui lòng chọn một file ảnh!');
  return res.status(200).json({ url: req.file.path });
}

module.exports = {
  getPaginated,
  getAll,
  getOne,
  create,
  update,
  remove,
  uploadAvatar,
};
