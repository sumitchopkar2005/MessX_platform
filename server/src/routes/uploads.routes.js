const express = require('express');
const { protect } = require('../middleware/auth');
const { upload, verifyFileSignature } = require('../middleware/upload');
const { asyncHandler, ApiError } = require('../utils/helpers');
const cloudinary = require('../services/cloudinary');

const router = express.Router();

router.post(
  '/',
  protect,
  upload.single('file'),
  verifyFileSignature,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'No file uploaded');
    const result = await cloudinary.uploadFile(req.file);
    res.status(201).json({
      url: result.secure_url,
      name: req.file.originalname,
      size: req.file.size,
      type: req.file.mimetype,
    });
  })
);

module.exports = router;
