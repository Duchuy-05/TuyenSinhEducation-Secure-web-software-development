// Chuẩn bị database MongoDB cho backend: tạo collection, tạo index, khởi tạo bộ đếm ID.
// Chạy lại nhiều lần an toàn: không xóa dữ liệu, không xóa index, không bao giờ hạ bộ đếm.
//   npm run db:setup -- --dry-run   chỉ báo cáo, không ghi
//   npm run db:setup -- --execute   thực hiện
const mongoose = require('mongoose');

// Collection có trường `id` số và bộ đếm cùng tên (xem getNextId trong src/services/id.service.js).
const COUNTED_COLLECTIONS = [
  'users', 'teachers', 'courses', 'course_syllabuses', 'classes', 'class_enrollments',
  'schedules', 'announcements', 'posts', 'payments', 'registrations',
];
const ORDER_CODE_COUNTER = 'payment_order_codes';

function requireDatabaseUri(uri) {
  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+(?:\?.*)?$/.test(uri)) {
    throw new Error('MONGODB_URI must include a database name');
  }
  return uri;
}

function validId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

// Tìm giá trị lớn nhất hiện có của `id` (và `orderCode` của payments) để đặt bộ đếm không thấp hơn.
async function findMaximums(collections) {
  const maximums = {};
  for (const name of COUNTED_COLLECTIONS) {
    let max = 0;
    const projection = name === 'payments' ? { id: 1, orderCode: 1 } : { id: 1 };
    let maxOrderCode = 0;
    for await (const row of collections[name].find({}, { projection })) {
      if (!validId(row.id)) throw new Error(`Invalid id in ${name}`);
      max = Math.max(max, row.id);
      if (name === 'payments') {
        const code = String(row.orderCode ?? '');
        const numeric = Number(code);
        if (!/^[1-9]\d*$/.test(code) || !Number.isSafeInteger(numeric)) throw new Error('Invalid payment order code');
        maxOrderCode = Math.max(maxOrderCode, numeric);
      }
    }
    maximums[name] = max;
    if (name === 'payments') maximums[ORDER_CODE_COUNTER] = maxOrderCode;
  }
  return maximums;
}

async function setupCounters({ collections, counters, dryRun = true }) {
  const maximums = await findMaximums(collections);
  if (!dryRun) {
    for (const [name, sequence] of Object.entries(maximums)) {
      await counters.updateOne({ _id: name }, { $max: { sequence } }, { upsert: true });
    }
  }
  return maximums;
}

// Tạo collection và index theo schema của từng model. createIndexes không xóa index đang có.
async function setupCollectionsAndIndexes(models, { dryRun = true } = {}) {
  const report = [];
  for (const model of models) {
    if (!dryRun) {
      await model.createCollection();
      await model.createIndexes();
    }
    report.push(model.collection.collectionName);
  }
  return report;
}

function loadModels() {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.join(__dirname, '..', 'src', 'models');
  return fs.readdirSync(dir).filter(file => file.endsWith('.model.js')).sort().map(file => require(path.join(dir, file)));
}

async function main(args, env) {
  if (args.length !== 1 || !['--execute', '--dry-run'].includes(args[0])) throw new Error('Use --dry-run or --execute');
  const dryRun = args[0] === '--dry-run';
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(requireDatabaseUri(env.MONGODB_URI), { serverSelectionTimeoutMS: 10000 });
  try {
    const db = mongoose.connection.db;
    const names = await setupCollectionsAndIndexes(loadModels(), { dryRun });
    const collections = Object.fromEntries(COUNTED_COLLECTIONS.map(name => [name, db.collection(name)]));
    const counters = await setupCounters({ collections, counters: db.collection('counters'), dryRun });
    console.info(JSON.stringify({ mode: dryRun ? 'dry-run' : 'execute', collections: names, counters }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  // Tự nạp backend/.env (không ghi đè biến đã có trong shell).
  require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env'), quiet: true });
  main(process.argv.slice(2), process.env).catch(error => {
    console.error(`Không thể chuẩn bị database: ${error.message}`);
    process.exitCode = 1;
  });
}
module.exports = {
  COUNTED_COLLECTIONS, ORDER_CODE_COUNTER, requireDatabaseUri, findMaximums, setupCounters, setupCollectionsAndIndexes, loadModels,
};
