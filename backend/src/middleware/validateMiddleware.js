const ApiError = require('../utils/ApiError');

function validate(validatorFn) {
  return (req, _res, next) => {
    const errors = validatorFn(req.body || {}, req);
    if (errors.length > 0) {
      return next(new ApiError(400, errors[0].message, errors));
    }
    return next();
  };
}

module.exports = validate;
