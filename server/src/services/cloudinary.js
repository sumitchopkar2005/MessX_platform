const cloudinary = require('cloudinary').v2;
const { ApiError } = require('../utils/helpers');

function configureCloudinary() {
  const cloudinaryUrl = process.env.CLOUDINARY_URL;
  if (cloudinaryUrl) {
    let parsed;
    try {
      parsed = new URL(cloudinaryUrl);
    } catch {
      throw new ApiError(503, 'Cloudinary is not configured correctly. Check CLOUDINARY_URL in server/.env.');
    }

    if (parsed.protocol !== 'cloudinary:' || !parsed.hostname || !parsed.username || !parsed.password) {
      throw new ApiError(503, 'Cloudinary is not configured correctly. Check CLOUDINARY_URL in server/.env.');
    }

    cloudinary.config({
      cloud_name: parsed.hostname,
      api_key: decodeURIComponent(parsed.username),
      api_secret: decodeURIComponent(parsed.password),
      secure: true,
    });
    return cloudinary;
  }

  const {
    CLOUDINARY_CLOUD_NAME: cloud_name,
    CLOUDINARY_API_KEY: api_key,
    CLOUDINARY_API_SECRET: api_secret,
  } = process.env;
  if (!cloud_name || !api_key || !api_secret) {
    throw new ApiError(
      503,
      'Image uploads are not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to server/.env.'
    );
  }

  cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
  return cloudinary;
}

function uploadFile(file) {
  const client = configureCloudinary();
  const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: process.env.CLOUDINARY_UPLOAD_FOLDER || 'messx',
        resource_type: resourceType,
        use_filename: true,
        unique_filename: true,
      },
      (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error('Cloudinary upload did not return a secure URL'));
        return resolve(result);
      }
    );
    stream.end(file.buffer);
  });
}

module.exports = { uploadFile };
