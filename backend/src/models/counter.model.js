const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, required: true, min: 0 },
}, { collection: 'counters', versionKey: false });
module.exports = mongoose.models.Counter || mongoose.model('Counter', schema);
