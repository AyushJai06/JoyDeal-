const multer = require('multer');
const ApiError = require('../utils/ApiError');

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB limit per image

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

/**
 * Inspect binary magic bytes to verify the buffer is actually a supported image.
 */
function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  // AVIF: ISO BMFF 'ftyp' box containing 'avif' or 'avis' brand
  if (buffer.toString('ascii', 4, 8) === 'ftyp') {
    const majorBrand = buffer.toString('ascii', 8, 12);
    if (majorBrand === 'avif' || majorBrand === 'avis') {
      return 'avif';
    }
    const boxSize = Math.min(buffer.length, buffer.readUInt32BE(0) || 12);
    for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
      const brand = buffer.toString('ascii', offset, offset + 4);
      if (brand === 'avif' || brand === 'avis') {
        return 'avif';
      }
    }
  }

  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          'Unsupported image MIME type. Only JPEG, PNG, WebP, and AVIF images are allowed.'
        )
      );
    }
    return cb(null, true);
  },
});

const uploadSingleProductImage = upload.single('image');

function validateUploadedImage(req, _res, next) {
  if (!req.file || !req.file.buffer || req.file.size === 0) {
    return next(new ApiError(400, 'Please attach a non-empty image file under the "image" field.'));
  }

  if (req.file.size > MAX_FILE_SIZE_BYTES) {
    return next(new ApiError(400, 'Image size must not exceed 4 MB.'));
  }

  if (!ALLOWED_IMAGE_MIMES.has(req.file.mimetype)) {
    return next(
      new ApiError(
        400,
        'Unsupported image MIME type. Only JPEG, PNG, WebP, and AVIF images are allowed.'
      )
    );
  }

  const detectedFormat = detectImageFormat(req.file.buffer);
  if (!detectedFormat) {
    return next(
      new ApiError(
        400,
        'Invalid image file content. Upload a genuine JPEG, PNG, WebP, or AVIF image.'
      )
    );
  }

  req.validatedImageFormat = detectedFormat;
  return next();
}

module.exports = {
  MAX_FILE_SIZE_BYTES,
  ALLOWED_IMAGE_MIMES,
  detectImageFormat,
  uploadSingleProductImage,
  validateUploadedImage,
};
