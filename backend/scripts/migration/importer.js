const { createHash } = require('node:crypto');

// Each entry lists the SQL columns to copy; names following ':' are MongoDB fields.
const TABLES = {
  users: ['users', 'id full_name:fullName email phone password_hash:passwordHash avatar_url:avatarUrl google_id:googleId role isVerified created_at:createdAt updated_at:updatedAt'],
  teachers: ['teachers', 'id full_name:fullName email phone title experience company specialization bio avatar_url:avatarUrl user_id:userId created_at:createdAt updated_at:updatedAt'],
  courses: ['courses', 'id course_group_id:courseGroupId teacher_id:teacherId full_name:userId category title short_desc:shortDesc target image_url:imageUrl duration session_count:sessionCount frequency lesson_duration:lessonDuration class_size:classSize format price discount_price:discountPrice status course_data:courseData blocks created_at:createdAt updated_at:updatedAt'],
  classes: ['classes', 'id course_id:courseId teacher_id:teacherId class_name:className start_date:startDate end_date:endDate max_students:maxStudents status'],
  class_enrollments: ['class_enrollments', 'id class_id:classId user_id:userId enrolled_at:enrolledAt status'],
  course_syllabus: ['course_syllabuses', 'id course_id:courseId order_index:orderIndex title description'],
  schedules: ['schedules', 'id class_id:classId session_title:sessionTitle session_number:sessionNumber start_time:startTime end_time:endTime location status'],
  announcements: ['announcements', 'id class_id:classId teacher_id:teacherId title content type is_pinned:isPinned created_at:createdAt updated_at:updatedAt'],
  posts: ['posts', 'id title slug thumbnail_url:thumbnailUrl short_desc:shortDesc content author_name:authorName status created_at:createdAt updated_at:updatedAt'],
  registrations: ['registrations', 'id user_id:userId course_id:courseId contact_name:contactName contact_email:contactEmail contact_phone:contactPhone note status handled_by:handledBy registered_at:registeredAt contacted_at:contactedAt'],
  orders: ['payments', 'id order_code:orderCode user_id:userId course_id:courseId amount status payment_method:paymentMethod payos_transaction_id:payosTransactionId checkout_url:checkoutUrl qr_code_url:qrCodeUrl payment_link_expires_at:paymentLinkExpiresAt payment_note:paymentNote created_at:createdAt updated_at:updatedAt'],
};
const REFERENCES = {
  teachers: { userId: 'users' }, courses: { teacherId: 'teachers', userId: 'users' },
  classes: { courseId: 'courses', teacherId: 'teachers' }, class_enrollments: { classId: 'classes', userId: 'users' },
  course_syllabus: { courseId: 'courses' }, schedules: { classId: 'classes' },
  announcements: { classId: 'classes', teacherId: 'teachers' }, registrations: { userId: 'users', courseId: 'courses' },
  orders: { userId: 'users', courseId: 'courses' },
};
const DATES = new Set(['createdAt', 'updatedAt', 'registeredAt', 'contactedAt', 'enrolledAt', 'startDate', 'endDate', 'startTime', 'endTime', 'paymentLinkExpiresAt']);
const NUMBERS = new Set(['id', 'userId', 'teacherId', 'courseId', 'classId', 'sessionCount', 'maxStudents', 'sessionNumber', 'orderIndex', 'price', 'discountPrice', 'amount']);
const BOOLEANS = new Set(['isVerified', 'isPinned']);
const JSON_FIELDS = new Set(['courseData', 'blocks']);

function transform(table, row) {
  const fields = TABLES[table][1].split(' ');
  const result = {};
  for (const field of fields) {
    const [sql, destination = sql] = field.split(':');
    if (!Object.hasOwn(row, sql)) continue;
    let value = row[sql];
    if (value != null && NUMBERS.has(destination)) {
      value = Number(value);
      if (!Number.isSafeInteger(value) || value < (destination === 'id' || destination.endsWith('Id') ? 1 : 0)) throw new Error('invalid-number');
    } else if (value != null && DATES.has(destination)) {
      value = value instanceof Date ? new Date(value) : new Date(`${String(value).replace(' ', 'T')}Z`);
      if (Number.isNaN(value.getTime())) throw new Error('invalid-date');
    } else if (value != null && BOOLEANS.has(destination)) {
      if (![0, 1, false, true].includes(value)) throw new Error('invalid-boolean');
      value = Boolean(value);
    } else if (value != null && JSON_FIELDS.has(destination) && typeof value === 'string') {
      value = JSON.parse(value);
    }
    if (destination === 'email' && typeof value === 'string') value = value.trim().toLowerCase();
    // Missing optional unique keys must not become null or empty strings.
    if (['googleId', 'email'].includes(destination) && table !== 'users' && (value === null || value === '')) continue;
    if (destination === 'googleId' && (value === null || value === '')) continue;
    result[destination] = value;
  }
  if (!Number.isSafeInteger(result.id) || result.id <= 0) throw new Error('invalid-id');
  if (table === 'orders') result.legacyImported = true;
  return result;
}

