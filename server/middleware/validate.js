const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

function validate(schema, source = 'body') {
  return (req, res, next) => {
    try {
      req[source] = schema.parse(req[source]);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const formatted = err.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        }));
        return next(new AppError(formatted[0]?.message || 'Validation failed', 400, formatted));
      }
      return next(err);
    }
  };
}

module.exports = { validate };
