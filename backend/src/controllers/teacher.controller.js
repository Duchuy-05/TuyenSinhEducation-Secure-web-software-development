const { TeacherService } = require('../services/teacher.service');
const { AppError } = require('../utils/app-error');
const { successHandler } = require('../utils/response-handler');
const { serializeTeacher } = require('../serializers/teacher.serializer');
const { serializeRelations } = require('../serializers/identity-relations');

const toTeacherResponse = (teacher) => serializeTeacher(teacher, serializeRelations);

// Service chỉ nhận actor { id, role }, không nhận cả req.user
const getActor = (req) => ({ id: req.user.id, role: req.user.role });

// Nếu có file ảnh upload thì dùng đường dẫn ảnh làm avatarUrl
function buildTeacherData(req) {
    return req.file ? { ...req.validated.body, avatarUrl: req.file.path } : req.validated.body;
}

// GET /api/teachers?page=1&limit=10&search=abc
async function getPaginated(req, res) {
    const { page, limit, search } = req.validated.query;
    const teachers = await TeacherService.getAllTeachersPagination(page, limit, search);
    const data = { ...teachers, data: teachers.data.map(toTeacherResponse) };
    return res.status(200).json(successHandler(200, 'Lấy danh sách giáo viên thành công', data));
}

// GET /api/teachers/all
async function getAll(req, res) {
    const teachers = await TeacherService.getAllTeachers();
    const data = teachers.map(toTeacherResponse);
    return res.status(200).json(successHandler(200, 'Lấy danh sách giáo viên thành công', data));
}

// GET /api/teachers/:id
async function getOne(req, res) {
    const teacher = await TeacherService.getTeacherById(req.validated.id);
    if (!teacher) throw new AppError(404, 'Không tìm thấy giáo viên');
    const data = toTeacherResponse(teacher);
    return res.status(200).json(successHandler(200, 'Lấy thông tin giáo viên thành công', data));
}

// POST /api/teachers
async function create(req, res) {
    const result = await TeacherService.createTeacher(buildTeacherData(req), getActor(req));
    const data = { ...result, teacher: toTeacherResponse(result.teacher) };
    return res.status(201).json(successHandler(201, 'Tạo giáo viên thành công', data));
}

// PUT /api/teachers/:id (endpoint cũ giữ PUT)
async function update(req, res) {
    const teacher = await TeacherService.updateTeacher(req.validated.id, buildTeacherData(req), getActor(req));
    const data = toTeacherResponse(teacher);
    return res.status(200).json(successHandler(200, 'Cập nhật giáo viên thành công', data));
}

// DELETE /api/teachers/:id
async function remove(req, res) {
    // MongoDB không có khóa ngoại: service phải ném AppError(409) nếu giáo viên còn khóa học liên kết
    await TeacherService.deleteTeacher(req.validated.id, getActor(req));
    return res.status(200).json(successHandler(200, 'Xóa giáo viên thành công'));
}

// POST /api/teachers/avatar
async function uploadAvatar(req, res) {
    if (!req.file) throw new AppError(400, 'Vui lòng chọn một file ảnh!');
    return res.status(200).json({ url: req.file.path }); // giữ nguyên dạng response cũ cho FE
}

module.exports = { getPaginated, getAll, getOne, create, update, remove, uploadAvatar };
