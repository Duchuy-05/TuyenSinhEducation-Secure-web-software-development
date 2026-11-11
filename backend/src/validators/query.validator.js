const { parsePagination, InputValidationError } = require('../security/inputValidation');
function parseListQuery(query, { sortFields = [], filterFields = [] } = {}) {
  const { page, limit } = parsePagination(query.page, query.limit);
  const filters = {};
  for (const [key, value] of Object.entries(query)) {
    if (['page', 'limit', 'sort'].includes(key)) continue;
    if (!filterFields.includes(key) || typeof value !== 'string') throw new InputValidationError('Invalid filter');
    filters[key] = value;
  }
  const sort = {};
  if (query.sort !== undefined) {
    if (typeof query.sort !== 'string') throw new InputValidationError('Invalid sort');
    const descending = query.sort.startsWith('-');
    const field = descending ? query.sort.slice(1) : query.sort;
    if (!sortFields.includes(field)) throw new InputValidationError('Invalid sort');
    sort[field] = descending ? -1 : 1;
  }
  if (!Object.hasOwn(sort, 'id')) sort.id = 1;
  return { page, limit, sort, filters };
}
module.exports = { parseListQuery };
