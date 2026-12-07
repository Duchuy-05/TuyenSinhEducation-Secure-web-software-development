const Counter = require('../models/counter.model');

// Call during setup/import, before allocation begins; never lower an existing sequence.
async function initializeCounter(collectionName, maxImportedId = 0, { session } = {}) {
  if (typeof collectionName !== 'string' || !collectionName.trim()) throw new TypeError('Invalid collection name');
  if (!Number.isSafeInteger(maxImportedId) || maxImportedId < 0) throw new TypeError('Invalid imported maximum ID');
  return Counter.findOneAndUpdate({ _id: collectionName }, { $max: { sequence: maxImportedId } }, { upsert: true, new: true, session });
}
async function getNextId(collectionName, { session } = {}) {
  if (typeof collectionName !== 'string' || !collectionName.trim()) throw new TypeError('Invalid collection name');
  const counter = await Counter.findOneAndUpdate({ _id: collectionName, sequence: { $lt: Number.MAX_SAFE_INTEGER } }, { $inc: { sequence: 1 } }, { upsert: false, new: true, session });
  if (!counter) throw new Error(`Counter not initialized or exhausted: ${collectionName}`);
  return counter.sequence;
}
module.exports = { getNextId, initializeCounter };
