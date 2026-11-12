const { MongoClient } = require('mongoose').mongo;

function requireDatabaseUri(uri) {
  if (typeof uri !== 'string' || !/^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+(?:\?.*)?$/.test(uri)) {
    throw new Error('MONGODB_URI must include a database name');
  }
  return uri;
}

async function setupCommerceCounters({ payments, registrations, counters, dryRun = true }) {
  const maximums = { payments: 0, payment_order_codes: 0, registrations: 0 };
  for await (const payment of payments.find({}, { projection: { id: 1, orderCode: 1 } })) {
    const code = String(payment.orderCode ?? '');
    const numericCode = Number(code);
    if (!Number.isSafeInteger(payment.id) || payment.id <= 0 || !/^[1-9]\d*$/.test(code) || !Number.isSafeInteger(numericCode)) {
      throw new Error('Invalid payment ID or order code');
    }
    maximums.payments = Math.max(maximums.payments, payment.id);
    maximums.payment_order_codes = Math.max(maximums.payment_order_codes, numericCode);
  }
  for await (const registration of registrations.find({}, { projection: { id: 1 } })) {
    if (!Number.isSafeInteger(registration.id) || registration.id <= 0) throw new Error('Invalid registration ID');
    maximums.registrations = Math.max(maximums.registrations, registration.id);
  }
  if (!dryRun) {
    for (const [name, sequence] of Object.entries(maximums)) {
      await counters.updateOne({ _id: name }, { $max: { sequence } }, { upsert: true });
    }
  }
  return maximums;
}

async function main(args, env) {
  if (args.some(arg => !['--execute', '--dry-run'].includes(arg)) || (args.includes('--execute') && args.includes('--dry-run'))) throw new Error('Use --dry-run or --execute');
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  const client = new MongoClient(requireDatabaseUri(env.MONGODB_URI));
  try {
    await client.connect();
    const db = client.db();
    const result = await setupCommerceCounters({
      payments: db.collection('payments'), registrations: db.collection('registrations'),
      counters: db.collection('counters'), dryRun: !args.includes('--execute'),
    });
    console.info(JSON.stringify(result));
  } finally { await client.close(); }
}

if (require.main === module) {
  main(process.argv.slice(2), process.env).catch(() => {
    console.error('Không thể khởi tạo counter; kiểm tra URI, dữ liệu và kết nối.');
    process.exitCode = 1;
  });
}
module.exports = { setupCommerceCounters, requireDatabaseUri };
