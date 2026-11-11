const fs = require('node:fs');
const path = require('node:path');
const { loadEnv } = require('./env');
function loadDatabaseUrl() {
  if (fs.existsSync(path.resolve(__dirname, '../../.env'))) loadEnv();
  const url = process.env.MYSQL_URL;
  if (!url || !url.trim()) throw new Error('MYSQL_URL is required but not configured');
  return url.trim();
}
module.exports = { loadDatabaseUrl };
