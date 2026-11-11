const teacherService = require('../services/teacher.service');
const AppError = require('../utils/AppError');
const { successHandler } = require('../utils/responseHandler');
const { pickAllowedFields } = require('../security/inputValidation');
const { serializeTeacher } = require('../serializers/teacher.serializer');
const { serializeRelations } = require('../serializers/identity-relations');

// Chỉ cho phép client ghi những field này (chặn việc gửi thừa field như role, id...)
const TEACHER_WRITE_FIELDS = [
    'fullName',
    'email',
    'phone',
    'title',
    'experience',
    'company',
    'specialization',
    'bio',
    'avatarUrl',
];

const DEFAULT_PAGE_LIMIT = 10;
const MAX_PAGE_LIMIT = 100;

// Gom dữ liệu ghi: lọc field cho phép, nếu có file upload thì dùng đường dẫn ảnh
function buildTeacherData(req) {
    const data = pickAllowedFields(req.body, TEACHER_WRITE_FIELDS);
    if (req.file) data.avatarUrl = req.file.path;
    return data;
}

const toTeacherResponse = (teacher) => serializeTeacher(teacher, serializeRelations);

// GET /api/teachers?page=1&limit=10&search=abc
async function getPaginated(req, res, next) {
    try {
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);
        // Ép về chuỗi để chặn NoSQL Injection qua query
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

        const teachers = await teacherService.findPaginated(page, limit, search);
        const data = { ...teachers, data: teachers.data.map(toTeacherResponse) };

        res.json(successHandler(200, 'Lấy danh sách giáo viên thành công', data));
    } catch (err) {
        next(err);
    }
}

// GET /api/teachers/all
async function getAll(req, res, next) {
    try {
        const teachers = await teacherService.findAll();
        res.json(successHandler(200, 'Lấy danh sách giáo viên thành công', teachers.map(toTeacherResponse)));
    } catch (err) {
        next(err);
    }
}

// GET /api/teachers/:id
async function getOne(req, res, next) {
    try {
        const teacher = await teacherService.findById(req.params.id); // service tự ném 404
        res.json(successHandler(200, 'Lấy thông tin giáo viên thành công', toTeacherResponse(teacher)));
    } catch (err) {
        next(err);
    }
}

// POST /api/teachers
async function create(req, res, next) {
    try {
        const result = await teacherService.create(buildTeacherData(req), req.user);
        const data = { ...result, teacher: toTeacherResponse(result.teacher) };
        res.status(201).json(successHandler(201, 'Tạo giáo viên thành công', data));
    } catch (err) {
        next(err);
    }
}

// PUT /api/teachers/:id
async function update(req, res, next) {
    try {
        const teacher = await teacherService.update(req.params.id, buildTeacherData(req), req.user);
        res.json(successHandler(200, 'Cập nhật giáo viên thành công', toTeacherResponse(teacher)));
    } catch (err) {
        next(err);
    }
}

// DELETE /api/teachers/:id
async function remove(req, res, next) {
    try {
        await teacherService.remove(req.params.id, req.user); // service ném 409 nếu còn khóa học liên kết
        res.json(successHandler(200, 'Xóa giáo viên thành công'));
    } catch (err) {
        next(err);
    }
}

// POST /api/teachers/avatar
async function uploadAvatar(req, res, next) {
    try {
        if (!req.file) throw new AppError(400, 'Vui lòng chọn một file ảnh');
        res.json({ url: req.file.path }); // giữ nguyên dạng response cũ để FE không bị ảnh hưởng
    } catch (err) {
        next(err);
    }
}

module.exports = { getPaginated, getAll, getOne, create, update, remove, uploadAvatar };