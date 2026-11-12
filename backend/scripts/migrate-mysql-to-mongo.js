const mysql = require('mysql2/promise');
const { MongoClient } = require('mongoose').mongo;
const { migrate, TABLES } = require('./migration/importer');

function parseConfig(args, env) {
  if (args.some(arg => !['--dry-run', '--execute'].includes(arg)) || (args.includes('--dry-run') && args.includes('--execute'))) {
    throw new Error('Use --dry-run or --execute');
  }
  if (!env.MIGRATION_MYSQL_URL || !env.MIGRATION_MONGODB_URI) throw new Error('MIGRATION_MYSQL_URL and MIGRATION_MONGODB_URI are required');
  let source;
  let target;
  try { source = new URL(env.MIGRATION_MYSQL_URL); target = new URL(env.MIGRATION_MONGODB_URI); }
  catch { throw new Error('Invalid migration connection configuration'); }
  if (source.protocol !== 'mysql:' || !source.hostname || !source.pathname.slice(1)) throw new Error('Invalid MySQL source');
  const dbName = decodeURIComponent(target.pathname.slice(1));
  if (target.protocol !== 'mongodb:' || !dbName || dbName.includes('/')) throw new Error('Invalid MongoDB target');
  const execute = args.includes('--execute');
  if (execute && (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !/^[a-zA-Z0-9_-]+_migration$/.test(dbName))) {
    throw new Error('Write target must be localhost and database name must end in _migration');
  }
  return { source, targetUri: env.MIGRATION_MONGODB_URI, dbName, dryRun: !execute };
}

function sqlSource(connection) {
  return {
    async *batches(table, limit) {
      if (!Object.hasOwn(TABLES, table)) throw new Error('Unknown source table');
      let lastId = 0;
      while (true) {
        const [rows] = await connection.query(`SELECT * FROM \`${table}\` WHERE id > ? ORDER BY id LIMIT ?`, [lastId, limit]);
        if (!rows.length) return;
        yield rows;
        lastId = rows[rows.length - 1].id;
      }
    },
  };
}

function mongoTarget(db) {
  return {
    async upsertBatch(collection, rows) {
      await db.collection(collection).bulkWrite(rows.map(row => ({ replaceOne: { filter: { id: row.id }, replacement: row, upsert: true } })), { ordered: true });
    },
    async readBatch(collection, ids) {
      return db.collection(collection).find({ id: { $in: ids } }, { projection: { _id: 0 } }).toArray();
    },
    async count(collection) { return db.collection(collection).countDocuments(); },
    async setCounter(collection, sequence) {
      await db.collection('counters').updateOne({ _id: collection }, { $max: { sequence } }, { upsert: true });
    },
  };
}

async function main(args = process.argv.slice(2), env = process.env) {
  const config = parseConfig(args, env);
  const uri = config.source;
  let sql;
  let mongo;
  try {
    sql = await mysql.createConnection({
      host: uri.hostname, port: Number(uri.port || 3306), user: decodeURIComponent(uri.username),
      password: decodeURIComponent(uri.password), database: decodeURIComponent(uri.pathname.slice(1)),
      timezone: 'Z', dateStrings: true, supportBigNumbers: true, bigNumberStrings: true,
    });
    await sql.query("SET time_zone = '+00:00'");
    await sql.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await sql.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    if (!config.dryRun) { mongo = new MongoClient(config.targetUri); await mongo.connect(); }
    const report = await migrate({ source: sqlSource(sql), target: mongo ? mongoTarget(mongo.db(config.dbName)) : undefined, dryRun: config.dryRun });
    console.log(JSON.stringify(report, null, 2));
    return report.ok ? 0 : 1;
  } finally {
    if (sql) { try { await sql.rollback(); } finally { await sql.end(); } }
    if (mongo) await mongo.close();
  }
}

if (require.main === module) {
  main().then(code => { process.exitCode = code; }, error => {
    // Drivers may include credentials in their error text, so don't print raw errors.
    const knownMessage = error.message.startsWith('MIGRATION_') || error.message.startsWith('Invalid ') || error.message.startsWith('Write target') || error.message.startsWith('Use --');
    const safeCode = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
    console.error(knownMessage ? error.message : `Migration failed; check connection and source schema${safeCode}`);
    process.exitCode = 1;
  });
}
module.exports = { main, parseConfig, sqlSource, mongoTarget };
