const multer = require('multer');
const { ApiError } = require('../utils/helpers');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype))
      return cb(new ApiError(400, 'Only images (JPG, PNG, WebP, GIF) and PDF files are allowed'));
    cb(null, true);
  },
});

function verifyFileSignature(req, res, next) {
  const file = req.file;
  if (!file) return next();
  const bytes = file.buffer;
  const isPng =
    bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isGif = bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'));
  const isWebp =
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  const isPdf = bytes.length >= 5 && bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  const matches = {
    'image/png': isPng,
    'image/jpeg': isJpeg,
    'image/gif': isGif,
    'image/webp': isWebp,
    'application/pdf': isPdf,
  };
  if (!matches[file.mimetype])
    return next(new ApiError(400, 'Uploaded file content does not match its declared type'));
  return next();
}

module.exports = { upload, verifyFileSignature };
