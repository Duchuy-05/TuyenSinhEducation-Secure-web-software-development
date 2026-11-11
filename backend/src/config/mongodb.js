const mongoose = require('mongoose');
async function connectMongo(uri, options = {}) {
  if (typeof uri !== 'string' || !uri.trim()) throw new Error('MONGODB_URI is required');
  return mongoose.connect(uri, options);
}
module.exports = { connectMongo };
