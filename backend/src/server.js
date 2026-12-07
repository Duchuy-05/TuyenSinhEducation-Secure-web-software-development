const { loadEnv, validateEnv } = require('./config/env');

async function connectDatabases({ mongo, uri }) {
  await mongo(uri);
}

async function startServer({ app, port, connectDatabase, disconnectDatabase }) {
  await connectDatabase();
  let server;
  try {
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(port, () => resolve(listener));
      listener.once('error', reject);
    });
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }
  let closing;
  const shutdown = () => closing ||= (async () => {
    try {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } finally { await disconnectDatabase(); }
  })();
  return { server, shutdown };
}

async function main() {
  loadEnv();
  validateEnv(process.env);
  const { app } = require('./app');
  const db = require('./config/db');
  const instance = await startServer({
    app, port: process.env.PORT || 3000,
    connectDatabase: () => connectDatabases({ mongo: db.connectDatabase, uri: process.env.MONGODB_URI }),
    disconnectDatabase: db.disconnectDatabase,
  });
  console.log(`Server is running on port ${instance.server.address().port}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    const timeout = setTimeout(() => { console.error('Shutdown timed out'); process.exit(1); }, 10000);
    timeout.unref();
    instance.shutdown().then(() => { clearTimeout(timeout); process.exitCode = 0; }, error => {
      clearTimeout(timeout); console.error('Shutdown failed:', error); process.exitCode = 1;
    });
  });
  return instance;
}
// In đủ thông tin lỗi (tên, mã, lý do) để phân biệt sai user/mật khẩu với Mongo không truy cập được.
if (require.main === module) main().catch(error => {
  console.error('Startup failed:', require('./config/db').describeConnectionError(error));
  process.exitCode = 1;
});
module.exports = { startServer, main, connectDatabases };
