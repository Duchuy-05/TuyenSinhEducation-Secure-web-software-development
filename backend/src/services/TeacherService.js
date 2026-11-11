'use strict';
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { randomBytes } = require('node:crypto');
const Teacher = require('../models/teacher.model');
const User = require('../models/user.model');
const ids = require('./id.service');
const { AppError } = require('../utils/app-error');
const { validateTeacher } = require('../validators/teacher.validator');
function requireAdmin(actor) { if (!actor || actor.role !== 'admin') throw new AppError(403, 'Forbidden'); }
function pick(data) { return validateTeacher(data); }
function escaped(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
async function withUser(teacher) {
  if (!teacher) return null;
  const value = typeof teacher.toObject === 'function' ? teacher.toObject() : { ...teacher };
  if (value.userId) value.user = await User.findOne({ id: value.userId });
  return value;
}
class TeacherService {
  static async getAllTeachersPagination(page = 1, limit = 10, search = '') {
    const term = escaped(String(search));
    const filter = term ? { $or: ['fullName', 'email', 'specialization'].map(field => ({ [field]: { $regex: term, $options: 'i' } })) } : {};
    const [teachers, total] = await Promise.all([Teacher.find(filter).sort({ createdAt: -1, id: -1 }).skip((page - 1) * limit).limit(limit), Teacher.countDocuments(filter)]);
    return { data: await Promise.all(teachers.map(withUser)), total, page, limit, totalPages: Math.ceil(total / limit) };
  }
  static async getAllTeachers() { const teachers = await Teacher.find({}).sort({ createdAt: -1, id: -1 }); return Promise.all(teachers.map(withUser)); }
  static async getTeacherById(id) { return withUser(await Teacher.findOne({ id })); }
  static async createTeacher(data, actor) {
    requireAdmin(actor);
    const selected = pick(data);
    if (typeof selected.email !== 'string' || !selected.email.trim() || typeof selected.fullName !== 'string' || !selected.fullName.trim()) throw new AppError(400, 'Name and email are required');
    selected.email = selected.email.trim().toLowerCase();
    const generatedPassword = randomBytes(18).toString('base64url');
    const passwordHash = await bcrypt.hash(generatedPassword, 10);
    const session = await mongoose.startSession();
    let teacher;
    try {
      await session.withTransaction(async () => {
        if (await User.findOne({ email: selected.email }).session(session)) throw new AppError(409, 'Email already registered');
        const userId = await ids.getNextId('users', { session });
        const teacherId = await ids.getNextId('teachers', { session });
        const [user] = await User.create([{ id: userId, email: selected.email, fullName: selected.fullName, phone: selected.phone, avatarUrl: selected.avatarUrl, passwordHash, role: 'teacher', isVerified: true }], { session });
        const [saved] = await Teacher.create([{ ...selected, id: teacherId, userId }], { session });
        teacher = { ...saved.toObject(), user };
      });
    } finally { await session.endSession(); }
    return { teacher, generatedPassword };
  }
  static async updateTeacher(id, data, actor) {
    requireAdmin(actor);
    const teacher = await Teacher.findOne({ id });
    if (!teacher) throw new AppError(404, 'Teacher not found');
    Object.assign(teacher, pick(data)); return teacher.save();
  }
  static async deleteTeacher(id, actor) {
    requireAdmin(actor);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const teacher = await Teacher.findOneAndDelete({ id }, { session });
        if (!teacher) throw new AppError(404, 'Teacher not found');
        if (teacher.userId) await User.deleteOne({ id: teacher.userId }, { session });
      });
    } finally { await session.endSession(); }
    return true;
  }
}
module.exports = { TeacherService };