function canonical(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function compareRecord(expected, actual) {
  if (!actual) return false;
  const selected = Object.fromEntries(Object.keys(expected).map(key => [key, actual[key]]));
  return JSON.stringify(canonical(expected)) === JSON.stringify(canonical(selected));
}

async function migrate({ source, target, dryRun = true, batchSize = 500 }) {
  if (!source || typeof source.batches !== 'function' || (!dryRun && !target)) throw new TypeError('Missing import adapter');
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 5000) throw new TypeError('Invalid batch size');
  const report = { ok: true, dryRun, collections: {}, errors: [] };
  const ids = Object.fromEntries(Object.keys(TABLES).map(table => [table, new Set()]));
  const refs = [];
  const seen = new Map();
  let maxPaymentOrderCode = 0;
  const error = (code, table, field) => { report.errors.push({ code, table, ...(field ? { field } : {}) }); };

  for (const [table, [collection]] of Object.entries(TABLES)) {
    const stats = report.collections[collection] = { count: 0, maxId: 0, totalAmount: 0, checksum: null };
    const hash = createHash('sha256');
    for await (const batch of source.batches(table, batchSize)) {
      for (const raw of batch) {
        let row;
        try { row = transform(table, raw); } catch { error('invalid-record', table); continue; }
        if (ids[table].has(row.id)) error('duplicate', table, 'id');
        ids[table].add(row.id); stats.count++; stats.maxId = Math.max(stats.maxId, row.id);
        if (table === 'orders') {
          stats.totalAmount += row.amount;
          if (!Number.isSafeInteger(stats.totalAmount)) error('invalid-total', table, 'amount');
          const orderCode = String(row.orderCode ?? '');
          const numericOrderCode = Number(orderCode);
          if (!/^[1-9]\d*$/.test(orderCode) || !Number.isSafeInteger(numericOrderCode)) {
            error('invalid-number', table, 'orderCode');
          } else {
            maxPaymentOrderCode = Math.max(maxPaymentOrderCode, numericOrderCode);
          }
        }
        hash.update(JSON.stringify(canonical(row)) + '\n');
        for (const [field, ref] of Object.entries(REFERENCES[table] || {})) if (row[field] != null) refs.push({ table, field, ref, id: row[field] });
        const uniqueFields = table === 'users' ? ['email', 'googleId'] : table === 'teachers' ? ['email', 'userId'] : table === 'posts' ? ['slug'] : table === 'orders' ? ['orderCode'] : [];
        if (table === 'class_enrollments') uniqueFields.push('classId,userId');
        for (const field of uniqueFields) {
          const parts = field.split(',').map(key => row[key]);
          if (parts.some(value => value == null || value === '')) continue;
          const key = JSON.stringify([table, field, ...parts]);
          if (seen.has(key)) error('duplicate', table, field); else seen.set(key, true);
        }
      }
    }
    stats.checksum = hash.digest('hex');
  }
  for (const ref of refs) if (!ids[ref.ref].has(ref.id)) error('orphan', ref.table, ref.field);
  if (report.errors.length || dryRun) { report.ok = report.errors.length === 0; return report; }

  for (const [table, [collection]] of Object.entries(TABLES)) {
    const hash = createHash('sha256');
    let count = 0;
    for await (const batch of source.batches(table, batchSize)) {
      const rows = batch.map(row => transform(table, row));
      count += rows.length;
      for (const row of rows) hash.update(JSON.stringify(canonical(row)) + '\n');
      if (!rows.length) continue;
      await target.upsertBatch(collection, rows);
      const saved = await target.readBatch(collection, rows.map(row => row.id));
      const byId = new Map(saved.map(row => [row.id, row]));
      if (rows.some(row => !compareRecord(row, byId.get(row.id)))) error('mismatch', table);
    }
    if (count !== report.collections[collection].count || hash.digest('hex') !== report.collections[collection].checksum) error('source-changed', table);
    if (await target.count(collection) !== report.collections[collection].count) error('count-mismatch', table);
  }
  if (report.errors.length) { report.ok = false; return report; }
  for (const [collection, stats] of Object.entries(report.collections)) await target.setCounter(collection, stats.maxId);
  await target.setCounter('payment_order_codes', maxPaymentOrderCode);
  return report;
}

module.exports = { migrate, transform, TABLES };
