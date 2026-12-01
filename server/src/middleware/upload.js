const multer = require('multer');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) return cb(new Error('Only images (JPG, PNG, WebP, GIF) and PDF files are allowed'));
    cb(null, true);
  },
});

module.exports = { upload };
