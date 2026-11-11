"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = exports.successHandler = void 0;
const { serializeRelations } = require('../serializers/identity-relations');
const successHandler = (status, message, data = null) => {
    return {
        status,
        message,
        data: serializeRelations(data)
    };
};
exports.successHandler = successHandler;
const errorHandler = (status, message) => {
    return {
        status,
        message,
    };
};
exports.errorHandler = errorHandler;
