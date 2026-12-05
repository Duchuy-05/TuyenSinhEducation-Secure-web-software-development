// Keep startup validation isolated from local dotenv files and external services.
require('dotenv').config = () => ({});
const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function(request, parent, ...rest) {
  if (request.endsWith('/user.controller') || request.endsWith('/teacher.controller')) return new Proxy({}, { get: () => (req, res) => res.end() });
  // Controller stub: each export is a callable handler that also supports nested access (e.g. module.Class.method).
  const stub = () => new Proxy(function stubHandler(req, res) { res.end(); }, { get: (target, key) => (typeof key === 'symbol' || key in target || key === 'then' ? Reflect.get(target, key) : stub()) });
  if (request.includes('/controllers/')) return new Proxy({}, { get: () => stub() });
  if (request.endsWith('/models/DataSource')) return { AppDataSource: { initialize: async () => {} } };
  if (request.endsWith('/upload.middleware')) return new Proxy({}, { get: () => ({ single: () => (req, res, next) => next() }) });
  return originalLoad.call(this, request, parent, ...rest);
};
