const MESSAGES = require('../constants/messages');
const ApiResponse = require('../helpers/apiResponse');

/**
 * Express middleware factory to validate req.body, req.query, and req.params against Joi schemas.
 */
const validate = (schema) => {
  return (req, res, next) => {
    const validKeys = ['body', 'query', 'params'];

    for (const key of validKeys) {
      if (schema[key]) {
        const target = req[key] || {};
        const { error, value } = schema[key].validate(target, {
          abortEarly: false,
          stripUnknown: true,
        });

        if (error) {
          const errorMessages = error.details.map((detail) => detail.message);
          return ApiResponse.error(res, MESSAGES.COMMON.VALIDATION_ERROR, errorMessages, 400);
        }

        if (key === 'query') {
          Object.defineProperty(req, 'query', {
            value,
            writable: true,
            enumerable: true,
            configurable: true,
          });
        } else {
          req[key] = value;
        }
      }
    }

    return next();
  };
};

module.exports = validate;
