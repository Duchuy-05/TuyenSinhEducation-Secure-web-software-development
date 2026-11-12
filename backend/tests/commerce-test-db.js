function requireIsolatedDatabase(uri) {
  const target = new URL(uri);
  const hosts = ['127.0.0.1', 'localhost', 'host.docker.internal'];
  const database = decodeURIComponent(target.pathname.slice(1));
  if (target.protocol !== 'mongodb:' || !hosts.includes(target.hostname) || !/^[a-zA-Z0-9_-]+_test$/.test(database)) {
    throw new Error('Commerce tests require a local database ending in _test');
  }
  return uri;
}
module.exports = { requireIsolatedDatabase };
