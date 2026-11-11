const { parsePositiveInteger } = require('../security/inputValidation');
function parseNumericId(value) { return parsePositiveInteger(value, 'id'); }
module.exports = { parseNumericId };
