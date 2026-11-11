// Prevent test workers and inherited child processes from loading the workspace .env.
// Explicit temporary dotenv files remain usable by the environment-loading test.
const path = require('node:path');
const dotenv = require('dotenv');
const originalConfig = dotenv.config;
const workspaceEnv = path.resolve(__dirname, '../.env');
dotenv.config = (options = {}) => {
  const target = path.resolve(options.path || '.env');
  if (target === workspaceEnv) return {};
  return originalConfig(options);
};
