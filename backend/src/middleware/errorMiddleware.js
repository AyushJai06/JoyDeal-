const ApiError = require('../utils/ApiError');

function notFound(req, _res, next) {
  next(new ApiError(404, `API route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors || null;

  // Multer upload validation errors
  if (err.name === 'MulterError') {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Image size must not exceed 4 MB.';
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = 'Only one image file can be uploaded per request.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected upload field. Attach the image under the "image" field.';
    } else {
      message = err.message || 'Invalid file upload request.';
    }
  } else if (err.code === 'P2002') {
    // Prisma known request errors
    statusCode = 409;
    const field = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
    message = `A record with this ${field} already exists.`;
  } else if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Requested record was not found.';
  } else if (err.code === 'P2003') {
    statusCode = 400;
    message = 'Invalid relation reference or record is still in use.';
  } else if (err.code === 'P2024') {
    statusCode = 503;
    message = 'Database is busy. Please retry shortly.';
  } else if (err.name === 'PrismaClientInitializationError') {
    statusCode = 503;
    message = 'Database connection unavailable. Please verify DATABASE_URL and PostgreSQL status.';
  }

  if (process.env.NODE_ENV !== 'production' && statusCode === 500) {
    console.error('[Error]', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
    ...(process.env.NODE_ENV === 'development' && statusCode === 500 ? { stack: err.stack } : {}),
  });
}

module.exports = { notFound, errorHandler };
